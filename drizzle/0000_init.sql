CREATE TYPE "public"."cash_state" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."inventory_status" AS ENUM('draft', 'counting', 'validated', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."movement_type" AS ENUM('purchase_entry', 'sale', 'customer_return', 'loss', 'inventory_adjustment', 'transfer');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cash', 'mobile_money', 'bank_transfer', 'cheque');--> statement-breakpoint
CREATE TYPE "public"."sale_status" AS ENUM('completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."shop_role" AS ENUM('manager', 'seller');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TABLE "cash_sessions" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"userId" integer NOT NULL,
	"state" "cash_state" DEFAULT 'open' NOT NULL,
	"openingCashFcfa" bigint DEFAULT 0 NOT NULL,
	"countedCashFcfa" bigint,
	"differenceFcfa" bigint,
	"differenceReason" varchar(500),
	"openedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"closedAt" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "inventory_lines" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"inventoryId" varchar(36) NOT NULL,
	"productId" varchar(36) NOT NULL,
	"expectedQtyBase" numeric(14, 3) NOT NULL,
	"countedQtyBase" numeric(14, 3),
	"differenceQtyBase" numeric(14, 3),
	"reason" varchar(500),
	"countedBy" integer,
	"countedAt" timestamp with time zone,
	"adjustmentMovementId" varchar(36),
	CONSTRAINT "inventory_lines_adjustmentMovementId_unique" UNIQUE("adjustmentMovementId")
);
--> statement-breakpoint
CREATE TABLE "inventory_sessions" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"status" "inventory_status" DEFAULT 'counting' NOT NULL,
	"scope" varchar(24) DEFAULT 'all' NOT NULL,
	"startedBy" integer NOT NULL,
	"validatedBy" integer,
	"startedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"validatedAt" timestamp with time zone,
	"note" varchar(500)
);
--> statement-breakpoint
CREATE TABLE "payment_movements" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"saleId" varchar(36) NOT NULL,
	"actorUserId" integer NOT NULL,
	"method" "payment_method" NOT NULL,
	"amountFcfa" bigint NOT NULL,
	"reference" varchar(120),
	"idempotencyKey" varchar(36) NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_movements_idempotencyKey_unique" UNIQUE("idempotencyKey")
);
--> statement-breakpoint
CREATE TABLE "product_costs" (
	"productId" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"purchaseCostFcfa" bigint DEFAULT 0 NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_units" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"productId" varchar(36) NOT NULL,
	"unitName" varchar(40) NOT NULL,
	"baseQtyPerUnit" numeric(14, 3) NOT NULL,
	"defaultForSale" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"name" varchar(180) NOT NULL,
	"sku" varchar(80),
	"barcode" varchar(100),
	"category" varchar(80) DEFAULT 'Divers' NOT NULL,
	"baseUnit" varchar(40) DEFAULT 'pièce' NOT NULL,
	"salePriceFcfa" bigint DEFAULT 0 NOT NULL,
	"minimumPriceFcfa" bigint,
	"stockAlertQty" numeric(14, 3) DEFAULT '0' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sale_items" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"saleId" varchar(36) NOT NULL,
	"productId" varchar(36) NOT NULL,
	"productName" varchar(180) NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"unitName" varchar(40) NOT NULL,
	"quantityBase" numeric(14, 3) NOT NULL,
	"unitPriceFcfa" bigint NOT NULL,
	"lineTotalFcfa" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"sellerUserId" integer NOT NULL,
	"cashSessionId" varchar(36),
	"receiptNo" varchar(80) NOT NULL,
	"idempotencyKey" varchar(36) NOT NULL,
	"saleStatus" "sale_status" DEFAULT 'completed' NOT NULL,
	"customerName" varchar(180),
	"subtotalFcfa" bigint NOT NULL,
	"discountFcfa" bigint DEFAULT 0 NOT NULL,
	"totalFcfa" bigint NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_idempotencyKey_unique" UNIQUE("idempotencyKey")
);
--> statement-breakpoint
CREATE TABLE "shop_memberships" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"userId" integer NOT NULL,
	"role" "shop_role" NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"name" varchar(180) NOT NULL,
	"createdBy" integer NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"shopId" varchar(36) NOT NULL,
	"productId" varchar(36) NOT NULL,
	"actorUserId" integer NOT NULL,
	"movementType" "movement_type" NOT NULL,
	"quantityBase" numeric(14, 3) NOT NULL,
	"sourceType" varchar(40),
	"sourceId" varchar(36),
	"reason" varchar(500),
	"idempotencyKey" varchar(36) NOT NULL,
	"occurredAt" timestamp with time zone NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movements_idempotencyKey_unique" UNIQUE("idempotencyKey")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "users_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"email" varchar(320) NOT NULL,
	"passwordHash" text NOT NULL,
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"lastSignedIn" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_lines" ADD CONSTRAINT "inventory_lines_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_lines" ADD CONSTRAINT "inventory_lines_inventoryId_inventory_sessions_id_fk" FOREIGN KEY ("inventoryId") REFERENCES "public"."inventory_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_lines" ADD CONSTRAINT "inventory_lines_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_lines" ADD CONSTRAINT "inventory_lines_countedBy_users_id_fk" FOREIGN KEY ("countedBy") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_sessions" ADD CONSTRAINT "inventory_sessions_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_sessions" ADD CONSTRAINT "inventory_sessions_startedBy_users_id_fk" FOREIGN KEY ("startedBy") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_sessions" ADD CONSTRAINT "inventory_sessions_validatedBy_users_id_fk" FOREIGN KEY ("validatedBy") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_movements" ADD CONSTRAINT "payment_movements_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_movements" ADD CONSTRAINT "payment_movements_saleId_sales_id_fk" FOREIGN KEY ("saleId") REFERENCES "public"."sales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_movements" ADD CONSTRAINT "payment_movements_actorUserId_users_id_fk" FOREIGN KEY ("actorUserId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_costs" ADD CONSTRAINT "product_costs_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_costs" ADD CONSTRAINT "product_costs_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_units" ADD CONSTRAINT "product_units_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_units" ADD CONSTRAINT "product_units_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_saleId_sales_id_fk" FOREIGN KEY ("saleId") REFERENCES "public"."sales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_sellerUserId_users_id_fk" FOREIGN KEY ("sellerUserId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_memberships" ADD CONSTRAINT "shop_memberships_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_memberships" ADD CONSTRAINT "shop_memberships_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_createdBy_users_id_fk" FOREIGN KEY ("createdBy") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_shopId_shops_id_fk" FOREIGN KEY ("shopId") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_actorUserId_users_id_fk" FOREIGN KEY ("actorUserId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cash_sessions_user_state_idx" ON "cash_sessions" USING btree ("shopId","userId","state");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_lines_product_uq" ON "inventory_lines" USING btree ("inventoryId","productId");--> statement-breakpoint
CREATE INDEX "inventory_lines_inventory_idx" ON "inventory_lines" USING btree ("shopId","inventoryId");--> statement-breakpoint
CREATE INDEX "inventory_sessions_shop_idx" ON "inventory_sessions" USING btree ("shopId","startedAt");--> statement-breakpoint
CREATE INDEX "payment_sale_idx" ON "payment_movements" USING btree ("shopId","saleId");--> statement-breakpoint
CREATE INDEX "product_units_product_idx" ON "product_units" USING btree ("productId");--> statement-breakpoint
CREATE INDEX "products_shop_idx" ON "products" USING btree ("shopId","active");--> statement-breakpoint
CREATE INDEX "products_sku_idx" ON "products" USING btree ("shopId","sku");--> statement-breakpoint
CREATE INDEX "products_barcode_idx" ON "products" USING btree ("shopId","barcode");--> statement-breakpoint
CREATE INDEX "sales_shop_timeline_idx" ON "sales" USING btree ("shopId","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "shop_memberships_shop_user_uq" ON "shop_memberships" USING btree ("shopId","userId");--> statement-breakpoint
CREATE INDEX "shop_memberships_user_idx" ON "shop_memberships" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "stock_movements_product_idx" ON "stock_movements" USING btree ("shopId","productId","createdAt");