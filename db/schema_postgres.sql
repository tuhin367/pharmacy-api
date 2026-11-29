-- =====================================================================
-- Pharmacy Management System - PostgreSQL Schema
-- Database Table Attributes derived from pharmacy_database_table_attributes.pdf
-- 16 Tables with full PostgreSQL native data types and constraints
-- =====================================================================

-- 1. User
CREATE TABLE IF NOT EXISTS "User" (
    user_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    account_status VARCHAR(20) NOT NULL DEFAULT 'Active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Pharmacy
CREATE TABLE IF NOT EXISTS "Pharmacy" (
    pharmacy_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NULL REFERENCES "User"(user_id) ON DELETE SET NULL,
    pharmacy_name VARCHAR(150) NOT NULL,
    license_number VARCHAR(100) UNIQUE NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(150) NULL,
    address TEXT NOT NULL,
    latitude DECIMAL(10,7) NULL,
    longitude DECIMAL(10,7) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Meds_Category
CREATE TABLE IF NOT EXISTS "Meds_Category" (
    category_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT NULL
);

-- 4. Meds
CREATE TABLE IF NOT EXISTS "Meds" (
    med_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id BIGINT NOT NULL REFERENCES "Meds_Category"(category_id) ON DELETE RESTRICT,
    brand_name VARCHAR(150) NOT NULL,
    generic_name VARCHAR(150) NOT NULL,
    strength VARCHAR(50) NOT NULL,
    dosage_form VARCHAR(50) NOT NULL,
    manufacturer VARCHAR(150) NULL,
    barcode VARCHAR(100) UNIQUE NULL,
    units_per_pack INTEGER NULL,
    unit_type VARCHAR(30) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. Pharmacy_Worker
CREATE TABLE IF NOT EXISTS "Pharmacy_Worker" (
    worker_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT UNIQUE NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
    pharmacy_id BIGINT NOT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE CASCADE,
    designation VARCHAR(50) NOT NULL,
    joining_date DATE NOT NULL,
    employment_status VARCHAR(20) NOT NULL DEFAULT 'Active'
);

-- 6. Customer
CREATE TABLE IF NOT EXISTS "Customer" (
    customer_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT UNIQUE NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
    date_of_birth DATE NULL,
    default_address TEXT NULL
);

-- 7. Supplier (Standalone table scoped to a Pharmacy)
CREATE TABLE IF NOT EXISTS "Supplier" (
    supplier_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pharmacy_id BIGINT NOT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE CASCADE,
    supplier_name VARCHAR(150) NOT NULL,
    company_name VARCHAR(150) NOT NULL,
    phone VARCHAR(20) NULL,
    email VARCHAR(150) NULL,
    business_address TEXT NOT NULL,
    trade_license VARCHAR(100) NULL,
    percentage NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (percentage >= 0 AND percentage <= 100),
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_supplier_pharmacy_license UNIQUE (pharmacy_id, trade_license)
);

-- 8. Med_Batch
CREATE TABLE IF NOT EXISTS "Med_Batch" (
    batch_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pharmacy_id BIGINT NOT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE RESTRICT,
    med_id BIGINT NOT NULL REFERENCES "Meds"(med_id) ON DELETE RESTRICT,
    supplier_id BIGINT NOT NULL REFERENCES "Supplier"(supplier_id) ON DELETE RESTRICT,
    batch_number VARCHAR(100) NOT NULL,
    manufacturing_date DATE NULL,
    expiry_date DATE NOT NULL,
    purchase_price NUMERIC(12,2) NOT NULL CHECK (purchase_price >= 0),
    selling_price NUMERIC(12,2) NOT NULL CHECK (selling_price >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_med_batch UNIQUE (pharmacy_id, med_id, batch_number)
);

-- 9. Stock
CREATE TABLE IF NOT EXISTS "Stock" (
    stock_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id BIGINT UNIQUE NOT NULL REFERENCES "Med_Batch"(batch_id) ON DELETE CASCADE,
    quantity_available INTEGER NOT NULL CHECK (quantity_available >= 0),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 10. Purchase
CREATE TABLE IF NOT EXISTS "Purchase" (
    purchase_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pharmacy_id BIGINT NOT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE RESTRICT,
    supplier_id BIGINT NOT NULL REFERENCES "Supplier"(supplier_id) ON DELETE RESTRICT,
    worker_id BIGINT NOT NULL REFERENCES "Pharmacy_Worker"(worker_id) ON DELETE RESTRICT,
    invoice_number VARCHAR(100) NULL,
    purchase_date TIMESTAMPTZ NOT NULL,
    total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
    payment_status VARCHAR(20) NOT NULL,
    notes TEXT NULL
);

-- 11. Purchase_Item
CREATE TABLE IF NOT EXISTS "Purchase_Item" (
    purchase_item_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    purchase_id BIGINT NOT NULL REFERENCES "Purchase"(purchase_id) ON DELETE CASCADE,
    med_id BIGINT NOT NULL REFERENCES "Meds"(med_id) ON DELETE RESTRICT,
    batch_id BIGINT NULL REFERENCES "Med_Batch"(batch_id) ON DELETE SET NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_purchase_price NUMERIC(12,2) NOT NULL CHECK (unit_purchase_price >= 0),
    subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0)
);

-- 12. Bill
CREATE TABLE IF NOT EXISTS "Bill" (
    bill_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pharmacy_id BIGINT NOT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE RESTRICT,
    worker_id BIGINT NOT NULL REFERENCES "Pharmacy_Worker"(worker_id) ON DELETE RESTRICT,
    customer_id BIGINT NULL REFERENCES "Customer"(customer_id) ON DELETE SET NULL,
    bill_number VARCHAR(100) NOT NULL,
    bill_date TIMESTAMPTZ NOT NULL,
    subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
    discount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
    total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
    payment_method VARCHAR(30) NULL,
    payment_status VARCHAR(20) NOT NULL,
    bill_status VARCHAR(20) NOT NULL,
    CONSTRAINT uq_pharmacy_bill_number UNIQUE (pharmacy_id, bill_number)
);

-- 13. Sale_Item
CREATE TABLE IF NOT EXISTS "Sale_Item" (
    sale_item_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bill_id BIGINT NOT NULL REFERENCES "Bill"(bill_id) ON DELETE CASCADE,
    batch_id BIGINT NOT NULL REFERENCES "Med_Batch"(batch_id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_selling_price NUMERIC(12,2) NOT NULL CHECK (unit_selling_price >= 0),
    subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0)
);

-- 14. Scan_Item
CREATE TABLE IF NOT EXISTS "Scan_Item" (
    scan_item_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pharmacy_id BIGINT NOT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE RESTRICT,
    worker_id BIGINT NOT NULL REFERENCES "Pharmacy_Worker"(worker_id) ON DELETE RESTRICT,
    med_id BIGINT NULL REFERENCES "Meds"(med_id) ON DELETE SET NULL,
    image_reference TEXT NULL,
    detected_name VARCHAR(200) NULL,
    detected_batch_number VARCHAR(100) NULL,
    detected_expiry_date DATE NULL,
    detected_manufacturing_date DATE NULL,
    detected_barcode VARCHAR(100) NULL,
    confidence_score NUMERIC(5,4) NULL,
    verification_status VARCHAR(20) NOT NULL DEFAULT 'Pending',
    scanned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 15. Audit_Log
CREATE TABLE IF NOT EXISTS "Audit_Log" (
    log_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NULL REFERENCES "User"(user_id) ON DELETE SET NULL,
    action_type VARCHAR(50) NOT NULL,
    entity_name VARCHAR(100) NOT NULL,
    entity_id BIGINT NULL,
    old_value JSONB NULL,
    new_value JSONB NULL,
    description TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 16. Notification
CREATE TABLE IF NOT EXISTS "Notification" (
    notification_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
    pharmacy_id BIGINT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(50) NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 17. Shelf_Location
CREATE TABLE IF NOT EXISTS "Shelf_Location" (
    shelf_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pharmacy_id BIGINT NOT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE CASCADE,
    shelf_name VARCHAR(150) NOT NULL,
    row_number VARCHAR(50) NOT NULL,
    column_number VARCHAR(50) NOT NULL,
    shelf_number VARCHAR(50) NOT NULL,
    category_id BIGINT NULL REFERENCES "Meds_Category"(category_id) ON DELETE SET NULL,
    category_name VARCHAR(100) NULL,
    capacity INTEGER NULL CHECK (capacity IS NULL OR capacity >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pharmacy_shelf_pos UNIQUE (pharmacy_id, row_number, column_number, shelf_number)
);

-- 18. Shelf_Medicine
CREATE TABLE IF NOT EXISTS "Shelf_Medicine" (
    shelf_medicine_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pharmacy_id BIGINT NOT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE CASCADE,
    shelf_id BIGINT NOT NULL REFERENCES "Shelf_Location"(shelf_id) ON DELETE CASCADE,
    med_id BIGINT NOT NULL REFERENCES "Meds"(med_id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pharmacy_med_shelf UNIQUE (pharmacy_id, med_id)
);

-- 19. Staff_Attendance
CREATE TABLE IF NOT EXISTS "Staff_Attendance" (
    attendance_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pharmacy_id BIGINT NOT NULL REFERENCES "Pharmacy"(pharmacy_id) ON DELETE CASCADE,
    worker_id BIGINT NOT NULL REFERENCES "Pharmacy_Worker"(worker_id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Attend', 'Absent')),
    marked_by_user_id BIGINT NULL REFERENCES "User"(user_id) ON DELETE SET NULL,
    notes TEXT NULL,
    marked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_worker_attendance_date UNIQUE (worker_id, attendance_date)
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_meds_category ON "Meds"(category_id);
CREATE INDEX IF NOT EXISTS idx_batch_expiry ON "Med_Batch"(expiry_date);
CREATE INDEX IF NOT EXISTS idx_batch_pharmacy_med ON "Med_Batch"(pharmacy_id, med_id);
CREATE INDEX IF NOT EXISTS idx_purchase_pharmacy ON "Purchase"(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_purchase_date ON "Purchase"(purchase_date);
CREATE INDEX IF NOT EXISTS idx_bill_pharmacy_date ON "Bill"(pharmacy_id, bill_date);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON "Audit_Log"(entity_name, entity_id);
CREATE INDEX IF NOT EXISTS idx_notification_user ON "Notification"(user_id, is_read);
