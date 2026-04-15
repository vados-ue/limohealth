# LimoHealth

The hardest part of tracking health is starting. LimoHealth makes it a 5-second habit.

LimoHealth is a no-build personal health tracker built with Node, Express, SQLite, and plain HTML/CSS/JS. It is optimized around one fast daily action: log weight, sleep, and water in a single row, then keep weekly progress and unresolved lab flags visible on the same screen.

## Features

- 5-second hero strip for today’s weight, sleep, and water entry.
- Weekly summary tiles for exercise progress, sleep tracking consistency, and average steps.
- Prominent lab flag card seeded with January 26, 2026 CBC/CMP follow-up items.
- 30-day and 90-day trend charts powered by Chart.js via CDN.
- CRUD APIs for daily logs, labs, goals, and workouts.
- Webhook-compatible daily ingest route for n8n payloads using camelCase fields.
- SQLite startup migrations, seed loading, and WAL mode enabled automatically.
- Offline-friendly install in this repo via local vendored packages for restricted environments.

## Install

1. Copy `data/.env.example` to `data/.env`.
2. Run `npm install --offline`.
3. Start the app with `npm start`.
4. Open `http://localhost:3003`.

For development:

- `npm run dev`
- `npm test`

## API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health check with app version and DB status. |
| `GET` | `/api/daily?from=&to=` | List daily logs within a date range. |
| `POST` | `/api/daily` | Upsert a daily log by `date`. |
| `POST` | `/api/webhook/health-daily` | n8n-compatible camelCase webhook ingest. |
| `GET` | `/api/trends/:metric` | Last 30 days for `steps`, `weight_lb`, `sleep_hours`, or `resting_hr`. |
| `GET` | `/api/labs` | List lab results. |
| `POST` | `/api/labs` | Create a lab result. |
| `PUT` | `/api/labs/:id` | Update a lab result. |
| `DELETE` | `/api/labs/:id` | Delete a lab result. |
| `GET` | `/api/workouts` | List workouts. |
| `POST` | `/api/workouts` | Create a workout. |
| `PUT` | `/api/workouts/:id` | Update a workout. |
| `DELETE` | `/api/workouts/:id` | Delete a workout. |
| `GET` | `/api/goals` | List goals. |
| `POST` | `/api/goals` | Create a goal. |
| `PUT` | `/api/goals/:id` | Update a goal. |
| `DELETE` | `/api/goals/:id` | Delete a goal. |
| `GET` | `/api/summary/week` | Weekly rollup with goal progress. |

The webhook endpoint is shaped specifically to interoperate with n8n payloads without a transform step.

## Dev Notes

- `server.js` loads environment values from `data/.env`.
- The SQLite database lives at `data/limohealth.db` and enables WAL mode on startup.
- Migrations are run idempotently from `migrations/`.
- Seed data only loads when all four tracked tables are empty.
- No synthetic `daily_logs` records are seeded, so empty-state behavior is real.
- The frontend is a single page under `public/` with no bundler and no build step.
- In this sandbox, package installation succeeds with `npm install --offline` because dependencies are vendored locally.

## n8n Payload Shape Reference

Send a `POST` request to `/api/webhook/health-daily` with JSON shaped like:

```json
{
  "date": "2026-04-14",
  "steps": 9234,
  "distance": 6.8,
  "activeEnergy": 742,
  "exerciseMin": 44,
  "standHours": 11,
  "restingHR": 56,
  "walkingHR": 91,
  "sleepHours": 7.9,
  "weight": 180.2
}
```

Field mapping:

- `distance` -> `distance_km`
- `activeEnergy` -> `active_energy_cal`
- `exerciseMin` -> `exercise_min`
- `standHours` -> `stand_hours`
- `restingHR` -> `resting_hr`
- `walkingHR` -> `walking_hr`
- `sleepHours` -> `sleep_hours`
- `weight` -> `weight_lb`
