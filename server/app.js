// Express application factory. OWNER: PM.
// Kept separate from index.js so automated tests can start a private server with their own
// MySQL database. Same building blocks as in the lectures: express, cors, express.json and a
// DbService instance for MySQL.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { config, dbSettings, rootDir } from './config.js';
import { openDatabase } from './db/init.js';
import { authenticate, loadJwtSecret } from './lib/auth.js';
import { apiNotFoundHandler, errorMiddleware } from './lib/errors.js';
import { registerRoutes } from './routes/index.js';

export async function createApp({ database = dbSettings, jwtSecret, seed = true, serveStatic = false } = {}) {
  const db = await openDatabase(database, { seed });

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);
  app.locals.jwtSecret = jwtSecret || loadJwtSecret(config.jwtSecret, config.secretDir);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    req.db = db;
    next();
  });
  // The React dev server (Vite) forwards /api to this server, so the browser normally never makes
  // a cross-origin call. cors() still allows the dev server origin, e.g. for a page opened from
  // another port, as in the lecture setup.
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use('/api', authenticate);

  app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
  registerRoutes(app);
  app.use('/api', apiNotFoundHandler);

  // Production mode: serve the built React app (npm run build) from the same port.
  const dist = path.join(rootDir, 'dist');
  if (serveStatic && fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.get('/{*splat}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorMiddleware);
  return { app, db, close: () => db.close() };
}
