-- Database-level safeguards that Prisma's schema language cannot express.
-- The API validates everything too; these rules are the last line of defence, so a
-- bug (or a script run by hand) can never write impossible data.

-- ── Extensions ───────────────────────────────────────────────────────────────────
-- Trigram indexes make "type a few letters" search fast (events, circles, people).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ── Users and profile ────────────────────────────────────────────────────────────
ALTER TABLE "users"
  ADD CONSTRAINT users_email_lowercase CHECK ("email" = lower("email")),
  ADD CONSTRAINT users_tier_positive CHECK ("tier" >= 1),
  ADD CONSTRAINT users_completion_range CHECK ("profileCompletion" BETWEEN 0 AND 100),
  ADD CONSTRAINT users_trust_range CHECK ("trustScore" BETWEEN 0 AND 5);

ALTER TABLE "user_photos"
  ADD CONSTRAINT user_photos_position_range CHECK ("position" BETWEEN 0 AND 5);

-- Exactly one main photo per user.
CREATE UNIQUE INDEX user_photos_one_main ON "user_photos" ("userId") WHERE "isMain";

ALTER TABLE "user_prompts"
  ADD CONSTRAINT user_prompts_position_range CHECK ("position" BETWEEN 0 AND 2);

ALTER TABLE "connections"
  ADD CONSTRAINT connections_not_self CHECK ("requesterId" <> "addresseeId");
ALTER TABLE "blocks"
  ADD CONSTRAINT blocks_not_self CHECK ("blockerId" <> "blockedId");
ALTER TABLE "meet_swipes"
  ADD CONSTRAINT swipes_not_self CHECK ("swiperId" <> "targetId");

-- ── Counters can never go negative ───────────────────────────────────────────────
ALTER TABLE "communities" ADD CONSTRAINT communities_members_nonneg CHECK ("memberCount" >= 0);
ALTER TABLE "posts" ADD CONSTRAINT posts_counts_nonneg CHECK ("likeCount" >= 0 AND "commentCount" >= 0);
ALTER TABLE "poll_options" ADD CONSTRAINT poll_options_votes_nonneg CHECK ("voteCount" >= 0);
ALTER TABLE "events" ADD CONSTRAINT events_attendees_nonneg CHECK ("attendeeCount" >= 0);

-- ── Posts and polls ──────────────────────────────────────────────────────────────
-- A poll belongs to exactly one post OR one chat message.
ALTER TABLE "polls"
  ADD CONSTRAINT polls_exactly_one_parent
  CHECK ((("postId" IS NOT NULL)::int + ("messageId" IS NOT NULL)::int) = 1);

-- ── Events and tickets ───────────────────────────────────────────────────────────
ALTER TABLE "events"
  ADD CONSTRAINT events_end_after_start CHECK ("endsAt" > "startsAt"),
  ADD CONSTRAINT events_capacity_positive CHECK ("capacity" IS NULL OR "capacity" > 0),
  ADD CONSTRAINT events_cutoff_nonneg CHECK ("registrationClosesHoursBefore" >= 0);

-- Who can attend is fixed when the event is created.
CREATE FUNCTION events_audience_is_immutable() RETURNS trigger AS $$
BEGIN
  IF NEW."audience" IS DISTINCT FROM OLD."audience" THEN
    RAISE EXCEPTION 'events.audience cannot be changed after creation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER events_audience_immutable
  BEFORE UPDATE ON "events"
  FOR EACH ROW EXECUTE FUNCTION events_audience_is_immutable();

-- The last seat can never be sold twice, even if application code is wrong.
ALTER TABLE "ticket_types"
  ADD CONSTRAINT ticket_price_nonneg CHECK ("priceMinor" >= 0),
  ADD CONSTRAINT ticket_sold_nonneg CHECK ("soldCount" >= 0),
  ADD CONSTRAINT ticket_not_oversold CHECK ("quantity" IS NULL OR "soldCount" <= "quantity");

ALTER TABLE "event_reviews"
  ADD CONSTRAINT event_reviews_rating_range CHECK ("rating" BETWEEN 1 AND 5);

-- ── Money ────────────────────────────────────────────────────────────────────────
ALTER TABLE "payments" ADD CONSTRAINT payments_amount_positive CHECK ("amountMinor" > 0);
ALTER TABLE "payouts" ADD CONSTRAINT payouts_amount_positive CHECK ("amountMinor" > 0);
ALTER TABLE "ledger_entries" ADD CONSTRAINT ledger_amount_positive CHECK ("amountMinor" > 0);
ALTER TABLE "thrift_listings" ADD CONSTRAINT thrift_price_positive CHECK ("priceMinor" > 0);

-- The ledger is append-only: no edits, no deletes, no truncate.
CREATE FUNCTION ledger_entries_are_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only (% is not allowed)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ledger_entries_no_update_delete
  BEFORE UPDATE OR DELETE ON "ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION ledger_entries_are_append_only();

CREATE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON "ledger_entries"
  FOR EACH STATEMENT EXECUTE FUNCTION ledger_entries_are_append_only();

-- ── Chat ─────────────────────────────────────────────────────────────────────────
ALTER TABLE "conversations"
  ADD CONSTRAINT conversations_max_members CHECK ("maxMembers" BETWEEN 2 AND 50);

-- ── Meet ─────────────────────────────────────────────────────────────────────────
-- A pair is stored once, smaller id first.
ALTER TABLE "matches" ADD CONSTRAINT matches_ordered_pair CHECK ("userAId" < "userBId");

-- ── Partial indexes: small, fast indexes for the hottest queries ─────────────────
CREATE INDEX notifications_unread ON "notifications" ("userId", "createdAt" DESC) WHERE "readAt" IS NULL;
CREATE INDEX sessions_active ON "sessions" ("userId") WHERE "revokedAt" IS NULL;
CREATE INDEX events_upcoming ON "events" ("cityId", "startsAt") WHERE "status" = 'PUBLISHED';
CREATE INDEX users_pending_approval ON "users" ("createdAt") WHERE "status" = 'PENDING_APPROVAL';
CREATE INDEX communities_pending ON "communities" ("createdAt") WHERE "status" = 'PENDING';
CREATE INDEX plans_active ON "plans" ("cityId", "expiresAt") WHERE "status" = 'ACTIVE';
CREATE INDEX registrations_open ON "registrations" ("eventId") WHERE "status" IN ('REQUESTED', 'APPROVED', 'PAYMENT_PENDING');

-- ── Search: trigram indexes (substring, typo-tolerant) ───────────────────────────
CREATE INDEX events_title_trgm ON "events" USING gin ("title" gin_trgm_ops);
CREATE INDEX plans_title_trgm ON "plans" USING gin ("title" gin_trgm_ops);
CREATE INDEX communities_name_trgm ON "communities" USING gin ("name" gin_trgm_ops);
CREATE INDEX users_name_trgm ON "users" USING gin ("displayName" gin_trgm_ops);
