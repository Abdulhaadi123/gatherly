-- Is this database whole? Returns one row per problem, and nothing when all is well.
-- Used after a restore and by the restore drill (apps/api/test/backup.e2e-spec.ts).
SELECT * FROM (
  SELECT 'the reference data is missing' AS problem, 1 AS rows
    WHERE NOT EXISTS (SELECT 1 FROM "cities") OR NOT EXISTS (SELECT 1 FROM "interests")

  UNION ALL
  SELECT 'the rules that keep the ledger append-only are missing', 1
    WHERE (SELECT count(*) FROM pg_trigger WHERE tgname LIKE 'ledger_entries_no_%' AND tgenabled = 'O') < 2

  UNION ALL
  SELECT 'constraints that were never checked', count(*) FROM pg_constraint WHERE NOT convalidated
    HAVING count(*) > 0

  UNION ALL
  SELECT 'broken indexes', count(*) FROM pg_index WHERE NOT indisvalid HAVING count(*) > 0

  UNION ALL
  SELECT 'circles whose member count is wrong', count(*) FROM (
    SELECT c."id" FROM "communities" c
    LEFT JOIN "community_members" m ON m."communityId" = c."id" AND m."status" = 'ACTIVE'
    GROUP BY c."id" HAVING c."memberCount" <> count(m."userId")) x HAVING count(*) > 0

  UNION ALL
  SELECT 'events with more people than seats', count(*) FROM "events"
    WHERE "capacity" IS NOT NULL AND "attendeeCount" > "capacity" HAVING count(*) > 0

  UNION ALL
  SELECT 'verified payments that never reached the ledger', count(*) FROM "payments" p
    WHERE p."status" = 'VERIFIED'
      AND NOT EXISTS (SELECT 1 FROM "ledger_entries" l WHERE l."paymentId" = p."id")
    HAVING count(*) > 0
) problems;
