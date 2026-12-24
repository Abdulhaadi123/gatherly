-- Finance needs to know which bank or wallet an account number belongs to, not only that it is one.
ALTER TABLE "host_payout_accounts" ADD COLUMN "provider" TEXT;
UPDATE "host_payout_accounts" SET "provider" = CASE "method" WHEN 'BANK' THEN 'Bank' ELSE 'Mobile wallet' END;
ALTER TABLE "host_payout_accounts" ALTER COLUMN "provider" SET NOT NULL;
ALTER TABLE "host_payout_accounts" DROP COLUMN "method";
DROP TYPE "PayoutMethod";
