# Deploying to Railway (cloud)

The online demo runs on [Railway](https://railway.com): one project with two services, **MySQL** and the **VoltFlow** app built from this GitHub repository. Every push to `main` deploys automatically.

## Services

| Service | Source | Notes |
| --- | --- | --- |
| MySQL | Railway's MySQL template | Gives the variables `MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQLDATABASE`. Reached over Railway's private network. |
| voltflow-ev-charging | GitHub repo `Ezgikalfaoglu/voltflow-ev-charging`, branch `main` | Build: `npm run build` (Railway runs `npm ci` first). Start: `npm start`. Health check: `/api/health`. |

## Variables of the app service

| Variable | Value |
| --- | --- |
| `DB_HOST` | `${{MySQL.MYSQLHOST}}` |
| `DB_PORT` | `${{MySQL.MYSQLPORT}}` |
| `DB_USER` | `${{MySQL.MYSQLUSER}}` |
| `DB_PASSWORD` | `${{MySQL.MYSQLPASSWORD}}` |
| `DB_NAME` | `${{MySQL.MYSQLDATABASE}}` |
| `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` | `true` (MySQL is on another machine of Railway's private network; see `server/dbService.js`) |
| `TRUST_PROXY` | `1` (Railway's proxy sits in front of the app) |
| `JWT_SECRET` | a long random string, generated once in Railway (never commit it) |

`PORT` is set by Railway; the app reads it. The `${{...}}` values are Railway references, so the password is never copied by hand.

## First start

On the first start the app creates the tables and the demo data in the Railway MySQL database, exactly as `npm run db:init` does on your computer. The demo accounts from the README work online too.

To start over with fresh demo data (for example before the presentation), open the MySQL service in Railway, **Data** tab, and delete all tables, then redeploy the app service; or run `npm run db:reset` locally with a `.env` that points to the Railway MySQL public connection.

## Things to know

* The site uses only demo data, but the link is public: do not enter real personal data.
* On the free plan services sleep when nobody uses them; the first page after a pause can take a few seconds.
* Logs: app service, **Deployments**, **View logs**. A wrong database setting stops the app with the same clear messages as on your computer (see DATABASE.md, Troubleshooting).
