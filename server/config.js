// Central server configuration. OWNER: PM.
// Values come from the .env file in the project folder (copy .env.example to .env and fill in
// your MySQL password). dotenv loads it, as in the lecture slides.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

dotenv.config({ path: path.join(rootDir, '.env'), quiet: true });

const env = process.env;

// MySQL connection. The names start with DB_ on purpose: macOS and Linux already define an
// environment variable called USER (your login name), and dotenv does not overwrite it, so a
// plain USER=root in .env would be ignored there.
export const dbSettings = {
  host: env.DB_HOST || 'localhost',
  port: Number(env.DB_PORT) || 3306,
  user: env.DB_USER || 'root',
  password: env.DB_PASSWORD ?? '',
  database: env.DB_NAME || 'voltflow',
  // Only for a MySQL server on a private network you trust (for example Railway's internal
  // network). See dbService.js, connectionOptions(), and docs/DEPLOY_RAILWAY.md.
  allowPublicKeyRetrieval: env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
};

export const config = {
  // 3001, not 5000: on macOS, port 5000 is taken by AirPlay Receiver.
  port: Number(env.PORT) || 3001,
  // Browser origin allowed by CORS (the Vite dev server). Same-origin requests need no CORS.
  clientOrigin: env.CLIENT_ORIGIN || 'http://localhost:5173',
  // Optional. When empty, a random secret is created once and stored in data/.jwt-secret.
  jwtSecret: env.JWT_SECRET || '',
  secretDir: path.join(rootDir, 'data'),
  tokenTtl: '8h',
  // 10 is a good production value; tests lower it to keep them fast.
  bcryptRounds: Number(env.BCRYPT_ROUNDS) || 10,
  // Simulated charging: 1 real second equals this many simulated seconds.
  simSpeed: Number(env.SIM_SPEED) || 60,
  // Set TRUST_PROXY=1 when the app runs behind one hosting proxy (Railway, Render), so req.ip
  // is the visitor's address and login throttling counts per visitor, not per proxy.
  trustProxy: Number(env.TRUST_PROXY) || 0,
};
