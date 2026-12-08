const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/users/user.routes');
const foodRoutes = require('./modules/nutrition/food.routes');
const mealRoutes = require('./modules/nutrition/meal.routes');
const workoutRoutes = require('./modules/workouts/workout.routes');
const loyaltyRoutes = require('./modules/loyalty/loyalty.routes');
const healthRoutes = require('./modules/health/health.routes');
const gymRoutes = require('./modules/gym/gym.routes');
const statsRoutes = require('./modules/stats/stats.routes');
const aiRoutes = require('./modules/ai/ai.routes');

const app = express();

// 1. Security & Parsing
const helmetCSP = {
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com', 'https://unpkg.com'],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:', 'https:'],
    connectSrc: ["'self'", 'https:'],
    fontSrc: ["'self'", 'https://cdnjs.cloudflare.com', 'https://unpkg.com'],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    frameAncestors: ["'none'"],
    formAction: ["'self'"]
  }
};
app.use(helmet(helmetCSP));
app.use(morgan('combined'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// 1b. Lightweight in-memory rate limiter (no new dependency) for auth/loyalty/attendance
const rateLimitWindows = new Map();
const rateLimiter = (windowMs = 60 * 1000, max = 60) => (req, res, next) => {
  const key = (req.ip || req.connection.remoteAddress || 'unknown') + ':' + req.originalUrl;
  const now = Date.now();
  let window = rateLimitWindows.get(key);
  if (!window || now - window.start > windowMs) {
    window = { start: now, count: 0 };
    rateLimitWindows.set(key, window);
  }
  window.count += 1;
  if (window.count > max) {
    return res.status(429).json({ success: false, message: 'Too many requests. Please try again later.' });
  }
  res.set('X-RateLimit-Limit', String(max));
  res.set('X-RateLimit-Remaining', String(Math.max(0, max - window.count)));
  next();
};
const authRateLimit = rateLimiter(60 * 1000, 20); // 20 req/min per IP+route (auth)
const generalRateLimit = rateLimiter(60 * 1000, 60); // 60 req/min (loyalty/gym)

// 2. Smart CORS Configuration
const allowedOrigins = [
  'http://localhost:5500',      // VS Code Live Server
  'http://127.0.0.1:5500',
  'http://localhost:3000',      // React/Next.js default
  'http://localhost:5173',      // Vite default
  'http://localhost:5000',      // Local backend testing
  'https://nutrition-workout-system-admin-port.vercel.app', // Your deployed frontend (update if different)
];

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl) or if origin is in our list
    if (!origin || allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      console.warn('CORS blocked origin:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));

// 3. Routes
app.use('/api/auth', authRateLimit, authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/foods', foodRoutes);
app.use('/api/meals', mealRoutes);
app.use('/api/workouts', workoutRoutes);
app.use('/api/loyalty', generalRateLimit, loyaltyRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/gym', generalRateLimit, gymRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/ai', aiRoutes);

// Test routes
app.get('/', (req, res) => {
  res.json({ message: 'Nutrition & Workout API is running', status: 'OK' });
});

app.get('/health', (req, res) => {
  res.json({ status: 'healthy' });
});

module.exports = app;