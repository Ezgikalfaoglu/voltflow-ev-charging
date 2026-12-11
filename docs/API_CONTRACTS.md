# API contracts

Base URL: `/api`. JSON in, JSON out. Authenticated calls send `Authorization: Bearer <token>`.
Status column: **works** = implemented on `main`. Since 11 December 2026 every endpoint below works; none answers `501 NOT_IMPLEMENTED` any more (checked against a running server). The contract is stable: the front end already calls these shapes, so do not rename fields without a PM approved change.

## Conventions

* Times: `YYYY-MM-DDTHH:mm` station-local (reservations, slots, sessions), or UTC ISO with `Z` (`createdAt`).
* Field names are camelCase in JSON, snake_case in SQL (`server/lib/rows.js` converts).
* IDs are integers. Money is a number in EUR with 2 decimals.

### Error format (all failures)

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Please fix the highlighted fields.", "details": { "email": "Enter a valid e-mail address." } } }
```

| HTTP | `code` | Meaning |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Invalid input; `details` maps field name to message |
| 401 | `UNAUTHENTICATED`, `TOKEN_INVALID`, `INVALID_CREDENTIALS` | Missing, expired or wrong token / credentials |
| 403 | `FORBIDDEN` | Signed in but not allowed (wrong role or someone else's data) |
| 404 | `NOT_FOUND` | Unknown id or route |
| 409 | `CONFLICT`, `SLOT_UNAVAILABLE`, `EMAIL_TAKEN`, `HAS_RESERVATIONS` | State conflict |
| 429 | `LOGIN_RATE_LIMITED` | Too many failed sign-in attempts; wait for the lock window (see Auth) |

Access: **Public** needs no token, **User** any signed-in account, **Customer**, **Admin** role specific. Admin routes are protected for the whole `/api/admin` prefix.

## Auth (owner Melike)

| Method and path | Access | Status | Request | Response |
| --- | --- | --- | --- | --- |
| `POST /auth/login` | Public | works | `{email, password}` | `200 {token, user}`; `401 INVALID_CREDENTIALS`; `429 LOGIN_RATE_LIMITED` after repeated failures (see below) |
| `GET /auth/me` | User | works | | `{user}` |
| `POST /auth/register` | Public | works | `{name, email, password, phone?, vehicleModel?, vehicleConnector?, batteryKwh?}` | `201 {token, user}`; `409 EMAIL_TAKEN`; `400` name not 2 to 80 characters, password < 8 chars or without a letter and a digit, invalid e-mail. Role is always `customer`; the client can never choose it. |

`user`: `{id, name, email, role, phone, vehicleModel, vehicleConnector, batteryKwh, createdAt}` (never the hash).

**Login throttling.** Failed attempts are counted per client IP and e-mail (letter case ignored).
The 5th failure within 15 minutes locks that pair for 15 minutes: the 5th attempt and every attempt during the lock answer

```json
{ "error": { "code": "LOGIN_RATE_LIMITED", "message": "Too many unsuccessful sign-in attempts. Please try again in 15 minutes." } }
```

with HTTP `429`, even when the password is correct. A successful sign-in clears the counter, and the counter starts again after the lock window ends.
There is no `Retry-After` header; the login page shows the message from the answer. Counters live in server memory, so a server restart clears them.

## Profile (Melike)

| Method and path | Access | Status | Notes |
| --- | --- | --- | --- |
| `GET /users/profile` | User | works | `{user}` |
| `PUT /users/profile` | User | works | Body: any of `name, phone, vehicleModel, vehicleConnector, batteryKwh`. E-mail and role cannot be changed here. Returns `{user}`. |
| `PUT /users/password` | User | works | `{currentPassword, newPassword}` returns `{ok: true}`; `400 VALIDATION_ERROR` with `details.currentPassword` when the current password is wrong, `details.newPassword` when the new one breaks the password rules or equals the current one |
| `DELETE /users/profile` | Customer | works | Body `{password}` (sent with `api.delete(path, body)`); `204` and the account and its data are removed; `400` with `details.password` when it is missing or wrong; `403` for admin accounts |

## Notifications (Melike)

| Method and path | Status | Notes |
| --- | --- | --- |
| `GET /notifications?unread=1` | works | `{notifications: [{id, userId, type, title, message, isRead, reservationId, createdAt}]}` newest first; `unread=1` (or `true`) returns only unread ones |
| `GET /notifications/unread-count` | works | `{count}` |
| `PATCH /notifications/:id/read` | works | `{notification}`; only own notifications (`404` otherwise) |
| `PATCH /notifications/read-all` | works | `{updated: n}` |
| `DELETE /notifications/:id` | works | `204`; only own notifications (`404` otherwise) |

After a change the page calls `notifyNotificationsChanged()` so the bell updates.

## Stations (public read, Melike)

| Method and path | Status | Notes |
| --- | --- | --- |
| `GET /stations` | works | `{stations: [{id, name, address, city, latitude, longitude, description, amenities: [..], openingTime, closingTime, status, createdAt, chargerCount, operationalCount, maxPowerKw, minPrice, connectorTypes: [..], availableNowCount}]}`. Optional query parameters: `q` (name or address), `city`, `connector` (a known connector type), `minPower` (kW, >= 0), `available=1` (only stations with a charger free now; `availability` is accepted as the same parameter), `sort` = `name`, `power`, `price` or `availability`. Invalid values answer `400` with the field in `details`. |
| `GET /stations/:id` | works | `{station: {..., chargers: [{id, label, connectorType, powerKw, status, pricePerKwh, availableNow}]}}`; inactive stations are `404` |

`availableNow` (boolean, on each charger of `GET /stations/:id`) is `true` only when, at the current station-local time, the station is open,
the charger is `operational`, and no `confirmed` reservation and no operator block covers this moment. Outside opening hours every charger is `false`.
It is a snapshot taken when the request is answered. The station details page shows it as an "Available now" / "Not available now" badge on each charger
and as "N of M available now" in the station facts.

## Availability (Berfin)

| Method and path | Status | Notes |
| --- | --- | --- |
| `GET /availability?stationId=1&date=2026-10-27` | works | `{stationId, date, slotMinutes: 30, openingTime, closingTime, chargers: [{id, label, connectorType, powerKw, status, pricePerKwh, slots: [{start, end, state}]}]}`; `state` is `free`, `booked`, `blocked`, `past`, `unavailable`. |
| `GET /availability/suggestions?chargerId=&start=&end=` | works | `{suggestions: [{chargerId, chargerLabel, start, end}]}`, **at least 3** free windows of the same length, nearest to the requested time first, same station, may use other chargers with a compatible connector |

## Reservations (Berfin)

`reservation`: `{id, userId, userName, userEmail, chargerId, chargerLabel, connectorType, powerKw, pricePerKwh, stationId, stationName, stationCity, startTime, endTime, status, createdAt, cancelledAt, sessionId, sessionStatus}`

| Method and path | Access | Status | Notes |
| --- | --- | --- | --- |
| `GET /reservations` | User | works | Own reservations; optional `?status=confirmed`, `cancelled` or `completed` (`400` for any other value) |
| `GET /reservations/:id` | User | works | `403` for someone else's (admins may read any) |
| `POST /reservations` | Customer | works | `{chargerId, startTime, endTime}` returns `201 {reservation}` and creates a `reservation_confirmed` notification and a `scheduled` session. Rules, checked in this order: valid format `400`; start in the future `400`; length 30 to 240 minutes on the 30 minute grid `400`; station active, charger operational, inside opening hours `400`/`409`; no block `409`; no overlap with a confirmed reservation `409 SLOT_UNAVAILABLE` with `details.alternatives` (>= 3 items, same shape as suggestions). The overlap check and insert run inside one `db.write`. |
| `PATCH /reservations/:id/cancel` | Customer | works | Own, `confirmed` and not started only; returns `{reservation}` and a `reservation_cancelled` notification; `409` otherwise |

## Charging sessions (Berfin)

`session`: `{id, reservationId, userId, status, startSoc, targetSoc, startedAt, endedAt, energyKwh, pricePerKwh, cost, progressPct, isSimulated, createdAt, updatedAt, chargerId, chargerLabel, connectorType, powerKw, stationId, stationName, batteryKwh, reservationStart, reservationEnd}`

| Method and path | Access | Status | Notes |
| --- | --- | --- | --- |
| `GET /sessions` | User | works | Own sessions, newest first |
| `GET /sessions/active` | User | works | `{session}` or `{session: null}` |
| `GET /sessions/:id` | User | works | Owner or admin |
| `POST /sessions/:id/start` | Customer | works | Only inside the reservation window, once; status becomes `charging`; snapshots the price |
| `POST /sessions/:id/stop` | Customer | works | Ends early, stores energy and cost, status `completed`, creates `session_completed` notification |
| `GET /sessions/:id/progress` | User | works | `{status, progressPct, energyKwh, cost, durationMinutes, estimatedCompletion, isSimulated}` computed from elapsed real time times `SIM_SPEED`, taper above 80 percent; completes the session when it reaches the target |

## Admin: stations (Eda) and prices (Melike)

| Method and path | Status | Notes |
| --- | --- | --- |
| `GET /admin/stations` | works | `{stations: [...]}`, all stations including inactive |
| `POST /admin/stations` | works | `{name, address, city, latitude?, longitude?, description?, amenities: [], openingTime, closingTime, status}` `201 {station}`; name unique `409` |
| `PUT /admin/stations/:id` | works | same body, `{station}` |
| `DELETE /admin/stations/:id` | works | `204`; `409 HAS_RESERVATIONS` while any reservation references its chargers |
| `GET /admin/pricing` | works | `{chargers: [{id, stationId, stationName, stationCity, label, connectorType, powerKw, status, pricePerKwh}]}` |
| `PUT /admin/pricing/:chargerId` | works | `{pricePerKwh}` number > 0 and <= 5, max 2 decimals, returns `{charger}` (same shape as in the list), otherwise `400` with `details.pricePerKwh`; existing reservations keep the price they were shown (the session snapshots at start) |
| `PUT /admin/pricing/station/:stationId` | works | `{pricePerKwh}` (same rules) applies to every charger of the station in one transaction; returns `{stationId, pricePerKwh, updatedCount}` |

## Admin: chargers, reservations, statistics (Eda)

| Method and path | Status | Notes |
| --- | --- | --- |
| `GET /admin/chargers?stationId=` | works | `{chargers: [{id, stationId, stationName, label, connectorType, powerKw, status, pricePerKwh}]}` |
| `POST /admin/chargers` | works | `{stationId, label, connectorType, powerKw, pricePerKwh, status}` `201 {charger}`; (`stationId`,`label`) unique `409` |
| `PUT /admin/chargers/:id` | works | same fields, `{charger}` |
| `DELETE /admin/chargers/:id` | works | `204`; `409 HAS_RESERVATIONS` when history exists; suggest setting status `offline` instead |
| `GET /admin/chargers/:id/blocks` | works | `{blocks: [{id, chargerId, startTime, endTime, reason, createdBy, createdAt}]}` |
| `POST /admin/chargers/:id/blocks` | works | `{startTime, endTime, reason}` `201 {block}`; `409` when confirmed reservations are inside (list them in `details`) |
| `DELETE /admin/chargers/blocks/:blockId` | works | `204` |
| `GET /admin/reservations?status=` | works | `{reservations: [...]}`, all customers' reservations |
| `PATCH /admin/reservations/:id/status` | works | `{status: 'cancelled' \| 'completed'}` returns `{reservation}`; notifies the customer |
| `GET /admin/analytics/summary` | works | `{summary: {customers, stations, chargers, operationalChargers, reservationsToday, upcomingReservations, activeSessions, energyKwh, revenue}, reservationsPerDay: [{day, count}], chargingNow: [{id, startedAt, energyKwh, reservationEnd, customerName, stationName, chargerLabel}]}` |
| `GET /admin/analytics/usage?from=&to=` | works | `{from, to, perStation: [{stationId, name, reservations, energyKwh, revenue, utilisationPct}], perCharger: [{chargerId, label, stationName, reservations, energyKwh, revenue, utilisationPct}], perHour: [{hour, count}], perDay: [{day, reservations, energyKwh, revenue}]}`. Dates `YYYY-MM-DD`; without them the last 30 days up to today; `from` after `to` or a range longer than 366 days answers `400`. The CSV export is built in the browser from this answer. |
