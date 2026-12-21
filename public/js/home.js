const CHART_ACCENT = '#1f4fd1';
const CHART_ACCENT_SOFT = '#9fb4ee';
const CHART_GRID = '#e2e5ea';
const CHART_TEXT = '#4a505c';

function chartDefaults() {
  Chart.defaults.font.family = "'IBM Plex Sans', system-ui, sans-serif";
  Chart.defaults.color = CHART_TEXT;
  Chart.defaults.plugins.legend.display = false;
  Chart.defaults.maintainAspectRatio = false;
}

function shortName(name) {
  return name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\b(LLC|Ltd|Limited|BV|SA|Inc\.?)\b/g, '').trim();
}

function drawYearChart(byYear) {
  const currentYear = new Date().getFullYear();
  new Chart(document.getElementById('year-chart'), {
    type: 'bar',
    data: {
      labels: byYear.map((r) => r.year),
      datasets: [{
        data: byYear.map((r) => r.count),
        backgroundColor: byYear.map((r) => (r.year === currentYear ? CHART_ACCENT_SOFT : CHART_ACCENT)),
        borderRadius: 4,
        maxBarThickness: 28
      }]
    },
    options: {
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, grid: { color: CHART_GRID }, ticks: { callback: (v) => v.toLocaleString() } }
      },
      plugins: {
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.parsed.y.toLocaleString()} notices${Number(ctx.label) === currentYear ? ' (year to date)' : ''}`
          }
        }
      }
    }
  });
}

function drawPublisherChart(byPublisher) {
  new Chart(document.getElementById('publisher-chart'), {
    type: 'bar',
    data: {
      labels: byPublisher.map((r) => shortName(r.name)),
      datasets: [{ data: byPublisher.map((r) => r.count), backgroundColor: CHART_ACCENT, borderRadius: 4, maxBarThickness: 22 }]
    },
    options: {
      indexAxis: 'y',
      scales: {
        x: { beginAtZero: true, grid: { color: CHART_GRID }, ticks: { callback: (v) => v.toLocaleString() } },
        y: { grid: { display: false } }
      },
      plugins: {
        tooltip: { callbacks: { label: (ctx) => `${ctx.parsed.x.toLocaleString()} notices` } }
      }
    }
  });
}

function fillStats({ total, byYear, byPublisher }) {
  document.getElementById('stat-total').textContent = total.toLocaleString();
  const peak = byYear.reduce((best, r) => (r.count > best.count ? r : best), { year: '—', count: 0 });
  document.getElementById('stat-peak').textContent = peak.year;
  document.getElementById('stat-peak-label').textContent = `peak year, with ${peak.count.toLocaleString()} notices`;
  if (byPublisher[0]) {
    document.getElementById('stat-top').textContent = shortName(byPublisher[0].name);
    document.getElementById('stat-top-label').textContent = `has the most notices (${byPublisher[0].count.toLocaleString()})`;
  }
}

async function loadTrends() {
  try {
    const trends = await api('/api/trends');
    fillStats(trends);
    drawYearChart(trends.byYear);
    drawPublisherChart(trends.byPublisher);
  } catch (error) {
    document.querySelectorAll('.chart-box').forEach((box) => {
      box.innerHTML = `<p class="empty">Trend data is unavailable right now. ${escapeHtml(error.message)}</p>`;
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  chartDefaults();
  loadTrends();
  loadRecentLookups(document.getElementById('recent-list'), 6);
});
