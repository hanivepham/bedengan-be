-- ============================================================================
-- MIGRASI HYBRID RATING (GOOGLE MAPS VIA site_configs) — BEDENGAN XPLORE
-- Idempotent & Aman dijalankan di phpMyAdmin / HeidiSQL tanpa mengubah key lain
-- ============================================================================

USE `db_bedengan`;

INSERT INTO `site_configs` (`config_key`, `config_value`)
VALUES
  ('gmaps_rating', '4.6'),
  ('gmaps_total_reviews', '3420'),
  ('gmaps_place_url', 'https://www.google.com/maps/search/?api=1&query=-7.934821,112.531205')
ON DUPLICATE KEY UPDATE
  `config_value` = VALUES(`config_value`);
