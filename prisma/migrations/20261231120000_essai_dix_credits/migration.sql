-- Free plan = 10 credits granted once at sign-up, never renewed (Benoit, 2026-12-31), instead of
-- 3 a month: enough to try a presentation video (5 credits, 6 with the voice) on a few renders.
-- Free accounts that exist keep their balance and stop renewing (the monthly cron is removed).
ALTER TABLE "PricingConfig" ALTER COLUMN "freeCredits" SET DEFAULT 10;
UPDATE "PricingConfig" SET "freeCredits" = 10;
