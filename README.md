# NutriFit — Nutrition & Workout System

A full-stack nutrition and workout recommendation platform with AI-powered suggestions, loyalty rewards, gym management, and health tracking.

**Live Admin Portal:** [https://nutrition-workout-system-admin-port.vercel.app](https://nutrition-workout-system-admin-port.vercel.app)

---

## Features

- **User & Role Management** — Members, Gym Managers, Admins, Super Admins
- **Nutrition Tracking** — Food database, meal logging, macros, allergens
- **Workout System** — Exercise library, workout logging, progress tracking
- **AI Recommendations** — Personalized nutrition & workout suggestions (Groq + Gemini)
- **Loyalty Program** — Points, QR code generation & scanning, rewards
- **Health Profiles** — Body metrics, goals, activity level, physique baseline
- **Gym Management** — Settings, analytics, user oversight
- **Admin Portal** — Full dashboard for managing users, content, and AI settings
- **Member Portal** — Clean interface for daily tracking and AI chat

---

## Tech Stack

| Layer              | Technology                          |
|--------------------|-------------------------------------|
| Backend            | Node.js, Express.js                 |
| Database           | PostgreSQL                          |
| Authentication     | JWT + bcrypt                        |
| Validation         | Joi                                 |
| AI (Runtime)       | Groq SDK + Google Generative AI     |
| AI Training        | Python (PyTorch / Transformers)     |
| Frontend           | Vanilla HTML, CSS, JavaScript       |
| Deployment         | Vercel (Admin Portal)               |

---

## Project Structure

```
nutrition-workout-system/
├── admin-portal/               # Admin + Member frontend (HTML/JS)
│   ├── member-portal/          # Member-facing pages
│   ├── *.html / *.js / *.css
│   └── api.js
├── backend/
│   ├── src/
│   │   ├── modules/            # Feature modules
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── nutrition/
│   │   │   ├── workouts/
│   │   │   ├── loyalty/
│   │   │   ├── health/
│   │   │   ├── gym/
│   │   │   ├── stats/
│   │   │   └── ai/
│   │   ├── middleware/
│   │   ├── config/
│   │   ├── services/
│   │   ├── app.js
│   │   └── server.js
│   ├── sql/                    # Schema + migrations
│   ├── data/
│   └── scripts/
├── ai-training-platform/       # Local model training & data pipeline
│   ├── data/
│   ├── models/
│   ├── train.py
│   ├── inference.py
│   └── requirements.txt
├── .gitignore
├── package.json
└── README.md
```

---

## Prerequisites

- **Node.js** ≥ 18
- **PostgreSQL** ≥ 14
- **Python** ≥ 3.10 (only if you want to train models)
- Git

---

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/jhonesyy/nutrition-workout-system.git
cd nutrition-workout-system
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file in the `backend/` folder (see Environment Variables below).

Run the database schema:

```bash
psql -U your_user -d your_database -f sql/schema.sql
# Then run any additional migration files in order if needed
```

Start the server:

```bash
npm run dev          # with nodemon
# or
npm start
```

Backend runs on `http://localhost:5000` (or the port defined in `.env`).

### 3. Frontend (Admin + Member Portal)

The frontend is static HTML/JS.

You can serve it with any static server:

```bash
# Using VS Code Live Server, or:
npx serve admin-portal
```

Or open the HTML files directly while the backend is running (CORS is configured for local development).

### 4. AI Training Platform (Optional)

```bash
cd ai-training-platform
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

See the scripts (`train.py`, `inference.py`, `generate_training_data.py`) for usage.

> **Important:** Never commit the `venv/` folder or large model weights.

---

## Environment Variables

Create `backend/.env`:

```env
# Server
PORT=5000
NODE_ENV=development

# Database
DATABASE_URL=postgresql://username:password@localhost:5432/nutrifit

# Authentication
JWT_SECRET=your_super_secret_jwt_key_here
JWT_EXPIRES_IN=7d

# AI Providers
GROQ_API_KEY=your_groq_api_key
GOOGLE_API_KEY=your_google_generative_ai_key

# Optional
CORS_ORIGIN=http://localhost:5500
```

---

## API Overview

Base URL: `http://localhost:5000/api`

| Endpoint Prefix     | Description                     |
|---------------------|---------------------------------|
| `/auth`             | Register, login, token refresh  |
| `/users`            | User profiles & management      |
| `/foods`            | Food database                   |
| `/meals`            | Meal logging                    |
| `/workouts`         | Exercises & workout logs        |
| `/loyalty`          | Points, QR codes, redemptions   |
| `/health`           | Health metrics & goals          |
| `/gym`              | Gym settings                    |
| `/stats`            | Analytics                       |
| `/ai`               | AI chat & recommendations       |

All protected routes require a valid JWT in the `Authorization: Bearer <token>` header.

---

## Database

The main schema lives in:

```
backend/sql/schema.sql
```

Additional migration files exist for specific features (AI tables, workout logs, physique baseline, etc.). Run them in chronological order after the main schema.

---

## Deployment Notes

- **Admin Portal** is already deployed on Vercel.
- Backend should be deployed on a service that supports Node.js + PostgreSQL (Railway, Render, Fly.io, DigitalOcean, etc.).
- Make sure to set all environment variables in your hosting platform.
- Update the `allowedOrigins` array in `backend/src/app.js` with your production frontend URL.

---

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

Please keep the code clean and add comments where logic is complex.

---

## License

This project is currently unlicensed.  
You may add an MIT License (or another license of your choice) later.

---

## Author

**jhonesyy**  
GitHub: [https://github.com/jhonesyy](https://github.com/jhonesyy)

---

## Roadmap / Ideas

- [ ] Proper database migration tool (Knex / Prisma / node-pg-migrate)
- [ ] Unit & integration tests
- [ ] Docker + docker-compose setup
- [ ] TypeScript migration (backend)
- [ ] Better frontend framework (React / Vue / Svelte)
- [ ] Mobile app (React Native / Flutter)
- [ ] More advanced AI personalization
- [ ] Wearable integrations
```
