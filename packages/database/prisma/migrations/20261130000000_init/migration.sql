-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN', 'VERIFIER', 'DISPATCHER', 'CONTENT_MGR', 'VENDOR', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "DisplayMode" AS ENUM ('HANG_RAIL', 'BAG_RAIL', 'ORBIT', 'LAB_360', 'GRID');

-- CreateEnum
CREATE TYPE "ProductType" AS ENUM ('APPAREL', 'FASHION_ACC', 'PHONE_ACC');

-- CreateEnum
CREATE TYPE "ZoneType" AS ENUM ('ZONE_A_ATBARA_LOCAL', 'ZONE_B_INTERCITY');

-- CreateEnum
CREATE TYPE "PaymentPolicy" AS ENUM ('COD', 'PREPAID_FULL');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('CREATED', 'CONFIRMED_COD', 'AWAITING_PAYMENT', 'PAYMENT_UNDER_REVIEW', 'PAYMENT_REJECTED', 'PAID_CONFIRMED', 'PREPARING', 'OUT_FOR_LOCAL_DELIVERY', 'SHIPPED_INTERCITY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURN_REQUESTED', 'REFUNDED_OR_EXCHANGED', 'EXPIRED_CANCELLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('COD', 'BANKAK', 'OCASH', 'FAWRY', 'MYCASHI', 'BRAVO', 'SYBERPAY');

-- CreateEnum
CREATE TYPE "PaymentFlow" AS ENUM ('API_AUTO', 'MANUAL_RECEIPT', 'CASH_ON_DELIVERY');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUBMITTED', 'VERIFIED', 'REJECTED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "CarrierType" AS ENUM ('LOCAL_COURIER', 'INTERCITY_BUS', 'LOGISTICS_CO');

-- CreateTable
CREATE TABLE "vendors" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "commission_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "vendor_id" UUID,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "password_hash" TEXT,
    "role" "Role" NOT NULL DEFAULT 'CUSTOMER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "parent_id" UUID,
    "name_ar" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "display_mode" "DisplayMode" NOT NULL DEFAULT 'GRID',
    "attribute_schema" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "title_ar" TEXT NOT NULL,
    "title_en" TEXT,
    "slug" TEXT NOT NULL,
    "hero_bg_hex" TEXT,
    "is_featured_hero" BOOLEAN NOT NULL DEFAULT false,
    "base_price_sdg" DECIMAL(14,2) NOT NULL,
    "compare_at_price_sdg" DECIMAL(14,2),
    "product_type" "ProductType" NOT NULL,
    "dynamic_attributes" JSONB NOT NULL DEFAULT '{}',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "size" TEXT,
    "color_name" TEXT,
    "color_hex" TEXT,
    "price_override_sdg" DECIMAL(14,2),
    "stock_qty" INTEGER NOT NULL DEFAULT 0,
    "reserved_qty" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_3d_assets" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "glb_url" TEXT NOT NULL,
    "poster_webp_url" TEXT,
    "file_size_kb" INTEGER NOT NULL,
    "camera_defaults" JSONB NOT NULL DEFAULT '{}',
    "is_primary" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "product_3d_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotspots_3d" (
    "id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "pos_x" DOUBLE PRECISION NOT NULL,
    "pos_y" DOUBLE PRECISION NOT NULL,
    "pos_z" DOUBLE PRECISION NOT NULL,
    "label_ar" TEXT NOT NULL,
    "description_ar" TEXT,

    CONSTRAINT "hotspots_3d_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phone_brands" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "phone_brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phone_models" (
    "id" SERIAL NOT NULL,
    "brand_id" INTEGER NOT NULL,
    "model_name" TEXT NOT NULL,
    "charging_port" TEXT NOT NULL,
    "supports_magsafe" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "phone_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "variant_phone_models" (
    "variant_id" UUID NOT NULL,
    "phone_model_id" INTEGER NOT NULL,

    CONSTRAINT "variant_phone_models_pkey" PRIMARY KEY ("variant_id","phone_model_id")
);

-- CreateTable
CREATE TABLE "lookbooks" (
    "id" UUID NOT NULL,
    "title_ar" TEXT NOT NULL,
    "model_image_url" TEXT,
    "bundle_discount_pct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "lookbooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lookbook_items" (
    "id" UUID NOT NULL,
    "lookbook_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "lookbook_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipping_zones" (
    "id" SERIAL NOT NULL,
    "state_name_ar" TEXT NOT NULL,
    "city_name_ar" TEXT NOT NULL,
    "neighborhood_ar" TEXT NOT NULL DEFAULT '',
    "zone_type" "ZoneType" NOT NULL,
    "cod_allowed" BOOLEAN NOT NULL DEFAULT false,
    "shipping_fee_sdg" DECIMAL(14,2) NOT NULL,
    "estimated_days" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "shipping_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "tracking_code" TEXT NOT NULL,
    "tracking_token_hash" TEXT NOT NULL,
    "user_id" UUID,
    "shipping_zone_id" INTEGER NOT NULL,
    "guest_name" TEXT,
    "guest_phone" TEXT,
    "guest_whatsapp" TEXT,
    "address_details" TEXT,
    "subtotal_sdg" DECIMAL(14,2) NOT NULL,
    "shipping_fee_sdg" DECIMAL(14,2) NOT NULL,
    "discount_sdg" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_sdg" DECIMAL(14,2) NOT NULL,
    "payment_policy" "PaymentPolicy" NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'CREATED',
    "reservation_expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sub_orders" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "vendor_subtotal_sdg" DECIMAL(14,2) NOT NULL,
    "fulfillment_status" TEXT NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "sub_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "sub_order_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_sdg" DECIMAL(14,2) NOT NULL,
    "selected_phone_model" TEXT,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "flow_type" "PaymentFlow" NOT NULL,
    "amount_sdg" DECIMAL(14,2) NOT NULL,
    "external_tx_ref" TEXT,
    "receipt_image_key" TEXT,
    "receipt_image_hash" TEXT,
    "sender_name" TEXT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "verified_by_user_id" UUID,
    "rejection_reason" TEXT,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "carrier_type" "CarrierType" NOT NULL,
    "carrier_name" TEXT,
    "waybill_number" TEXT,
    "waybill_image_key" TEXT,
    "driver_or_office_phone" TEXT,
    "expected_arrival" TIMESTAMP(3),
    "shipped_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vendors_slug_key" ON "vendors"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");

-- CreateIndex
CREATE INDEX "products_category_id_idx" ON "products"("category_id");

-- CreateIndex
CREATE INDEX "products_vendor_id_idx" ON "products"("vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_sku_key" ON "product_variants"("sku");

-- CreateIndex
CREATE INDEX "product_variants_product_id_idx" ON "product_variants"("product_id");

-- CreateIndex
CREATE INDEX "product_3d_assets_product_id_idx" ON "product_3d_assets"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "phone_brands_name_key" ON "phone_brands"("name");

-- CreateIndex
CREATE UNIQUE INDEX "phone_models_brand_id_model_name_key" ON "phone_models"("brand_id", "model_name");

-- CreateIndex
CREATE UNIQUE INDEX "shipping_zones_state_name_ar_city_name_ar_neighborhood_ar_key" ON "shipping_zones"("state_name_ar", "city_name_ar", "neighborhood_ar");

-- CreateIndex
CREATE UNIQUE INDEX "orders_tracking_code_key" ON "orders"("tracking_code");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "orders"("status");

-- CreateIndex
CREATE INDEX "orders_reservation_expires_at_idx" ON "orders"("reservation_expires_at");

-- CreateIndex
CREATE INDEX "payment_transactions_receipt_image_hash_idx" ON "payment_transactions"("receipt_image_hash");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_provider_external_tx_ref_key" ON "payment_transactions"("provider", "external_tx_ref");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_3d_assets" ADD CONSTRAINT "product_3d_assets_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hotspots_3d" ADD CONSTRAINT "hotspots_3d_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "product_3d_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_models" ADD CONSTRAINT "phone_models_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "phone_brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "variant_phone_models" ADD CONSTRAINT "variant_phone_models_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "variant_phone_models" ADD CONSTRAINT "variant_phone_models_phone_model_id_fkey" FOREIGN KEY ("phone_model_id") REFERENCES "phone_models"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lookbook_items" ADD CONSTRAINT "lookbook_items_lookbook_id_fkey" FOREIGN KEY ("lookbook_id") REFERENCES "lookbooks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lookbook_items" ADD CONSTRAINT "lookbook_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_shipping_zone_id_fkey" FOREIGN KEY ("shipping_zone_id") REFERENCES "shipping_zones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_orders" ADD CONSTRAINT "sub_orders_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_orders" ADD CONSTRAINT "sub_orders_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_sub_order_id_fkey" FOREIGN KEY ("sub_order_id") REFERENCES "sub_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ===== Hand-written additions (not expressible in schema.prisma) =====

-- Inventory integrity (doc 7.1 #4): never oversell, never go negative.
ALTER TABLE "product_variants"
  ADD CONSTRAINT "product_variants_stock_nonneg" CHECK ("stock_qty" >= 0),
  ADD CONSTRAINT "product_variants_reserved_nonneg" CHECK ("reserved_qty" >= 0),
  ADD CONSTRAINT "product_variants_reserved_le_stock" CHECK ("reserved_qty" <= "stock_qty");

-- Money sanity
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_amounts_nonneg" CHECK ("subtotal_sdg" >= 0 AND "shipping_fee_sdg" >= 0 AND "discount_sdg" >= 0 AND "total_sdg" >= 0);

-- COD only exists in Zone A (defence in depth for doc 1.3).
ALTER TABLE "shipping_zones"
  ADD CONSTRAINT "shipping_zones_cod_zone_a_only" CHECK ("cod_allowed" = false OR "zone_type" = 'ZONE_A_ATBARA_LOCAL');

-- Dynamic attributes search (doc NFR Scalability: GIN on JSONB)
CREATE INDEX "products_dynamic_attributes_gin" ON "products" USING GIN ("dynamic_attributes" jsonb_path_ops);

-- Exactly one primary 3D asset per product
CREATE UNIQUE INDEX "product_3d_assets_one_primary" ON "product_3d_assets" ("product_id") WHERE "is_primary";

-- Exactly one default vendor
CREATE UNIQUE INDEX "vendors_one_default" ON "vendors" ("is_default") WHERE "is_default";

-- Audit log is append-only
CREATE OR REPLACE FUNCTION audit_logs_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();
