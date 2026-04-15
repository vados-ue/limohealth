const fs = require('fs');
const path = require('path');
const express = require('express');
const Database = require('better-sqlite3');
const dotenv = require('dotenv');
const helmet = require('helmet');

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const ENV_PATH = path.join(DATA_DIR, '.env');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'migrations');
const SEED_PATH = path.join(ROOT_DIR, 'seeds', 'seed.sql');
const DEFAULT_DB_PATH = path.join(DATA_DIR, 'limohealth.db');
const VERSION = '0.1.0';
const TREND_METRICS = new Set(['steps', 'weight_lb', 'sleep_hours', 'resting_hr']);
const DAILY_FIELDS = [
  'date',
  'steps',
  'distance_km',
  'active_energy_cal',
  'exercise_min',
  'stand_hours',
  'resting_hr',
  'walking_hr',
  'sleep_hours',
  'weight_lb',
  'water_oz',
  'notes',
  'source',
];

dotenv.config({ path: ENV_PATH });

function ensureDirectory(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readSqlFile(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function getMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    return [];
  }

  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((entry) => entry.endsWith('.sql'))
    .sort()
    .map((entry) => path.join(MIGRATIONS_DIR, entry));
}

function normalizeDailyInput(payload = {}, fallbackSource = 'manual') {
  const normalized = {
    date: payload.date,
    steps: payload.steps ?? null,
    distance_km: payload.distance_km ?? null,
    active_energy_cal: payload.active_energy_cal ?? null,
    exercise_min: payload.exercise_min ?? null,
    stand_hours: payload.stand_hours ?? null,
    resting_hr: payload.resting_hr ?? null,
    walking_hr: payload.walking_hr ?? null,
    sleep_hours: payload.sleep_hours ?? null,
    weight_lb: payload.weight_lb ?? null,
    water_oz: payload.water_oz ?? null,
    notes: payload.notes ?? null,
    source: payload.source ?? fallbackSource,
  };

  if (!normalized.date) {
    throw new Error('date is required');
  }

  return normalized;
}

function mapWebhookPayload(payload = {}) {
  return normalizeDailyInput(
    {
      date: payload.date,
      steps: payload.steps ?? null,
      distance_km: payload.distance ?? null,
      active_energy_cal: payload.activeEnergy ?? null,
      exercise_min: payload.exerciseMin ?? null,
      stand_hours: payload.standHours ?? null,
      resting_hr: payload.restingHR ?? null,
      walking_hr: payload.walkingHR ?? null,
      sleep_hours: payload.sleepHours ?? null,
      weight_lb: payload.weight ?? null,
    },
    'webhook'
  );
}

function createDatabase(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    ensureDirectory(path.dirname(dbPath));
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  for (const migrationPath of getMigrationFiles()) {
    db.exec(readSqlFile(migrationPath));
  }

  const dailyCount = db.prepare('SELECT COUNT(*) AS count FROM daily_logs').get().count;
  const workoutCount = db.prepare('SELECT COUNT(*) AS count FROM workouts').get().count;
  const labCount = db.prepare('SELECT COUNT(*) AS count FROM lab_results').get().count;
  const goalCount = db.prepare('SELECT COUNT(*) AS count FROM goals').get().count;

  if (dailyCount === 0 && workoutCount === 0 && labCount === 0 && goalCount === 0) {
    db.exec(readSqlFile(SEED_PATH));
  }

  return db;
}

function createDateRange(days, latestDate) {
  const end = latestDate ? new Date(`${latestDate}T00:00:00Z`) : new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));

  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

function getLatestTrackedDate(db) {
  const row = db
    .prepare(
      `
      SELECT MAX(date) AS latest_date
      FROM (
        SELECT date FROM daily_logs
        UNION ALL
        SELECT date FROM workouts
      )
      `
    )
    .get();

  return row && row.latest_date ? row.latest_date : null;
}

function buildUpsertStatement(table, fields, conflictField) {
  const columns = fields.join(', ');
  const params = fields.map((field) => `@${field}`).join(', ');
  const updates = fields
    .filter((field) => field !== conflictField)
    .map((field) => `${field} = excluded.${field}`)
    .join(', ');

  return `
    INSERT INTO ${table} (${columns})
    VALUES (${params})
    ON CONFLICT(${conflictField}) DO UPDATE SET ${updates}
  `;
}

function createApp({ dbPath = process.env.DB_PATH || DEFAULT_DB_PATH, database } = {}) {
  const db = database || createDatabase(dbPath);
  const app = express();

  app.locals.db = db;
  app.locals.version = VERSION;

  const upsertDaily = db.prepare(buildUpsertStatement('daily_logs', DAILY_FIELDS, 'date'));
  const insertLab = db.prepare(
    `
      INSERT INTO lab_results (
        date, metric, value, unit, reference_low, reference_high, flag, notes
      ) VALUES (
        @date, @metric, @value, @unit, @reference_low, @reference_high, @flag, @notes
      )
    `
  );
  const updateLab = db.prepare(
    `
      UPDATE lab_results
      SET date = @date,
          metric = @metric,
          value = @value,
          unit = @unit,
          reference_low = @reference_low,
          reference_high = @reference_high,
          flag = @flag,
          notes = @notes
      WHERE id = @id
    `
  );
  const deleteLab = db.prepare('DELETE FROM lab_results WHERE id = ?');

  const insertGoal = db.prepare(
    'INSERT INTO goals (metric, target, period, active) VALUES (@metric, @target, @period, @active)'
  );
  const updateGoal = db.prepare(
    'UPDATE goals SET metric = @metric, target = @target, period = @period, active = @active WHERE id = @id'
  );
  const deleteGoal = db.prepare('DELETE FROM goals WHERE id = ?');

  const insertWorkout = db.prepare(
    'INSERT INTO workouts (date, type, duration_min, intensity, notes) VALUES (@date, @type, @duration_min, @intensity, @notes)'
  );
  const updateWorkout = db.prepare(
    'UPDATE workouts SET date = @date, type = @type, duration_min = @duration_min, intensity = @intensity, notes = @notes WHERE id = @id'
  );
  const deleteWorkout = db.prepare('DELETE FROM workouts WHERE id = ?');

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(express.json());
  app.use(express.static(path.join(ROOT_DIR, 'public')));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, version: VERSION, db: 'up' });
  });

  app.get('/api/daily', (req, res) => {
    const from = req.query.from || '0000-01-01';
    const to = req.query.to || '9999-12-31';
    const rows = db
      .prepare('SELECT * FROM daily_logs WHERE date BETWEEN ? AND ? ORDER BY date ASC')
      .all(from, to);
    res.json(rows);
  });

  app.post('/api/daily', (req, res) => {
    try {
      const payload = normalizeDailyInput(req.body, 'manual');
      upsertDaily.run(payload);
      const row = db.prepare('SELECT * FROM daily_logs WHERE date = ?').get(payload.date);
      res.status(201).json(row);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post('/api/webhook/health-daily', (req, res) => {
    try {
      const payload = mapWebhookPayload(req.body);
      upsertDaily.run(payload);
      const row = db.prepare('SELECT * FROM daily_logs WHERE date = ?').get(payload.date);
      res.status(201).json(row);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get('/api/trends/:metric', (req, res) => {
    const { metric } = req.params;
    if (!TREND_METRICS.has(metric)) {
      return res.status(400).json({ error: 'Unsupported metric' });
    }

    const rows = db
      .prepare(
        `SELECT date, ${metric} AS value
         FROM daily_logs
         WHERE ${metric} IS NOT NULL
         ORDER BY date DESC
         LIMIT 30`
      )
      .all()
      .reverse();

    return res.json(rows);
  });

  app.get('/api/labs', (_req, res) => {
    const rows = db.prepare('SELECT * FROM lab_results ORDER BY date DESC, id ASC').all();
    res.json(rows);
  });

  app.post('/api/labs', (req, res) => {
    try {
      const payload = {
        date: req.body.date,
        metric: req.body.metric ?? null,
        value: req.body.value ?? null,
        unit: req.body.unit ?? null,
        reference_low: req.body.reference_low ?? null,
        reference_high: req.body.reference_high ?? null,
        flag: req.body.flag ?? 'normal',
        notes: req.body.notes ?? null,
      };
      const result = insertLab.run(payload);
      res.status(201).json(db.prepare('SELECT * FROM lab_results WHERE id = ?').get(result.lastInsertRowid));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.put('/api/labs/:id', (req, res) => {
    try {
      const payload = {
        id: Number(req.params.id),
        date: req.body.date,
        metric: req.body.metric ?? null,
        value: req.body.value ?? null,
        unit: req.body.unit ?? null,
        reference_low: req.body.reference_low ?? null,
        reference_high: req.body.reference_high ?? null,
        flag: req.body.flag ?? 'normal',
        notes: req.body.notes ?? null,
      };
      const result = updateLab.run(payload);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Lab result not found' });
      }
      return res.json(db.prepare('SELECT * FROM lab_results WHERE id = ?').get(payload.id));
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });

  app.delete('/api/labs/:id', (req, res) => {
    const result = deleteLab.run(Number(req.params.id));
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Lab result not found' });
    }
    return res.status(204).send();
  });

  app.get('/api/goals', (_req, res) => {
    res.json(db.prepare('SELECT * FROM goals ORDER BY active DESC, id ASC').all());
  });

  app.post('/api/goals', (req, res) => {
    try {
      const payload = {
        metric: req.body.metric ?? null,
        target: req.body.target ?? null,
        period: req.body.period,
        active: req.body.active ?? 1,
      };
      const result = insertGoal.run(payload);
      res.status(201).json(db.prepare('SELECT * FROM goals WHERE id = ?').get(result.lastInsertRowid));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.put('/api/goals/:id', (req, res) => {
    try {
      const payload = {
        id: Number(req.params.id),
        metric: req.body.metric ?? null,
        target: req.body.target ?? null,
        period: req.body.period,
        active: req.body.active ?? 1,
      };
      const result = updateGoal.run(payload);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Goal not found' });
      }
      return res.json(db.prepare('SELECT * FROM goals WHERE id = ?').get(payload.id));
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });

  app.delete('/api/goals/:id', (req, res) => {
    const result = deleteGoal.run(Number(req.params.id));
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Goal not found' });
    }
    return res.status(204).send();
  });

  app.get('/api/workouts', (_req, res) => {
    res.json(db.prepare('SELECT * FROM workouts ORDER BY date DESC, id DESC').all());
  });

  app.post('/api/workouts', (req, res) => {
    try {
      const payload = {
        date: req.body.date,
        type: req.body.type ?? null,
        duration_min: req.body.duration_min ?? null,
        intensity: req.body.intensity ?? null,
        notes: req.body.notes ?? null,
      };
      const result = insertWorkout.run(payload);
      res.status(201).json(db.prepare('SELECT * FROM workouts WHERE id = ?').get(result.lastInsertRowid));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.put('/api/workouts/:id', (req, res) => {
    try {
      const payload = {
        id: Number(req.params.id),
        date: req.body.date,
        type: req.body.type ?? null,
        duration_min: req.body.duration_min ?? null,
        intensity: req.body.intensity ?? null,
        notes: req.body.notes ?? null,
      };
      const result = updateWorkout.run(payload);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Workout not found' });
      }
      return res.json(db.prepare('SELECT * FROM workouts WHERE id = ?').get(payload.id));
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });

  app.delete('/api/workouts/:id', (req, res) => {
    const result = deleteWorkout.run(Number(req.params.id));
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Workout not found' });
    }
    return res.status(204).send();
  });

  app.get('/api/summary/week', (_req, res) => {
    const latestDate = getLatestTrackedDate(db);
    const weekRange = createDateRange(7, latestDate);
    const monthRange = createDateRange(30, latestDate);

    const weeklyStats = db
      .prepare(
        `
        SELECT
          COUNT(DISTINCT CASE WHEN sleep_hours IS NOT NULL THEN date END) AS sleep_days_tracked,
          AVG(steps) AS avg_steps,
          AVG(sleep_hours) AS avg_sleep_hours
        FROM daily_logs
        WHERE date BETWEEN ? AND ?
        `
      )
      .get(weekRange.from, weekRange.to);

    const exercisesLogged = db
      .prepare('SELECT COUNT(*) AS count FROM workouts WHERE date BETWEEN ? AND ?')
      .get(weekRange.from, weekRange.to).count;

    const weights = db
      .prepare(
        `
        SELECT date, weight_lb
        FROM daily_logs
        WHERE date BETWEEN ? AND ? AND weight_lb IS NOT NULL
        ORDER BY date ASC
        `
      )
      .all(weekRange.from, weekRange.to);

    const goals = db.prepare('SELECT * FROM goals WHERE active = 1 ORDER BY id ASC').all();
    const goalProgress = goals.map((goal) => {
      let actual = 0;

      if (goal.metric === 'exercise') {
        actual = exercisesLogged;
      } else if (goal.metric === 'sleep') {
        actual =
          db
            .prepare(
              'SELECT COALESCE(SUM(sleep_hours), 0) AS total_sleep FROM daily_logs WHERE date BETWEEN ? AND ?'
            )
            .get(monthRange.from, monthRange.to).total_sleep || 0;
      } else {
        actual = 0;
      }

      return {
        metric: goal.metric,
        target: goal.target,
        actual,
        pct: goal.target ? Number(((actual / goal.target) * 100).toFixed(1)) : 0,
      };
    });

    res.json({
      exercises_logged: exercisesLogged,
      sleep_days_tracked: weeklyStats.sleep_days_tracked || 0,
      avg_steps: weeklyStats.avg_steps ? Number(weeklyStats.avg_steps.toFixed(1)) : 0,
      avg_sleep_hours: weeklyStats.avg_sleep_hours ? Number(weeklyStats.avg_sleep_hours.toFixed(1)) : 0,
      weight_delta_lb:
        weights.length >= 2
          ? Number((weights[weights.length - 1].weight_lb - weights[0].weight_lb).toFixed(1))
          : 0,
      goal_progress: goalProgress,
    });
  });

  return app;
}

function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT || 3003);
  const server = app.listen(port, () => {
    console.log(`LimoHealth listening on http://localhost:${port}`);
  });

  return { app, server };
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createApp,
  createDatabase,
  startServer,
  normalizeDailyInput,
  mapWebhookPayload,
};
