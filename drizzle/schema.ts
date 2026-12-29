import {
  bigint,
  boolean,
  decimal,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp as pgTimestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

const timestamp = (name: string) => pgTimestamp(name, { withTimezone: true });

export const userRole = pgEnum("user_role", ["user", "admin"]);
export const shopRole = pgEnum("shop_role", ["manager", "seller"]);
export const movementType = pgEnum("movement_type", ["purchase_entry", "sale", "customer_return", "loss", "inventory_adjustment", "transfer"]);
export const inventoryStatus = pgEnum("inventory_status", ["draft", "counting", "validated", "cancelled"]);
export const saleStatus = pgEnum("sale_status", ["completed", "cancelled"]);
export const paymentMethod = pgEnum("payment_method", ["cash", "mobile_money", "bank_transfer", "cheque"]);
export const cashState = pgEnum("cash_state", ["open", "closed"]);

/** Comptes locaux (e-mail en minuscules + mot de passe haché) ; les rôles métier sont dans shopMemberships. */
export const users = pgTable("users", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  name: text("name").notNull(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  passwordHash: text("passwordHash").notNull(),
  role: userRole("role").default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const shops = pgTable("shops", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  createdBy: integer("createdBy").notNull().references(() => users.id),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const shopMemberships = pgTable("shop_memberships", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  userId: integer("userId").notNull().references(() => users.id),
  role: shopRole("role").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  shopUserUnique: uniqueIndex("shop_memberships_shop_user_uq").on(table.shopId, table.userId),
  userLookup: index("shop_memberships_user_idx").on(table.userId),
}));

export const products = pgTable("products", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  name: varchar("name", { length: 180 }).notNull(),
  sku: varchar("sku", { length: 80 }),
  barcode: varchar("barcode", { length: 100 }),
  category: varchar("category", { length: 80 }).notNull().default("Divers"),
  baseUnit: varchar("baseUnit", { length: 40 }).notNull().default("pièce"),
  salePriceFcfa: bigint("salePriceFcfa", { mode: "number" }).notNull().default(0),
  minimumPriceFcfa: bigint("minimumPriceFcfa", { mode: "number" }),
  stockAlertQty: decimal("stockAlertQty", { precision: 14, scale: 3 }).notNull().default("0"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  shopLookup: index("products_shop_idx").on(table.shopId, table.active),
  skuLookup: index("products_sku_idx").on(table.shopId, table.sku),
  barcodeLookup: index("products_barcode_idx").on(table.shopId, table.barcode),
}));

/** Les données d'achat sont séparées et ne sont retournées que par une procédure gérant. */
export const productCosts = pgTable("product_costs", {
  productId: varchar("productId", { length: 36 }).primaryKey().references(() => products.id),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  purchaseCostFcfa: bigint("purchaseCostFcfa", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

/** Chaque unité de vente convertit la quantité en unité de base. */
export const productUnits = pgTable("product_units", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  productId: varchar("productId", { length: 36 }).notNull().references(() => products.id),
  unitName: varchar("unitName", { length: 40 }).notNull(),
  baseQtyPerUnit: decimal("baseQtyPerUnit", { precision: 14, scale: 3 }).notNull(),
  defaultForSale: boolean("defaultForSale").notNull().default(false),
}, table => ({ productLookup: index("product_units_product_idx").on(table.productId) }));

export const stockMovements = pgTable("stock_movements", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  productId: varchar("productId", { length: 36 }).notNull().references(() => products.id),
  actorUserId: integer("actorUserId").notNull().references(() => users.id),
  movementType: movementType("movementType").notNull(),
  quantityBase: decimal("quantityBase", { precision: 14, scale: 3 }).notNull(),
  sourceType: varchar("sourceType", { length: 40 }),
  sourceId: varchar("sourceId", { length: 36 }),
  reason: varchar("reason", { length: 500 }),
  idempotencyKey: varchar("idempotencyKey", { length: 36 }).notNull().unique(),
  occurredAt: timestamp("occurredAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ productTimeline: index("stock_movements_product_idx").on(table.shopId, table.productId, table.createdAt) }));

export const inventorySessions = pgTable("inventory_sessions", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  status: inventoryStatus("status").notNull().default("counting"),
  scope: varchar("scope", { length: 24 }).notNull().default("all"),
  startedBy: integer("startedBy").notNull().references(() => users.id),
  validatedBy: integer("validatedBy").references(() => users.id),
  startedAt: timestamp("startedAt").defaultNow().notNull(),
  validatedAt: timestamp("validatedAt"),
  note: varchar("note", { length: 500 }),
}, table => ({ shopTimeline: index("inventory_sessions_shop_idx").on(table.shopId, table.startedAt) }));

export const inventoryLines = pgTable("inventory_lines", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  inventoryId: varchar("inventoryId", { length: 36 }).notNull().references(() => inventorySessions.id),
  productId: varchar("productId", { length: 36 }).notNull().references(() => products.id),
  expectedQtyBase: decimal("expectedQtyBase", { precision: 14, scale: 3 }).notNull(),
  countedQtyBase: decimal("countedQtyBase", { precision: 14, scale: 3 }),
  differenceQtyBase: decimal("differenceQtyBase", { precision: 14, scale: 3 }),
  reason: varchar("reason", { length: 500 }),
  countedBy: integer("countedBy").references(() => users.id),
  countedAt: timestamp("countedAt"),
  adjustmentMovementId: varchar("adjustmentMovementId", { length: 36 }).unique(),
}, table => ({
  inventoryProductUnique: uniqueIndex("inventory_lines_product_uq").on(table.inventoryId, table.productId),
  inventoryLookup: index("inventory_lines_inventory_idx").on(table.shopId, table.inventoryId),
}));

export const sales = pgTable("sales", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  sellerUserId: integer("sellerUserId").notNull().references(() => users.id),
  cashSessionId: varchar("cashSessionId", { length: 36 }),
  receiptNo: varchar("receiptNo", { length: 80 }).notNull(),
  idempotencyKey: varchar("idempotencyKey", { length: 36 }).notNull().unique(),
  status: saleStatus("saleStatus").notNull().default("completed"),
  customerName: varchar("customerName", { length: 180 }),
  subtotalFcfa: bigint("subtotalFcfa", { mode: "number" }).notNull(),
  discountFcfa: bigint("discountFcfa", { mode: "number" }).notNull().default(0),
  totalFcfa: bigint("totalFcfa", { mode: "number" }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ shopTimeline: index("sales_shop_timeline_idx").on(table.shopId, table.createdAt) }));

export const saleItems = pgTable("sale_items", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  saleId: varchar("saleId", { length: 36 }).notNull().references(() => sales.id),
  productId: varchar("productId", { length: 36 }).notNull().references(() => products.id),
  productName: varchar("productName", { length: 180 }).notNull(),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  unitName: varchar("unitName", { length: 40 }).notNull(),
  quantityBase: decimal("quantityBase", { precision: 14, scale: 3 }).notNull(),
  unitPriceFcfa: bigint("unitPriceFcfa", { mode: "number" }).notNull(),
  lineTotalFcfa: bigint("lineTotalFcfa", { mode: "number" }).notNull(),
});

export const paymentMovements = pgTable("payment_movements", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  saleId: varchar("saleId", { length: 36 }).notNull().references(() => sales.id),
  actorUserId: integer("actorUserId").notNull().references(() => users.id),
  method: paymentMethod("method").notNull(),
  amountFcfa: bigint("amountFcfa", { mode: "number" }).notNull(),
  reference: varchar("reference", { length: 120 }),
  idempotencyKey: varchar("idempotencyKey", { length: 36 }).notNull().unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ saleLookup: index("payment_sale_idx").on(table.shopId, table.saleId) }));

export const cashSessions = pgTable("cash_sessions", {
  id: varchar("id", { length: 36 }).primaryKey(),
  shopId: varchar("shopId", { length: 36 }).notNull().references(() => shops.id),
  userId: integer("userId").notNull().references(() => users.id),
  state: cashState("state").notNull().default("open"),
  openingCashFcfa: bigint("openingCashFcfa", { mode: "number" }).notNull().default(0),
  countedCashFcfa: bigint("countedCashFcfa", { mode: "number" }),
  differenceFcfa: bigint("differenceFcfa", { mode: "number" }),
  differenceReason: varchar("differenceReason", { length: 500 }),
  openedAt: timestamp("openedAt").defaultNow().notNull(),
  closedAt: timestamp("closedAt"),
}, table => ({ userOpenLookup: index("cash_sessions_user_state_idx").on(table.shopId, table.userId, table.state) }));

export type User = typeof users.$inferSelect;
