CREATE TABLE IF NOT EXISTS daily_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT UNIQUE NOT NULL,
  steps INTEGER,
  distance_km REAL,
  active_energy_cal REAL,
  exercise_min INTEGER,
  stand_hours INTEGER,
  resting_hr INTEGER,
  walking_hr INTEGER,
  sleep_hours REAL,
  weight_lb REAL,
  water_oz INTEGER,
  notes TEXT,
  source TEXT CHECK(source IN ('manual','webhook','import')) DEFAULT 'manual',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  type TEXT,
  duration_min INTEGER,
  intensity TEXT CHECK(intensity IN ('low','moderate','high')),
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lab_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  metric TEXT,
  value REAL,
  unit TEXT,
  reference_low REAL,
  reference_high REAL,
  flag TEXT CHECK(flag IN ('normal','high','low','critical')) DEFAULT 'normal',
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  metric TEXT,
  target REAL,
  period TEXT CHECK(period IN ('daily','weekly','monthly')),
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
