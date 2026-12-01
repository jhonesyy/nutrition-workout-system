require('dotenv').config();

module.exports = {
  databaseUrl: process.env.DATABASE_URL || {
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 5432,
  },
  migrationsTable: 'pgmigrations',
  dir: 'migrations',
  direction: 'up',
  log: console.log,
};