-- =====================================================================
-- Pharmacy Management System - Seed Data Query Script
-- Run this query script in phpMyAdmin, MySQL Workbench, or MySQL CLI
-- to populate the database with sample users, pharmacies, workers,
-- pharmacy-scoped suppliers, categories, medicines, batches, and stock.
-- =====================================================================

USE `offline_sync_db`;

SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- 1. Users (Pharmacy Owners & Staff — Suppliers are NOT stored in User)
-- ---------------------------------------------------------------------
INSERT INTO `User` (`user_id`, `full_name`, `email`, `phone`, `password_hash`, `account_status`)
VALUES
  (1, 'Tariqul Islam', 'tariqul@pharmacy.com', '01711000001', '$2b$10$samplehashowner1', 'Active'),
  (2, 'Nusrat Jahan', 'nusrat@pharmacy.com', '01711000002', '$2b$10$samplehashowner2', 'Active'),
  (5, 'Juniad Ahamad Santo', 'juniad@pharmacy.com', '01711000005', '$2b$10$samplehashstaff1', 'Active'),
  (6, 'Syeed', 'syeed.staff@pharmacy.com', '01711000006', '$2b$10$samplehashstaff2', 'Active'),
  (7, 'Ali', 'ali.staff@pharmacy.com', '01711000007', '$2b$10$samplehashstaff3', 'Active'),
  (8, 'Azgar', 'azgar.staff@pharmacy.com', '01711000008', '$2b$10$samplehashstaff4', 'Active')
ON DUPLICATE KEY UPDATE
  `full_name` = VALUES(`full_name`),
  `email` = VALUES(`email`);

-- ---------------------------------------------------------------------
-- 2. Pharmacies
-- ---------------------------------------------------------------------
INSERT INTO `Pharmacy` (`pharmacy_id`, `user_id`, `pharmacy_name`, `license_number`, `phone`, `email`, `address`, `latitude`, `longitude`, `status`)
VALUES 
  (1, 1, 'Central Care Pharmacy', 'LIC-DH-1001', '01711000001', 'central@pharmacy.com', '12 Lake Circus, Dhanmondi, Dhaka', 23.7465000, 90.3760000, 'Active'),
  (2, 2, 'Green Life Pharma', 'LIC-DH-1002', '01711000002', 'greenlife@pharmacy.com', '45 Green Road, Panthapath, Dhaka', 23.7520000, 90.3870000, 'Active')
ON DUPLICATE KEY UPDATE 
  `user_id` = VALUES(`user_id`),
  `pharmacy_name` = VALUES(`pharmacy_name`),
  `phone` = VALUES(`phone`),
  `address` = VALUES(`address`);

-- ---------------------------------------------------------------------
-- 3. Pharmacy Workers
-- ---------------------------------------------------------------------
INSERT INTO `Pharmacy_Worker` (`worker_id`, `user_id`, `pharmacy_id`, `designation`, `joining_date`, `employment_status`)
VALUES
  (1, 5, 1, 'Staff', '2025-01-01', 'Active'),
  (2, 6, 1, 'Staff', '2025-02-01', 'Active'),
  (3, 7, 1, 'Staff', '2025-02-15', 'Active'),
  (4, 8, 1, 'Staff', '2025-03-01', 'Active')
ON DUPLICATE KEY UPDATE
  `designation` = VALUES(`designation`),
  `employment_status` = VALUES(`employment_status`);

-- ---------------------------------------------------------------------
-- 4. Suppliers (Scoped per pharmacy_id, standalone without User/password)
-- ---------------------------------------------------------------------
INSERT INTO `Supplier` (`supplier_id`, `pharmacy_id`, `supplier_name`, `company_name`, `phone`, `email`, `business_address`, `trade_license`, `percentage`, `is_verified`)
VALUES
  (1, 1, 'Syeed', 'Beximco Distribution Ltd.', '01811000001', 'supply@beximco.com', '19 Dhanmondi R/A, Dhaka', 'TL-SUP-1001', 20.00, TRUE),
  (2, 1, 'Asik', 'Square Pharma Supply Co.', '01811000002', 'supply@squarepharma.com', '48 Mohakhali C/A, Dhaka', 'TL-SUP-1002', 21.00, FALSE),
  (3, 2, 'Karim', 'Beximco Distribution Ltd.', '01811000003', 'karim@beximco.com', '45 Green Road, Dhaka', 'TL-SUP-2001', 18.00, TRUE)
ON DUPLICATE KEY UPDATE
  `pharmacy_id` = VALUES(`pharmacy_id`),
  `supplier_name` = VALUES(`supplier_name`),
  `company_name` = VALUES(`company_name`),
  `business_address` = VALUES(`business_address`),
  `percentage` = VALUES(`percentage`),
  `is_verified` = VALUES(`is_verified`);

-- ---------------------------------------------------------------------
-- 5. Medicine Categories
-- ---------------------------------------------------------------------
INSERT INTO `Meds_Category` (`category_id`, `category_name`, `description`)
VALUES 
  (1, 'Analgesics & Antipyretics', 'Pain relievers and fever reduction medications'),
  (2, 'Antibiotics', 'Antibacterial medications for bacterial infections'),
  (3, 'Antihistamines', 'Allergy, cold, and anti-allergic medications'),
  (4, 'Cardiovascular', 'Blood pressure, hypertension, and cardiac health medicines'),
  (5, 'Gastrointestinal', 'Acid reflux, PPI, anti-ulcer, and digestive medications'),
  (6, 'Vitamins & Supplements', 'Multivitamins, minerals, and dietary supplements')
ON DUPLICATE KEY UPDATE 
  `category_name` = VALUES(`category_name`),
  `description` = VALUES(`description`);

-- ---------------------------------------------------------------------
-- 6. Medicines
-- ---------------------------------------------------------------------
INSERT INTO `Meds` (`med_id`, `category_id`, `brand_name`, `generic_name`, `strength`, `dosage_form`, `manufacturer`, `barcode`, `units_per_pack`, `unit_type`)
VALUES 
  (1, 1, 'Napa', 'Paracetamol', '500 mg', 'Tablet', 'Beximco Pharmaceuticals', '8941001', 10, 'Box'),
  (2, 1, 'Napa Extra', 'Paracetamol + Caffeine', '500 mg + 65 mg', 'Tablet', 'Beximco Pharmaceuticals', '8941002', 10, 'Box'),
  (3, 1, 'Ace', 'Paracetamol', '500 mg', 'Tablet', 'Square Pharmaceuticals', '8941003', 10, 'Box'),
  (4, 1, 'Ace Plus', 'Paracetamol + Caffeine', '500 mg + 65 mg', 'Tablet', 'Square Pharmaceuticals', '8941004', 10, 'Box'),
  (5, 2, 'Amoxil', 'Amoxicillin', '500 mg', 'Capsule', 'GSK Bangladesh', '8941005', 10, 'Box'),
  (6, 2, 'Moxacil', 'Amoxicillin', '250 mg/5ml', 'Syrup', 'Square Pharmaceuticals', '8941006', 1, 'Bottle'),
  (7, 2, 'Ciprocin', 'Ciprofloxacin', '500 mg', 'Tablet', 'Square Pharmaceuticals', '8941007', 10, 'Box'),
  (8, 3, 'Alatrol', 'Cetirizine Hydrochloride', '10 mg', 'Tablet', 'Square Pharmaceuticals', '8941008', 10, 'Box'),
  (9, 4, 'Bisoprol', 'Bisoprolol Fumarate', '2.5 mg', 'Tablet', 'Incepta Pharmaceuticals', '8941009', 10, 'Box'),
  (10, 5, 'Seclo', 'Omeprazole', '20 mg', 'Capsule', 'Square Pharmaceuticals', '8941010', 10, 'Strip')
ON DUPLICATE KEY UPDATE 
  `brand_name` = VALUES(`brand_name`),
  `generic_name` = VALUES(`generic_name`),
  `strength` = VALUES(`strength`),
  `dosage_form` = VALUES(`dosage_form`),
  `manufacturer` = VALUES(`manufacturer`);

-- ---------------------------------------------------------------------
-- 7. Medicine Batches
-- ---------------------------------------------------------------------
INSERT INTO `Med_Batch` (`batch_id`, `pharmacy_id`, `med_id`, `supplier_id`, `batch_number`, `manufacturing_date`, `expiry_date`, `purchase_price`, `selling_price`)
VALUES 
  (1, 1, 1, 1, 'BEX-NAPA-2024-01', '2024-01-10', '2026-12-31', 1.00, 1.50),
  (2, 2, 1, 3, 'BEX-NAPA-2024-02', '2024-03-01', '2026-12-31', 1.00, 1.50),
  (3, 1, 2, 1, 'BEX-NAPAX-2024-A1', '2024-02-15', '2026-11-30', 2.00, 2.50),
  (4, 1, 3, 2, 'SQ-ACE-2024-01', '2024-01-20', '2026-07-31', 0.90, 1.20),
  (5, 1, 4, 2, 'SQ-ACEP-2024-02', '2024-02-10', '2026-10-31', 1.80, 2.40),
  (6, 1, 5, 2, 'GSK-AMX-2024-01', '2024-01-05', '2025-12-31', 4.50, 6.00),
  (7, 1, 6, 2, 'SQ-MOX-SYR-01', '2024-04-01', '2025-11-30', 35.00, 45.00),
  (8, 1, 7, 2, 'SQ-CIP-500-01', '2024-02-01', '2026-01-31', 8.00, 12.00),
  (9, 1, 8, 2, 'SQ-ALA-10-01', '2024-03-10', '2026-05-31', 2.50, 3.50),
  (10, 1, 9, 1, 'INC-BIS-25-01', '2024-01-15', '2026-04-30', 3.00, 4.50),
  (11, 1, 10, 2, 'SQ-SEC-20-01', '2024-02-20', '2026-08-31', 4.00, 5.50)
ON DUPLICATE KEY UPDATE 
  `supplier_id` = VALUES(`supplier_id`),
  `batch_number` = VALUES(`batch_number`),
  `expiry_date` = VALUES(`expiry_date`),
  `purchase_price` = VALUES(`purchase_price`),
  `selling_price` = VALUES(`selling_price`);

-- ---------------------------------------------------------------------
-- 8. Inventory Stock
-- ---------------------------------------------------------------------
INSERT INTO `Stock` (`stock_id`, `batch_id`, `quantity_available`)
VALUES 
  (1, 1, 500),
  (2, 2, 250),
  (3, 3, 350),
  (4, 4, 400),
  (5, 5, 300),
  (6, 6, 150),
  (7, 7, 80),
  (8, 8, 120),
  (9, 9, 220),
  (10, 10, 180),
  (11, 11, 600)
ON DUPLICATE KEY UPDATE 
  `quantity_available` = VALUES(`quantity_available`);

-- ---------------------------------------------------------------------
-- 9. Shelf Locations & Medicine Assignments
-- ---------------------------------------------------------------------
INSERT INTO `Shelf_Location` (`shelf_id`, `pharmacy_id`, `shelf_name`, `row_number`, `column_number`, `shelf_number`, `category_id`, `category_name`, `capacity`)
VALUES
  (1, 1, 'Pain & Fever Rack', '4', '3', 'S2', 1, 'Analgesics & Antipyretics', 50),
  (2, 1, 'Antibiotics Cabinet', '1', '2', 'S1', 2, 'Antibiotics', 40),
  (3, 1, 'Allergy & Gastro Rack', '2', '1', 'S3', 3, 'Antihistamines', 30)
ON DUPLICATE KEY UPDATE
  `shelf_name` = VALUES(`shelf_name`),
  `category_id` = VALUES(`category_id`),
  `category_name` = VALUES(`category_name`),
  `capacity` = VALUES(`capacity`);

INSERT INTO `Shelf_Medicine` (`pharmacy_id`, `shelf_id`, `med_id`)
VALUES
  (1, 1, 1),
  (1, 1, 2),
  (1, 1, 3),
  (1, 1, 4),
  (1, 2, 5),
  (1, 2, 6),
  (1, 2, 7),
  (1, 3, 8),
  (1, 3, 10)
ON DUPLICATE KEY UPDATE
  `shelf_id` = VALUES(`shelf_id`);

SET FOREIGN_KEY_CHECKS = 1;
