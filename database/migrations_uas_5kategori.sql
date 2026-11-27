-- ============================================================================
-- MIGRASI STANDALONE UAS — BEDENGAN XPLORE (`db_bedengan`)
-- Gelombang 1 Tahap 1A: RBAC Role + 5 Kategori Tabel + Explicit Indexing
-- Idempotent & Aman dijalankan berulang di phpMyAdmin / HeidiSQL (MySQL 8+)
-- ============================================================================

USE `db_bedengan`;

-- ----------------------------------------------------------------------------
-- 1. TAMBAH & NORMALISASI KOLOM RBAC `role` PADA TABEL `admins` (Idempotent)
-- ----------------------------------------------------------------------------
SET @col_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'admins'
    AND COLUMN_NAME = 'role'
);
SET @sql_add_role := IF(
  @col_exists = 0,
  "ALTER TABLE `admins` ADD COLUMN `role` ENUM('admin') NOT NULL DEFAULT 'admin' AFTER `password_hash`",
  'SELECT "Kolom admins.role sudah ada" AS info'
);
PREPARE stmt FROM @sql_add_role;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Normalisasi role lama (misal superadmin/operator) ke 'admin' sebelum MODIFY COLUMN
UPDATE `admins` SET `role` = 'admin' WHERE `role` != 'admin' OR `role` IS NULL;
ALTER TABLE `admins` MODIFY COLUMN `role` ENUM('admin') NOT NULL DEFAULT 'admin';

-- ----------------------------------------------------------------------------
-- 2. KATEGORI 4 — TABEL HASIL ANALISIS AI (`ai_chat_logs`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ai_chat_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `session_id` VARCHAR(100) NULL,
  `sanitized_prompt` TEXT NOT NULL,
  `ai_response` TEXT NOT NULL,
  `detected_topic` VARCHAR(50) NOT NULL DEFAULT 'umum',
  `model_used` VARCHAR(80) NULL,
  `response_time_ms` INT NOT NULL DEFAULT 0,
  `is_flagged_injection` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_ai_logs_topic_created` (`detected_topic`, `created_at`),
  INDEX `idx_ai_logs_session` (`session_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. KATEGORI 5 — TABEL LOG AUDIT & OBSERVABILITY (`audit_logs`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `admin_id` INT NULL,
  `actor_type` ENUM('admin', 'public', 'system') NOT NULL DEFAULT 'public',
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(50) NULL,
  `entity_id` VARCHAR(50) NULL,
  `http_method` VARCHAR(10) NOT NULL,
  `endpoint` VARCHAR(255) NOT NULL,
  `status_code` INT NOT NULL,
  `ip_address` VARCHAR(64) NULL,
  `latency_ms` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_audit_logs_admin` FOREIGN KEY (`admin_id`) REFERENCES `admins`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX `idx_audit_logs_action_created` (`action`, `created_at`),
  INDEX `idx_audit_logs_admin` (`admin_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. EXPLICIT INDEXING PADA TABEL EKSISTING (Idempotent)
-- ----------------------------------------------------------------------------

-- 4a. catalogs: idx_catalogs_cat_status (category, status)
SET @idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'catalogs' AND INDEX_NAME = 'idx_catalogs_cat_status');
SET @sql := IF(@idx = 0, 'CREATE INDEX `idx_catalogs_cat_status` ON `catalogs` (`category`, `status`)', 'SELECT "Index idx_catalogs_cat_status sudah ada" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4b. catalogs: idx_catalogs_created_at (created_at)
SET @idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'catalogs' AND INDEX_NAME = 'idx_catalogs_created_at');
SET @sql := IF(@idx = 0, 'CREATE INDEX `idx_catalogs_created_at` ON `catalogs` (`created_at`)', 'SELECT "Index idx_catalogs_created_at sudah ada" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4c. grounds: idx_grounds_active (is_active)
SET @idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'grounds' AND INDEX_NAME = 'idx_grounds_active');
SET @sql := IF(@idx = 0, 'CREATE INDEX `idx_grounds_active` ON `grounds` (`is_active`)', 'SELECT "Index idx_grounds_active sudah ada" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4d. rules: idx_rules_type_order (type, display_order)
SET @idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rules' AND INDEX_NAME = 'idx_rules_type_order');
SET @sql := IF(@idx = 0, 'CREATE INDEX `idx_rules_type_order` ON `rules` (`type`, `display_order`)', 'SELECT "Index idx_rules_type_order sudah ada" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4e. reviews: idx_reviews_pub_created (is_published, created_at)
SET @idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'reviews' AND INDEX_NAME = 'idx_reviews_pub_created');
SET @sql := IF(@idx = 0, 'CREATE INDEX `idx_reviews_pub_created` ON `reviews` (`is_published`, `created_at`)', 'SELECT "Index idx_reviews_pub_created sudah ada" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
