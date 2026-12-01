# Start here, Eda

This guide is for **Türkan Eda Uluçay** on **Windows**. It assumes you have never used Git, Node or a terminal for a project like this. Follow it from top to bottom. Do not skip steps. If something does not work, go to section 10 and send Ezgi the message from there.

Your branch: `dev/turkan-eda-ulucay`. Your area: station, charger and reservation administration, usage statistics, the charging page and the dashboards.

You build the admin tools (stations, chargers, time blocks, reservations, statistics), the charging page where a customer starts and follows a charging session, and the two dashboards. The charging engine behind the page is built by Berfin. Everything about charging is simulated: no real car or charger is connected.

After you finish this guide, the long file `DEVELOPER_README.md` is your detailed reference (it has the exact rules for every feature). This file is the quick start.

## 1. Words you will see

| Word | Meaning |
| --- | --- |
| Repository (repo) | The project folder on GitHub with all files and all history. |
| Branch | Your own copy of the work. You change files only on your branch (`dev/turkan-eda-ulucay`). `main` is the shared, finished version, and only Ezgi changes it. |
| Commit | A saved step of your work with a short message, like a save point in a game. |
| Push | Send your commits from your PC to GitHub. |
| Pull request (PR) | A request to put your finished work into `main`. Ezgi reviews it. |
| Terminal | A window where you type commands. On this PC it is **PowerShell**. |
| Node.js / npm | Node runs JavaScript outside the browser. npm installs the libraries the project needs. |
| API | The server part. The screen asks the API for data (for example "give me all stations"). |
| React component | A piece of the screen written in a `.jsx` file. |
| Test | A small program that checks that our code works. `npm test` runs all of them. |

### Versions we all use

The three developers and Ezgi use the same versions, so we do not get "it works on my PC" problems.

| Tool | Version | How to check |
| --- | --- | --- |
| Node.js | **22** (22.12 or newer, never 23 or newer) | `node -v` shows `v22.x.x` |
| npm | **10** (comes with Node 22) | `npm -v` shows `10.x.x` |
| Git | 2.30 or newer | `git --version` |
| GitHub CLI | latest | `gh --version` |
| VS Code | latest | open it |
| Browser | latest Chrome or Edge | open it |

The project does not need Docker, a database program or any compiler. The database is a file inside the project folder that the app creates for you.

## 2. Install the tools (about 30 minutes, once)

Do the steps in this order. After each tool, close PowerShell and open it again so it can find the new tool.

### 2.1 Git

1. Open https://git-scm.com/download/win and download **64-bit Git for Windows Setup**.
2. Run it. Click **Next** on every page and **Install** at the end. The default answers are fine.
3. Open a new PowerShell and type:

```powershell
git --version
```

You should see `git version 2.xx.x`. Any 2.30 or newer is fine.

### 2.2 Node.js 22

Node.js runs our server and our build tools. **We all use Node 22.** Node 23, 24 and newer are too new: the project stops with "Unsupported engine".

1. Open https://nodejs.org/en/download/archive
2. Click the newest version that starts with **v22** (for example v22.xx.x).
3. Download **Windows Installer (.msi)** for 64-bit.
4. Run it. Click **Next**. On the page "Tools for Native Modules" do **not** tick the box (we do not need it). Click **Install**.
5. Open a new PowerShell and type:

```powershell
node -v
npm -v
```

`node -v` must start with `v22.` and `npm -v` must start with `10.`. If you see another number, you downloaded the wrong version: uninstall Node (Settings > Apps) and do the steps again.

**If PowerShell shows red text "running scripts is disabled" when you type `npm`:** type this line once, press Enter, and then repeat your npm command. It only works in that window and changes nothing else on your PC.

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
```

### 2.3 GitHub CLI (the tool that logs you in to GitHub)

1. Open https://cli.github.com and click **Download for Windows**.
2. Run the installer with the default answers.
3. Open a new PowerShell and type `gh --version`. You should see a version number.

### 2.4 Visual Studio Code (your editor)

1. Open https://code.visualstudio.com and click **Download for Windows**.
2. Run the installer. Keep **Add to PATH** ticked.
3. Open VS Code once. Optional: in the left bar open **Extensions** (four small squares) and install **ES7+ React/Redux/React-Native snippets**. It saves typing.

### 2.5 Chrome

Use the latest Google Chrome (or Microsoft Edge). Press **F12** in the browser to open DevTools. You will use it a lot.

## 3. Log in to GitHub and set your name (once)

1. Ezgi invited you to the repository. Check the e-mail of your GitHub account for **"Invitation to collaborate"** and click **Accept invitation**. No e-mail? Open https://github.com/Ezgikalfaoglu/voltflow-ev-charging while signed in to GitHub. If you see "404", the invitation is missing: message Ezgi with your GitHub user name.
2. Press the Windows key, type **PowerShell** and press Enter. Use the normal one, not "Run as administrator".
3. Type this and press Enter:

```powershell
gh auth login
```

4. Choose, with the arrow keys and Enter: **GitHub.com**, then **HTTPS**, then answer **Y** to "Authenticate Git with your GitHub credentials", then **Login with a web browser**.
5. The terminal shows an 8 character code. Press Enter, your browser opens, type the code, and click **Authorize**. When the terminal says "Logged in as ...", you are done.
6. Tell Git who you are. Use your real name and the e-mail of your GitHub account:

```powershell
git config --global user.name "Türkan Eda Uluçay"
git config --global user.email "your-github-email@example.com"
git config --global core.editor "code --wait"
```

The last line makes Git use VS Code when it needs you to type a text, so you never land in a confusing black editor.

## 4. Download the project (once)

Do **not** put the project inside a OneDrive folder. On many Windows PCs the Documents and Desktop folders are inside OneDrive. Syncing thousands of small files breaks things. Use a simple folder of your own:

```powershell
mkdir C:\dev
cd C:\dev
gh repo clone Ezgikalfaoglu/voltflow-ev-charging
cd voltflow-ev-charging
git switch dev/turkan-eda-ulucay
git branch --show-current
```

The last command must print `dev/turkan-eda-ulucay`. If it prints anything else, stop and send Ezgi a message.

Open the project in VS Code:

```powershell
code .
```

If VS Code asks "Do you trust the authors of this folder?", click **Yes, I trust the authors**.

## 5. Run the app for the first time

In VS Code open a terminal: menu **Terminal > New Terminal**. It opens inside the project folder. Type:

```powershell
npm ci
```

This downloads the libraries. It takes 1 to 3 minutes and may print yellow warnings. Warnings are fine. Red lines that say `npm ERR!` are not: go to section 10.

Then start the app:

```powershell
npm run dev
```

After a few seconds you see two lines: `VoltFlow API listening on http://localhost:3001` and `Local: http://localhost:5173/`. If Windows shows a Firewall window, click **Allow** or **Cancel**, both work because everything stays on your PC.

Open **http://localhost:5173** in Chrome. Sign in with a demo account:

| Role | E-mail | Password |
| --- | --- | --- |
| Customer | `ayse@voltflow.demo` | `Customer123!` |
| Admin | `admin@voltflow.demo` | `Admin123!` |

The app is running. To stop it, click in the terminal and press **Ctrl + C**. Leave it running while you work: when you save a file, the browser updates by itself.

You need a **second terminal** for Git commands and tests. In VS Code click the **+** at the top right of the terminal panel.

If you ever want fresh demo data: stop the app, then run `npm run db:reset`.

## 6. How the project is organised

You only need to know the folders you will use.

| Folder | What is inside |
| --- | --- |
| `src/features/...` | The pages (screens). Each page is one `.jsx` file. |
| `src/components/` | Small shared screen pieces (buttons, cards, tables). |
| `server/routes/` | The API addresses, for example `POST /api/reservations`. |
| `server/queries/` | The database commands (SQL). |
| `server/services/` | The rules ("business logic"). New files you create go here. |
| `server/tests/` | The tests. Many contain `test.todo(...)`: these are tests waiting for you to write them. |
| `docs/` | Read only. `API_CONTRACTS.md` says what each API must return. |
| `shared/` | Code used by both screen and server. Read only. |

**The most important rule:** every file has one owner. You may change only your own files. The command `npm run check:ownership` tells you if you touched someone else's file. If you need a change in a file that is not yours, message Ezgi with the exact change.

The full list of your files is in `DEVELOPER_README.md`, section 4. The app also has a new look (navy and green, with little animated charging attendants). Ezgi made it. Please keep the styles and the `Attendant` pictures when you change a page.

Yellow boxes on the pages ("Starter screen") show what is missing. When you finish a page, delete its yellow box (`StarterNotice` in the code).

## 7. Your work, step by step

Do the steps in this order (the day table above shows when). Finish one step completely (works in the browser, tests pass, committed) before you start the next one. The letters like B2 or M5 are the feature names in `DEVELOPER_README.md`, where the exact rules are.

**The whole project must be finished in one week.** This is your plan:

| Day | What |
| --- | --- |
| Day 1 | Setup (section 2 to 5), read this file and `DEVELOPER_README.md`. Step 1 (look around) and start step 2 (Manage stations). |
| Day 2 | Finish step 2. Open your first pull request. |
| Day 3 | Step 3 (Manage chargers). |
| Day 4 | Step 4 (Time slot blocks) and step 5 (Manage reservations). |
| Day 5 | Step 6 (Statistics). Then `git merge origin/main`: Berfin's charging engine should be there. Start step 7 (Charging page). |
| Day 6 | Finish step 7. Step 8 (Dashboards). |
| Day 7 | Bug fixes only. Delete the yellow boxes, run all checks, last pull request. |

If you fall behind, tell Ezgi the same day (not on Day 7).

### Step 1: Look around

* **Files:**
  * (read only)
* **What to do:** Sign in as the admin (admin@voltflow.demo) and as Ayşe (ayse@voltflow.demo). Open every admin page, the Charging page and the Dashboard. The yellow boxes on each page are the to-do list of the team.
* **How to check:** In VS Code use the search icon in the left bar (or press Ctrl + Shift + F) and search for `StarterNotice` to see all of them.

### Step 2: E1 Manage stations

* **Files:**
  * `src/features/admin/stations/ManageStationsPage.jsx`
  * `src/features/admin/stations/StationForm.jsx` (new file)
  * `server/routes/adminStations.js`
  * `server/services/admin/stations.js` (new file)
  * `server/tests/adminStations.test.js`
* **What to do:** Admin can create, edit and delete stations with a pop-up form. A station with reservations cannot be deleted (the server answers 409 and the screen explains why).
* **How to check:** Sign in as admin and try create, edit and delete. Commit after each one. Run `npm test`.
* Then commit (see section 8).

### Step 3: E2 Manage chargers

* **Files:**
  * `src/features/admin/chargers/ManageChargersPage.jsx`
  * `src/features/admin/chargers/ChargerForm.jsx` (new file)
  * `server/routes/adminChargers.js`
  * `server/services/admin/chargers.js` (new file)
  * `server/tests/adminOps.test.js`
* **What to do:** Admin can create, edit and delete chargers and change their status. A charger with reservations cannot be deleted.
* **How to check:** Sign in as admin and try every button. Run `npm test`.
* Then commit (see section 8).

### Step 4: E3 Time slot blocks

* **Files:**
  * `src/features/admin/chargers/BlockTimeDialog.jsx` (new file)
  * `server/routes/adminChargers.js`
  * `server/tests/adminOps.test.js`
* **What to do:** Admin can block a time window for a charger and remove the block again. A block over an existing reservation is refused (409) and the dialog lists that reservation.
* **How to check:** Block a window, then sign in as Ayşe and check that the slot is shown as blocked. Run `npm test`.
* Then commit (see section 8).

### Step 5: E4 Manage reservations (admin)

* **Files:**
  * `src/features/admin/reservations/ManageReservationsPage.jsx`
  * `server/routes/adminReservations.js`
  * `server/services/admin/reservations.js` (new file)
  * `server/tests/adminOps.test.js`
* **What to do:** Admin can cancel or complete a reservation. The customer gets a notification.
* **How to check:** Cancel a reservation as admin, then sign in as Ayşe and look at her notifications.
* Then commit (see section 8).

### Step 6: E5 Usage statistics

* **Files:**
  * `src/features/admin/analytics/UsageStatisticsPage.jsx`
  * `src/components/BarChart.jsx` (extend carefully, keep its props)
  * `server/routes/analytics.js`
  * `server/queries/analytics.js`
  * `server/services/analytics/usage.js` (new file)
* **What to do:** Reports per station, per hour and per day for a date range, with a CSV download.
* **How to check:** Change the date range and check that the numbers and the chart change. Open the CSV in Excel.
* Then commit (see section 8).

### Step 7: E6 Charging page (screen)

* **Files:**
  * `src/features/charging/ChargingSessionPage.jsx`
  * `src/features/charging/SessionSummary.jsx` (new file)
  * `src/components/ChargingProgress.jsx` (small changes only)
* **What to do:** Add Start and Stop buttons, update the numbers every 2 seconds, show a summary at the end. Stop the timer when the user leaves the page. This needs Berfin's charging engine: run `git merge origin/main` first and check that the API answers.
* **How to check:** Open the page, start a session, then leave the page and look at the Network tab in Chrome DevTools (F12): requests must stop.
* Then commit (see section 8).

### Step 8: E7 Dashboards

* **Files:**
  * `src/features/dashboard/CustomerDashboardPage.jsx`
  * `src/features/admin/dashboard/AdminDashboardPage.jsx`
* **What to do:** Customer dashboard: running session shortcut, notifications, totals of this month. Admin dashboard: charging now and chargers that need attention. Do this last because it uses the work above.
* **How to check:** Look at both dashboards with demo data.
* Then commit (see section 8).

## 8. Every day: the same routine

**Start of the day** (the app must be stopped, and your work saved or committed):

```powershell
git switch dev/turkan-eda-ulucay
git fetch origin
git merge --no-edit origin/main
```

`git merge --no-edit origin/main` brings Ezgi's latest changes into your branch. If the package list changed, also run `npm ci`.

**While you work:** run `npm run dev`, save files with **Ctrl + S**, look at the browser.

**Before every commit:**

```powershell
npm test
npm run check:ownership
```

Both must finish without red errors (`todo` lines in the test output are normal).

**Commit and push** (do this after every small piece of work, at least once per day):

```powershell
git status
git add -A
git commit -m "Add start and stop buttons to the charging page"
git push origin dev/turkan-eda-ulucay
```

`git status` shows what changed. Check the list: you should see only your own files. A good commit message says what you did in one sentence.

**Never do these:**

* Never work on `main`. Check with `git branch --show-current` before you start.
* Never use `git push --force` or `git reset --hard`.
* Never edit files that are not yours.
* Never add passwords or keys to the code.
* Do not delete the `data` folder or commit `node_modules` (Git already ignores them).

## 9. When your work is finished: pull request

1. Delete the yellow `StarterNotice` boxes of finished pages.
2. Remove the two helper files and commit:

```powershell
git rm DEVELOPER_README.md START_HERE.md
git commit -m "Remove personal guides before pull request"
git push origin dev/turkan-eda-ulucay
```

3. Run `npm test`, `npm run build` and `npm run check:ownership`. All three must pass.
4. Open https://github.com/Ezgikalfaoglu/voltflow-ev-charging, click the yellow **Compare & pull request** button, fill in the template (what you built, how you tested, screenshots), and click **Create pull request**.
5. Wait for the green check from the automatic tests (CI). Ezgi will review. If she asks for changes, make them on the same branch and push again. The PR updates by itself.

Merge order in the team: there is no fixed order, except that Berfin's "charging engine" pull request goes first. Everybody else merges as soon as their pull request is green.

## 10. If something goes wrong

| Problem | What to do |
| --- | --- |
| `npm : File ... cannot be loaded because running scripts is disabled` | Type `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned` and press Enter. Then repeat the command. Or type `npm.cmd` instead of `npm`. |
| `'git' is not recognized` or `'node' is not recognized` | Close PowerShell and open a new one. Still the same: install the tool again (section 2). |
| `Unsupported engine` | Your Node is not version 22. Check `node -v`, then install v22 from the archive page (section 2.2). |
| `EADDRINUSE` (port 3001 or 5173 in use) | Another copy of the app is still running. Close other terminals with the app (Ctrl + C). Or find it: `netstat -ano | findstr :3001`, then `Stop-Process -Id <number>`. |
| "The database is already in use by another VoltFlow server" | The app is running twice. Stop the other one with Ctrl + C. |
| Strange old data or "schema version" message | Stop the app and run `npm run db:reset`. |
| `git push` says "rejected" | Someone changed the branch. Run `git fetch origin`, then `git merge --no-edit origin/dev/turkan-eda-ulucay`, then push again. If you do not understand the message, stop and ask Ezgi. |
| Git says "CONFLICT" after `git merge origin/main` | Do not panic and do not delete anything. Type `git merge --abort`. That puts everything back. Then message Ezgi. |
| A screen full of `~` characters appears (Vim editor) | Press **Esc**, type `:wq` and press Enter. Then run `git config --global core.editor "code --wait"`. |
| Warnings about "LF will be replaced by CRLF" | Normal on Windows. Ignore them. |
| `npm ci` is very slow | The antivirus checks every file. Wait. Do not turn the antivirus off. |
| White page in the browser | Open DevTools (F12), tab **Console**, and copy the red text. Also check the terminal where `npm run dev` runs. |

### What to send Ezgi when you are stuck

Do not worry about asking. A good message saves time:

1. What you wanted to do (for example "start the app").
2. The exact command you typed.
3. The **full** red error text (copy and paste it, or send a screenshot of the whole terminal).
4. The output of `node -v` and `git branch --show-current`.

## 11. Checklist for the first day

* [ ] I accepted the GitHub invitation.
* [ ] `node -v` shows v22 and `npm -v` shows 10.
* [ ] `gh auth login` worked and `git config --global user.name` shows my name.
* [ ] I cloned the project and `git branch --show-current` shows `dev/turkan-eda-ulucay`.
* [ ] `npm ci` finished and `npm run dev` shows the app at http://localhost:5173.
* [ ] I signed in as the customer and as the admin.
* [ ] `npm test` runs without red errors.
* [ ] I read section 3 of `DEVELOPER_README.md` (my features) and I know my first step.
