-- ============================================================================
-- MIGRASI HYBRID RATING (GOOGLE MAPS VIA site_configs) & KOORDINAT BEDENGAN
-- Idempotent & Aman dijalankan di phpMyAdmin / HeidiSQL (MySQL 8+ syntax)
-- ============================================================================

USE `db_bedengan`;

INSERT INTO `site_configs` (`config_key`, `config_value`)
VALUES
  ('gmaps_rating', '4.6'),
  ('gmaps_total_reviews', '6800'),
  ('gmaps_place_url', 'https://www.google.com/maps/place/Bumi+Perkemahan+Bedengan,+Selorejo/@-7.9396234,112.5285089,17z/data=!3m1!4b1!4m9!3m8!1s0x2e7883de82b88e3b:0xef56b8f39f00d6e0!5m2!4m1!1i2!8m2!3d-7.9396234!4d112.5310838!16s%2Fg%2F11b6xgzj_2'),
  ('location_lat', '-7.9396234'),
  ('location_lng', '112.5310838')
AS new_vals
ON DUPLICATE KEY UPDATE
  `config_value` = new_vals.`config_value`;
