# Database

VoltFlow stores everything in **MySQL** (MySQL 8 from MySQL Workbench / MySQL Server, or MariaDB from XAMPP). The setup follows the CENG 475 lectures (week 11-14, "Node.js, Express & MySQL"):

| Lecture | VoltFlow |
| --- | --- |
| `server/dbService.js` with `class DbService` and `getDbServiceInstance()` | `server/dbService.js`, same class name and method |
| `.env` file read with `dotenv` | `.env` (copy of `.env.example`), loaded in `server/config.js` |
| `mysql.createConnection(...)` and `connection.query(sql, [params], callback)` wrapped in a Promise | `mysql2` pool, every query wrapped in a Promise in `runQuery()` |
| `CREATE TABLE ... id INT NOT NULL AUTO_INCREMENT PRIMARY KEY` | `server/db/schema.sql` |
| `cors`, `express.json()`, `express.urlencoded()`, `nodemon` | `server/app.js`, `npm run dev` / `npm run server` |

Two small differences, both on purpose:

* **`mysql2` instead of `mysql`.** Same API, but the old `mysql` package cannot sign in to MySQL 8 with its default method (`caching_sha2_password`) and fails with `ER_NOT_SUPPORTED_AUTH_MODE`.
* **`DB_USER` instead of `USER` in `.env`.** macOS and Linux already have an environment variable called `USER` (your login name). `dotenv` does not overwrite it, so `USER=root` would be ignored on a Mac. All settings start with `DB_`. The port is 3001 instead of 5000, because macOS uses port 5000 for AirPlay Receiver.

## Setup

1. Install and start MySQL: see [SETUP_MACOS.md](SETUP_MACOS.md) or [SETUP_WINDOWS.md](SETUP_WINDOWS.md), step "MySQL".
2. Copy `.env.example` to `.env` and put your MySQL password in `DB_PASSWORD` (XAMPP: leave it empty).
3. `npm run db:init` creates the database `voltflow` (or the `DB_NAME` you chose), all tables and the demo data. `npm run dev` does the same automatically on the first start.

You do not have to create the database or the tables by hand. If you want to, run `server/db/schema.sql` in MySQL Workbench or phpMyAdmin after `CREATE DATABASE voltflow CHARACTER SET utf8mb4; USE voltflow;`, then insert one row `INSERT INTO schema_meta (id, version) VALUES (1, 2);` and start the server with an empty database to get the demo data through `npm run db:reset` instead.

| Command | What it does |
| --- | --- |
| `npm run db:init` | Creates the database, tables and demo data if they do not exist yet. Safe to run again. |
| `npm run db:reset` | Deletes the whole `DB_NAME` database and creates it again with fresh demo data. Stop the server first. Use it after pulling a schema change or when the demo dates are old. |
| `npm test` | Every test server creates its own database `voltflow_test_...` and deletes it at the end. Your `voltflow` database is never touched. |

To look at the data, connect MySQL Workbench (or phpMyAdmin in XAMPP) to `localhost:3306` with the same user and open the `voltflow` schema.

## How the code talks to MySQL

Every call returns a Promise, so use `await`:

```js
const rows = await db.all('SELECT * FROM stations WHERE city = ?', [city]);    // many rows
const row  = await db.get('SELECT * FROM chargers WHERE id = ?', [id]);        // one row or undefined
const id   = await db.write(async (tx) => {                                     // a change
  const { lastInsertRowid } = await tx.run('INSERT INTO stations (name, address, city) VALUES (?, ?, ?)', [name, address, city]);
  await createNotification(tx, { ... });                                        // same transaction
  return lastInsertRowid;
});
```

* `db` is the `DbService` instance (`req.db` in route handlers).
* Always use `?` placeholders. Never build SQL by concatenating user input.
* Every INSERT, UPDATE or DELETE goes through `db.write(async (tx) => ...)`. Inside it, use `tx`, not `db`.
  * It is **one MySQL transaction**: `START TRANSACTION`, then `COMMIT`, or `ROLLBACK` when the function throws. A reservation, its charging session and its notification are saved together or not at all.
  * **Writes run one after another.** "Is this slot still free?" and the INSERT that follows cannot be interleaved with another request, so a slot can never be booked twice.
* Column names come back in `snake_case`; `camelRow()` / `camelRows()` in `server/lib/rows.js` convert them for the API.

## Tables

```
users 1---* reservations *---1 chargers *---1 stations
users 1---* notifications          reservations 1---0..1 charging_sessions
chargers 1---* availability_blocks
```

All tables use the InnoDB engine (foreign keys and transactions) and the `utf8mb4` character set (Turkish letters). Text comparisons are case-insensitive, so `Ayse@...` and `ayse@...` are the same e-mail, and station names sort alphabetically with Ç, Ö, Ş next to C, O, S.

| Table | Purpose | Key columns and rules |
| --- | --- | --- |
| `users` | Accounts | `email` UNIQUE (case-insensitive), `password_hash` (bcrypt), `role` in `customer`/`admin`, vehicle fields, `battery_kwh` > 0 |
| `stations` | Charging locations | `name` UNIQUE, coordinates range checked, `opening_time`/`closing_time` `HH:mm`, `status` `active`/`inactive`, comma separated `amenities` |
| `chargers` | Points at a station | UNIQUE (`station_id`, `label`), `connector_type` in CCS2/CHAdeMO/Type2, `power_kw` > 0, `status` operational/maintenance/offline, `price_per_kwh` >= 0 |
| `reservations` | Booked slots | `end_time > start_time` (CHECK), status confirmed/cancelled/completed, index on (`charger_id`, `start_time`, `end_time`) for the overlap query |
| `charging_sessions` | One simulated session per reservation | `reservation_id` UNIQUE, `progress_pct` 0..100, `price_per_kwh` snapshot, `is_simulated` always 1 |
| `notifications` | In-app messages | type is one of six values, `is_read`, optional `reservation_id` |
| `availability_blocks` | Admin blocked windows (maintenance) | `end_time > start_time`, cascade with charger |
| `schema_meta` | One row with the schema version | the server refuses an older database and asks for `npm run db:reset` |

### Column types

| Kind of value | MySQL type | Example | Why |
| --- | --- | --- | --- |
| Ids | `INT AUTO_INCREMENT PRIMARY KEY` | `12` | as in the lecture `stu1` table |
| Short text | `VARCHAR(n)` with CHECK for allowed values | `'confirmed'` | |
| Audit times (`created_at`, `updated_at`, `cancelled_at`) | `DATETIME`, UTC, default `UTC_TIMESTAMP()` | `2026-12-11 20:15:00` | the API returns them as `2026-12-11T20:15:00Z` |
| Schedule times (`start_time`, `end_time`) | `CHAR(16)` | `'2026-12-12T09:30'` | station-local wall-clock time; not converted to any time zone, sorts correctly as text |
| Charging `started_at` / `ended_at` | `VARCHAR(23)` | `'2026-12-12T09:30:15.250'` | same, with seconds: one real second is one simulated minute |
| Opening hours | `CHAR(5)` | `'06:00'` | |
| kW, kWh, prices, coordinates | `DOUBLE` | `0.55` | |
| Yes/no | `TINYINT` 0/1 | `1` | |

## Referential integrity

* Deleting a station deletes its chargers (CASCADE) but is **blocked** while reservations exist, because `reservations.charger_id` is `ON DELETE RESTRICT`. The admin UI explains this and suggests "inactive" instead (Eda).
* Deleting a user deletes their reservations, sessions and notifications (CASCADE).
* Notification `reservation_id` and block `created_by` become NULL if the row they point to disappears (SET NULL).

## Overlap rule

Two reservations `A` and `B` on the same charger overlap when `A.start < B.end AND B.start < A.end` and both are `confirmed`. Touching ends (A ends 10:00, B starts 10:00) do **not** overlap. `shared/time.js` exports `overlaps()` with the same definition; it is unit tested.

## Seed data

8 active stations (Ankara, Istanbul, Izmir), 24 chargers, 5 users (1 admin, 4 customers), about 165 reservations (mostly completed history over the past weeks, 7 upcoming, 2 cancelled), charging sessions for the completed reservations plus one running (simulated) session, a few notifications and one blocked maintenance window. Dates are relative to the moment the database is created, so run `npm run db:reset` before a demo if the data is old.

## Schema changes

Change `server/db/schema.sql` only through a PM-reviewed pull request, bump `SCHEMA_VERSION` in `server/db/init.js`, update this file, and tell the team to run `npm run db:reset`.

## Troubleshooting

| Message when the server starts | What to do |
| --- | --- |
| `MySQL is not running at localhost:3306` | Start MySQL. XAMPP: Control Panel, **Start** next to MySQL. Windows MySQL Server: Services app, start **MySQL80**. macOS Homebrew: `brew services start mysql`. |
| `MySQL refused the user name or password` | Check `DB_USER` / `DB_PASSWORD` in `.env`. XAMPP's root has no password, so `DB_PASSWORD=` stays empty. |
| `has schema version 1, but the code expects 2` | You have an old database. Stop the server and run `npm run db:reset`. |
| `This MySQL account uses a sign-in method the driver cannot use` | Very old MySQL setups only. In Workbench run `ALTER USER 'root'@'localhost' IDENTIFIED WITH caching_sha2_password BY 'your password';` |
| `MySQL at ... needs its public key for the first sign-in` | Only on hosting with MySQL on another machine: set `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` (see [DEPLOY_RAILWAY.md](DEPLOY_RAILWAY.md)) |
| Port 3306 already in use when starting XAMPP MySQL | Another MySQL (for example MySQL Server from Workbench) is already running. Use that one, or stop it before starting XAMPP's. |
