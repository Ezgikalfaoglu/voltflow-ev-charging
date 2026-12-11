# Developer guide: Türkan Eda Uluçay

> Station, charger and reservation administration, usage statistics, charging page and dashboards. Read this file top to bottom once, then use section 10 as your daily checklist. If anything here disagrees with `docs/API_CONTRACTS.md` or the code, ask the PM before you decide.

## 1. Developer

**Türkan Eda Uluçay**, full stack developer. Team: PM and QA Ezgi, Melike Şahin, Berfin Özçelik, Türkan Eda Uluçay.

You own the **operations screens** an administrator needs: stations, chargers, blocked time windows, all reservations and usage statistics. You also own the **charging page** (start, watch and stop a simulated session) and the **customer and administrator dashboards**. The charging engine behind the page is built by Berfin; you call her API. Everything about charging is a **simulation**: there is no car and no hardware, and the UI must say so.

## 2. Assigned branch

`dev/turkan-eda-ulucay` (already created from `main`). Only you push to it. All your work reaches `main` through pull requests.

## 3. Assigned features

Effort: **37 points** (about one point is one focused hour including tests). The whole project has **one week**; the day by day plan is in section 10.

| ID | Feature | Points |
| --- | --- | --- |
| E1 | Manage stations | 9 |
| E2 | Manage chargers | 6 |
| E3 | Time slot blocks | 5 |
| E4 | Manage reservations (admin) | 4 |
| E5 | Usage statistics | 5 |
| E6 | Charging page | 5 |
| E7 | Customer and admin dashboards | 3 |

### E1 Manage stations (9 points, assigned to Eda)

* **Frontend:** `ManageStationsPage.jsx`: enable "Add station", Edit, Delete. Use `Modal` with a form (name, address, city, latitude, longitude, description, amenities as comma separated text or checkboxes, opening and closing time, status). Client side checks with `validators.js`, server messages under the fields. Delete uses `ConfirmDialog`; when the API answers `409 HAS_RESERVATIONS` show a toast that explains and offers "Set inactive instead". Reload the table and show a success `Toast` after each action.
* **Backend:** `POST /api/admin/stations`, `PUT /api/admin/stations/:id`, `DELETE /api/admin/stations/:id` in `adminStations.js` (admin role is already enforced by the registry). Validate: name 2 to 80 chars and unique, address and city required, latitude -90..90, longitude -180..180, opening time before closing time (`HH:mm`), status `active` or `inactive`. Put the SQL in `server/services/admin/stations.js` (new file, yours) and keep the route thin.
* **Database operations:** `INSERT INTO stations`, `UPDATE stations ... WHERE id = ?`, `DELETE FROM stations WHERE id = ?` (chargers cascade; blocked by the RESTRICT foreign key when reservations exist, check first with `SELECT COUNT(*) FROM reservations r JOIN chargers c ON c.id = r.charger_id WHERE c.station_id = ?`). Duplicate name gives `409 CONFLICT`.
* **Tests:** `adminStations.test.js`: create (and it appears in `/api/stations`), validation 400 with details, duplicate name 409, update including inactive, delete without history, delete with history gives 409.

### E2 Manage chargers (6 points, assigned to Eda)

* **Frontend:** `ManageChargersPage.jsx`: enable Add, Edit and a status switch (operational, maintenance, offline) in a `Modal` form (station select, label, connector, power kW, price per kWh, status); Delete with `ConfirmDialog`; when the API answers `409 HAS_RESERVATIONS` explain and offer "Set offline instead". Filter by station.
* **Backend:** `POST /api/admin/chargers`, `PUT /api/admin/chargers/:id`, `DELETE /api/admin/chargers/:id` in `adminChargers.js`; SQL in `server/services/admin/chargers.js` (new). Validate station exists, label 1 to 10 chars and unique per station, connector in the allowed list, power 1 to 400, price 0 to 5. Delete only if the charger has no reservations at all.
* **Database operations:** `INSERT INTO chargers`, `UPDATE chargers ... WHERE id = ?`, `DELETE FROM chargers WHERE id = ?` after `SELECT COUNT(*) FROM reservations WHERE charger_id = ?`.
* **Tests:** `adminOps.test.js`: create with validation, status change shows in the availability grid as `unavailable`, delete with history gives 409.

### E3 Time slot blocks (5 points, assigned to Eda)

* **Frontend:** In `ManageChargersPage.jsx` (or a new `BlockTimeDialog.jsx` in the same folder): "Block time" opens a `Modal` with date, start, end and reason; list the charger's existing blocks with a remove button. When the API refuses because confirmed reservations are inside the window, show them in the dialog.
* **Backend:** `POST /api/admin/chargers/:id/blocks` and `DELETE /api/admin/chargers/blocks/:blockId` in `adminChargers.js` (list already works). Validate times, end after start, no overlap with confirmed reservations (409 with the list in `details`). Blocks never delete reservations.
* **Database operations:** `INSERT INTO availability_blocks`, `DELETE FROM availability_blocks WHERE id = ?`, `SELECT` conflicting reservations.
* **Tests:** `adminOps.test.js`: block creation, refusal when a reservation is inside, removal, and (with Berfin's branch) the slot shows as `blocked`.

### E4 Manage reservations (admin) (4 points, assigned to Eda)

* **Frontend:** `ManageReservationsPage.jsx`: enable the action column (Cancel for upcoming confirmed, Mark completed for finished) with `ConfirmDialog`; add date range filter and search by customer name (the `DataTable` search already exists).
* **Backend:** `PATCH /api/admin/reservations/:id/status` in `adminReservations.js`: allowed transitions `confirmed` to `cancelled` or `completed` only; notify the customer with `createNotification` (type `reservation_cancelled`); also cancel the session row.
* **Database operations:** SQL in `server/services/admin/reservations.js` (new): `UPDATE reservations`, `UPDATE charging_sessions`, `INSERT INTO notifications`.
* **Tests:** `adminOps.test.js`: admin cancels and the customer is notified; customers get 403; invalid transitions 409.

### E5 Usage statistics (5 points, assigned to Eda)

* **Frontend:** `UsageStatisticsPage.jsx`: date range selector (from and to, default 30 days), table per station (reservations, energy, revenue, utilisation percent), "busiest hours" bar chart and revenue per day chart using `BarChart` (extend `BarChart` or add a new chart in `features/admin/analytics/` if you need lines), CSV export button built in the browser (vanilla JS `Blob`).
* **Backend:** `GET /api/admin/analytics/usage?from=&to=` in `analytics.js` (query helpers in `server/queries/analytics.js`): `perStation`, `perHour`, `perDay` as in `docs/API_CONTRACTS.md`. Utilisation = booked minutes divided by open minutes of all chargers in the range. Validate the dates (400) and limit the range to 366 days.
* **Database operations:** `SELECT ... GROUP BY` over reservations, sessions, chargers, stations.
* **Tests:** `adminOps.test.js`: totals equal the sums of the completed sessions, range filter, validation.

### E6 Charging page (5 points, assigned to Eda)

* **Frontend:** `ChargingSessionPage.jsx`: **Start charging** and **Stop charging** buttons (with `ConfirmDialog` for stop); while status is `charging` poll `GET /sessions/:id/progress` every 2 seconds with `setInterval` in a `useEffect` and clean it up on unmount; feed `ChargingProgress`; show the estimated finish time; on completion show a summary card (energy, cost, duration), a success `Toast` and refresh the unread counter with `notifyNotificationsChanged()` from `src/hooks/useUnreadCount.js`; keep the history table. The page picks the session from the URL (`/app/charging/:id`) or the active one. Always keep the "Simulation" label and note visible.
* **Backend:** see B5 and B6 (Berfin's engine). Until her pull request is merged, build the page against the seeded sessions.
* **Database operations:** see B5.
* **Tests:** API tests are in B5 (Berfin). Manual test M4 in `docs/TEST_PLAN.md`.

### E7 Customer and admin dashboards (3 points, assigned to Eda)

* **Frontend:** `CustomerDashboardPage.jsx`: add an "Active session" card with live progress (reuse `ChargingProgress` or a compact version) and a link to the charging page, a "Latest notifications" list (3 items from `GET /notifications`), quick actions, and a this-month summary (energy and spend from `GET /sessions`). Keep the existing stat cards. On `AdminDashboardPage.jsx` add the "Charging now" list, chargers that need attention and an auto refresh (data from the engine and from E2).
* **Backend:** none (reads existing endpoints). Optional `GET /api/sessions/summary` if you prefer server side sums; ask the PM to add the contract first.
* **Database operations:** `SELECT` only.
* **Tests:** Covered by session API tests; manual check.

## 4. Files and folders you own

You may create, edit and delete files in these places. Adding **new** files inside them is fine and expected.

* `src/features/admin/stations/ManageStationsPage.jsx`
* `src/features/admin/stations/routes.jsx`
* `src/features/admin/chargers/ManageChargersPage.jsx`
* `src/features/admin/reservations/ManageReservationsPage.jsx`
* `src/features/admin/analytics/UsageStatisticsPage.jsx`
* `src/features/admin/dashboard/AdminDashboardPage.jsx`
* `src/components/BarChart.jsx`
* `src/features/charging/ChargingSessionPage.jsx`
* `src/components/ChargingProgress.jsx`
* `src/features/dashboard/CustomerDashboardPage.jsx`
* `server/routes/adminStations.js`
* `server/routes/adminChargers.js`
* `server/routes/adminReservations.js`
* `server/routes/analytics.js`
* `server/queries/analytics.js`
* `server/services/admin/, server/services/analytics/`
* `server/tests/adminStations.test.js, adminOps.test.js`

`ownership.json` is the source of truth; `npm run check:ownership` enforces it.

## 5. What to implement in every file

| File | What to do |
| --- | --- |
| `src/features/admin/stations/ManageStationsPage.jsx` | CRUD modals and confirmations (E1); split big parts into `StationForm.jsx` in the same folder |
| `src/features/admin/chargers/ManageChargersPage.jsx` | Charger CRUD and block dialog (E2, E3); split forms into new files in the same folder |
| `src/features/admin/reservations/ManageReservationsPage.jsx` | Admin actions and filters (E4) |
| `src/features/admin/analytics/UsageStatisticsPage.jsx` | Reports, charts, CSV (E5) |
| `src/components/BarChart.jsx` | Extend carefully; keep `data`, `height`, `ariaLabel`, `formatValue`, `tickEvery` |
| `src/features/charging/ChargingSessionPage.jsx` | Start, stop, live polling, summary (E6) |
| `src/components/ChargingProgress.jsx` | Only small changes if needed; keep the props and the Simulation label |
| `src/features/dashboard/CustomerDashboardPage.jsx` | Active session, notifications, month summary (E7) |
| `src/features/admin/dashboard/AdminDashboardPage.jsx` | Charging-now list, chargers needing attention, refresh (E7, uses Berfin's engine and E2 data) |
| `server/routes/adminStations.js` | Create, update, delete (E1) |
| `server/routes/adminChargers.js` | Charger CRUD and blocks (E2, E3) |
| `server/routes/adminReservations.js` | Status change (E4) |
| `server/routes/analytics.js` | `/usage` (E5) |
| `server/queries/analytics.js` | SQL for statistics (E5) |
| `server/services/admin/, server/services/analytics/` | New: `stations.js`, `chargers.js`, `reservations.js`, `usage.js` and their unit tests |
| `server/tests/adminStations.test.js, adminOps.test.js` | Turn `test.todo` into real tests |
| `docs/developers/EDA.md` | This guide (the PM copies it from `DEVELOPER_README.md`) |

## 6. React components you build or change

| Component | Props | State |
| --- | --- | --- |
| `ManageStationsPage` | none | `editing`, `toDelete`, `stationFilter` |
| `StationForm` (new, in `features/admin/stations/`) | `initial`, `onSubmit(values)`, `onCancel`, `serverErrors` | `values`, `errors`, `saving` |
| `ManageChargersPage` | none | `editing`, `toDelete`, `blockFor`, `stationFilter` |
| `ChargerForm` (new, in `features/admin/chargers/`) | `initial`, `stations`, `onSubmit`, `onCancel`, `serverErrors` | `values`, `errors`, `saving` |
| `BlockTimeDialog` (new) | `charger`, `open`, `onClose`, `onChanged` | `values`, `errors`, `blocks` |
| `ManageReservationsPage` | none | `status`, `range`, `target` |
| `UsageStatisticsPage` | none | `range`, `report` |
| `ChargingSessionPage` | none | `session`, `progress`, `busy`, interval id in a `useRef` |
| `ChargingProgress` (shared, yours) | `status`, `progressPct`, `energyKwh`, `cost`, `durationMinutes`, `estimatedCompletion`, `powerKw`, `stationName`, `chargerLabel` | none |
| `SessionSummary` (new, in `features/charging/`) | `session` | none |
| `CustomerDashboardPage` | none | results of three `useAsync` calls |
| `StatCard`, `BarChart`, `DataTable` (shared) | documented in each file header | n/a |
| Shared, from the PM (use, do not edit) | `Input`, `Select`, `Button`, `Modal`, `ConfirmDialog`, `Toast`, `DataTable`, `Badge`, `EmptyState`, `ErrorState`, `LoadingState`, `PageHeader` | n/a |

## 7. Props and state rules

* Every component is a function component in its own file. Put a short header comment on top (purpose, props, example), like the shared components do.
* Props flow **down**, events flow **up** (`onSubmit`, `onChange`, `onCancel`). Do not mutate props.
* Page components own the **state** (form values, loading flags, open dialogs). Keep state as low as possible and derive everything else from it (for example the filtered list from the full list and the filter).
* Server data comes from `useAsync(() => api.get(...), [deps])`; after a write call `reload()` instead of patching local copies.
* Shared data only through Context (`useAuth()`); do not add new contexts without asking the PM.
* Form values are controlled inputs: `value` and `onChange` from state, errors in a separate `errors` object keyed by field name.
* Never use `dangerouslySetInnerHTML`. Never read or write `localStorage` yourself (the API layer manages the token).
* Navigate with `paths` helpers from `src/lib/paths.js` and `<Link>`/`useNavigate`, not hard coded strings.

### Patterns to copy (all already used on `main`)

**API route** (see `server/routes/stations.js`): `router.get('/', async (req, res) => { res.json({...}) })`. Use `req.db`, `req.user` (set by `requireAuth`). Throw `badRequest`, `forbidden`, `notFound`, `conflict` from `server/lib/errors.js`; never write error JSON by hand. Collect field problems in an `errors` object and call `assertValid(errors)`.

**Read from MySQL** (every call returns a Promise, so `await` it and make the handler `async`):

```js
router.get('/', async (req, res) => {
  const rows = await req.db.all('SELECT * FROM stations WHERE city = ?', [city]);
  res.json({ stations: camelRows(rows) });
});
```

**Write to MySQL** (always inside `db.write`: it is one transaction, and it is rolled back if anything throws):

```js
const created = await req.db.write(async (tx) => {
  const { lastInsertRowid } = await tx.run('INSERT INTO stations (name, address, city) VALUES (?, ?, ?)', [name, address, city]);
  await createNotification(tx, { userId, type: 'system', title: '...', message: '...' }); // optional, same transaction
  return lastInsertRowid;
});
```

**Page** (see `src/features/stations/StationDirectoryPage.jsx`): `const { data, error, loading, reload } = useAsync(() => api.get('/stations'), [])`, then render `LoadingState`, `ErrorState`, `EmptyState` or the data. Write calls: `await api.post('/reservations', body)` inside try/catch, `toast.success(...)` or show `err.details` next to the fields (`err` is an `ApiError` with `status`, `code`, `message`, `details`).

**Tests** (see `server/tests/stations.test.js`): `let t; before(async () => { t = await startTestServer(); }); after(() => t.close());`, then `const token = await t.loginCustomer();` and `const { status, body } = await t.request('GET', '/api/reservations', { token });`. POST bodies go in `{ token, body: {...} }`. `await t.db.get(...)` reads the test database directly, `t.restart()` simulates a server restart. Each test file starts its own server with its own temporary MySQL database (deleted at the end), so tests never touch your `voltflow` database.

## 8. Required API endpoints

Exact request and response shapes are in `docs/API_CONTRACTS.md`. Until you implement them they answer `501 NOT_IMPLEMENTED`.

| Method | Path | Access | Feature |
| --- | --- | --- | --- |
| POST | `/api/admin/stations` | admin | E1 |
| PUT | `/api/admin/stations/:id` | admin | E1 |
| DELETE | `/api/admin/stations/:id` | admin | E1 |
| POST | `/api/admin/chargers` | admin | E2 |
| PUT | `/api/admin/chargers/:id` | admin | E2 |
| DELETE | `/api/admin/chargers/:id` | admin | E2 |
| POST | `/api/admin/chargers/:id/blocks` | admin | E3 |
| DELETE | `/api/admin/chargers/blocks/:blockId` | admin | E3 |
| PATCH | `/api/admin/reservations/:id/status` | admin | E4 |
| GET | `/api/admin/analytics/usage?from&to` | admin | E5 |
| GET (calls Berfin's API) | `/api/sessions/:id/progress, POST /api/sessions/:id/start and /stop` | user | E6, E7 |

## 9. Database CRUD operations

Schema: `docs/DATABASE.md`. You do **not** change the schema; ask the PM.

| Table | Create | Update | Delete | Read |
| --- | --- | --- | --- | --- |
| stations | E1 | E1 | E1 (guarded) | exists |
| chargers | E2 | E2 | E2 (guarded) | exists |
| availability_blocks | E3 | no | E3 | exists |
| reservations | no (Berfin) | E4 (status) | no | exists |
| charging_sessions | no (Berfin) | E4 (cancel the row) | no | E6, E7 read |
| notifications | E4 (via `createNotification`) | no | no | dashboard (E7) |

All database calls are awaited, all writes go through `db.write(async (tx) => ...)`, all values through `?` parameters. See [DATABASE.md](../DATABASE.md).

## 10. Step by step development checklist

The project must be finished in **one week**. The days below are your plan; if a day slips, tell the PM the same day.

1. [ ] **Day 1:** Setup (see `START_HERE.md`). Run the app as customer and admin; open Charging, Dashboard, and every admin page; read the `StarterNotice` boxes. Read `docs/API_CONTRACTS.md` (admin stations, chargers, reservations, analytics, sessions) and `docs/DATABASE.md`. Then start **E1 Manage stations:** service file `server/services/admin/stations.js` with the SQL, then the routes (tests first).
2. [ ] **Day 2:** Finish **E1:** modal form, delete guard (`409 HAS_RESERVATIONS`), tests. Commit after each of create, update, delete. Open the first pull request.
3. [ ] **Day 3:** **E2 Manage chargers:** CRUD, status, delete guard, tests (use `t.db` inserts).
4. [ ] **Day 4:** **E3 Time slot blocks** (API, dialog, tests), then **E4 Manage reservations:** admin status change and notification.
5. [ ] **Day 5:** **E5 Usage statistics:** report queries, then the page and the CSV export. Berfin's charging engine should be on `main` by now: `git merge origin/main` and read her API in `docs/API_CONTRACTS.md`. Start **E6 Charging page**.
6. [ ] **Day 6:** Finish **E6** (verify the interval is cleared: open the Network tab, leave the page, requests must stop). Then **E7 Dashboards**, because they reuse everything above.
7. [ ] **Day 7:** Turn every remaining `test.todo` of your files into a real test. Delete the `StarterNotice` of each finished page; `npm test`, `npm run build`, `npm run check:ownership`. Open the last pull request (see section 15), including a screen recording of a session finishing.

## 11. Acceptance criteria

* **E1 Manage stations:** An admin can create, edit and delete stations; customers see changes in the directory immediately; a station with reservation history cannot be deleted and the UI explains why; everything survives a server restart.
* **E2 Manage chargers:** An admin can add a charger and customers can see and book it; a charger with history cannot be deleted.
* **E3 Time slot blocks:** A blocked window is visible to customers as unavailable and cannot be reserved.
* **E4 Manage reservations (admin):** The customer sees the cancellation in notifications and the slot becomes free.
* **E5 Usage statistics:** The numbers on the screen match what you get from a manual SQL check on the same database.
* **E6 Charging page:** A customer can start, watch and stop a session; leaving and returning to the page shows the correct state; no timers keep running after leaving the page.
* **E7 Customer and admin dashboards:** The dashboard numbers equal the sums of the user's completed sessions and update after finishing a session.

## 12. Testing

```bash
npm test                                   # everything (about 10 seconds)
node --test server/tests/<file>.test.js    # one file while you work
npm run build                              # catches broken imports
npm run check:ownership                    # catches edits to other people's files
```

* A line `test.todo('...')` is a test you still have to write. Replace it with `test('...', async () => { ... })` using the same sentence as the title.
* Write the test first when you can: it fails (red), you implement, it passes (green).
* Test the **unhappy paths** as much as the happy one: invalid input, wrong role, someone else's data, missing record.
* Manual tests in Chrome **and** Microsoft Edge: `docs/TEST_PLAN.md` blocks M1 to M7 (the ones that touch your features). Open DevTools, Console tab: no red errors.
* Before every pull request run one fresh `npm run db:reset` and walk through your screens once.

## 13. How to run the project

Requirements: Node.js 22 LTS (see `docs/SETUP_MACOS.md` or `docs/SETUP_WINDOWS.md`).

```bash
gh repo clone Ezgikalfaoglu/voltflow-ev-charging   # first time only
cd voltflow-ev-charging
git switch dev/turkan-eda-ulucay
npm ci
npm run dev        # API http://localhost:3001, web app http://localhost:5173
```

Sign in with the demo accounts from the README (customer `ayse@voltflow.demo` / `Customer123!`, admin `admin@voltflow.demo` / `Admin123!`). If the demo data looks old or you changed the schema after a pull, stop the server and run `npm run db:reset`. Windows PowerShell: the same commands, see `docs/SETUP_WINDOWS.md` if `npm` is blocked.

Tip: `SIM_SPEED=600 npm run dev` (PowerShell: `$env:SIM_SPEED = 600; npm run dev`) makes a simulated session finish in about a minute while testing. The default is 60 simulated seconds per real second.

## 14. How to commit and push

Work only on `dev/turkan-eda-ulucay`. Never commit to `main`, never force-push.

```bash
git switch dev/turkan-eda-ulucay
git fetch origin
git merge origin/main          # do this every day; there should be no conflicts
# ... work ...
npm test
npm run check:ownership
git add <files you changed>    # not "git add ." blindly: look at "git status" first
git commit -m "Reservations: reject overlapping slots with 409"
git push -u origin dev/turkan-eda-ulucay    # first push; later just "git push"
```

Commit message: one short line in the imperative, starting with the feature name. Commit small and often (one rule or one screen per commit). Do not commit `data/*.db`, `node_modules/`, `dist/` or `.env` files (they are git-ignored; if `git status` shows them, stop and ask the PM).

## 15. How to open a pull request

1. Make sure `main` is merged into your branch, then run `npm test`, `npm run build`, `npm run check:ownership`: all must pass.
2. Remove this personal guide from the final pull request so the three guides cannot collide: `git rm DEVELOPER_README.md`, commit. (Your guide stays in `docs/developers/` on `main`.)
3. `git push`, then on GitHub choose **Compare and pull request**, base `main`, compare `dev/turkan-eda-ulucay`.
4. Fill in the template: what you built (feature rows), how you tested, screenshots, which `test.todo` became real tests, which `StarterNotice` you removed.
5. Ask the PM (Ezgi) to review. Answer comments with new commits on the same branch. The PM merges.
6. After the merge: `git fetch origin && git merge origin/main`.

You can open several smaller pull requests (one per feature row) instead of one big one. That is encouraged. Only the last one needs step 2.

## 16. Files you must not edit

`npm run check:ownership` fails if your branch changes any of these:

* **Other developers' feature folders and routes** (see `ownership.json`).
* **PM owned shared files:** `package.json`, `package-lock.json`, `vite.config.js`, `index.html`, `.github/*`, `ownership.json`, `scripts/*`, `shared/*`, `server/index.js`, `server/app.js`, `server/config.js`, `server/db/*` (schema, seed, init, database layer), `server/lib/*`, `server/routes/index.js`, `src/App.jsx`, `src/main.jsx`, `src/routes/*`, `src/layouts/*`, `src/context/*`, `src/hooks/*`, `src/lib/*`, `src/styles/*`, `src/pages/*`, and every shared component that is not listed in your section.
* **Root documents and `docs/*`** except your own guide. API changes go through the PM (`docs/API_CONTRACTS.md`).

You own `ChargingProgress.jsx` and `BarChart.jsx` (shared components): keep their props backward compatible. `src/components/ReservationCard.jsx` belongs to Berfin: you may use it on the dashboard but not edit it. `server/queries/stations.js` belongs to Melike: write your station SQL in `server/services/admin/` instead of editing it.

**Need a change in a PM file?** (new dependency, new column, new shared component, new route path, a new `paths` helper.) Message the PM with the exact change and why. The PM commits it to `main` in a small commit; you then `git merge origin/main`. Do not work around it by copying the file.

## 17. Dependencies on other developers

* **You depend on Berfin** for the charging engine (`/api/sessions/...`): your charging page and dashboard (E6, E7) need it. She opens that pull request at the end of Day 2. Until it is merged, the seed data already contains sessions (past and one running), so you can build everything else now. After her merge, test the whole chain: reserve, start, finish.
* **Berfin depends on you** for the `blocked` slot state (your `availability_blocks` rows, E3) and the charger `status` (E2) that her availability grid shows as `unavailable`.
* **Melike's directory** shows the stations you create and edit (E1). Her notification centre shows the notifications you create (E4).
* **Melike's price edits** are what Berfin's sessions snapshot at start.
* **Everyone** reads your statistics; keep the contract in `docs/API_CONTRACTS.md` stable and ask the PM before changing field names.

## 18. Definition of Done

A feature row is done when **all** of this is true:

* It works in Chrome and Edge with no console errors and no broken buttons.
* The server validates every input (type, length, range) and checks authentication and ownership/role; errors use the standard format from `docs/API_CONTRACTS.md`; SQL uses `?` parameters only.
* The screen has loading, empty, error and success states; destructive actions use `ConfirmDialog`; results are shown with `Toast`; form errors appear next to the field.
* It is keyboard usable: labels on inputs, visible focus, buttons are real `<button>`s.
* The matching `test.todo` lines are real, passing tests, and every rule you added has a test.
* The `StarterNotice` for that feature is deleted, disabled buttons are enabled, and no stale `TODO` comment is left.
* `npm test`, `npm run build` and `npm run check:ownership` pass.
* Every simulation screen is labelled as a simulation; no text promises real hardware, real payment, e-mail or push messages.
* You can explain every line you submit. The professor grades understanding, and plagiarism is penalised.
