# Task distribution

The project has **one week** (7 days). Three developers each own a vertical slice (database queries, API, pages, tests, documentation) so nobody waits for anybody for long. The PM owns the foundation and review.

## Owners at a glance

| Developer | Area | Branch | Guide |
| --- | --- | --- | --- |
| Melike Şahin | Accounts, profile, notifications, station directory and details, price administration | `dev/melike-sahin` | [MELIKE.md](developers/MELIKE.md) |
| Berfin Özçelik | Charging engine, slot availability, reservations | `dev/berfin-ozcelik` | [BERFIN.md](developers/BERFIN.md) |
| Türkan Eda Uluçay | Station, charger and reservation administration, statistics, charging page, dashboards | `dev/turkan-eda-ulucay` | [EDA.md](developers/EDA.md) |
| Ezgi (PM and QA) | Foundation, shared components, schema, docs, reviews, merging, demo | `main` | this repository |

## Effort table (feature level)

Points are planning units (about one point is one focused hour including tests). Everyone writes the tests for their own features; those are included.

| Developer | Points |
| --- | --- |
| Melike Şahin | 39 |
| Berfin Özçelik | 42 |
| Türkan Eda Uluçay | 37 |

### Melike Şahin (39)

| ID | Feature | Pages and files | Points |
| --- | --- | --- | --- |
| M1 | Register: API with validation, hashing, duplicate e-mail, form with inline errors | `RegisterPage`, `auth.js` | 5 |
| M2 | Profile editing, password change, delete account | `ProfilePage`, `users.js` | 6 |
| M3 | Notification centre: mark read, mark all, delete, bell counter sync | `NotificationCenterPage`, `notifications.js` | 6 |
| M4 | Manage prices: per charger and per station | `ManagePricingPage`, `pricing.js` | 6 |
| M5 | Station directory search and filters (API query parameters and UI, URL state) | `StationDirectoryPage`, `stations.js` | 7 |
| M6 | Station details: per-charger availability shortcut, hours, map link | `StationDetailsPage` | 3 |
| M7 | Tests (auth, users, notifications, stations, pricing) and documentation | `server/tests/*` | 6 |

### Berfin Özçelik (42)

| ID | Feature | Pages and files | Points |
| --- | --- | --- | --- |
| B1 | Availability grid: blocked and past states, day navigation, range selection | `SlotAvailabilityPage`, `availability.js` | 9 |
| B2 | Create reservation: validation, future only, overlap check inside one transaction, notification | `CreateReservationPage`, `reservations.js` | 9 |
| B3 | Conflict handling: at least 3 alternative slots and the warning dialog | `/availability/suggestions`, modal | 7 |
| B4 | My reservations: cancel with confirmation, filters, notification | `MyReservationsPage` | 5 |
| B5 | Simulated charging engine: start, stop, progress from elapsed time, cost | `server/services/charging/`, `chargingSessions.js` | 9 |
| B6 | Completion: auto complete, notification | `services/charging` | 3 |

### Türkan Eda Uluçay (37)

| ID | Feature | Pages and files | Points |
| --- | --- | --- | --- |
| E1 | Manage stations: create, edit, delete with guard, modal forms | `ManageStationsPage`, `adminStations.js` | 9 |
| E2 | Manage chargers: create, edit, delete guard, status | `ManageChargersPage`, `adminChargers.js` | 6 |
| E3 | Time slot blocks: block and unblock windows, conflict listing | `ManageChargersPage`, blocks API | 5 |
| E4 | Manage reservations (admin): cancel and complete, notify customer | `ManageReservationsPage`, `adminReservations.js` | 4 |
| E5 | Usage statistics: per station, per hour, per day, date range, CSV | `UsageStatisticsPage`, `analytics.js` | 5 |
| E6 | Charging page: live updates, start/stop UI, summary, history | `ChargingSessionPage` | 5 |
| E7 | Customer dashboard: live session shortcut, notifications, monthly totals (plus the admin dashboard lists) | `CustomerDashboardPage`, `AdminDashboardPage` | 3 |

### Ezgi (PM and QA): foundation and delivery (already done on main, plus ongoing)

Foundation (repository, database layer, auth, 19 pages, shared components, design system, ownership tooling, CI, docs): done. Ongoing: review every pull request against the definition of done, merge as soon as a pull request is green, keep the traceability checklist, run the manual tests on macOS and Windows, prepare the demo.

## One week plan

The day numbers count from the day you start (Day 1). Open a pull request as soon as one feature is done; small pull requests are better than one big one on Day 7.

| Day | Melike | Berfin | Eda |
| --- | --- | --- | --- |
| 1 | Setup, read the guide, M1 Register | Setup, read the guide, B5 engine maths (`simulate.js` with unit tests) | Setup, read the guide, start E1 Manage stations |
| 2 | M3 Notification centre | B5 endpoints and B6 completion. **Pull request "charging engine" by the end of the day** | Finish E1 (pull request) |
| 3 | M2 Profile and password | B1 Availability grid, server side then page | E2 Manage chargers |
| 4 | M4 Manage prices | Finish B1. Start B2 Create reservation (server side) | E3 Time slot blocks, E4 Manage reservations |
| 5 | M5 Station directory | Finish B2 (page). B3 alternatives (server side) | E5 Usage statistics. Merge `main` (it has the engine now) and start E6 Charging page |
| 6 | M6 Station details, M7 remaining tests | Finish B3 (dialog). B4 My reservations | Finish E6, E7 Dashboards |
| 7 | Final fixes, walk through your screens, last pull request | Final fixes, simultaneous request test, last pull request | Final fixes, walk through your screens, last pull request |

The PM runs the full demo script and the manual tests on Day 6 and Day 7 and writes down what must still be fixed.

## Dependencies and merge order

The slices are independent except for one chain: the charging engine (B5, B6) must be on `main` before the charging page and the dashboards (E6, E7) can show real data. Until then Eda works against the seeded sessions. Recommended merge order:

1. **Berfin, pull request "charging engine" (B5, B6)** at the end of Day 2.
2. **Melike** (notifications, prices, directory touch no one else; `lib/notifications.js` is already on main). Merge each pull request as soon as it is green.
3. **Eda** admin features (E1 to E5) as they become ready, then the charging page and dashboards (E6, E7).
4. **Berfin** reservation features (B1 to B4) as they become ready.

After each merge run `npm ci && npm test && npm run build` on `main` and update the checklist in REQUIREMENTS.md.

## File ownership and merge conflict policy

* `ownership.json` lists, for every file, who may change it. `npm run check:ownership` compares your branch with `main` and fails if you touched someone else's file. CI runs the same check on every pull request.
* Shared files (`package.json`, lock file, `server/db/schema.sql`, `server/routes/index.js`, `src/routes/registry.jsx`, `src/styles/*`, shared components not listed in your section, `shared/*`, root docs) belong to the PM. You never edit them. If you need a change (new dependency, new table column, new shared component), open an issue or a message to the PM with the exact change; the PM applies it on `main` in a small commit and you merge `main` into your branch.
* Add new files only inside your own folders (see your guide): your feature folder, your `server/services/<area>/` folders, your tests. Feature specific CSS goes in a `*.css` file in your feature folder and is imported by your page.
* Routes: you do not touch the registry. Add pages by exporting them from your feature's `routes.jsx`.
* Because nobody edits the same file, Git has nothing to conflict on. Two exceptions are handled explicitly: `DEVELOPER_README.md` and `START_HERE.md` (see below) and `docs/API_CONTRACTS.md` (PM edits it from your request).
* **Daily routine:** `git switch dev/<you>`, `git fetch origin`, `git merge origin/main`, work, `npm test`, `npm run check:ownership`, commit small, push.
* **Before your final pull request:** `git rm DEVELOPER_README.md START_HERE.md` and commit, so the three personal guides (`docs/developers/*.md` stay) do not collide when merged.
* Never force-push, never rewrite pushed history, never commit to `main` directly.
