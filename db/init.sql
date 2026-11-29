-- =====================================================================
-- Pharmacy Management System - MySQL / MariaDB Schema
-- Database Table Attributes derived from pharmacy_database_table_attributes.pdf
-- 16 Tables + Offline Sync table compatibility
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `offline_sync_db` 
  CHARACTER SET utf8mb4 
  COLLATE utf8mb4_unicode_ci;

USE `offline_sync_db`;

-- Enable strict checks
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- 1. Pharmacy
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Pharmacy` (
  `pharmacy_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT NULL COMMENT 'Pharmacy owner (references User.user_id)',
  `pharmacy_name` VARCHAR(150) NOT NULL,
  `license_number` VARCHAR(100) UNIQUE NULL,
  `phone` VARCHAR(20) NOT NULL,
  `email` VARCHAR(150) NULL,
  `address` TEXT NOT NULL,
  `latitude` DECIMAL(10, 7) NULL,
  `longitude` DECIMAL(10, 7) NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'Active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_pharmacy_user` (`user_id`),
  INDEX `idx_pharmacy_status` (`status`),
  CONSTRAINT `fk_pharmacy_user` FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. Meds_Category
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Meds_Category` (
  `category_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `category_name` VARCHAR(100) NOT NULL,
  `description` TEXT NULL,
  CONSTRAINT `uq_category_name` UNIQUE (`category_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. Meds
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Meds` (
  `med_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `category_id` BIGINT NOT NULL,
  `brand_name` VARCHAR(150) NOT NULL,
  `generic_name` VARCHAR(150) NOT NULL,
  `strength` VARCHAR(50) NOT NULL,
  `dosage_form` VARCHAR(50) NOT NULL,
  `manufacturer` VARCHAR(150) NULL,
  `barcode` VARCHAR(100) UNIQUE NULL,
  `units_per_pack` INT NULL,
  `unit_type` VARCHAR(30) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_meds_category` (`category_id`),
  INDEX `idx_meds_brand` (`brand_name`),
  INDEX `idx_meds_generic` (`generic_name`),
  CONSTRAINT `fk_meds_category` FOREIGN KEY (`category_id`) REFERENCES `Meds_Category` (`category_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. User
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `User` (
  `user_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `full_name` VARCHAR(150) NOT NULL,
  `email` VARCHAR(150) UNIQUE NULL,
  `phone` VARCHAR(20) NOT NULL,
  `password_hash` TEXT NOT NULL,
  `account_status` VARCHAR(20) NOT NULL DEFAULT 'Active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `uq_user_phone` UNIQUE (`phone`),
  INDEX `idx_user_status` (`account_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. Pharmacy_Worker (User Subtype)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Pharmacy_Worker` (
  `worker_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT NOT NULL,
  `pharmacy_id` BIGINT NOT NULL,
  `designation` VARCHAR(50) NOT NULL,
  `joining_date` DATE NOT NULL,
  `employment_status` VARCHAR(20) NOT NULL DEFAULT 'Active',
  CONSTRAINT `uq_worker_user` UNIQUE (`user_id`),
  INDEX `idx_worker_pharmacy` (`pharmacy_id`),
  CONSTRAINT `fk_worker_user` FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_worker_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6. Customer (User Subtype)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Customer` (
  `customer_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT NOT NULL,
  `date_of_birth` DATE NULL,
  `default_address` TEXT NULL,
  CONSTRAINT `uq_customer_user` UNIQUE (`user_id`),
  CONSTRAINT `fk_customer_user` FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 7. Supplier (Standalone table scoped to a Pharmacy, no User/password)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Supplier` (
  `supplier_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `pharmacy_id` BIGINT NOT NULL,
  `supplier_name` VARCHAR(150) NOT NULL,
  `company_name` VARCHAR(150) NOT NULL,
  `phone` VARCHAR(20) NULL,
  `email` VARCHAR(150) NULL,
  `business_address` TEXT NOT NULL,
  `trade_license` VARCHAR(100) NULL,
  `percentage` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  `is_verified` BOOLEAN NOT NULL DEFAULT FALSE,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_supplier_pharmacy` (`pharmacy_id`),
  CONSTRAINT `uq_supplier_pharmacy_license` UNIQUE (`pharmacy_id`, `trade_license`),
  CONSTRAINT `chk_supplier_percentage` CHECK (`percentage` >= 0 AND `percentage` <= 100),
  CONSTRAINT `fk_supplier_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 8. Med_Batch
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Med_Batch` (
  `batch_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `pharmacy_id` BIGINT NOT NULL,
  `med_id` BIGINT NOT NULL,
  `supplier_id` BIGINT NOT NULL,
  `batch_number` VARCHAR(100) NOT NULL,
  `manufacturing_date` DATE NULL,
  `expiry_date` DATE NOT NULL,
  `purchase_price` DECIMAL(12, 2) NOT NULL,
  `selling_price` DECIMAL(12, 2) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `uq_med_batch_unique` UNIQUE (`pharmacy_id`, `med_id`, `batch_number`),
  CONSTRAINT `chk_batch_purchase_price` CHECK (`purchase_price` >= 0),
  CONSTRAINT `chk_batch_selling_price` CHECK (`selling_price` >= 0),
  INDEX `idx_batch_expiry` (`expiry_date`),
  INDEX `idx_batch_med` (`med_id`),
  INDEX `idx_batch_pharmacy` (`pharmacy_id`),
  INDEX `idx_batch_supplier` (`supplier_id`),
  CONSTRAINT `fk_batch_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_batch_med` FOREIGN KEY (`med_id`) REFERENCES `Meds` (`med_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_batch_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `Supplier` (`supplier_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 9. Stock
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Stock` (
  `stock_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `batch_id` BIGINT NOT NULL,
  `quantity_available` INT NOT NULL DEFAULT 0,
  `last_updated` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `uq_stock_batch` UNIQUE (`batch_id`),
  CONSTRAINT `chk_stock_qty` CHECK (`quantity_available` >= 0),
  CONSTRAINT `fk_stock_batch` FOREIGN KEY (`batch_id`) REFERENCES `Med_Batch` (`batch_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 10. Purchase
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Purchase` (
  `purchase_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `pharmacy_id` BIGINT NOT NULL,
  `supplier_id` BIGINT NOT NULL,
  `worker_id` BIGINT NOT NULL,
  `invoice_number` VARCHAR(100) NULL,
  `purchase_date` DATETIME NOT NULL,
  `total_amount` DECIMAL(12, 2) NOT NULL,
  `payment_status` VARCHAR(20) NOT NULL,
  `notes` TEXT NULL,
  CONSTRAINT `chk_purchase_total` CHECK (`total_amount` >= 0),
  INDEX `idx_purchase_pharmacy` (`pharmacy_id`),
  INDEX `idx_purchase_supplier` (`supplier_id`),
  INDEX `idx_purchase_worker` (`worker_id`),
  INDEX `idx_purchase_date` (`purchase_date`),
  CONSTRAINT `fk_purchase_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_purchase_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `Supplier` (`supplier_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_purchase_worker` FOREIGN KEY (`worker_id`) REFERENCES `Pharmacy_Worker` (`worker_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 11. Purchase_Item
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Purchase_Item` (
  `purchase_item_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `purchase_id` BIGINT NOT NULL,
  `med_id` BIGINT NOT NULL,
  `batch_id` BIGINT NULL,
  `quantity` INT NOT NULL,
  `unit_purchase_price` DECIMAL(12, 2) NOT NULL,
  `subtotal` DECIMAL(12, 2) NOT NULL,
  CONSTRAINT `chk_purchase_item_qty` CHECK (`quantity` > 0),
  CONSTRAINT `chk_purchase_item_price` CHECK (`unit_purchase_price` >= 0),
  CONSTRAINT `chk_purchase_item_subtotal` CHECK (`subtotal` >= 0),
  INDEX `idx_purchase_item_purchase` (`purchase_id`),
  INDEX `idx_purchase_item_med` (`med_id`),
  INDEX `idx_purchase_item_batch` (`batch_id`),
  CONSTRAINT `fk_purchase_item_purchase` FOREIGN KEY (`purchase_id`) REFERENCES `Purchase` (`purchase_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_purchase_item_med` FOREIGN KEY (`med_id`) REFERENCES `Meds` (`med_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_purchase_item_batch` FOREIGN KEY (`batch_id`) REFERENCES `Med_Batch` (`batch_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 12. Bill
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Bill` (
  `bill_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `pharmacy_id` BIGINT NOT NULL,
  `worker_id` BIGINT NOT NULL,
  `customer_id` BIGINT NULL,
  `bill_number` VARCHAR(100) NOT NULL,
  `bill_date` DATETIME NOT NULL,
  `subtotal` DECIMAL(12, 2) NOT NULL,
  `discount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `total_amount` DECIMAL(12, 2) NOT NULL,
  `payment_method` VARCHAR(30) NULL,
  `payment_status` VARCHAR(20) NOT NULL,
  `bill_status` VARCHAR(20) NOT NULL,
  CONSTRAINT `uq_pharmacy_bill_number` UNIQUE (`pharmacy_id`, `bill_number`),
  CONSTRAINT `chk_bill_subtotal` CHECK (`subtotal` >= 0),
  CONSTRAINT `chk_bill_discount` CHECK (`discount` >= 0),
  CONSTRAINT `chk_bill_total` CHECK (`total_amount` >= 0),
  INDEX `idx_bill_pharmacy` (`pharmacy_id`),
  INDEX `idx_bill_customer` (`customer_id`),
  INDEX `idx_bill_worker` (`worker_id`),
  INDEX `idx_bill_date` (`bill_date`),
  CONSTRAINT `fk_bill_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_bill_worker` FOREIGN KEY (`worker_id`) REFERENCES `Pharmacy_Worker` (`worker_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_bill_customer` FOREIGN KEY (`customer_id`) REFERENCES `Customer` (`customer_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 13. Sale_Item
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Sale_Item` (
  `sale_item_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `bill_id` BIGINT NOT NULL,
  `batch_id` BIGINT NOT NULL,
  `quantity` INT NOT NULL,
  `unit_selling_price` DECIMAL(12, 2) NOT NULL,
  `subtotal` DECIMAL(12, 2) NOT NULL,
  CONSTRAINT `chk_sale_item_qty` CHECK (`quantity` > 0),
  CONSTRAINT `chk_sale_item_price` CHECK (`unit_selling_price` >= 0),
  CONSTRAINT `chk_sale_item_subtotal` CHECK (`subtotal` >= 0),
  INDEX `idx_sale_item_bill` (`bill_id`),
  INDEX `idx_sale_item_batch` (`batch_id`),
  CONSTRAINT `fk_sale_item_bill` FOREIGN KEY (`bill_id`) REFERENCES `Bill` (`bill_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sale_item_batch` FOREIGN KEY (`batch_id`) REFERENCES `Med_Batch` (`batch_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 14. Scan_Item
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Scan_Item` (
  `scan_item_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `pharmacy_id` BIGINT NOT NULL,
  `worker_id` BIGINT NOT NULL,
  `med_id` BIGINT NULL,
  `image_reference` TEXT NULL,
  `detected_name` VARCHAR(200) NULL,
  `detected_batch_number` VARCHAR(100) NULL,
  `detected_expiry_date` DATE NULL,
  `detected_manufacturing_date` DATE NULL,
  `detected_barcode` VARCHAR(100) NULL,
  `confidence_score` DECIMAL(5, 4) NULL,
  `verification_status` VARCHAR(20) NOT NULL DEFAULT 'Pending',
  `scanned_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_scan_pharmacy` (`pharmacy_id`),
  INDEX `idx_scan_worker` (`worker_id`),
  INDEX `idx_scan_med` (`med_id`),
  INDEX `idx_scan_status` (`verification_status`),
  CONSTRAINT `fk_scan_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_scan_worker` FOREIGN KEY (`worker_id`) REFERENCES `Pharmacy_Worker` (`worker_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_scan_med` FOREIGN KEY (`med_id`) REFERENCES `Meds` (`med_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 15. Audit_Log
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Audit_Log` (
  `log_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT NULL,
  `action_type` VARCHAR(50) NOT NULL,
  `entity_name` VARCHAR(100) NOT NULL,
  `entity_id` BIGINT NULL,
  `old_value` JSON NULL,
  `new_value` JSON NULL,
  `description` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_audit_user` (`user_id`),
  INDEX `idx_audit_entity` (`entity_name`, `entity_id`),
  INDEX `idx_audit_created` (`created_at`),
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 16. Notification
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Notification` (
  `notification_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT NOT NULL,
  `pharmacy_id` BIGINT NULL,
  `title` VARCHAR(150) NOT NULL,
  `message` TEXT NOT NULL,
  `notification_type` VARCHAR(50) NOT NULL,
  `is_read` BOOLEAN NOT NULL DEFAULT FALSE,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_notification_user` (`user_id`),
  INDEX `idx_notification_pharmacy` (`pharmacy_id`),
  INDEX `idx_notification_is_read` (`is_read`),
  CONSTRAINT `fk_notification_user` FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_notification_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 17. Shelf_Location (Pharmacy-scoped shelf coordinates & metadata)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Shelf_Location` (
  `shelf_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `pharmacy_id` BIGINT NOT NULL,
  `shelf_name` VARCHAR(150) NOT NULL,
  `row_number` VARCHAR(50) NOT NULL,
  `column_number` VARCHAR(50) NOT NULL,
  `shelf_number` VARCHAR(50) NOT NULL,
  `category_id` BIGINT NULL,
  `category_name` VARCHAR(100) NULL,
  `capacity` INT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `uq_pharmacy_shelf_pos` UNIQUE (`pharmacy_id`, `row_number`, `column_number`, `shelf_number`),
  CONSTRAINT `chk_shelf_capacity` CHECK (`capacity` IS NULL OR `capacity` >= 0),
  INDEX `idx_shelf_pharmacy` (`pharmacy_id`),
  INDEX `idx_shelf_category` (`category_id`),
  CONSTRAINT `fk_shelf_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_shelf_category` FOREIGN KEY (`category_id`) REFERENCES `Meds_Category` (`category_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 18. Shelf_Medicine (Assigns a medicine to a shelf within a pharmacy)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Shelf_Medicine` (
  `shelf_medicine_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `pharmacy_id` BIGINT NOT NULL,
  `shelf_id` BIGINT NOT NULL,
  `med_id` BIGINT NOT NULL,
  `assigned_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `uq_pharmacy_med_shelf` UNIQUE (`pharmacy_id`, `med_id`),
  INDEX `idx_shelf_med_shelf` (`shelf_id`),
  INDEX `idx_shelf_med_med` (`med_id`),
  CONSTRAINT `fk_shelf_med_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_shelf_med_shelf` FOREIGN KEY (`shelf_id`) REFERENCES `Shelf_Location` (`shelf_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_shelf_med_med` FOREIGN KEY (`med_id`) REFERENCES `Meds` (`med_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 19. Staff_Attendance (Daily Attend / Absent records per Pharmacy_Worker)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Staff_Attendance` (
  `attendance_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `pharmacy_id` BIGINT NOT NULL,
  `worker_id` BIGINT NOT NULL,
  `attendance_date` DATE NOT NULL,
  `status` VARCHAR(20) NOT NULL,
  `marked_by_user_id` BIGINT NULL,
  `notes` TEXT NULL,
  `marked_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `uq_worker_attendance_date` UNIQUE (`worker_id`, `attendance_date`),
  CONSTRAINT `chk_attendance_status` CHECK (`status` IN ('Attend', 'Absent')),
  INDEX `idx_attendance_pharmacy_date` (`pharmacy_id`, `attendance_date`),
  INDEX `idx_attendance_worker` (`worker_id`),
  CONSTRAINT `fk_attendance_pharmacy` FOREIGN KEY (`pharmacy_id`) REFERENCES `Pharmacy` (`pharmacy_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_attendance_worker` FOREIGN KEY (`worker_id`) REFERENCES `Pharmacy_Worker` (`worker_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_attendance_marked_by` FOREIGN KEY (`marked_by_user_id`) REFERENCES `User` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 20. Offline Sync Compatibility Table
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `items` (
  `id` VARCHAR(36) PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `notes` TEXT NULL,
  `updated_at` BIGINT NOT NULL,
  `deleted_at` BIGINT NULL,
  INDEX `idx_items_updated_at` (`updated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
