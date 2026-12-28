CREATE TABLE `cash_sessions` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`userId` int NOT NULL,
	`state` enum('open','closed') NOT NULL DEFAULT 'open',
	`openingCashFcfa` bigint NOT NULL DEFAULT 0,
	`countedCashFcfa` bigint,
	`differenceFcfa` bigint,
	`differenceReason` varchar(500),
	`openedAt` timestamp NOT NULL DEFAULT (now()),
	`closedAt` timestamp,
	CONSTRAINT `cash_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `inventory_lines` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`inventoryId` varchar(36) NOT NULL,
	`productId` varchar(36) NOT NULL,
	`expectedQtyBase` decimal(14,3) NOT NULL,
	`countedQtyBase` decimal(14,3),
	`differenceQtyBase` decimal(14,3),
	`reason` varchar(500),
	`countedBy` int,
	`countedAt` timestamp,
	`adjustmentMovementId` varchar(36),
	CONSTRAINT `inventory_lines_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_lines_adjustmentMovementId_unique` UNIQUE(`adjustmentMovementId`),
	CONSTRAINT `inventory_lines_product_uq` UNIQUE(`inventoryId`,`productId`)
);
--> statement-breakpoint
CREATE TABLE `inventory_sessions` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`status` enum('draft','counting','validated','cancelled') NOT NULL DEFAULT 'counting',
	`scope` varchar(24) NOT NULL DEFAULT 'all',
	`startedBy` int NOT NULL,
	`validatedBy` int,
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`validatedAt` timestamp,
	`note` varchar(500),
	CONSTRAINT `inventory_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `payment_movements` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`saleId` varchar(36) NOT NULL,
	`actorUserId` int NOT NULL,
	`method` enum('cash','mobile_money','bank_transfer','cheque') NOT NULL,
	`amountFcfa` bigint NOT NULL,
	`reference` varchar(120),
	`idempotencyKey` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `payment_movements_id` PRIMARY KEY(`id`),
	CONSTRAINT `payment_movements_idempotencyKey_unique` UNIQUE(`idempotencyKey`)
);
--> statement-breakpoint
CREATE TABLE `product_costs` (
	`productId` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`purchaseCostFcfa` bigint NOT NULL DEFAULT 0,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `product_costs_productId` PRIMARY KEY(`productId`)
);
--> statement-breakpoint
CREATE TABLE `product_units` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`productId` varchar(36) NOT NULL,
	`unitName` varchar(40) NOT NULL,
	`baseQtyPerUnit` decimal(14,3) NOT NULL,
	`defaultForSale` boolean NOT NULL DEFAULT false,
	CONSTRAINT `product_units_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`name` varchar(180) NOT NULL,
	`sku` varchar(80),
	`barcode` varchar(100),
	`category` varchar(80) NOT NULL DEFAULT 'Divers',
	`baseUnit` varchar(40) NOT NULL DEFAULT 'pièce',
	`salePriceFcfa` bigint NOT NULL DEFAULT 0,
	`minimumPriceFcfa` bigint,
	`stockAlertQty` decimal(14,3) NOT NULL DEFAULT '0',
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sale_items` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`saleId` varchar(36) NOT NULL,
	`productId` varchar(36) NOT NULL,
	`productName` varchar(180) NOT NULL,
	`quantity` decimal(14,3) NOT NULL,
	`unitName` varchar(40) NOT NULL,
	`quantityBase` decimal(14,3) NOT NULL,
	`unitPriceFcfa` bigint NOT NULL,
	`lineTotalFcfa` bigint NOT NULL,
	CONSTRAINT `sale_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sales` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`sellerUserId` int NOT NULL,
	`cashSessionId` varchar(36),
	`receiptNo` varchar(80) NOT NULL,
	`idempotencyKey` varchar(36) NOT NULL,
	`saleStatus` enum('completed','cancelled') NOT NULL DEFAULT 'completed',
	`customerName` varchar(180),
	`subtotalFcfa` bigint NOT NULL,
	`discountFcfa` bigint NOT NULL DEFAULT 0,
	`totalFcfa` bigint NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sales_id` PRIMARY KEY(`id`),
	CONSTRAINT `sales_idempotencyKey_unique` UNIQUE(`idempotencyKey`)
);
--> statement-breakpoint
CREATE TABLE `shop_memberships` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`userId` int NOT NULL,
	`role` enum('manager','seller') NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `shop_memberships_id` PRIMARY KEY(`id`),
	CONSTRAINT `shop_memberships_shop_user_uq` UNIQUE(`shopId`,`userId`)
);
--> statement-breakpoint
CREATE TABLE `shops` (
	`id` varchar(36) NOT NULL,
	`name` varchar(180) NOT NULL,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `shops_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`id` varchar(36) NOT NULL,
	`shopId` varchar(36) NOT NULL,
	`productId` varchar(36) NOT NULL,
	`actorUserId` int NOT NULL,
	`movementType` enum('purchase_entry','sale','customer_return','loss','inventory_adjustment','transfer') NOT NULL,
	`quantityBase` decimal(14,3) NOT NULL,
	`sourceType` varchar(40),
	`sourceId` varchar(36),
	`reason` varchar(500),
	`idempotencyKey` varchar(36) NOT NULL,
	`occurredAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `stock_movements_id` PRIMARY KEY(`id`),
	CONSTRAINT `stock_movements_idempotencyKey_unique` UNIQUE(`idempotencyKey`)
);
--> statement-breakpoint
ALTER TABLE `cash_sessions` ADD CONSTRAINT `cash_sessions_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cash_sessions` ADD CONSTRAINT `cash_sessions_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_lines` ADD CONSTRAINT `inventory_lines_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_lines` ADD CONSTRAINT `inventory_lines_inventoryId_inventory_sessions_id_fk` FOREIGN KEY (`inventoryId`) REFERENCES `inventory_sessions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_lines` ADD CONSTRAINT `inventory_lines_productId_products_id_fk` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_lines` ADD CONSTRAINT `inventory_lines_countedBy_users_id_fk` FOREIGN KEY (`countedBy`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_sessions` ADD CONSTRAINT `inventory_sessions_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_sessions` ADD CONSTRAINT `inventory_sessions_startedBy_users_id_fk` FOREIGN KEY (`startedBy`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_sessions` ADD CONSTRAINT `inventory_sessions_validatedBy_users_id_fk` FOREIGN KEY (`validatedBy`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payment_movements` ADD CONSTRAINT `payment_movements_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payment_movements` ADD CONSTRAINT `payment_movements_saleId_sales_id_fk` FOREIGN KEY (`saleId`) REFERENCES `sales`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payment_movements` ADD CONSTRAINT `payment_movements_actorUserId_users_id_fk` FOREIGN KEY (`actorUserId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_costs` ADD CONSTRAINT `product_costs_productId_products_id_fk` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_costs` ADD CONSTRAINT `product_costs_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_units` ADD CONSTRAINT `product_units_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_units` ADD CONSTRAINT `product_units_productId_products_id_fk` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_saleId_sales_id_fk` FOREIGN KEY (`saleId`) REFERENCES `sales`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_productId_products_id_fk` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_sellerUserId_users_id_fk` FOREIGN KEY (`sellerUserId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_memberships` ADD CONSTRAINT `shop_memberships_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_memberships` ADD CONSTRAINT `shop_memberships_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shops` ADD CONSTRAINT `shops_createdBy_users_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_shopId_shops_id_fk` FOREIGN KEY (`shopId`) REFERENCES `shops`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_productId_products_id_fk` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_actorUserId_users_id_fk` FOREIGN KEY (`actorUserId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `cash_sessions_user_state_idx` ON `cash_sessions` (`shopId`,`userId`,`state`);--> statement-breakpoint
CREATE INDEX `inventory_lines_inventory_idx` ON `inventory_lines` (`shopId`,`inventoryId`);--> statement-breakpoint
CREATE INDEX `inventory_sessions_shop_idx` ON `inventory_sessions` (`shopId`,`startedAt`);--> statement-breakpoint
CREATE INDEX `payment_sale_idx` ON `payment_movements` (`shopId`,`saleId`);--> statement-breakpoint
CREATE INDEX `product_units_product_idx` ON `product_units` (`productId`);--> statement-breakpoint
CREATE INDEX `products_shop_idx` ON `products` (`shopId`,`active`);--> statement-breakpoint
CREATE INDEX `products_sku_idx` ON `products` (`shopId`,`sku`);--> statement-breakpoint
CREATE INDEX `products_barcode_idx` ON `products` (`shopId`,`barcode`);--> statement-breakpoint
CREATE INDEX `sales_shop_timeline_idx` ON `sales` (`shopId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `shop_memberships_user_idx` ON `shop_memberships` (`userId`);--> statement-breakpoint
CREATE INDEX `stock_movements_product_idx` ON `stock_movements` (`shopId`,`productId`,`createdAt`);
