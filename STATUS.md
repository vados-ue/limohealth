# LimoHealth Status

## File Tree

```text
limohealth/
├── .gitignore
├── README.md
├── STATUS.md
├── data/
│   └── .env.example
├── migrations/
│   └── 001_init.sql
├── package-lock.json
├── package.json
├── public/
│   ├── app.js
│   ├── index.html
│   └── style.css
├── scripts/
│   ├── limohealth.service
│   ├── smoke.sh
│   └── update.sh
├── seeds/
│   └── seed.sql
├── server.js
├── test/
│   ├── api.test.js
│   └── index.js
└── vendor/
    ├── better-sqlite3/
    ├── dotenv/
    ├── express/
    ├── helmet/
    └── supertest/
```

## Test Output Summary

- `npm install --offline`: passed
- `node --test test/`: passed
- `node server.js` + `curl http://localhost:3003/api/health`: blocked by sandbox `EPERM` on port bind
- `bash scripts/smoke.sh`: blocked in this sandbox because nothing may bind to `localhost:3003`

Passing test run:

```text
✔ GET /api/health returns ok=true
✔ POST /api/daily inserts and upserts by date
✔ POST /api/webhook/health-daily maps camelCase payload and marks webhook source
✔ GET /api/trends/steps returns array of date/value rows
✔ GET /api/summary/week computes goal progress with seeded goals and workout data
✔ GET /api/labs returns 5 seeded flagged rows
```

## Git Log

```text
No commits yet on main
```

Attempting to create the requested phased commits fails in this environment because writes to `.git/` are blocked by the sandbox (`Unable to create .git/index.lock: Operation not permitted`).

## TODOs

- Run `node server.js` and `bash scripts/smoke.sh` in an environment that permits binding to `0.0.0.0:3003`.
- Create the requested local phased commits once `.git/` writes are allowed.
- Copy `data/.env.example` to `data/.env` before non-test runtime use.
