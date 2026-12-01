# Start here, Berfin

This guide is for **Berfin Özçelik** on **macOS**. It assumes you have never used Git, Node or a terminal for a project like this. Follow it from top to bottom. Do not skip steps. If something does not work, go to section 10 and send Ezgi the message from there.

Your branch: `dev/berfin-ozcelik`. Your area: charging engine, availability, reservations.

You build the simulated charging engine first (other people need it), and then the customer booking journey: see which time slots are free, book one without double booking, and cancel it. The booking rules must be exact, so tests matter a lot.

After you finish this guide, the long file `DEVELOPER_README.md` is your detailed reference (it has the exact rules for every feature). This file is the quick start.

## 1. Words you will see

| Word | Meaning |
| --- | --- |
| Repository (repo) | The project folder on GitHub with all files and all history. |
| Branch | Your own copy of the work. You change files only on your branch (`dev/berfin-ozcelik`). `main` is the shared, finished version, and only Ezgi changes it. |
| Commit | A saved step of your work with a short message, like a save point in a game. |
| Push | Send your commits from your PC to GitHub. |
| Pull request (PR) | A request to put your finished work into `main`. Ezgi reviews it. |
| Terminal | A window where you type commands. On this PC it is **Terminal**. |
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

Your Mac needs **macOS 13 or newer**. If it is older, tell Ezgi before you start. Do the steps in this order. After each tool, close Terminal and open it again so it can find the new tool.

### 2.1 Git

1. Open Terminal and type:

```bash
git --version
```

2. If you see `git version 2.xx.x`, you are done. Any 2.30 or newer is fine.
3. If macOS opens a window that asks to install the **command line developer tools**, click **Install** and wait (it can take 10 minutes). Then type `git --version` again.

### 2.2 Node.js 22

Node.js runs our server and our build tools. **We all use Node 22.** Node 23, 24 and newer are too new: the project stops with "Unsupported engine".

1. Open https://nodejs.org/en/download/archive
2. Click the newest version that starts with **v22** (for example v22.xx.x).
3. Download **macOS Installer (.pkg)**. It works on both Apple Silicon (M1, M2, M3) and Intel Macs.
4. Open the file and click **Continue** until the end. Type your Mac password when it asks.
5. Open a new Terminal and type:

```bash
node -v
npm -v
```

`node -v` must start with `v22.` and `npm -v` must start with `10.`. If you see another number, install the v22 package again from the archive page.

### 2.3 GitHub CLI (the tool that logs you in to GitHub)

1. Open https://cli.github.com and click **Download for macOS**.
2. Open the file and follow the installer with the default answers.
3. Open a new Terminal and type `gh --version`. You should see a version number.

### 2.4 Visual Studio Code (your editor)

1. Open https://code.visualstudio.com and click **Download Mac Universal**.
2. Open the downloaded zip, drag **Visual Studio Code** into the **Applications** folder, and open it once.
3. Press **Cmd + Shift + P**, type **shell command** and choose **Shell Command: Install 'code' command in PATH**. This lets you type `code .` in Terminal later.
4. Optional: install the extension **ES7+ React/Redux/React-Native snippets** (Extensions icon in the left bar).

### 2.5 Chrome

Use the latest Google Chrome (or Microsoft Edge). Press **Cmd + Option + I** in the browser to open DevTools. You will use it a lot.

## 3. Log in to GitHub and set your name (once)

1. Ezgi invited you to the repository. Check the e-mail of your GitHub account for **"Invitation to collaborate"** and click **Accept invitation**. No e-mail? Open https://github.com/Ezgikalfaoglu/voltflow-ev-charging while signed in to GitHub. If you see "404", the invitation is missing: message Ezgi with your GitHub user name.
2. Press **Cmd + Space**, type **Terminal** and press Enter.
3. Type this and press Enter:

```bash
gh auth login
```

4. Choose, with the arrow keys and Enter: **GitHub.com**, then **HTTPS**, then answer **Y** to "Authenticate Git with your GitHub credentials", then **Login with a web browser**.
5. The terminal shows an 8 character code. Press Enter, your browser opens, type the code, and click **Authorize**. When the terminal says "Logged in as ...", you are done.
6. Tell Git who you are. Use your real name and the e-mail of your GitHub account:

```bash
git config --global user.name "Berfin Özçelik"
git config --global user.email "your-github-email@example.com"
git config --global core.editor "code --wait"
```

The last line makes Git use VS Code when it needs you to type a text, so you never land in a confusing black editor.

## 4. Download the project (once)

Do **not** put the project inside iCloud Drive. If iCloud is on, the Documents and Desktop folders may be synced. Syncing thousands of small files breaks things. Use a simple folder of your own:

```bash
mkdir -p ~/dev
cd ~/dev
gh repo clone Ezgikalfaoglu/voltflow-ev-charging
cd voltflow-ev-charging
git switch dev/berfin-ozcelik
git branch --show-current
```

The last command must print `dev/berfin-ozcelik`. If it prints anything else, stop and send Ezgi a message.

Open the project in VS Code:

```bash
code .
```

If VS Code asks "Do you trust the authors of this folder?", click **Yes, I trust the authors**.

## 5. Run the app for the first time

In VS Code open a terminal: menu **Terminal > New Terminal**. It opens inside the project folder. Type:

```bash
npm ci
```

This downloads the libraries. It takes 1 to 3 minutes and may print yellow warnings. Warnings are fine. Red lines that say `npm ERR!` are not: go to section 10.

Then start the app:

```bash
npm run dev
```

After a few seconds you see two lines: `VoltFlow API listening on http://localhost:3001` and `Local: http://localhost:5173/`. If macOS asks "Do you want the application node to accept incoming network connections?", click **Allow** or **Deny**, both work because everything stays on your Mac.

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
| Day 1 | Setup (section 2 to 5), read this file and `DEVELOPER_README.md`. Step 1 (look around) and the first half of step 2 (charging maths with tests). |
| Day 2 | Finish step 2 and step 3 (completion). **Open the pull request "charging engine" at the end of the day.** Eda needs it. |
| Day 3 | Step 4 (availability grid), server side first, then the screen. |
| Day 4 | Finish step 4. Start step 5 (create reservation, server side). |
| Day 5 | Finish step 5 (screen). Start step 6 (alternative slots, server side). |
| Day 6 | Finish step 6 (dialog). Step 7 (My reservations). |
| Day 7 | Bug fixes only. Delete the yellow boxes, run all checks, last pull request. |

If you fall behind, tell Ezgi the same day (not on Day 7).

### Step 1: Look around

* **Files:**
  * (read only)
* **What to do:** Sign in as Ayşe (ayse@voltflow.demo). Click Charging, Find stations, Check availability, New reservation and My reservations. The yellow boxes on each page are the to-do list of the team.
* **How to check:** In VS Code use the search icon in the left bar (or press the search shortcut: Cmd + Shift + F) and search for `StarterNotice` to see all of them.

### Step 2: B5 Charging engine (server)

* **Files:**
  * `server/services/charging/simulate.js` (new file)
  * `server/services/charging/simulate.test.js` (new file)
  * `server/services/charging/sessions.js` (new file)
  * `server/routes/chargingSessions.js`
  * `server/queries/sessions.js`
  * `server/tests/chargingSessions.test.js`
* **What to do:** Write small functions that calculate energy, cost and progress from the elapsed time, and test them first. Then add the three endpoints: start, stop and progress. Tip: `SIM_SPEED=600 npm run dev` makes a session finish in about a minute while you test.
* **How to check:** Run `npm test`. Your new tests must be green.
* Then commit (see section 8).

### Step 3: B6 Completion and notification (server)

* **Files:**
  * `server/services/charging/sessions.js`
  * `server/tests/chargingSessions.test.js`
* **What to do:** When progress reaches 100 percent the session becomes completed and one notification is created, exactly once. Then open the pull request "charging engine".
* **How to check:** A test finishes a session twice and checks that only one notification exists.
* Then commit (see section 8).

### Step 4: B1 Availability grid

* **Files:**
  * `server/queries/availability.js`
  * `server/routes/availability.js`
  * `server/tests/availability.test.js`
  * `src/features/availability/SlotAvailabilityPage.jsx`
  * `src/components/AvailabilityCalendar.jsx`
* **What to do:** Server: the day grid marks slots as past, blocked or unavailable. Screen: previous day, next day and Today buttons, and range selection (click start, click end). The PM already gave the calendar its new look with the little attendants, keep that part and keep the props `chargers`, `selected`, `onSelect`.
* **How to check:** Run `npm test`. In the browser pick a range and check that the summary shows the right start, end and length.
* Then commit (see section 8).

### Step 5: B2 Create reservation

* **Files:**
  * `server/services/reservations/createReservation.js` (new file)
  * `server/routes/reservations.js`
  * `server/queries/reservations.js`
  * `server/tests/reservations.test.js`
  * `src/features/reservations/CreateReservationPage.jsx`
* **What to do:** Write the tests first: success, start in the past, wrong duration, overlap, back to back, two requests at once. Then the code. The overlap check and the insert must be in the same database transaction. Then turn the read-only summary page into a form.
* **How to check:** Run `npm test`. The "two requests at once" test must show exactly one success.
* Then commit (see section 8).

### Step 6: B3 Conflict and alternative slots

* **Files:**
  * `server/services/reservations/suggestAlternatives.js` (new file)
  * `server/routes/availability.js`
  * `server/tests/reservations.test.js`
  * `src/features/reservations/CreateReservationPage.jsx`
  * `src/features/reservations/AlternativesDialog.jsx` (new file)
* **What to do:** When a slot is taken the server answers 409 and gives at least three nearby free slots. On the screen show a dialog "That time is taken" with the alternatives as buttons.
* **How to check:** Book the same slot twice in two browser tabs. The second tab must show the dialog.
* Then commit (see section 8).

### Step 7: B4 My reservations and cancel

* **Files:**
  * `src/features/reservations/MyReservationsPage.jsx`
  * `src/components/ReservationCard.jsx` (only if needed)
  * `server/routes/reservations.js`
  * `server/tests/reservations.test.js`
* **What to do:** Cancel with a confirmation, filter by status, create a notification on cancel.
* **How to check:** Cancel a reservation, check the status and the notification.
* Then commit (see section 8).

## 8. Every day: the same routine

**Start of the day** (the app must be stopped, and your work saved or committed):

```bash
git switch dev/berfin-ozcelik
git fetch origin
git merge --no-edit origin/main
```

`git merge --no-edit origin/main` brings Ezgi's latest changes into your branch. If the package list changed, also run `npm ci`.

**While you work:** run `npm run dev`, save files with **Cmd + S**, look at the browser.

**Before every commit:**

```bash
npm test
npm run check:ownership
```

Both must finish without red errors (`todo` lines in the test output are normal).

**Commit and push** (do this after every small piece of work, at least once per day):

```bash
git status
git add -A
git commit -m "Add start and stop buttons to the charging page"
git push origin dev/berfin-ozcelik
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

```bash
git rm DEVELOPER_README.md START_HERE.md
git commit -m "Remove personal guides before pull request"
git push origin dev/berfin-ozcelik
```

3. Run `npm test`, `npm run build` and `npm run check:ownership`. All three must pass.
4. Open https://github.com/Ezgikalfaoglu/voltflow-ev-charging, click the yellow **Compare & pull request** button, fill in the template (what you built, how you tested, screenshots), and click **Create pull request**.
5. Wait for the green check from the automatic tests (CI). Ezgi will review. If she asks for changes, make them on the same branch and push again. The PR updates by itself.

Merge order in the team: there is no fixed order, except that Berfin's "charging engine" pull request goes first. Everybody else merges as soon as their pull request is green.

## 10. If something goes wrong

| Problem | What to do |
| --- | --- |
| `command not found: node` or `git` | Close Terminal and open a new one. Still the same: install the tool again (section 2). |
| `Unsupported engine` | Your Node is not version 22. Check `node -v`, then install v22 from the archive page (section 2.2). |
| `EADDRINUSE` (port 3001 or 5173 in use) | Another copy of the app is still running. Close other terminals with the app (Control + C). Or find it with `lsof -i :3001` and stop it. |
| "The database is already in use by another VoltFlow server" | The app is running twice. Stop the other one with Control + C. |
| Strange old data or "schema version" message | Stop the app and run `npm run db:reset`. |
| `EACCES` or "permission denied" during `npm ci` | Never use `sudo`. Make sure the project is in `~/dev` (your own folder) and try again. If it stays, message Ezgi. |
| `git push` says "rejected" | Someone changed the branch. Run `git fetch origin`, then `git merge --no-edit origin/dev/berfin-ozcelik`, then push again. If you do not understand the message, stop and ask Ezgi. |
| Git says "CONFLICT" after `git merge origin/main` | Do not panic and do not delete anything. Type `git merge --abort`. That puts everything back. Then message Ezgi. |
| A screen full of `~` characters appears (Vim editor) | Press **Esc**, type `:wq` and press Enter. Then run `git config --global core.editor "code --wait"`. |
| White page in the browser | Open DevTools (Cmd + Option + I), tab **Console**, and copy the red text. Also check the terminal where `npm run dev` runs. |
| Blank page after `npm start` | Run `npm run build` first. `npm run dev` does not need this. |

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
* [ ] I cloned the project and `git branch --show-current` shows `dev/berfin-ozcelik`.
* [ ] `npm ci` finished and `npm run dev` shows the app at http://localhost:5173.
* [ ] I signed in as the customer and as the admin.
* [ ] `npm test` runs without red errors.
* [ ] I read section 3 of `DEVELOPER_README.md` (my features) and I know my first step.
