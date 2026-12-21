-- Events and tickets (Phase 3): how long an unpaid ticket keeps its seat.
ALTER TABLE "registrations" ADD COLUMN "paymentDueAt" TIMESTAMPTZ(3);
