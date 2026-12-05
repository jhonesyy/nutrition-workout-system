# NutriFit — Nutrition & Workout System

**Capstone project for House of Strength GYM**

A full-stack web platform for nutrition tracking, workout logging, AI-powered recommendations, loyalty rewards, and gym management.

> **Live Admin Portal:** [https://nutrition-workout-system-admin-port.vercel.app](https://nutrition-workout-system-admin-port.vercel.app)
> **Live Member Portal:** [[https://nutrition-workout-system-admin-port.vercel.app]([https://nutrition-workout-system-admin-port.vercel.app/member-portal/index.html)](https://nutrition-workout-system-admin-port.vercel.app](https://nutrition-workout-system-admin-port.vercel.app/member-portal/index.html))

---

## Overview

NutriFit is a complete web-based system designed for gym members and staff. It provides:

- Daily nutrition and workout tracking
- Personalized AI coaching (nutrition + workout plans)
- Loyalty / rewards system with QR codes
- Health profile & physique baseline tracking
- Role-based access (Member, Gym Manager, Admin, Super Admin)
- Full admin dashboard for content and user management

**Important:** This is a **web-only** system. There is no native mobile app (no Android/iOS, no HealthKit / Health Connect). All health data is entered manually through the web portals.

---

## Features

| Area | Features |
|------|----------|
| **Authentication & Roles** | JWT auth, role-based access (Member / Gym Manager / Admin / Super Admin) |
| **Nutrition** | Food database, meal logging, macros, allergen tracking |
| **Workouts** | Exercise library, workout logging, progress tracking |
| **AI Assistant** | Personalized recommendations & chat (Groq + Google Gemini) |
| **Loyalty Program** | Points, QR code generation/scanning, rewards, redemptions |
| **Health Profiles** | Body metrics, goals, activity level, physique baseline |
| **Gym Management** | Settings, analytics, user oversight |
| **Admin Portal** | Full dashboard for users, content, AI settings, and analytics |
| **Member Portal** | Clean interface for daily tracking and AI chat |

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | Vanilla HTML, CSS, JavaScript |
| **Backend** | Node.js + Express.js |
| **Database** | PostgreSQL |
| **Auth** | JWT + bcrypt |
| **AI (Runtime)** | Groq SDK + Google Generative AI |
| **AI Training** | Python (PyTorch / Transformers) — optional local training platform |
| **Deployment** | Vercel (Admin Portal) · Railway / Render / similar for Backend + PostgreSQL |

---

## Project Structure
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

Text

---

## Prerequisites

- **Node.js** ≥ 18
- **PostgreSQL** ≥ 14
- **Python** ≥ 3.10 *(only required if you want to train local models)*
- Git

---

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/jhonesyy/nutrition-workout-system.git
cd nutrition-workout-system
2. Backend Setup
Bash
cd backend
npm install
Create a .env file in the backend/ directory (see Environment Variables section below).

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

You can serve it with any static file server:

```bash
# Using VS Code Live Server, or:
npx serve admin-portal
```

Or open the HTML files directly while the backend is running (CORS is configured for local development).

4. AI Training Platform (Optional)
Bash
cd ai-training-platform
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

See the scripts (`train.py`, `inference.py`, `generate_training_data.py`) for usage.

> **Important:** Never commit the `venv/` folder or large model weights.

Environment Variables
Create backend/.env:

Properties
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
