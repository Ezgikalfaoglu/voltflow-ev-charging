# Developer guide: Melike Şahin

> Accounts, profile, notifications, station directory and details, price administration. Read this file top to bottom once, then use section 10 as your daily checklist. If anything here disagrees with `docs/API_CONTRACTS.md` or the code, ask the PM before you decide.

## 1. Developer

**Melike Şahin**, full stack developer. Team: PM and QA Ezgi, Melike Şahin, Berfin Özçelik, Türkan Eda Uluçay.

You own everything about **who the user is** (register, profile, password), the **notification centre**, the **station directory and station details** that customers use to find a charger, and the **price administration** screen. Your work is the foundation other features rely on: Berfin and Eda create notifications with the helper you document, and administrators use your price screen to prepare what customers pay.

## 2. Assigned branch

`dev/melike-sahin` (already created from `main`). Only you push to it. All your work reaches `main` through pull requests.

## 3. Assigned features

Effort: **39 points** (about one point is one focused hour including tests). The whole project has **one week**; the day by day plan is in section 10.

| ID | Feature | Points |
| --- | --- | --- |
| M1 | Register | 5 |
| M2 | Profile, password and account deletion | 6 |
| M3 | Notification centre | 6 |
| M4 | Manage prices | 6 |
| M5 | Station directory search and filters | 7 |
| M6 | Station details | 3 |
| M7 | Tests and documentation for your area | 6 |

### M1 Register (5 points, assigned to Melike)

* **Frontend:** `RegisterPage.jsx`: enable the form (name, e-mail, password, confirm password, optional vehicle model, connector and battery size), live validation with `validators.js`, `Input` error messages, submit button with `loading`, call `register()` from `useAuth()` which signs the user in, redirect with `homePathFor(user)`, toast on success. Show server `details` next to the fields (for example "This e-mail is already registered").
* **Backend:** `POST /api/auth/register` in `auth.js`: validate name (2 to 80 chars), e-mail format, password (min 8 chars, at least one letter and one digit), optional vehicle fields (connector must be CCS2, CHAdeMO or Type2, battery 10 to 200 kWh). Hash with `bcrypt.hash(password, config.bcryptRounds)`. Role is always `customer` and the request body is never allowed to set it. Return `201 {token, user}` like login does. Login throttles repeated failures per IP and normalized e-mail with a 15-minute lock after five failures (`429 LOGIN_RATE_LIMITED`).
* **Database operations:** `SELECT` by e-mail (case insensitive, the column is `COLLATE NOCASE`), `INSERT INTO users`, optionally `INSERT INTO notifications` (welcome message, type `system`). Duplicate e-mail answers `409 EMAIL_TAKEN`.
* **Tests:** `auth.test.js` covers registration, duplicate e-mail (also with different letter case), invalid fields, role assignment, password hashing and deterministic login-throttle recovery.

### M2 Profile, password and account deletion (6 points, assigned to Melike)

* **Frontend:** `ProfilePage.jsx`: switch "Edit profile" to a real form (name, phone, vehicle model, connector, battery), a separate "Change password" card (current, new, confirm), a "Delete my account" danger zone using `ConfirmDialog` plus password confirmation. After saving call `setUser(data.user)` so the header updates. Admins do not see the delete option.
* **Backend:** `PUT /api/users/profile`, `PUT /api/users/password`, `DELETE /api/users/profile` in `users.js`. E-mail and role cannot be changed there. New password follows the register rules and must differ from the old one. Deleting a customer needs the correct password; an admin cannot delete the account (403).
* **Database operations:** `UPDATE users SET ... WHERE id = ?` (only the signed-in user's id from `req.user.id`, never from the body), `UPDATE users SET password_hash`, `DELETE FROM users WHERE id = ?` (reservations, sessions and notifications cascade).
* **Tests:** `users.test.js`: profile update and validation; role and e-mail unchanged; password change needs the current password; account deletion removes the user and their data.

### M3 Notification centre (6 points, assigned to Melike)

* **Frontend:** `NotificationCenterPage.jsx`: "Mark as read" per item, "Mark all as read", delete with a small confirm, All and Unread tabs already exist. After every change call `notifyNotificationsChanged()` from `src/hooks/useUnreadCount.js` so the bell in the navbar updates immediately. Show a relative time and link a notification to its reservation when `reservationId` is set (use `paths.reservations`).
* **Backend:** `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`, `DELETE /api/notifications/:id` in `notifications.js`. A user can only touch their own rows (answer 404, not 403, for someone else's id so ids cannot be probed). The optional reminder generator in `server/services/accounts/reminders.js` creates one `reservation_reminder` per confirmed reservation starting within 24 hours. Inside its write transaction it locks each eligible reservation row by primary key with `SELECT ... FOR UPDATE`, then performs a locking current-read check for an existing reminder before inserting. Independent backend processes therefore serialize on the same reservation without taking a broad reservation-table lock. This provides cross-instance idempotency without changing the schema or existing notification types. Automatic scheduling is deferred because the server entry point is PM-owned.
* **Database operations:** `UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`, `UPDATE ... WHERE user_id = ? AND is_read = 0`, `DELETE FROM notifications WHERE id = ? AND user_id = ?`. Notifications are in-app only. Do not write text that suggests an e-mail or push message was sent.
* **Tests:** `notifications.test.js`: mark one, mark all, other user's notification gives 404, delete, and reminder generation without duplicates. Reminder concurrency is exercised both through one `DbService` and two independent instances sharing the isolated test database; repeated invocations and distinct reservations are checked.

### M4 Manage prices (6 points, assigned to Melike)

* **Frontend:** `ManagePricingPage.jsx`: enable "Change price" in a `Modal` (price per kWh, number input with step 0.01), plus a "Set price for whole station" action (station select and price) with a confirmation that lists how many chargers change. Table updates after saving.
* **Backend:** `PUT /api/admin/pricing/:chargerId` and `PUT /api/admin/pricing/station/:stationId` in `pricing.js`. Price is a number greater than 0 and at most 5 with at most 2 decimals. The station update is one transaction. Sessions that already started keep their stored `price_per_kwh` snapshot (Berfin writes that snapshot; do not touch `charging_sessions`).
* **Database operations:** `UPDATE chargers SET price_per_kwh = ? WHERE id = ?`, `UPDATE chargers SET price_per_kwh = ? WHERE station_id = ?`.
* **Tests:** `pricing.test.js` (new file, yours; it already has the list test): price change, negative and non-numeric rejected, station wide update, past session cost unchanged.

### M5 Station directory search and filters (7 points, assigned to Melike)

* **Frontend:** `StationDirectoryPage.jsx`: a filter bar with a search box (name or address), city select, connector select, minimum power select and an "available now" checkbox; sort (name, price, power); result count; a "No stations match" empty state with a **Reset filters** button. Keep the filter values in the URL (`useSearchParams`) so the page can be reloaded or shared. Debounce typing by about 300 ms.
* **Backend:** `GET /api/stations?q=&city=&connector=&minPower=&available=1` in `stations.js`; put the SQL in `server/queries/stations.js`. `q` matches name or address, case and accent insensitive (normalise in JavaScript, because a database `LIKE` does not fold Turkish `ı` and `İ` the same way everywhere). Validate `minPower` is a number and `connector` is one of the three allowed values (else 400).
* **Database operations:** `SELECT` with parameters and `HAVING`/`EXISTS` on chargers; no writes.
* **Tests:** `stations.test.js`: text search, connector and minimum power, city, available only.

### M6 Station details (3 points, assigned to Melike)

* **Frontend:** `StationDetailsPage.jsx`: each charger's "Find slots" shortcut uses `paths.availability(station.id, charger.id)`, so the shared availability page preselects and highlights that charger. The station-level "Check availability" action intentionally passes only the station. The "Reserve" action preselects its station and charger. The page shows opening hours, per-charger current availability and a map link built from the station coordinates; unknown or inactive stations show a clear not-found state.
* **Backend:** `GET /stations/:id` returns an `availableNow` boolean for each charger, using the same current-time rules as the M5 directory.
* **Database operations:** none.
* **Tests:** `stations.test.js` covers detail response fields, current-time availability for free, reserved, blocked, closed, future-opening and offline chargers, and missing/inactive stations.

### M7 Tests and documentation for your area (6 points, assigned to Melike)

* **Frontend:** Keep the file header comments of your files up to date. Delete every `StarterNotice` you replace.
* **Backend:** Keep `docs/developers/MELIKE.md` accurate if you change plans; tell the PM about contract changes before coding them.
* **Database operations:** none
* **Tests:** The Melike-owned `auth.test.js`, `users.test.js`, `notifications.test.js`, `stations.test.js` and `pricing.test.js` contain no remaining TODO tests. Negative cases cover current validation and authorization rules. Verified 12 December 2026: `npm test` reports 196 passed, 0 failed and 0 TODO across the repository.

## 4. Files and folders you own

You may create, edit and delete files in these places. Adding **new** files inside them is fine and expected.

* `src/features/auth/RegisterPage.jsx`
* `src/features/auth/LoginPage.jsx`
* `src/features/auth/routes.jsx`
* `src/features/profile/ProfilePage.jsx`
* `src/features/notifications/NotificationCenterPage.jsx`
* `src/features/stations/StationDirectoryPage.jsx`
* `src/features/stations/StationDetailsPage.jsx`
* `src/features/stations/routes.jsx`
* `src/features/admin/pricing/ManagePricingPage.jsx`
* `src/components/StationCard.jsx`
* `server/routes/auth.js`
* `server/routes/users.js`
* `server/routes/notifications.js`
* `server/routes/stations.js`
* `server/routes/pricing.js`
* `server/queries/users.js`
* `server/queries/notifications.js`
* `server/queries/stations.js`
* `server/services/accounts/, server/services/catalog/`
* `server/tests/auth.test.js, users.test.js, notifications.test.js, stations.test.js, pricing.test.js`

`ownership.json` is the source of truth; `npm run check:ownership` enforces it.

## 5. What to implement in every file

| File | What to do |
| --- | --- |
| `src/features/auth/RegisterPage.jsx` | Enable the form, validation, submit, error mapping (M1) |
| `src/features/auth/LoginPage.jsx` | Keep working. Optional: "remember me" is NOT needed. Show a friendly message after too many failures if you add throttling |
| `src/features/auth/routes.jsx` | Already registers `/login` and `/register`; normally unchanged |
| `src/features/profile/ProfilePage.jsx` | Editing, password and delete cards (M2) |
| `src/features/notifications/NotificationCenterPage.jsx` | Read, read all, delete, links (M3) |
| `src/features/admin/pricing/ManagePricingPage.jsx` | Price modal and station wide price (M4) |
| `src/features/stations/StationDirectoryPage.jsx` | Filters, URL state, reset (M5) |
| `src/components/StationCard.jsx` | Show connector chips and "n of m ready" (M5). Keep the existing props working |
| `src/features/stations/StationDetailsPage.jsx` | Availability shortcut, hours, map link (M6) |
| `server/routes/auth.js` | `POST /register`, optional throttling (M1) |
| `server/routes/users.js` | Profile, password, delete (M2) |
| `server/routes/notifications.js` | Mark read, read all, delete (M3) |
| `server/routes/pricing.js` | Price updates (M4) |
| `server/routes/stations.js` | Query parameters (M5) |
| `server/queries/users.js` | Add `createUser`, `updateUser`, `changePassword`, `deleteUser` (or put them in `server/services/accounts/`) |
| `server/queries/notifications.js` | Add `markRead`, `markAllRead`, `deleteNotification` |
| `server/queries/stations.js` | Filter SQL (M5) |
| `server/services/accounts/, server/services/catalog/` | New files for business logic, the price rules and the optional reminder job |
| `server/tests/auth.test.js, users.test.js, notifications.test.js, stations.test.js, pricing.test.js` | Regression and edge-case coverage for M1–M6 (M7) |
| `docs/developers/MELIKE.md` | This guide (the PM copies it from `DEVELOPER_README.md`) |

## 6. React components you build or change

| Component | Props | State |
| --- | --- | --- |
| `RegisterPage` | none (route component) | `values`, `errors`, `submitting`, `serverError`; `useAuth().register` |
| `ProfileForm` (new, in `features/profile/`) | `user`, `onSaved(user)` | `values`, `errors`, `saving` |
| `PasswordForm` (new) | `onDone` | `values`, `errors`, `saving` |
| `NotificationItem` (new, in `features/notifications/`) | `notification`, `onRead(id)`, `onDelete(id)` | none (stateless) |
| `PriceForm` (new, in `features/admin/pricing/`) | `charger` or `station`, `onSubmit`, `onCancel` | `price`, `error` |
| `StationDirectoryPage` | none | `filters` (from the URL), `useAsync` result |
| `StationFilters` (new, in `features/stations/`) | `values`, `cities`, `onChange(values)`, `onReset` | local text input value (debounced) |
| `StationCard` (shared, yours) | `station` | none |
| `StationDetailsPage` | none (reads `:id` from the URL) | `useAsync` result |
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

Exact request and response shapes and current endpoint status are in `docs/API_CONTRACTS.md`. The documented endpoints are implemented; verify behavior with the corresponding server tests.

| Method | Path | Access | Feature |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | public | M1 |
| PUT | `/api/users/profile` | user | M2 |
| PUT | `/api/users/password` | user | M2 |
| DELETE | `/api/users/profile` | customer | M2 |
| PATCH | `/api/notifications/:id/read` | user | M3 |
| PATCH | `/api/notifications/read-all` | user | M3 |
| DELETE | `/api/notifications/:id` | user | M3 |
| PUT | `/api/admin/pricing/:chargerId` | admin | M4 |
| PUT | `/api/admin/pricing/station/:stationId` | admin | M4 |
| GET | `/api/stations?q&city&connector&minPower&available` | public | M5 |

## 9. Database CRUD operations

Schema: `docs/DATABASE.md`. You do **not** change the schema; ask the PM.

| Table | Create | Update | Delete | Read |
| --- | --- | --- | --- | --- |
| users | register | profile and password changes, `GET /me` | delete account | login lookup |
| chargers (price column only) | no | M4 | no | pricing list (exists) |
| notifications | welcome message (optional) | mark read | delete | list, count (exist) |
| stations, chargers | no (Eda) | no | no | M5, M6 |

All database calls are awaited, all writes go through `db.write(async (tx) => ...)`, all values through `?` parameters. See [DATABASE.md](../DATABASE.md).

## 10. Step by step development checklist

The project must be finished in **one week**. The days below are your plan; if a day slips, tell the PM the same day.

1. [ ] **Day 1:** Setup (see `START_HERE.md`). Run the app, sign in as the customer and the admin, click through your pages and read the `StarterNotice` boxes: they are your to-do list. Read `docs/API_CONTRACTS.md` (auth, users, notifications, stations, pricing) and `docs/DATABASE.md`. Read one finished example end to end: login (`LoginPage.jsx`, `auth.js` login handler, `auth.test.js`). Then **M1 Register:** write the failing tests first, then the API, then the form. Check in the browser and with a wrong input. Commit.
2. [ ] **Day 2:** **M3 Notification centre:** API, then page changes, then the bell sync. Commit. Open the first pull request (M1 and M3).
3. [ ] **Day 3:** **M2 Profile:** API, forms, tests. Commit.
4. [ ] **Day 4:** **M4 Prices:** routes, modal, tests in `pricing.test.js`. Commit.
5. [ ] **Day 5:** **M5 Station directory:** API filters first with tests, then the filter bar and URL state. Commit.
6. [ ] **Day 6:** **M6 Station details**, then **M7:** turn every remaining `test.todo` of your files into a real test or remove it with a reason in the pull request.
7. [ ] **Day 7:** Delete the `StarterNotice` of each finished page; run `npm test`, `npm run build`, `npm run check:ownership`. Walk through all your screens once after `npm run db:reset`. Open the last pull request (see section 15), including screenshots.

## 11. Acceptance criteria

* **M1 Register:** A new person registers, lands on the customer dashboard and can sign in again later. Every invalid input shows a clear message beside the field. The database never contains a plain text password. `/api/auth/register` with `"role":"admin"` still creates a customer.
* **M2 Profile, password and account deletion:** Changes persist after reload and after a server restart. A wrong current password is rejected with a field message. A deleted account can no longer sign in.
* **M3 Notification centre:** The red bell counter and the list always agree, also after reload and after a server restart. Another account never sees or changes these rows.
* **M4 Manage prices:** The new price shows on the station details page and in the reservation summary right away; invalid prices are refused with a clear message.
* **M5 Station directory search and filters:** Every filter combination returns the right stations, the URL reflects the filters, reset restores the full list.
* **M6 Station details:** A customer can go from a charger row straight to its free slots.
* **M7 Tests and documentation for your area:** `npm test` shows 0 todo and 0 fail for your five test files.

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
git switch dev/melike-sahin
npm ci
npm run dev        # API http://localhost:3001, web app http://localhost:5173
```

Sign in with the demo accounts from the README (customer `ayse@voltflow.demo` / `Customer123!`, admin `admin@voltflow.demo` / `Admin123!`). If the demo data looks old or you changed the schema after a pull, stop the server and run `npm run db:reset`. Windows PowerShell: the same commands, see `docs/SETUP_WINDOWS.md` if `npm` is blocked.

## 14. How to commit and push

Work only on `dev/melike-sahin`. Never commit to `main`, never force-push.

```bash
git switch dev/melike-sahin
git fetch origin
git merge origin/main          # do this every day; there should be no conflicts
# ... work ...
npm test
npm run check:ownership
git add <files you changed>    # not "git add ." blindly: look at "git status" first
git commit -m "Reservations: reject overlapping slots with 409"
git push -u origin dev/melike-sahin    # first push; later just "git push"
```

Commit message: one short line in the imperative, starting with the feature name. Commit small and often (one rule or one screen per commit). Do not commit `data/*.db`, `node_modules/`, `dist/` or `.env` files (they are git-ignored; if `git status` shows them, stop and ask the PM).

## 15. How to open a pull request

1. Make sure `main` is merged into your branch, then run `npm test`, `npm run build`, `npm run check:ownership`: all must pass.
2. Remove this personal guide from the final pull request so the three guides cannot collide: `git rm DEVELOPER_README.md`, commit. (Your guide stays in `docs/developers/` on `main`.)
3. `git push`, then on GitHub choose **Compare and pull request**, base `main`, compare `dev/melike-sahin`.
4. Fill in the template: what you built (feature rows), how you tested, screenshots, which `test.todo` became real tests, which `StarterNotice` you removed.
5. Ask the PM (Ezgi) to review. Answer comments with new commits on the same branch. The PM merges.
6. After the merge: `git fetch origin && git merge origin/main`.

You can open several smaller pull requests (one per feature row) instead of one big one. That is encouraged. Only the last one needs step 2.

## 16. Files you must not edit

`npm run check:ownership` fails if your branch changes any of these:

* **Other developers' feature folders and routes** (see `ownership.json`).
* **PM owned shared files:** `package.json`, `package-lock.json`, `vite.config.js`, `index.html`, `.github/*`, `ownership.json`, `scripts/*`, `shared/*`, `server/index.js`, `server/app.js`, `server/config.js`, `server/db/*` (schema, seed, init, database layer), `server/lib/*`, `server/routes/index.js`, `src/App.jsx`, `src/main.jsx`, `src/routes/*`, `src/layouts/*`, `src/context/*`, `src/hooks/*`, `src/lib/*`, `src/styles/*`, `src/pages/*`, and every shared component that is not listed in your section.
* **Root documents and `docs/*`** except your own guide. API changes go through the PM (`docs/API_CONTRACTS.md`).

Your own area (see the table in section 4) is the only code you edit. Station create, update and delete (the admin side of stations) belong to Eda: you only read stations.

**Need a change in a PM file?** (new dependency, new column, new shared component, new route path, a new `paths` helper.) Message the PM with the exact change and why. The PM commits it to `main` in a small commit; you then `git merge origin/main`. Do not work around it by copying the file.

## 17. Dependencies on other developers

* **You depend on nobody.** Everything you need (users, notifications helper, demo data, shared components) is on `main`.
* **Berfin and Eda depend on you only through `createNotification(tx, ...)`** in `server/lib/notifications.js`, which already exists and is owned by the PM. You do not need to change it. If you want a new notification type, ask the PM (it needs a schema change).
* **Eda's station administration** changes the stations your directory shows; test that new, edited and inactive stations appear correctly there.
* **Berfin's charging sessions** snapshot the price you edit (M4) when a session starts.
* **Berfin's availability page** is where your "Check availability" button (M6) leads.

## 18. Definition of Done

A feature row is done when **all** of this is true:

* It works in Chrome and Edge with no console errors and no broken buttons.
* The server validates every input (type, length, range) and checks authentication and ownership/role; errors use the standard format from `docs/API_CONTRACTS.md`; SQL uses `?` parameters only.
* The screen has loading, empty, error and success states; destructive actions use `ConfirmDialog`; results are shown with `Toast`; form errors appear next to the field.
* It is keyboard usable: labels on inputs, visible focus, buttons are real `<button>`s.
* The matching `test.todo` lines are real, passing tests, and every rule you added has a test.
* The `StarterNotice` for that feature is deleted, disabled buttons are enabled, and no stale `TODO` comment is left.
* `npm test`, `npm run build` and `npm run check:ownership` pass.
* Registration, profile, directory and price pages show helpful messages for every invalid input and for every server error (including 409).
* You can explain every line you submit. The professor grades understanding, and plagiarism is penalised.
