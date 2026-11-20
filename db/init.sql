-- Database initialization script for Sync Pharma
CREATE DATABASE IF NOT EXISTS offline_sync_db;
USE offline_sync_db;

CREATE TABLE IF NOT EXISTS items (
  id VARCHAR(36) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  notes TEXT NULL,
  updated_at BIGINT NOT NULL,
  deleted_at BIGINT NULL,
  INDEX idx_items_updated_at (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
