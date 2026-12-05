ALTER TABLE "payment_transactions" ADD COLUMN "duplicate_of_tx_id" UUID, ADD COLUMN "submitted_at" TIMESTAMP(3);

CREATE TABLE "payment_accounts" (
    "id" UUID NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "display_name_ar" TEXT NOT NULL,
    "account_name" TEXT NOT NULL,
    "account_number" TEXT NOT NULL,
    "instructions_ar" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_placeholder" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "payment_accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payment_accounts_provider_key" ON "payment_accounts"("provider");

-- A verified transaction must say who verified it and when; a rejected one must say why.
ALTER TABLE "payment_transactions"
  ADD CONSTRAINT "payment_tx_verified_has_actor" CHECK ("status" <> 'VERIFIED' OR ("verified_by_user_id" IS NOT NULL AND "verified_at" IS NOT NULL) OR "flow_type" <> 'MANUAL_RECEIPT'),
  ADD CONSTRAINT "payment_tx_rejected_has_reason" CHECK ("status" <> 'REJECTED' OR "rejection_reason" IS NOT NULL);
