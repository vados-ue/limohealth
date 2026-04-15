const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

const { createApp } = require('../server');

function createTestContext() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'limohealth-test-'));
  const dbPath = path.join(tempDir, 'test.db');
  const app = createApp({ dbPath });

  return {
    app,
    db: app.locals.db,
    cleanup() {
      app.locals.db.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

test('GET /api/health returns ok=true', async (t) => {
  const ctx = createTestContext();
  t.after(() => ctx.cleanup());

  const response = await request(ctx.app).get('/api/health');

  assert.equal(response.status, 200);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.db, 'up');
});

test('POST /api/daily inserts and upserts by date', async (t) => {
  const ctx = createTestContext();
  t.after(() => ctx.cleanup());

  const first = await request(ctx.app).post('/api/daily').send({
    date: '2026-04-10',
    steps: 4200,
    sleep_hours: 6.5,
  });

  const second = await request(ctx.app).post('/api/daily').send({
    date: '2026-04-10',
    steps: 8100,
    sleep_hours: 7.2,
    weight_lb: 181.4,
  });

  const rows = ctx.db.prepare('SELECT * FROM daily_logs WHERE date = ?').all('2026-04-10');

  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].steps, 8100);
  assert.equal(rows[0].sleep_hours, 7.2);
  assert.equal(rows[0].weight_lb, 181.4);
});

test('POST /api/webhook/health-daily maps camelCase payload and marks webhook source', async (t) => {
  const ctx = createTestContext();
  t.after(() => ctx.cleanup());

  const response = await request(ctx.app).post('/api/webhook/health-daily').send({
    date: '2026-04-11',
    steps: 9234,
    distance: 6.8,
    activeEnergy: 742,
    exerciseMin: 44,
    standHours: 11,
    restingHR: 56,
    walkingHR: 91,
    sleepHours: 7.9,
    weight: 180.2,
  });

  const row = ctx.db.prepare('SELECT * FROM daily_logs WHERE date = ?').get('2026-04-11');

  assert.equal(response.status, 201);
  assert.equal(row.source, 'webhook');
  assert.equal(row.active_energy_cal, 742);
  assert.equal(row.distance_km, 6.8);
});

test('GET /api/trends/steps returns array of date/value rows', async (t) => {
  const ctx = createTestContext();
  t.after(() => ctx.cleanup());

  for (let day = 1; day <= 4; day += 1) {
    await request(ctx.app)
      .post('/api/daily')
      .send({ date: `2026-04-0${day}`, steps: day * 1000 });
  }

  const response = await request(ctx.app).get('/api/trends/steps');

  assert.equal(response.status, 200);
  assert.equal(Array.isArray(response.body), true);
  assert.deepEqual(response.body[0], { date: '2026-04-01', value: 1000 });
  assert.deepEqual(response.body[3], { date: '2026-04-04', value: 4000 });
});

test('GET /api/summary/week computes goal progress with seeded goals and workout data', async (t) => {
  const ctx = createTestContext();
  t.after(() => ctx.cleanup());

  await request(ctx.app).post('/api/workouts').send({
    date: '2026-04-14',
    type: 'Strength',
    duration_min: 45,
    intensity: 'moderate',
  });

  await request(ctx.app).post('/api/daily').send({
    date: '2026-04-13',
    steps: 9000,
    sleep_hours: 7.5,
    weight_lb: 182.0,
  });

  await request(ctx.app).post('/api/daily').send({
    date: '2026-04-14',
    steps: 10500,
    sleep_hours: 6.8,
    weight_lb: 180.5,
  });

  const response = await request(ctx.app).get('/api/summary/week');

  assert.equal(response.status, 200);
  assert.equal(response.body.exercises_logged, 1);
  assert.equal(response.body.sleep_days_tracked, 2);
  assert.equal(response.body.avg_steps, 9750);
  assert.equal(response.body.weight_delta_lb, -1.5);
  assert.equal(response.body.goal_progress.length, 2);
  assert.equal(response.body.goal_progress[0].metric, 'exercise');
  assert.equal(response.body.goal_progress[0].target, 3);
  assert.equal(response.body.goal_progress[0].actual, 1);
  assert.equal(response.body.goal_progress[1].metric, 'sleep');
  assert.equal(response.body.goal_progress[1].actual, 14.3);
});

test('GET /api/labs returns 5 seeded flagged rows', async (t) => {
  const ctx = createTestContext();
  t.after(() => ctx.cleanup());

  const response = await request(ctx.app).get('/api/labs');

  assert.equal(response.status, 200);
  assert.equal(response.body.length, 5);
  assert.equal(response.body.every((row) => row.flag === 'high'), true);
});
