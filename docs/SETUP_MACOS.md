# Setup on macOS

Tested layout: macOS 13 or newer, Terminal (zsh), Chrome or Edge, MySQL 8.

## 1. Install Node.js 22 and Git

This project needs **Node.js 22 LTS** (22.12 or newer, but not 23 or newer: `npm` stops with a clear message otherwise). With Homebrew:

```bash
brew install git nvm
mkdir -p ~/.nvm
# add the two lines that "brew info nvm" prints to ~/.zshrc, then open a new Terminal
```

Then, in the project folder:

```bash
nvm install      # reads .nvmrc and installs Node 22
nvm use          # switches to it
node -v          # v22.x.x
```

Without Homebrew you can install the Node 22 package from https://nodejs.org/en/download/archive (pick v22).

## 2. Install and start MySQL

Pick **one** of these. All three work with VoltFlow.

**A. Homebrew (simplest on a Mac)**

```bash
brew install mysql
brew services start mysql        # starts now and at every login
mysql -u root -e "ALTER USER 'root'@'localhost' IDENTIFIED BY 'choose-a-password';"
```

**B. MySQL Community Server + MySQL Workbench (as in the lectures)**

Download both from https://dev.mysql.com/downloads/ (macOS, ARM for Apple silicon, x86 for Intel). During the Server installation choose "Use Strong Password Encryption" and write down the root password. Start or stop the server in System Settings, MySQL.

**C. XAMPP**

Install XAMPP from https://www.apachefriends.org, open "manager-osx" and start **MySQL Database**. The root user has no password (leave `DB_PASSWORD` empty below).

Check that MySQL answers: in MySQL Workbench connect to `localhost:3306` as `root`, or in Terminal run `mysql -u root -p -e "SELECT VERSION();"`.

## 3. Get the code

```bash
gh repo clone Ezgikalfaoglu/voltflow-ev-charging
cd voltflow-ev-charging
git switch dev/<your-branch>        # developers only; the PM stays on main
```

## 4. Connect the app to MySQL

```bash
cp .env.example .env
open -e .env         # or any editor: put your MySQL root password after DB_PASSWORD=
```

`.env` is never committed (it is in `.gitignore`). Settings are explained in the file itself.

## 5. Install and run

```bash
npm ci               # exact versions from package-lock.json (npm install also works)
npm run db:init      # creates the MySQL database "voltflow", its tables and demo data
npm run dev          # API :3001 (restarted by nodemon on changes) + web app :5173
```

Open http://localhost:5173 in Chrome or Edge. Sign in with a demo account from the README. If you skip `db:init`, `npm run dev` creates the database on its first start. You can look at the tables in MySQL Workbench (schema `voltflow`).

Production-style run (one port):

```bash
npm run build
npm start            # http://localhost:3001
```

## 6. Everyday commands

```bash
npm test                     # all tests (each test uses its own temporary MySQL database)
npm run db:reset             # deletes the voltflow database and creates it again with fresh demo data (stop the server first)
npm run check:ownership      # before opening a pull request
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Unsupported engine` from npm | `nvm use` (you are not on Node 22) |
| `EADDRINUSE` port 3001 or 5173 | Another copy is running. Find it with `lsof -i :3001`, stop it with Ctrl+C in its Terminal, or run `PORT=3002 npm run dev` |
| `MySQL is not running at localhost:3306` | Start MySQL (`brew services start mysql`, System Settings > MySQL, or XAMPP) |
| `MySQL refused the user name or password` | Fix `DB_USER` / `DB_PASSWORD` in `.env` |
| "schema version" message | `npm run db:reset` |
| Old or empty demo data | `npm run db:reset` |
| Blank page after `npm start` | Run `npm run build` first |
