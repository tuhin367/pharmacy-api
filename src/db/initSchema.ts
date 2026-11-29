import mysql from 'mysql2/promise';

export const TABLE_NAMES = [
  'Pharmacy',
  'Meds_Category',
  'Meds',
  'User',
  'Pharmacy_Worker',
  'Customer',
  'Supplier',
  'Med_Batch',
  'Stock',
  'Purchase',
  'Purchase_Item',
  'Bill',
  'Sale_Item',
  'Scan_Item',
  'Audit_Log',
  'Notification',
  'Shelf_Location',
  'Shelf_Medicine',
  'Staff_Attendance',
  'items',
] as const;

export const SCHEMA_STATEMENTS: { table: string; sql: string }[] = [
  {
    table: 'Pharmacy',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Pharmacy\` (
        \`pharmacy_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`user_id\` BIGINT NULL COMMENT 'Pharmacy owner (references User.user_id)',
        \`pharmacy_name\` VARCHAR(150) NOT NULL,
        \`license_number\` VARCHAR(100) UNIQUE NULL,
        \`phone\` VARCHAR(20) NOT NULL,
        \`email\` VARCHAR(150) NULL,
        \`address\` TEXT NOT NULL,
        \`latitude\` DECIMAL(10, 7) NULL,
        \`longitude\` DECIMAL(10, 7) NULL,
        \`status\` VARCHAR(20) NOT NULL DEFAULT 'Active',
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_pharmacy_user\` (\`user_id\`),
        INDEX \`idx_pharmacy_status\` (\`status\`),
        CONSTRAINT \`fk_pharmacy_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`User\` (\`user_id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Meds_Category',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Meds_Category\` (
        \`category_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`category_name\` VARCHAR(100) NOT NULL,
        \`description\` TEXT NULL,
        CONSTRAINT \`uq_category_name\` UNIQUE (\`category_name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Meds',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Meds\` (
        \`med_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`category_id\` BIGINT NOT NULL,
        \`brand_name\` VARCHAR(150) NOT NULL,
        \`generic_name\` VARCHAR(150) NOT NULL,
        \`strength\` VARCHAR(50) NOT NULL,
        \`dosage_form\` VARCHAR(50) NOT NULL,
        \`manufacturer\` VARCHAR(150) NULL,
        \`barcode\` VARCHAR(100) UNIQUE NULL,
        \`units_per_pack\` INT NULL,
        \`unit_type\` VARCHAR(30) NOT NULL,
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_meds_category\` (\`category_id\`),
        INDEX \`idx_meds_brand\` (\`brand_name\`),
        INDEX \`idx_meds_generic\` (\`generic_name\`),
        CONSTRAINT \`fk_meds_category\` FOREIGN KEY (\`category_id\`) REFERENCES \`Meds_Category\` (\`category_id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'User',
    sql: `
      CREATE TABLE IF NOT EXISTS \`User\` (
        \`user_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`full_name\` VARCHAR(150) NOT NULL,
        \`email\` VARCHAR(150) UNIQUE NULL,
        \`phone\` VARCHAR(20) NOT NULL,
        \`password_hash\` TEXT NOT NULL,
        \`account_status\` VARCHAR(20) NOT NULL DEFAULT 'Active',
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`uq_user_phone\` UNIQUE (\`phone\`),
        INDEX \`idx_user_status\` (\`account_status\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Pharmacy_Worker',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Pharmacy_Worker\` (
        \`worker_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`user_id\` BIGINT NOT NULL,
        \`pharmacy_id\` BIGINT NOT NULL,
        \`designation\` VARCHAR(50) NOT NULL,
        \`joining_date\` DATE NOT NULL,
        \`employment_status\` VARCHAR(20) NOT NULL DEFAULT 'Active',
        CONSTRAINT \`uq_worker_user\` UNIQUE (\`user_id\`),
        INDEX \`idx_worker_pharmacy\` (\`pharmacy_id\`),
        CONSTRAINT \`fk_worker_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`User\` (\`user_id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_worker_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Customer',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Customer\` (
        \`customer_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`user_id\` BIGINT NOT NULL,
        \`date_of_birth\` DATE NULL,
        \`default_address\` TEXT NULL,
        CONSTRAINT \`uq_customer_user\` UNIQUE (\`user_id\`),
        CONSTRAINT \`fk_customer_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`User\` (\`user_id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Supplier',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Supplier\` (
        \`supplier_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`pharmacy_id\` BIGINT NOT NULL,
        \`supplier_name\` VARCHAR(150) NOT NULL,
        \`company_name\` VARCHAR(150) NOT NULL,
        \`phone\` VARCHAR(20) NULL,
        \`email\` VARCHAR(150) NULL,
        \`business_address\` TEXT NOT NULL,
        \`trade_license\` VARCHAR(100) NULL,
        \`percentage\` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
        \`is_verified\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX \`idx_supplier_pharmacy\` (\`pharmacy_id\`),
        CONSTRAINT \`uq_supplier_pharmacy_license\` UNIQUE (\`pharmacy_id\`, \`trade_license\`),
        CONSTRAINT \`chk_supplier_percentage\` CHECK (\`percentage\` >= 0 AND \`percentage\` <= 100),
        CONSTRAINT \`fk_supplier_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Med_Batch',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Med_Batch\` (
        \`batch_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`pharmacy_id\` BIGINT NOT NULL,
        \`med_id\` BIGINT NOT NULL,
        \`supplier_id\` BIGINT NOT NULL,
        \`batch_number\` VARCHAR(100) NOT NULL,
        \`manufacturing_date\` DATE NULL,
        \`expiry_date\` DATE NOT NULL,
        \`purchase_price\` DECIMAL(12, 2) NOT NULL,
        \`selling_price\` DECIMAL(12, 2) NOT NULL,
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT \`uq_med_batch_unique\` UNIQUE (\`pharmacy_id\`, \`med_id\`, \`batch_number\`),
        CONSTRAINT \`chk_batch_purchase_price\` CHECK (\`purchase_price\` >= 0),
        CONSTRAINT \`chk_batch_selling_price\` CHECK (\`selling_price\` >= 0),
        INDEX \`idx_batch_expiry\` (\`expiry_date\`),
        INDEX \`idx_batch_med\` (\`med_id\`),
        INDEX \`idx_batch_pharmacy\` (\`pharmacy_id\`),
        INDEX \`idx_batch_supplier\` (\`supplier_id\`),
        CONSTRAINT \`fk_batch_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_batch_med\` FOREIGN KEY (\`med_id\`) REFERENCES \`Meds\` (\`med_id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_batch_supplier\` FOREIGN KEY (\`supplier_id\`) REFERENCES \`Supplier\` (\`supplier_id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Stock',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Stock\` (
        \`stock_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`batch_id\` BIGINT NOT NULL,
        \`quantity_available\` INT NOT NULL DEFAULT 0,
        \`last_updated\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`uq_stock_batch\` UNIQUE (\`batch_id\`),
        CONSTRAINT \`chk_stock_qty\` CHECK (\`quantity_available\` >= 0),
        CONSTRAINT \`fk_stock_batch\` FOREIGN KEY (\`batch_id\`) REFERENCES \`Med_Batch\` (\`batch_id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Purchase',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Purchase\` (
        \`purchase_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`pharmacy_id\` BIGINT NOT NULL,
        \`supplier_id\` BIGINT NOT NULL,
        \`worker_id\` BIGINT NOT NULL,
        \`invoice_number\` VARCHAR(100) NULL,
        \`purchase_date\` DATETIME NOT NULL,
        \`total_amount\` DECIMAL(12, 2) NOT NULL,
        \`payment_status\` VARCHAR(20) NOT NULL,
        \`notes\` TEXT NULL,
        CONSTRAINT \`chk_purchase_total\` CHECK (\`total_amount\` >= 0),
        INDEX \`idx_purchase_pharmacy\` (\`pharmacy_id\`),
        INDEX \`idx_purchase_supplier\` (\`supplier_id\`),
        INDEX \`idx_purchase_worker\` (\`worker_id\`),
        INDEX \`idx_purchase_date\` (\`purchase_date\`),
        CONSTRAINT \`fk_purchase_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_purchase_supplier\` FOREIGN KEY (\`supplier_id\`) REFERENCES \`Supplier\` (\`supplier_id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_purchase_worker\` FOREIGN KEY (\`worker_id\`) REFERENCES \`Pharmacy_Worker\` (\`worker_id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Purchase_Item',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Purchase_Item\` (
        \`purchase_item_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`purchase_id\` BIGINT NOT NULL,
        \`med_id\` BIGINT NOT NULL,
        \`batch_id\` BIGINT NULL,
        \`quantity\` INT NOT NULL,
        \`unit_purchase_price\` DECIMAL(12, 2) NOT NULL,
        \`subtotal\` DECIMAL(12, 2) NOT NULL,
        CONSTRAINT \`chk_purchase_item_qty\` CHECK (\`quantity\` > 0),
        CONSTRAINT \`chk_purchase_item_price\` CHECK (\`unit_purchase_price\` >= 0),
        CONSTRAINT \`chk_purchase_item_subtotal\` CHECK (\`subtotal\` >= 0),
        INDEX \`idx_purchase_item_purchase\` (\`purchase_id\`),
        INDEX \`idx_purchase_item_med\` (\`med_id\`),
        INDEX \`idx_purchase_item_batch\` (\`batch_id\`),
        CONSTRAINT \`fk_purchase_item_purchase\` FOREIGN KEY (\`purchase_id\`) REFERENCES \`Purchase\` (\`purchase_id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_purchase_item_med\` FOREIGN KEY (\`med_id\`) REFERENCES \`Meds\` (\`med_id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_purchase_item_batch\` FOREIGN KEY (\`batch_id\`) REFERENCES \`Med_Batch\` (\`batch_id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Bill',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Bill\` (
        \`bill_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`pharmacy_id\` BIGINT NOT NULL,
        \`worker_id\` BIGINT NOT NULL,
        \`customer_id\` BIGINT NULL,
        \`bill_number\` VARCHAR(100) NOT NULL,
        \`bill_date\` DATETIME NOT NULL,
        \`subtotal\` DECIMAL(12, 2) NOT NULL,
        \`discount\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`total_amount\` DECIMAL(12, 2) NOT NULL,
        \`payment_method\` VARCHAR(30) NULL,
        \`payment_status\` VARCHAR(20) NOT NULL,
        \`bill_status\` VARCHAR(20) NOT NULL,
        CONSTRAINT \`uq_pharmacy_bill_number\` UNIQUE (\`pharmacy_id\`, \`bill_number\`),
        CONSTRAINT \`chk_bill_subtotal\` CHECK (\`subtotal\` >= 0),
        CONSTRAINT \`chk_bill_discount\` CHECK (\`discount\` >= 0),
        CONSTRAINT \`chk_bill_total\` CHECK (\`total_amount\` >= 0),
        INDEX \`idx_bill_pharmacy\` (\`pharmacy_id\`),
        INDEX \`idx_bill_customer\` (\`customer_id\`),
        INDEX \`idx_bill_worker\` (\`worker_id\`),
        INDEX \`idx_bill_date\` (\`bill_date\`),
        CONSTRAINT \`fk_bill_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_bill_worker\` FOREIGN KEY (\`worker_id\`) REFERENCES \`Pharmacy_Worker\` (\`worker_id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_bill_customer\` FOREIGN KEY (\`customer_id\`) REFERENCES \`Customer\` (\`customer_id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Sale_Item',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Sale_Item\` (
        \`sale_item_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`bill_id\` BIGINT NOT NULL,
        \`batch_id\` BIGINT NOT NULL,
        \`quantity\` INT NOT NULL,
        \`unit_selling_price\` DECIMAL(12, 2) NOT NULL,
        \`subtotal\` DECIMAL(12, 2) NOT NULL,
        CONSTRAINT \`chk_sale_item_qty\` CHECK (\`quantity\` > 0),
        CONSTRAINT \`chk_sale_item_price\` CHECK (\`unit_selling_price\` >= 0),
        CONSTRAINT \`chk_sale_item_subtotal\` CHECK (\`subtotal\` >= 0),
        INDEX \`idx_sale_item_bill\` (\`bill_id\`),
        INDEX \`idx_sale_item_batch\` (\`batch_id\`),
        CONSTRAINT \`fk_sale_item_bill\` FOREIGN KEY (\`bill_id\`) REFERENCES \`Bill\` (\`bill_id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_sale_item_batch\` FOREIGN KEY (\`batch_id\`) REFERENCES \`Med_Batch\` (\`batch_id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Scan_Item',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Scan_Item\` (
        \`scan_item_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`pharmacy_id\` BIGINT NOT NULL,
        \`worker_id\` BIGINT NOT NULL,
        \`med_id\` BIGINT NULL,
        \`image_reference\` TEXT NULL,
        \`detected_name\` VARCHAR(200) NULL,
        \`detected_batch_number\` VARCHAR(100) NULL,
        \`detected_expiry_date\` DATE NULL,
        \`detected_manufacturing_date\` DATE NULL,
        \`detected_barcode\` VARCHAR(100) NULL,
        \`confidence_score\` DECIMAL(5, 4) NULL,
        \`verification_status\` VARCHAR(20) NOT NULL DEFAULT 'Pending',
        \`scanned_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_scan_pharmacy\` (\`pharmacy_id\`),
        INDEX \`idx_scan_worker\` (\`worker_id\`),
        INDEX \`idx_scan_med\` (\`med_id\`),
        INDEX \`idx_scan_status\` (\`verification_status\`),
        CONSTRAINT \`fk_scan_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_scan_worker\` FOREIGN KEY (\`worker_id\`) REFERENCES \`Pharmacy_Worker\` (\`worker_id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_scan_med\` FOREIGN KEY (\`med_id\`) REFERENCES \`Meds\` (\`med_id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Audit_Log',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Audit_Log\` (
        \`log_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`user_id\` BIGINT NULL,
        \`action_type\` VARCHAR(50) NOT NULL,
        \`entity_name\` VARCHAR(100) NOT NULL,
        \`entity_id\` BIGINT NULL,
        \`old_value\` JSON NULL,
        \`new_value\` JSON NULL,
        \`description\` TEXT NULL,
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_audit_user\` (\`user_id\`),
        INDEX \`idx_audit_entity\` (\`entity_name\`, \`entity_id\`),
        INDEX \`idx_audit_created\` (\`created_at\`),
        CONSTRAINT \`fk_audit_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`User\` (\`user_id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Notification',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Notification\` (
        \`notification_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`user_id\` BIGINT NOT NULL,
        \`pharmacy_id\` BIGINT NULL,
        \`title\` VARCHAR(150) NOT NULL,
        \`message\` TEXT NOT NULL,
        \`notification_type\` VARCHAR(50) NOT NULL,
        \`is_read\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_notification_user\` (\`user_id\`),
        INDEX \`idx_notification_pharmacy\` (\`pharmacy_id\`),
        INDEX \`idx_notification_is_read\` (\`is_read\`),
        CONSTRAINT \`fk_notification_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`User\` (\`user_id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_notification_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Shelf_Location',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Shelf_Location\` (
        \`shelf_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`pharmacy_id\` BIGINT NOT NULL,
        \`shelf_name\` VARCHAR(150) NOT NULL,
        \`row_number\` VARCHAR(50) NOT NULL,
        \`column_number\` VARCHAR(50) NOT NULL,
        \`shelf_number\` VARCHAR(50) NOT NULL,
        \`category_id\` BIGINT NULL,
        \`category_name\` VARCHAR(100) NULL,
        \`capacity\` INT NULL,
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`uq_pharmacy_shelf_pos\` UNIQUE (\`pharmacy_id\`, \`row_number\`, \`column_number\`, \`shelf_number\`),
        CONSTRAINT \`chk_shelf_capacity\` CHECK (\`capacity\` IS NULL OR \`capacity\` >= 0),
        INDEX \`idx_shelf_pharmacy\` (\`pharmacy_id\`),
        INDEX \`idx_shelf_category\` (\`category_id\`),
        CONSTRAINT \`fk_shelf_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_shelf_category\` FOREIGN KEY (\`category_id\`) REFERENCES \`Meds_Category\` (\`category_id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Shelf_Medicine',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Shelf_Medicine\` (
        \`shelf_medicine_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`pharmacy_id\` BIGINT NOT NULL,
        \`shelf_id\` BIGINT NOT NULL,
        \`med_id\` BIGINT NOT NULL,
        \`assigned_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT \`uq_pharmacy_med_shelf\` UNIQUE (\`pharmacy_id\`, \`med_id\`),
        INDEX \`idx_shelf_med_shelf\` (\`shelf_id\`),
        INDEX \`idx_shelf_med_med\` (\`med_id\`),
        CONSTRAINT \`fk_shelf_med_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_shelf_med_shelf\` FOREIGN KEY (\`shelf_id\`) REFERENCES \`Shelf_Location\` (\`shelf_id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_shelf_med_med\` FOREIGN KEY (\`med_id\`) REFERENCES \`Meds\` (\`med_id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'Staff_Attendance',
    sql: `
      CREATE TABLE IF NOT EXISTS \`Staff_Attendance\` (
        \`attendance_id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`pharmacy_id\` BIGINT NOT NULL,
        \`worker_id\` BIGINT NOT NULL,
        \`attendance_date\` DATE NOT NULL,
        \`status\` VARCHAR(20) NOT NULL,
        \`marked_by_user_id\` BIGINT NULL,
        \`notes\` TEXT NULL,
        \`marked_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`uq_worker_attendance_date\` UNIQUE (\`worker_id\`, \`attendance_date\`),
        CONSTRAINT \`chk_attendance_status\` CHECK (\`status\` IN ('Attend', 'Absent')),
        INDEX \`idx_attendance_pharmacy_date\` (\`pharmacy_id\`, \`attendance_date\`),
        INDEX \`idx_attendance_worker\` (\`worker_id\`),
        CONSTRAINT \`fk_attendance_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_attendance_worker\` FOREIGN KEY (\`worker_id\`) REFERENCES \`Pharmacy_Worker\` (\`worker_id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_attendance_marked_by\` FOREIGN KEY (\`marked_by_user_id\`) REFERENCES \`User\` (\`user_id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    table: 'items',
    sql: `
      CREATE TABLE IF NOT EXISTS \`items\` (
        \`id\` VARCHAR(36) PRIMARY KEY,
        \`title\` VARCHAR(255) NOT NULL,
        \`notes\` TEXT NULL,
        \`updated_at\` BIGINT NOT NULL,
        \`deleted_at\` BIGINT NULL,
        INDEX \`idx_items_updated_at\` (\`updated_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
];

async function columnExists(
  connOrPool: mysql.Connection | mysql.Pool,
  tableName: string,
  columnName: string
): Promise<boolean> {
  const [rows] = await connOrPool.query<mysql.RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = LOWER(?) AND LOWER(COLUMN_NAME) = LOWER(?)
     LIMIT 1;`,
    [tableName, columnName]
  );
  return rows.length > 0;
}

async function tableExists(
  connOrPool: mysql.Connection | mysql.Pool,
  tableName: string
): Promise<boolean> {
  const [rows] = await connOrPool.query<mysql.RowDataPacket[]>(
    `SELECT 1 FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = LOWER(?)
     LIMIT 1;`,
    [tableName]
  );
  return rows.length > 0;
}

async function constraintExists(
  connOrPool: mysql.Connection | mysql.Pool,
  tableName: string,
  constraintName: string
): Promise<boolean> {
  const [rows] = await connOrPool.query<mysql.RowDataPacket[]>(
    `SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = LOWER(?) AND LOWER(CONSTRAINT_NAME) = LOWER(?)
     LIMIT 1;`,
    [tableName, constraintName]
  );
  return rows.length > 0;
}

async function migrateExistingSchema(connOrPool: mysql.Connection | mysql.Pool): Promise<void> {
  // 1. Rename Dealer -> Supplier and dealer_id -> supplier_id
  const hasDealer = await tableExists(connOrPool, 'Dealer');
  const hasSupplier = await tableExists(connOrPool, 'Supplier');
  if (hasDealer && !hasSupplier) {
    if (await constraintExists(connOrPool, 'Purchase', 'fk_purchase_dealer')) {
      await connOrPool.query('ALTER TABLE `Purchase` DROP FOREIGN KEY `fk_purchase_dealer`;');
    }
    if (await constraintExists(connOrPool, 'Dealer', 'fk_dealer_user')) {
      await connOrPool.query('ALTER TABLE `Dealer` DROP FOREIGN KEY `fk_dealer_user`;');
    }
    await connOrPool.query('RENAME TABLE `Dealer` TO `Supplier`;');
    if (await columnExists(connOrPool, 'Supplier', 'dealer_id')) {
      await connOrPool.query('ALTER TABLE `Supplier` CHANGE COLUMN `dealer_id` `supplier_id` BIGINT AUTO_INCREMENT;');
    }
    if (await constraintExists(connOrPool, 'Supplier', 'uq_dealer_user')) {
      await connOrPool.query(
        'ALTER TABLE `Supplier` DROP INDEX `uq_dealer_user`, ADD CONSTRAINT `uq_supplier_user` UNIQUE (`user_id`);'
      );
    }
    await connOrPool.query(
      'ALTER TABLE `Supplier` ADD CONSTRAINT `fk_supplier_user` FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`) ON DELETE CASCADE;'
    );
  } else if (hasDealer && hasSupplier) {
    const [dealerCountRows] = await connOrPool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM `Dealer`;');
    if (Number(dealerCountRows[0]?.cnt ?? 0) === 0) {
      await connOrPool.query('DROP TABLE IF EXISTS `Dealer`;');
    }
  }

  // 2. Add user_id FK to Pharmacy
  if ((await tableExists(connOrPool, 'Pharmacy')) && !(await columnExists(connOrPool, 'Pharmacy', 'user_id'))) {
    await connOrPool.query(`
      ALTER TABLE \`Pharmacy\`
        ADD COLUMN \`user_id\` BIGINT NULL COMMENT 'Pharmacy owner (references User.user_id)' AFTER \`pharmacy_id\`,
        ADD INDEX \`idx_pharmacy_user\` (\`user_id\`),
        ADD CONSTRAINT \`fk_pharmacy_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`User\` (\`user_id\`) ON DELETE SET NULL;
    `);
  }

  // 3. Update Purchase.dealer_id -> Purchase.supplier_id
  if (
    (await tableExists(connOrPool, 'Purchase')) &&
    (await columnExists(connOrPool, 'Purchase', 'dealer_id')) &&
    !(await columnExists(connOrPool, 'Purchase', 'supplier_id'))
  ) {
    if (await constraintExists(connOrPool, 'Purchase', 'fk_purchase_dealer')) {
      await connOrPool.query('ALTER TABLE `Purchase` DROP FOREIGN KEY `fk_purchase_dealer`;');
    }
    await connOrPool.query(`
      ALTER TABLE \`Purchase\`
        CHANGE COLUMN \`dealer_id\` \`supplier_id\` BIGINT NOT NULL,
        ADD INDEX \`idx_purchase_supplier\` (\`supplier_id\`),
        ADD CONSTRAINT \`fk_purchase_supplier\` FOREIGN KEY (\`supplier_id\`) REFERENCES \`Supplier\` (\`supplier_id\`) ON DELETE RESTRICT;
    `);
  }

  // 4. Add supplier_id FK to Med_Batch (if table is empty; non-empty handled separately)
  if ((await tableExists(connOrPool, 'Med_Batch')) && !(await columnExists(connOrPool, 'Med_Batch', 'supplier_id'))) {
    const [countRows] = await connOrPool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM `Med_Batch`;');
    const count = Number(countRows[0]?.cnt ?? 0);
    if (count === 0) {
      await connOrPool.query(`
        ALTER TABLE \`Med_Batch\`
          ADD COLUMN \`supplier_id\` BIGINT NOT NULL AFTER \`med_id\`,
          ADD INDEX \`idx_batch_supplier\` (\`supplier_id\`),
          ADD CONSTRAINT \`fk_batch_supplier\` FOREIGN KEY (\`supplier_id\`) REFERENCES \`Supplier\` (\`supplier_id\`) ON DELETE RESTRICT;
      `);
    }
  }

  // 5. Migrate Supplier to standalone pharmacy-scoped table (no user_id, no password)
  if (await tableExists(connOrPool, 'Supplier')) {
    if (!(await columnExists(connOrPool, 'Supplier', 'pharmacy_id'))) {
      await connOrPool.query(
        'ALTER TABLE `Supplier` ADD COLUMN `pharmacy_id` BIGINT NOT NULL DEFAULT 1 AFTER `supplier_id`;'
      );
      await connOrPool.query(
        'ALTER TABLE `Supplier` ALTER COLUMN `pharmacy_id` DROP DEFAULT;'
      );
    }
    if (!(await columnExists(connOrPool, 'Supplier', 'supplier_name'))) {
      await connOrPool.query(
        "ALTER TABLE `Supplier` ADD COLUMN `supplier_name` VARCHAR(150) NOT NULL DEFAULT '' AFTER `pharmacy_id`;"
      );
    }
    if (!(await columnExists(connOrPool, 'Supplier', 'phone'))) {
      await connOrPool.query('ALTER TABLE `Supplier` ADD COLUMN `phone` VARCHAR(20) NULL AFTER `company_name`;');
    }
    if (!(await columnExists(connOrPool, 'Supplier', 'email'))) {
      await connOrPool.query('ALTER TABLE `Supplier` ADD COLUMN `email` VARCHAR(150) NULL AFTER `phone`;');
    }
    if (!(await columnExists(connOrPool, 'Supplier', 'created_at'))) {
      await connOrPool.query(
        'ALTER TABLE `Supplier` ADD COLUMN `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;'
      );
    }
    if (!(await columnExists(connOrPool, 'Supplier', 'updated_at'))) {
      await connOrPool.query(
        'ALTER TABLE `Supplier` ADD COLUMN `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;'
      );
    }
    if (!(await columnExists(connOrPool, 'Supplier', 'percentage'))) {
      await connOrPool.query(`
        ALTER TABLE \`Supplier\`
          ADD COLUMN \`percentage\` DECIMAL(5, 2) NOT NULL DEFAULT 0.00 AFTER \`trade_license\`,
          ADD CONSTRAINT \`chk_supplier_percentage\` CHECK (\`percentage\` >= 0 AND \`percentage\` <= 100);
      `);
    }
    if (!(await columnExists(connOrPool, 'Supplier', 'is_verified'))) {
      await connOrPool.query(`
        ALTER TABLE \`Supplier\`
          ADD COLUMN \`is_verified\` BOOLEAN NOT NULL DEFAULT FALSE AFTER \`percentage\`;
      `);
    }

    if (await columnExists(connOrPool, 'Supplier', 'user_id')) {
      await connOrPool.query(`
        UPDATE \`Supplier\` s
        JOIN \`User\` u ON s.user_id = u.user_id
        SET s.supplier_name = CASE WHEN s.supplier_name = '' THEN u.full_name ELSE s.supplier_name END,
            s.phone = COALESCE(s.phone, u.phone),
            s.email = COALESCE(s.email, u.email);
      `);
      if (await constraintExists(connOrPool, 'Supplier', 'fk_supplier_user')) {
        await connOrPool.query('ALTER TABLE `Supplier` DROP FOREIGN KEY `fk_supplier_user`;');
      }
      if (await constraintExists(connOrPool, 'Supplier', 'uq_supplier_user')) {
        await connOrPool.query('ALTER TABLE `Supplier` DROP INDEX `uq_supplier_user`;');
      }
      await connOrPool.query('ALTER TABLE `Supplier` DROP COLUMN `user_id`;');
    }

    if (await constraintExists(connOrPool, 'Supplier', 'trade_license')) {
      await connOrPool.query('ALTER TABLE `Supplier` DROP INDEX `trade_license`;');
    }
    if (!(await constraintExists(connOrPool, 'Supplier', 'uq_supplier_pharmacy_license'))) {
      await connOrPool.query(
        'ALTER TABLE `Supplier` ADD CONSTRAINT `uq_supplier_pharmacy_license` UNIQUE (`pharmacy_id`, `trade_license`);'
      );
    }
    if (!(await constraintExists(connOrPool, 'Supplier', 'fk_supplier_pharmacy'))) {
      await connOrPool.query(`
        ALTER TABLE \`Supplier\`
          ADD INDEX \`idx_supplier_pharmacy\` (\`pharmacy_id\`),
          ADD CONSTRAINT \`fk_supplier_pharmacy\` FOREIGN KEY (\`pharmacy_id\`) REFERENCES \`Pharmacy\` (\`pharmacy_id\`) ON DELETE CASCADE;
      `);
    }
  }
}

export async function initializeSchema(connOrPool: mysql.Connection | mysql.Pool): Promise<string[]> {
  await connOrPool.query('SET FOREIGN_KEY_CHECKS = 0;');

  await migrateExistingSchema(connOrPool);

  const createdTables: string[] = [];
  for (const { table, sql } of SCHEMA_STATEMENTS) {
    try {
      await connOrPool.query(sql);
      createdTables.push(table);
    } catch (error) {
      console.error(`[Database Schema Error] Failed to create table ${table}:`, error);
      throw error;
    }
  }

  await connOrPool.query('SET FOREIGN_KEY_CHECKS = 1;');
  return createdTables;
}
