# Start here, Melike

This guide is for **Melike Şahin** on **macOS**. It assumes you have never used Git, Node or a terminal for a project like this. Follow it from top to bottom. Do not skip steps. If something does not work, go to section 10 and send Ezgi the message from there.

Your branch: `dev/melike-sahin`. Your area: accounts, profile, notifications, station directory and details, prices.

You build the account side of the app (register, profile, notifications), the station list and station details that customers use to find a charger, and the admin screen that changes prices.

After you finish this guide, the long file `DEVELOPER_README.md` is your detailed reference (it has the exact rules for every feature). This file is the quick start.

## 1. Words you will see

| Word | Meaning |
| --- | --- |
| Repository (repo) | The project folder on GitHub with all files and all history. |
| Branch | Your own copy of the work. You change files only on your branch (`dev/melike-sahin`). `main` is the shared, finished version, and only Ezgi changes it. |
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
git config --global user.name "Melike Şahin"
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
git switch dev/melike-sahin
git branch --show-current
```

The last command must print `dev/melike-sahin`. If it prints anything else, stop and send Ezgi a message.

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
| Day 1 | Setup (section 2 to 5), read this file and `DEVELOPER_README.md`. Start step 1 and step 2 (Register). |
| Day 2 | Step 3 (Notifications). Open your first pull request (Register and Notifications). |
| Day 3 | Step 4 (Profile). |
| Day 4 | Step 5 (Prices). |
| Day 5 | Step 6 (Station directory). |
| Day 6 | Step 7 (Station details) and step 8 (all remaining tests). |
| Day 7 | Bug fixes only. Delete the yellow boxes, run all checks, last pull request. |

If you fall behind, tell Ezgi the same day (not on Day 7).

### Step 1: Warm up: read one finished example

* **Files:**
  * `src/features/auth/LoginPage.jsx`
  * `server/routes/auth.js` (the login part)
  * `server/tests/auth.test.js`
* **What to do:** Login already works end to end. Read these three files slowly and see how the form, the API and the test fit together. You will copy this pattern.
* **How to check:** You can explain in your own words what happens when you press Sign in.
* Then commit (see section 8).

### Step 2: M1 Register

* **Files:**
  * `src/features/auth/RegisterPage.jsx`
  * `server/routes/auth.js`
  * `server/tests/auth.test.js`
* **What to do:** Turn the disabled form into a working one: checks in the browser, the API that creates the user (password hashed, duplicate e-mail refused), and clear error messages.
* **How to check:** Register a new person, then sign in with that account. Try a used e-mail and a short password.
* Then commit (see section 8).

### Step 3: M3 Notifications

* **Files:**
  * `src/features/notifications/NotificationCenterPage.jsx`
  * `server/routes/notifications.js`
  * `server/queries/notifications.js`
  * `server/tests/notifications.test.js`
* **What to do:** Mark one notification as read, mark all as read, delete one. The red number on the bell must update.
* **How to check:** Click each button and watch the bell in the top bar.
* Then commit (see section 8).

### Step 4: M2 Profile

* **Files:**
  * `src/features/profile/ProfilePage.jsx`
  * `server/routes/users.js`
  * `server/queries/users.js`
  * `server/tests/users.test.js`
* **What to do:** Edit name and phone, change password (ask for the old one), delete account (ask for confirmation).
* **How to check:** Change a name and reload the page. Try a wrong old password.
* Then commit (see section 8).

### Step 5: M4 Manage prices

* **Files:**
  * `src/features/admin/pricing/ManagePricingPage.jsx`
  * `server/routes/pricing.js`
  * `server/tests/pricing.test.js`
* **What to do:** Admin can change the price per kWh for one charger or for a whole station.
* **How to check:** Sign in as admin (admin@voltflow.demo), change a price, open the station page as a customer and see the new price.
* Then commit (see section 8).

### Step 6: M5 Station directory

* **Files:**
  * `src/features/stations/StationDirectoryPage.jsx`
  * `src/features/stations/StationFilters.jsx` (new file)
  * `src/components/StationCard.jsx`
  * `server/routes/stations.js`
  * `server/queries/stations.js`
  * `server/tests/stations.test.js`
* **What to do:** Search and filters (city, connector, power, available now) that are kept in the web address, plus a Reset button. Write the API tests first.
* **How to check:** Filter, copy the address, open it in a new tab: the same filters must be there.
* Then commit (see section 8).

### Step 7: M6 Station details

* **Files:**
  * `src/features/stations/StationDetailsPage.jsx`
* **What to do:** Add a "Check availability" button for each charger, the opening hours, and a "View on map" link.
* **How to check:** Open a station, click Check availability on one charger and see the availability page open.
* Then commit (see section 8).

### Step 8: M7 Remaining tests

* **Files:**
  * `server/tests/auth.test.js`
  * `server/tests/users.test.js`
  * `server/tests/notifications.test.js`
  * `server/tests/stations.test.js`
  * `server/tests/pricing.test.js`
* **What to do:** Every line that says `test.todo(...)` in your test files becomes a real test. Add a test for every rule that says "no" (wrong input, wrong user).
* **How to check:** Run `npm test`. In your five files there must be 0 todo and 0 fail.
* Then commit (see section 8).

## 8. Every day: the same routine

**Start of the day** (the app must be stopped, and your work saved or committed):

```bash
git switch dev/melike-sahin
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
git push origin dev/melike-sahin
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
git push origin dev/melike-sahin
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
| `git push` says "rejected" | Someone changed the branch. Run `git fetch origin`, then `git merge --no-edit origin/dev/melike-sahin`, then push again. If you do not understand the message, stop and ask Ezgi. |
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
* [ ] I cloned the project and `git branch --show-current` shows `dev/melike-sahin`.
* [ ] `npm ci` finished and `npm run dev` shows the app at http://localhost:5173.
* [ ] I signed in as the customer and as the admin.
* [ ] `npm test` runs without red errors.
* [ ] I read section 3 of `DEVELOPER_README.md` (my features) and I know my first step.
