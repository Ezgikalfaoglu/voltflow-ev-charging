# Setup on Windows (PowerShell)

Tested layout: Windows 10 or 11, PowerShell, Chrome or Edge, MySQL 8. Every command below is PowerShell.

## 1. Install Node.js 22 and Git

This project needs **Node.js 22 LTS** (22.12 or newer, but not 23 or newer: `npm` stops with a clear message otherwise). The "LTS" button on nodejs.org may offer a newer major version, so pick **v22** explicitly.

Option A, installers: Git from https://git-scm.com/download/win and Node 22 from https://nodejs.org/en/download/archive (choose v22, Windows Installer .msi).

Option B, version manager:

```powershell
winget install Git.Git
winget install CoreyButler.NVMforWindows
# open a NEW PowerShell window, then:
nvm install 22
nvm use 22
node -v          # v22.x.x
```

## 2. Install and start MySQL

Pick **one** of these. Both work with VoltFlow.

**A. MySQL Installer: MySQL Server + MySQL Workbench (as in the lectures)**

Download "MySQL Installer for Windows" from https://dev.mysql.com/downloads/installer/ and choose the setup type that includes **MySQL Server** and **MySQL Workbench**. Keep "Use Strong Password Encryption", write down the root password, and keep "Start the MySQL Server at System Startup". The server then runs as the Windows service **MySQL80**.

**B. XAMPP**

Install XAMPP from https://www.apachefriends.org, open the XAMPP Control Panel and press **Start** next to **MySQL**. XAMPP's root user has no password (leave `DB_PASSWORD` empty below). Do not run XAMPP's MySQL and MySQL80 at the same time: both want port 3306.

Check that MySQL answers: in MySQL Workbench connect to `localhost:3306` as `root`, or in XAMPP press **Admin** next to MySQL (phpMyAdmin).

## 3. Get the code

```powershell
gh repo clone Ezgikalfaoglu/voltflow-ev-charging
cd voltflow-ev-charging
git switch dev/<your-branch>        # developers only; the PM stays on main
```

## 4. Connect the app to MySQL

```powershell
copy .env.example .env
notepad .env         # put your MySQL root password after DB_PASSWORD= (XAMPP: leave it empty)
```

`.env` is never committed (it is in `.gitignore`). Settings are explained in the file itself.

## 5. Install and run

```powershell
npm ci               # or: npm install
npm run db:init      # creates the MySQL database "voltflow", its tables and demo data
npm run dev          # API :3001 (restarted by nodemon on changes) + web app :5173
```

Open http://localhost:5173 in Chrome or Edge. Sign in with a demo account from the README. If you skip `db:init`, `npm run dev` creates the database on its first start. You can look at the tables in MySQL Workbench or phpMyAdmin (schema `voltflow`).

Production-style run (one port):

```powershell
npm run build
npm start            # http://localhost:3001
```

To use another port in PowerShell: `$env:PORT = 3002; npm run dev`.

## 6. Everyday commands

```powershell
npm test                     # each test uses its own temporary MySQL database
npm run db:reset             # fresh demo data; stop the server first
npm run check:ownership
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `npm : File ...npm.ps1 cannot be loaded because running scripts is disabled` | Use `npm.cmd` instead of `npm` (for example `npm.cmd run dev`), or open "Command Prompt" and use `npm`. If you prefer `npm` in PowerShell, allow scripts for **this window only**: `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned`. This lasts until you close the window and changes nothing system wide. Do not turn off protections for the whole machine. |
| `Unsupported engine` from npm | `nvm use 22` (you are not on Node 22) |
| `EADDRINUSE` port 3001 or 5173 | `netstat -ano \| findstr :3001`, then stop that process (`Stop-Process -Id <PID>`) or use another port as shown above |
| `MySQL is not running at localhost:3306` | Start MySQL: Services app, start **MySQL80**, or XAMPP Control Panel, **Start** next to MySQL |
| `MySQL refused the user name or password` | Fix `DB_USER` / `DB_PASSWORD` in `.env` |
| XAMPP MySQL stops right away ("port 3306 in use") | MySQL80 is already running. Use that one, or stop MySQL80 in the Services app first |
| Line ending warnings from Git | Expected: `.gitattributes` normalises to LF, nothing to do |
| "schema version" message or stale demo data | `npm run db:reset` |
| Antivirus slows `npm ci` | Wait; do not disable the antivirus, run it once and it is cached |
