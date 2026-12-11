-- VoltFlow database schema for MySQL 8 (also runs on MariaDB 10.6+, e.g. XAMPP).
-- OWNER: PM. Any change needs a PM-reviewed pull request, a bump of SCHEMA_VERSION in
-- server/db/init.js, and an update of docs/DATABASE.md. After pulling a schema change run:
--     npm run db:reset
--
-- You can also run this file by hand in MySQL Workbench or phpMyAdmin:
--     CREATE DATABASE voltflow CHARACTER SET utf8mb4;  USE voltflow;  then run this file.
-- The server does the same automatically the first time it starts (npm run db:init).
--
-- Conventions
--   * Audit timestamps (created_at, updated_at, cancelled_at) are DATETIME in UTC.
--     The API returns them as ISO strings with a trailing Z, e.g. 2026-12-11T20:15:00Z.
--   * Schedule times (start_time, end_time) are station-local wall-clock times stored as
--     'YYYY-MM-DDTHH:mm' strings (see shared/time.js). They are not instants in a time zone, so
--     they are kept exactly as the station shows them; the fixed format sorts and compares
--     correctly as text. Charging started_at / ended_at use the same format with seconds and
--     milliseconds ('YYYY-MM-DDTHH:mm:ss.SSS'), because one real second is one simulated minute.
--   * Every table uses InnoDB, so foreign keys and transactions are enforced.
--   * Text comparisons are case-insensitive (the default utf8mb4 collation), so e-mail
--     addresses and station names are unique regardless of letter case.

CREATE TABLE users (
  id                INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(80)  NOT NULL,
  email             VARCHAR(254) NOT NULL UNIQUE,
  password_hash     VARCHAR(100) NOT NULL,
  role              VARCHAR(10)  NOT NULL DEFAULT 'customer',
  phone             VARCHAR(30),
  vehicle_model     VARCHAR(80),
  vehicle_connector VARCHAR(10),
  battery_kwh       DOUBLE       NOT NULL DEFAULT 60,
  created_at        DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  CONSTRAINT chk_users_name CHECK (CHAR_LENGTH(TRIM(name)) >= 2),
  CONSTRAINT chk_users_role CHECK (role IN ('customer', 'admin')),
  CONSTRAINT chk_users_connector CHECK (vehicle_connector IS NULL OR vehicle_connector IN ('CCS2', 'CHAdeMO', 'Type2')),
  CONSTRAINT chk_users_battery CHECK (battery_kwh > 0)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE stations (
  id           INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(100) NOT NULL UNIQUE,
  address      VARCHAR(200) NOT NULL,
  city         VARCHAR(80)  NOT NULL,
  latitude     DOUBLE,
  longitude    DOUBLE,
  description  TEXT,
  amenities    VARCHAR(500) NOT NULL DEFAULT '',     -- comma separated, e.g. 'Cafe,Restroom,Wi-Fi'
  opening_time CHAR(5)      NOT NULL DEFAULT '06:00', -- 'HH:mm'
  closing_time CHAR(5)      NOT NULL DEFAULT '22:00', -- 'HH:mm'
  status       VARCHAR(10)  NOT NULL DEFAULT 'active',
  created_at   DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  CONSTRAINT chk_stations_name CHECK (CHAR_LENGTH(TRIM(name)) >= 2),
  CONSTRAINT chk_stations_latitude CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT chk_stations_longitude CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  CONSTRAINT chk_stations_status CHECK (status IN ('active', 'inactive'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE chargers (
  id             INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  station_id     INT          NOT NULL,
  label          VARCHAR(20)  NOT NULL,              -- e.g. 'A1'
  connector_type VARCHAR(10)  NOT NULL,
  power_kw       DOUBLE       NOT NULL,
  status         VARCHAR(12)  NOT NULL DEFAULT 'operational',
  price_per_kwh  DOUBLE       NOT NULL,
  created_at     DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_chargers_station_label (station_id, label),
  CONSTRAINT fk_chargers_station FOREIGN KEY (station_id) REFERENCES stations (id) ON DELETE CASCADE,
  CONSTRAINT chk_chargers_connector CHECK (connector_type IN ('CCS2', 'CHAdeMO', 'Type2')),
  CONSTRAINT chk_chargers_power CHECK (power_kw > 0),
  CONSTRAINT chk_chargers_status CHECK (status IN ('operational', 'maintenance', 'offline')),
  CONSTRAINT chk_chargers_price CHECK (price_per_kwh >= 0)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- RESTRICT on charger_id: a charger that has reservation history cannot be deleted by accident.
-- Deleting a user removes that user's reservations (and, through them, sessions).
CREATE TABLE reservations (
  id           INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id      INT          NOT NULL,
  charger_id   INT          NOT NULL,
  start_time   CHAR(16)     NOT NULL,                -- 'YYYY-MM-DDTHH:mm', station-local
  end_time     CHAR(16)     NOT NULL,
  status       VARCHAR(10)  NOT NULL DEFAULT 'confirmed',
  created_at   DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  cancelled_at DATETIME,
  KEY idx_reservations_charger_time (charger_id, start_time, end_time),
  KEY idx_reservations_user (user_id),
  CONSTRAINT fk_reservations_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reservations_charger FOREIGN KEY (charger_id) REFERENCES chargers (id) ON DELETE RESTRICT,
  CONSTRAINT chk_reservations_status CHECK (status IN ('confirmed', 'cancelled', 'completed')),
  CONSTRAINT chk_reservations_times CHECK (end_time > start_time)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE charging_sessions (
  id             INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT          NOT NULL UNIQUE,
  status         VARCHAR(10)  NOT NULL DEFAULT 'scheduled',
  start_soc      INT          NOT NULL DEFAULT 20,   -- battery % at start
  target_soc     INT          NOT NULL DEFAULT 80,   -- battery % goal
  started_at     VARCHAR(23),                        -- 'YYYY-MM-DDTHH:mm:ss.SSS', station-local
  ended_at       VARCHAR(23),
  energy_kwh     DOUBLE       NOT NULL DEFAULT 0,
  price_per_kwh  DOUBLE       NOT NULL DEFAULT 0,    -- price snapshot at start
  cost           DOUBLE       NOT NULL DEFAULT 0,
  progress_pct   INT          NOT NULL DEFAULT 0,
  is_simulated   TINYINT      NOT NULL DEFAULT 1,    -- always 1: no real hardware
  created_at     DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  updated_at     DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  CONSTRAINT fk_sessions_reservation FOREIGN KEY (reservation_id) REFERENCES reservations (id) ON DELETE CASCADE,
  CONSTRAINT chk_sessions_status CHECK (status IN ('scheduled', 'charging', 'completed', 'cancelled')),
  CONSTRAINT chk_sessions_start_soc CHECK (start_soc BETWEEN 0 AND 100),
  CONSTRAINT chk_sessions_target_soc CHECK (target_soc BETWEEN 1 AND 100),
  CONSTRAINT chk_sessions_energy CHECK (energy_kwh >= 0),
  CONSTRAINT chk_sessions_price CHECK (price_per_kwh >= 0),
  CONSTRAINT chk_sessions_cost CHECK (cost >= 0),
  CONSTRAINT chk_sessions_progress CHECK (progress_pct BETWEEN 0 AND 100),
  CONSTRAINT chk_sessions_simulated CHECK (is_simulated IN (0, 1))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE notifications (
  id             INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id        INT          NOT NULL,
  type           VARCHAR(30)  NOT NULL,
  title          VARCHAR(150) NOT NULL,
  message        TEXT         NOT NULL,
  is_read        TINYINT      NOT NULL DEFAULT 0,
  reservation_id INT,
  created_at     DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  KEY idx_notifications_user (user_id, is_read),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_reservation FOREIGN KEY (reservation_id) REFERENCES reservations (id) ON DELETE SET NULL,
  CONSTRAINT chk_notifications_type CHECK (type IN (
    'reservation_confirmed', 'reservation_cancelled', 'reservation_reminder',
    'session_completed', 'slot_available', 'system')),
  CONSTRAINT chk_notifications_read CHECK (is_read IN (0, 1))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Time windows an admin blocks on a charger (maintenance, private use). Seventh table: it
-- backs the "manage charger availability / time slots" admin page.
CREATE TABLE availability_blocks (
  id         INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  charger_id INT          NOT NULL,
  start_time CHAR(16)     NOT NULL,                  -- 'YYYY-MM-DDTHH:mm', station-local
  end_time   CHAR(16)     NOT NULL,
  reason     VARCHAR(200) NOT NULL DEFAULT 'Maintenance',
  created_by INT,
  created_at DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  KEY idx_blocks_charger_time (charger_id, start_time, end_time),
  CONSTRAINT fk_blocks_charger FOREIGN KEY (charger_id) REFERENCES chargers (id) ON DELETE CASCADE,
  CONSTRAINT fk_blocks_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_blocks_times CHECK (end_time > start_time)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- One row that records which schema version this database was created with.
CREATE TABLE schema_meta (
  id      TINYINT NOT NULL PRIMARY KEY DEFAULT 1,
  version INT     NOT NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
