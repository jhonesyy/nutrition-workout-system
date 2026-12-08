const { Pool } = require('pg');
require('dotenv').config();

let pool;

if (process.env.DATABASE_URL) {
  // Preferred modern style (Railway, Render, Neon, etc.)
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production'
      ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' }
      : false,
    // Keep the multi-schema search path
    options: '-c search_path=core,food_database,nutrition,fitness_tracking,workout,loyalty,ai,gym,engagement'
  });
} else {
  // Fallback to individual environment variables
  const required = ['DB_USER', 'DB_HOST', 'DB_NAME', 'DB_PASSWORD', 'DB_PORT'];
  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.error('Missing required .env keys:', missing.join(', '));
    console.error('Either set DATABASE_URL or provide all individual DB_* variables.');
    process.exit(1);
  }

  pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 5432,
    options: '-c search_path=core,food_database,nutrition,fitness_tracking,workout,loyalty,ai,gym,engagement'
  });
}

pool.on('connect', () => {
  console.log('Connected to PostgreSQL database');
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
  process.exit(-1);
});

module.exports = pool;
