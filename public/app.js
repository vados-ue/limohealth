const state = {
  summary: null,
  labs: [],
  steps: [],
  sleep: [],
  resting: [],
  weight: [],
};

const chartRegistry = {};

const summaryTiles = document.querySelector('#summary-tiles');
const labFlagsList = document.querySelector('#lab-flags-list');
const form = document.querySelector('#quick-entry-form');
const statusNode = document.querySelector('#quick-entry-status');

function formatNumber(value, digits = 0) {
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.error || `Request failed for ${url}`);
  }
  return response.json();
}

function renderSummary(summary) {
  const goalMap = new Map(summary.goal_progress.map((goal) => [goal.metric, goal]));
  const tiles = [
    {
      label: 'Exercise',
      value: `${summary.exercises_logged}/${goalMap.get('exercise')?.target || 3}`,
      meta: 'Workouts logged this week',
      pct: Math.min(goalMap.get('exercise')?.pct || 0, 100),
    },
    {
      label: 'Sleep tracked',
      value: `${summary.sleep_days_tracked}/7`,
      meta: `${formatNumber(summary.avg_sleep_hours, 1)} hr nightly average`,
      pct: Math.min((summary.sleep_days_tracked / 7) * 100, 100),
    },
    {
      label: 'Avg steps',
      value: summary.avg_steps ? formatNumber(summary.avg_steps) : '0',
      meta: '7-day average',
      pct: Math.min((summary.avg_steps / 10000) * 100, 100),
    },
  ];

  summaryTiles.innerHTML = tiles
    .map(
      (tile) => `
        <article class="summary-tile">
          <p class="eyebrow">${tile.label}</p>
          <p class="tile-value">${tile.value}</p>
          <p class="tile-meta">${tile.meta}</p>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-bar" style="width:${tile.pct}%"></div>
          </div>
        </article>
      `
    )
    .join('');
}

function renderLabs(labs) {
  if (!labs.length) {
    labFlagsList.innerHTML = '<div class="empty-block">No flagged labs on file.</div>';
    return;
  }

  labFlagsList.innerHTML = labs
    .map(
      (lab) => `
        <article class="lab-row">
          <div>
            <p class="lab-metric">${lab.metric.replaceAll('_', ' ')}</p>
            <p class="lab-value">${lab.value} ${lab.unit}</p>
            <p class="lab-reference">Range ${lab.reference_low}-${lab.reference_high} ${lab.unit}</p>
          </div>
          <span class="lab-badge">${String(lab.flag).toUpperCase()}</span>
        </article>
      `
    )
    .join('');
}

function showChartEmpty(canvasId, visible) {
  const canvas = document.querySelector(`#${canvasId}`);
  const emptyNode = document.querySelector(`#${canvasId.replace('-chart', '-empty')}`);
  canvas.hidden = visible;
  emptyNode.hidden = !visible;
}

function destroyChart(name) {
  if (chartRegistry[name]) {
    chartRegistry[name].destroy();
  }
}

function buildChart(name, canvasId, config, dataPoints) {
  destroyChart(name);

  if (dataPoints.length < 3) {
    showChartEmpty(canvasId, true);
    return;
  }

  showChartEmpty(canvasId, false);
  const ctx = document.querySelector(`#${canvasId}`);
  chartRegistry[name] = new Chart(ctx, config);
}

function renderCharts() {
  buildChart(
    'steps',
    'steps-chart',
    {
      type: 'bar',
      data: {
        labels: state.steps.map((item) => item.date),
        datasets: [
          {
            label: 'Steps',
            data: state.steps.map((item) => item.value),
            backgroundColor: 'rgba(115, 217, 214, 0.75)',
            borderRadius: 6,
          },
        ],
      },
      options: baseChartOptions(),
    },
    state.steps
  );

  buildChart(
    'weight',
    'weight-chart',
    {
      type: 'line',
      data: {
        labels: state.weight.map((item) => item.date),
        datasets: [
          {
            label: 'Weight (lb)',
            data: state.weight.map((item) => item.value),
            borderColor: '#9bd7ff',
            backgroundColor: 'rgba(155, 215, 255, 0.18)',
            pointBackgroundColor: '#cdeeff',
            tension: 0.28,
            fill: true,
          },
        ],
      },
      options: baseChartOptions(),
    },
    state.weight
  );

  buildChart(
    'sleep',
    'sleep-chart',
    {
      type: 'bar',
      data: {
        labels: state.sleep.map((item) => item.date),
        datasets: [
          {
            label: 'Sleep Hours',
            data: state.sleep.map((item) => item.value),
            backgroundColor: state.sleep.map((item) => {
              if (item.value < 6) return 'rgba(224, 154, 88, 0.82)';
              if (item.value < 7) return 'rgba(209, 190, 106, 0.85)';
              return 'rgba(111, 214, 161, 0.82)';
            }),
            borderRadius: 6,
          },
        ],
      },
      options: baseChartOptions(),
    },
    state.sleep
  );

  buildChart(
    'resting',
    'resting-chart',
    {
      type: 'line',
      data: {
        labels: state.resting.map((item) => item.date),
        datasets: [
          {
            label: 'Resting HR',
            data: state.resting.map((item) => item.value),
            borderColor: '#7c90eb',
            backgroundColor: 'rgba(124, 144, 235, 0.2)',
            pointBackgroundColor: '#bfc9ff',
            tension: 0.3,
            fill: true,
          },
        ],
      },
      options: baseChartOptions(),
    },
    state.resting
  );
}

function baseChartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
    },
    scales: {
      x: {
        ticks: { color: '#9db8c4', maxRotation: 0, autoSkip: true },
        grid: { display: false },
      },
      y: {
        ticks: { color: '#9db8c4' },
        grid: { color: 'rgba(107, 168, 193, 0.12)' },
      },
    },
  };
}

async function loadDashboard() {
  const [summary, labs, steps, sleep, resting, weightRows] = await Promise.all([
    fetchJson('/api/summary/week'),
    fetchJson('/api/labs'),
    fetchJson('/api/trends/steps'),
    fetchJson('/api/trends/sleep_hours'),
    fetchJson('/api/trends/resting_hr'),
    fetchJson(`/api/daily?from=${daysAgo(89)}&to=${getToday()}`),
  ]);

  state.summary = summary;
  state.labs = labs.filter((lab) => lab.flag !== 'normal').slice(0, 5);
  state.steps = steps;
  state.sleep = sleep;
  state.resting = resting;
  state.weight = weightRows
    .filter((item) => item.weight_lb !== null)
    .map((item) => ({ date: item.date, value: item.weight_lb }));

  renderSummary(summary);
  renderLabs(state.labs);
  renderCharts();
}

function daysAgo(offset) {
  const date = new Date();
  date.setDate(date.getDate() - offset);
  return date.toISOString().slice(0, 10);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(form);
  const payload = {
    date: getToday(),
    weight_lb: formData.get('weight_lb') ? Number(formData.get('weight_lb')) : null,
    sleep_hours: formData.get('sleep_hours') ? Number(formData.get('sleep_hours')) : null,
    water_oz: formData.get('water_oz') ? Number(formData.get('water_oz')) : null,
  };

  statusNode.textContent = 'Saving...';

  try {
    await fetchJson('/api/daily', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    statusNode.textContent = 'Saved for today.';
    await loadDashboard();
  } catch (error) {
    statusNode.textContent = error.message;
  }
});

loadDashboard().catch((error) => {
  summaryTiles.innerHTML = `<div class="empty-block">${error.message}</div>`;
  labFlagsList.innerHTML = '<div class="empty-block">Unable to load dashboard data.</div>';
  ['steps-chart', 'weight-chart', 'sleep-chart', 'resting-chart'].forEach((id) => showChartEmpty(id, true));
});
