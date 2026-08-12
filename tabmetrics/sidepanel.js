/* ===================================================================
 * TabMetrics — Side Panel Controller
 * Renders analytics dashboard, charts (canvas), tab navigation,
 * settings modal, and data export.
 * =================================================================== */

'use strict';

/* ---- Globals ---- */
let currentTab = 'today';
let settings = {};
let streaks = {};
const DPR = window.devicePixelRatio || 1;

/* ---- Initialization ---- */
document.addEventListener('DOMContentLoaded', async () => {
  initTabs();
  initSettings();
  initExport();
  initTrackingToggle();
  await loadSettings();
  await refreshCurrentTab();

  /* Engagement tracking */
  if (typeof EngagementTracker !== 'undefined') {
    EngagementTracker.track('open');
  }

  /* Auto-refresh every 30 seconds */
  setInterval(refreshCurrentTab, 30000);
});

/* ---- Tab Navigation ---- */
function initTabs() {
  document.querySelectorAll('.tm-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tm-tab').forEach(t => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      document.querySelectorAll('.tm-panel').forEach(p => p.classList.remove('active'));

      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');

      currentTab = tab.dataset.tab;
      document.getElementById(`panel-${currentTab}`).classList.add('active');
      refreshCurrentTab();
    });
  });
}

async function refreshCurrentTab() {
  await updateStatus();
  switch (currentTab) {
    case 'today': await renderToday(); break;
    case 'week': await renderWeek(); break;
    case 'month': await renderMonth(); break;
    case 'insights': await renderInsights(); break;
  }
}

/* ---- Status Bar ---- */
async function updateStatus() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_TRACKING_STATUS' });
    const indicator = document.getElementById('status-indicator');
    const text = document.getElementById('status-text');
    const btn = document.getElementById('btn-toggle-tracking');

    if (!response.enabled) {
      indicator.className = 'tm-status-indicator paused';
      text.textContent = 'Tracking paused';
      btn.textContent = 'Resume';
    } else if (response.isIdle) {
      indicator.className = 'tm-status-indicator idle';
      text.textContent = 'Idle — ' + (response.currentDomain || 'no active tab');
      btn.textContent = 'Pause';
    } else {
      indicator.className = 'tm-status-indicator';
      text.textContent = response.currentDomain ? `Tracking: ${response.currentDomain}` : 'Tracking active';
      btn.textContent = 'Pause';
    }
  } catch (e) {
    /* Background not ready yet */
  }
}

function initTrackingToggle() {
  document.getElementById('btn-toggle-tracking').addEventListener('click', async () => {
    const response = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
    const newEnabled = !response.settings.trackingEnabled;
    await chrome.runtime.sendMessage({
      type: 'UPDATE_SETTINGS',
      settings: { trackingEnabled: newEnabled }
    });
    await updateStatus();
  });
}

/* ---- Utilities ---- */
function formatDuration(ms) {
  if (ms < 60000) return Math.max(1, Math.round(ms / 1000)) + 's';
  const totalMin = Math.floor(ms / 60000);
  if (totalMin < 60) return totalMin + 'm';
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function formatHours(ms) {
  const hours = ms / 3600000;
  if (hours < 0.1) return '<0.1h';
  return hours.toFixed(1) + 'h';
}

function getDateRange(period) {
  const today = new Date();
  const todayStr = toDateKey(today);

  if (period === 'week') {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    return { start: toDateKey(start), end: todayStr };
  } else if (period === 'month') {
    const start = new Date(today);
    start.setDate(today.getDate() - 29);
    return { start: toDateKey(start), end: todayStr };
  }
  return { start: todayStr, end: todayStr };
}

function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getDayLabel(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

function getShortDate(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/* ---- Today Tab ---- */
async function renderToday() {
  try {
    const [todayResponse, streakResponse] = await Promise.all([
      chrome.runtime.sendMessage({ type: 'GET_TODAY' }),
      chrome.runtime.sendMessage({ type: 'GET_STREAKS' })
    ]);

    const data = todayResponse.data || {};
    streaks = streakResponse.streaks || {};

    const entries = Object.values(data);
    let totalMs = 0, productiveMs = 0;
    const categoryTotals = {};

    entries.forEach(e => {
      totalMs += e.totalMs;
      if (e.productive) productiveMs += e.totalMs;
      if (!categoryTotals[e.category]) {
        categoryTotals[e.category] = {
          name: e.category,
          totalMs: 0,
          color: e.categoryColor,
          icon: e.categoryIcon
        };
      }
      categoryTotals[e.category].totalMs += e.totalMs;
    });

    /* Summary cards */
    document.getElementById('today-total-time').textContent = formatDuration(totalMs);
    document.getElementById('today-productive-pct').textContent =
      totalMs > 0 ? Math.round((productiveMs / totalMs) * 100) + '%' : '0%';
    document.getElementById('today-site-count').textContent = entries.length;
    document.getElementById('today-streak').textContent = (streaks.currentStreak || 0) + 'd';

    /* Donut chart */
    renderDonutChart(categoryTotals, totalMs);

    /* Hourly chart */
    renderHourlyChart(entries);

    /* Top sites */
    renderTopSites('top-sites', entries);

  } catch (e) {
    console.error('Error rendering today:', e);
  }
}

/* ---- Donut Chart ---- */
function renderDonutChart(categoryTotals, totalMs) {
  const canvas = document.getElementById('donut-chart');
  const ctx = canvas.getContext('2d');

  /* Handle DPR */
  const w = 200, h = 200;
  canvas.width = w * DPR;
  canvas.height = h * DPR;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.scale(DPR, DPR);

  ctx.clearRect(0, 0, w, h);

  const cx = w / 2, cy = h / 2;
  const outerR = 90, innerR = 60;
  const cats = Object.values(categoryTotals).sort((a, b) => b.totalMs - a.totalMs);

  if (cats.length === 0 || totalMs === 0) {
    /* Empty state */
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--tm-bg-tertiary').trim() || '#F1F5F9';
    ctx.fill();

    document.getElementById('donut-total').textContent = '0m';
    document.getElementById('category-legend').innerHTML = '';
    return;
  }

  let startAngle = -Math.PI / 2;
  const gap = 0.02;

  cats.forEach(cat => {
    const slice = (cat.totalMs / totalMs) * (Math.PI * 2 - gap * cats.length);
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, startAngle, startAngle + slice);
    ctx.arc(cx, cy, innerR, startAngle + slice, startAngle, true);
    ctx.closePath();
    ctx.fillStyle = cat.color;
    ctx.fill();
    startAngle += slice + gap;
  });

  /* Center text */
  document.getElementById('donut-total').textContent = formatDuration(totalMs);

  /* Legend */
  const legend = document.getElementById('category-legend');
  legend.innerHTML = cats.map(cat =>
    `<div class="tm-legend-item">
       <span class="tm-legend-dot" style="background:${cat.color}"></span>
       <span>${cat.icon} ${cat.name}</span>
       <span class="tm-legend-value">${formatDuration(cat.totalMs)}</span>
     </div>`
  ).join('');
}

/* ---- Hourly Bar Chart ---- */
function renderHourlyChart(entries) {
  const canvas = document.getElementById('hourly-chart');
  const ctx = canvas.getContext('2d');
  const w = canvas.parentElement.clientWidth || 340;
  const h = 120;

  canvas.width = w * DPR;
  canvas.height = h * DPR;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.scale(DPR, DPR);
  ctx.clearRect(0, 0, w, h);

  /* Build hourly buckets from sessions */
  const hourly = new Array(24).fill(0);
  entries.forEach(entry => {
    if (entry.sessions && Array.isArray(entry.sessions)) {
      entry.sessions.forEach(session => {
        const startHour = new Date(session.start).getHours();
        hourly[startHour] += session.duration;
      });
    }
    /* If no sessions recorded, estimate from total */
    if (!entry.sessions || entry.sessions.length === 0) {
      const now = new Date();
      hourly[now.getHours()] += entry.totalMs;
    }
  });

  const maxMs = Math.max(...hourly, 1);
  const barWidth = (w - 40) / 24;
  const chartTop = 10;
  const chartBottom = h - 25;
  const chartHeight = chartBottom - chartTop;
  const colors = getComputedStyle(document.body);
  const primaryColor = colors.getPropertyValue('--tm-primary').trim() || '#3B82F6';
  const tertiaryText = colors.getPropertyValue('--tm-text-tertiary').trim() || '#94A3B8';

  for (let i = 0; i < 24; i++) {
    const x = 20 + i * barWidth;
    const barH = (hourly[i] / maxMs) * chartHeight;

    /* Bar */
    if (hourly[i] > 0) {
      const gradient = ctx.createLinearGradient(x, chartBottom - barH, x, chartBottom);
      gradient.addColorStop(0, primaryColor);
      gradient.addColorStop(1, primaryColor + '66');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.roundRect(x + 1, chartBottom - barH, barWidth - 2, barH, [2, 2, 0, 0]);
      ctx.fill();
    }

    /* Hour labels (every 3h) */
    if (i % 3 === 0) {
      ctx.fillStyle = tertiaryText;
      ctx.font = '9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(i.toString().padStart(2, '0'), x + barWidth / 2, h - 5);
    }
  }

  /* Baseline */
  ctx.strokeStyle = colors.getPropertyValue('--tm-border').trim() || '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(20, chartBottom);
  ctx.lineTo(w - 20, chartBottom);
  ctx.stroke();
}

/* ---- Top Sites ---- */
function renderTopSites(containerId, entries, limit = 10) {
  const container = document.getElementById(containerId);
  const sorted = entries.sort((a, b) => b.totalMs - a.totalMs).slice(0, limit);

  if (sorted.length === 0) {
    container.innerHTML = `
      <div class="tm-empty-state">
        <div class="tm-empty-state-icon">🔍</div>
        <div class="tm-empty-state-text">No browsing data yet. Start browsing to see your top sites.</div>
      </div>`;
    return;
  }

  const maxMs = sorted[0].totalMs;

  container.innerHTML = sorted.map((entry, i) => {
    const pct = (entry.totalMs / maxMs) * 100;
    const favicon = `https://www.google.com/s2/favicons?domain=${entry.domain}&sz=32`;
    return `
      <div class="tm-site-item">
        <span class="tm-site-rank">${i + 1}</span>
        <img class="tm-site-favicon" src="${favicon}" alt="" loading="lazy"
             onerror="this.style.display='none'" />
        <div class="tm-site-info">
          <div class="tm-site-domain">${escapeHtml(entry.domain)}</div>
          <div class="tm-site-category">
            <span class="tm-site-category-dot" style="background:${entry.categoryColor || '#BDC3C7'}"></span>
            ${escapeHtml(entry.category || 'Other')}
            · ${entry.visits || 1} visit${(entry.visits || 1) > 1 ? 's' : ''}
          </div>
        </div>
        <span class="tm-site-time">${formatDuration(entry.totalMs)}</span>
        <div class="tm-site-bar-track">
          <div class="tm-site-bar-fill" style="width:${pct}%;background:${entry.categoryColor || '#BDC3C7'}"></div>
        </div>
      </div>`;
  }).join('');
}

/* ---- Week Tab ---- */
async function renderWeek() {
  try {
    const range = getDateRange('week');
    const response = await chrome.runtime.sendMessage({
      type: 'GET_RANGE',
      startDate: range.start,
      endDate: range.end
    });

    const data = response.data || {};
    let totalMs = 0, productiveMs = 0;
    const allDomains = {};
    const dailyTotals = {};
    const categoryTotals = {};

    /* Generate all dates in range */
    const dates = [];
    const startDate = new Date(range.start + 'T12:00:00');
    const endDate = new Date(range.end + 'T12:00:00');
    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      dates.push(toDateKey(d));
    }

    dates.forEach(dateKey => {
      const dayData = data[dateKey] || {};
      let dayTotal = 0;

      Object.values(dayData).forEach(entry => {
        totalMs += entry.totalMs;
        dayTotal += entry.totalMs;
        if (entry.productive) productiveMs += entry.totalMs;

        if (!allDomains[entry.domain]) {
          allDomains[entry.domain] = { ...entry, totalMs: 0, visits: 0 };
        }
        allDomains[entry.domain].totalMs += entry.totalMs;
        allDomains[entry.domain].visits += (entry.visits || 1);

        const cat = entry.category || 'Other';
        if (!categoryTotals[cat]) {
          categoryTotals[cat] = { name: cat, totalMs: 0, color: entry.categoryColor || '#BDC3C7', icon: entry.categoryIcon || '🌐' };
        }
        categoryTotals[cat].totalMs += entry.totalMs;
      });

      dailyTotals[dateKey] = dayTotal;
    });

    const activeDays = dates.filter(d => (dailyTotals[d] || 0) > 0).length;

    /* Summary */
    document.getElementById('week-total-time').textContent = formatHours(totalMs);
    document.getElementById('week-daily-avg').textContent = formatHours(activeDays > 0 ? totalMs / activeDays : 0);
    document.getElementById('week-productive-pct').textContent =
      totalMs > 0 ? Math.round((productiveMs / totalMs) * 100) + '%' : '0%';
    document.getElementById('week-site-count').textContent = Object.keys(allDomains).length;

    /* Weekly bar chart */
    renderWeekBarChart(dates, dailyTotals);

    /* Category bars */
    renderCategoryBars('week-category-bars', categoryTotals, totalMs);

    /* Top sites */
    renderTopSites('week-top-sites', Object.values(allDomains));

  } catch (e) {
    console.error('Error rendering week:', e);
  }
}

function renderWeekBarChart(dates, dailyTotals) {
  const canvas = document.getElementById('week-bar-chart');
  const ctx = canvas.getContext('2d');
  const w = canvas.parentElement.clientWidth || 340;
  const h = 160;

  canvas.width = w * DPR;
  canvas.height = h * DPR;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.scale(DPR, DPR);
  ctx.clearRect(0, 0, w, h);

  const chartLeft = 40;
  const chartRight = w - 10;
  const chartTop = 10;
  const chartBottom = h - 30;
  const chartHeight = chartBottom - chartTop;
  const barWidth = (chartRight - chartLeft) / dates.length;

  const values = dates.map(d => dailyTotals[d] || 0);
  const maxMs = Math.max(...values, 3600000); /* At least 1 hour */

  const colors = getComputedStyle(document.body);
  const primaryColor = colors.getPropertyValue('--tm-primary').trim() || '#3B82F6';
  const tertiaryText = colors.getPropertyValue('--tm-text-tertiary').trim() || '#94A3B8';
  const borderColor = colors.getPropertyValue('--tm-border').trim() || '#E2E8F0';

  /* Grid lines */
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 0.5;
  ctx.setLineDash([4, 4]);
  for (let i = 0; i <= 4; i++) {
    const y = chartTop + (chartHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(chartLeft, y);
    ctx.lineTo(chartRight, y);
    ctx.stroke();

    /* Y-axis labels */
    const val = maxMs - (maxMs / 4) * i;
    ctx.fillStyle = tertiaryText;
    ctx.font = '9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatHours(val), chartLeft - 4, y + 3);
  }
  ctx.setLineDash([]);

  /* Bars */
  dates.forEach((dateKey, i) => {
    const x = chartLeft + i * barWidth;
    const val = values[i];
    const barH = (val / maxMs) * chartHeight;

    if (val > 0) {
      const gradient = ctx.createLinearGradient(x, chartBottom - barH, x, chartBottom);
      gradient.addColorStop(0, primaryColor);
      gradient.addColorStop(1, primaryColor + '55');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.roundRect(x + 4, chartBottom - barH, barWidth - 8, barH, [4, 4, 0, 0]);
      ctx.fill();
    }

    /* Day label */
    ctx.fillStyle = tertiaryText;
    ctx.font = '10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(getDayLabel(dateKey), x + barWidth / 2, h - 8);
  });

  /* Baseline */
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(chartLeft, chartBottom);
  ctx.lineTo(chartRight, chartBottom);
  ctx.stroke();
}

/* ---- Category Horizontal Bars ---- */
function renderCategoryBars(containerId, categoryTotals, totalMs) {
  const container = document.getElementById(containerId);
  const cats = Object.values(categoryTotals).sort((a, b) => b.totalMs - a.totalMs);

  if (cats.length === 0) {
    container.innerHTML = '<div class="tm-empty-state"><div class="tm-empty-state-text">No data yet</div></div>';
    return;
  }

  const maxMs = cats[0].totalMs;

  container.innerHTML = cats.map(cat => {
    const pct = (cat.totalMs / maxMs) * 100;
    const pctOfTotal = totalMs > 0 ? Math.round((cat.totalMs / totalMs) * 100) : 0;
    return `
      <div class="tm-stacked-row">
        <span class="tm-stacked-label">${cat.icon} ${escapeHtml(cat.name)}</span>
        <div class="tm-stacked-track">
          <div class="tm-stacked-fill" style="width:${pct}%;background:${cat.color}"></div>
        </div>
        <span class="tm-stacked-value">${pctOfTotal}%</span>
      </div>`;
  }).join('');
}

/* ---- Month Tab ---- */
async function renderMonth() {
  try {
    const range = getDateRange('month');
    const response = await chrome.runtime.sendMessage({
      type: 'GET_RANGE',
      startDate: range.start,
      endDate: range.end
    });

    const data = response.data || {};
    let totalMs = 0, productiveMs = 0;
    const allDomains = {};
    const dailyTotals = {};
    const dailyProductive = {};

    /* Generate all dates */
    const dates = [];
    const startDate = new Date(range.start + 'T12:00:00');
    const endDate = new Date(range.end + 'T12:00:00');
    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      dates.push(toDateKey(d));
    }

    dates.forEach(dateKey => {
      const dayData = data[dateKey] || {};
      let dayTotal = 0, dayProductive = 0;

      Object.values(dayData).forEach(entry => {
        totalMs += entry.totalMs;
        dayTotal += entry.totalMs;
        if (entry.productive) {
          productiveMs += entry.totalMs;
          dayProductive += entry.totalMs;
        }

        if (!allDomains[entry.domain]) {
          allDomains[entry.domain] = { ...entry, totalMs: 0, visits: 0 };
        }
        allDomains[entry.domain].totalMs += entry.totalMs;
        allDomains[entry.domain].visits += (entry.visits || 1);
      });

      dailyTotals[dateKey] = dayTotal;
      dailyProductive[dateKey] = dayProductive;
    });

    const activeDays = dates.filter(d => (dailyTotals[d] || 0) > 0).length;

    /* Summary */
    document.getElementById('month-total-time').textContent = formatHours(totalMs);
    document.getElementById('month-daily-avg').textContent = formatHours(activeDays > 0 ? totalMs / activeDays : 0);
    document.getElementById('month-productive-pct').textContent =
      totalMs > 0 ? Math.round((productiveMs / totalMs) * 100) + '%' : '0%';
    document.getElementById('month-site-count').textContent = Object.keys(allDomains).length;

    /* Monthly line chart */
    renderMonthLineChart(dates, dailyTotals);

    /* Productivity trend */
    renderProductivityTrend(dates, dailyTotals, dailyProductive);

    /* Top sites */
    renderTopSites('month-top-sites', Object.values(allDomains));

  } catch (e) {
    console.error('Error rendering month:', e);
  }
}

function renderMonthLineChart(dates, dailyTotals) {
  const canvas = document.getElementById('month-line-chart');
  const ctx = canvas.getContext('2d');
  const w = canvas.parentElement.clientWidth || 340;
  const h = 160;

  canvas.width = w * DPR;
  canvas.height = h * DPR;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.scale(DPR, DPR);
  ctx.clearRect(0, 0, w, h);

  const chartLeft = 40;
  const chartRight = w - 10;
  const chartTop = 10;
  const chartBottom = h - 30;
  const chartHeight = chartBottom - chartTop;

  const values = dates.map(d => dailyTotals[d] || 0);
  const maxMs = Math.max(...values, 3600000);

  const colors = getComputedStyle(document.body);
  const primaryColor = colors.getPropertyValue('--tm-primary').trim() || '#3B82F6';
  const tertiaryText = colors.getPropertyValue('--tm-text-tertiary').trim() || '#94A3B8';
  const borderColor = colors.getPropertyValue('--tm-border').trim() || '#E2E8F0';

  /* Grid */
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 0.5;
  ctx.setLineDash([4, 4]);
  for (let i = 0; i <= 4; i++) {
    const y = chartTop + (chartHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(chartLeft, y);
    ctx.lineTo(chartRight, y);
    ctx.stroke();

    const val = maxMs - (maxMs / 4) * i;
    ctx.fillStyle = tertiaryText;
    ctx.font = '9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatHours(val), chartLeft - 4, y + 3);
  }
  ctx.setLineDash([]);

  if (values.every(v => v === 0)) return;

  /* Area fill */
  const stepX = (chartRight - chartLeft) / Math.max(dates.length - 1, 1);
  ctx.beginPath();
  ctx.moveTo(chartLeft, chartBottom);

  values.forEach((val, i) => {
    const x = chartLeft + i * stepX;
    const y = chartBottom - (val / maxMs) * chartHeight;
    if (i === 0) ctx.lineTo(x, y);
    else ctx.lineTo(x, y);
  });

  ctx.lineTo(chartLeft + (values.length - 1) * stepX, chartBottom);
  ctx.closePath();
  const gradient = ctx.createLinearGradient(0, chartTop, 0, chartBottom);
  gradient.addColorStop(0, primaryColor + '33');
  gradient.addColorStop(1, primaryColor + '05');
  ctx.fillStyle = gradient;
  ctx.fill();

  /* Line */
  ctx.beginPath();
  values.forEach((val, i) => {
    const x = chartLeft + i * stepX;
    const y = chartBottom - (val / maxMs) * chartHeight;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = primaryColor;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  /* Date labels (every ~5 days) */
  const labelInterval = Math.max(1, Math.floor(dates.length / 6));
  dates.forEach((dateKey, i) => {
    if (i % labelInterval === 0 || i === dates.length - 1) {
      const x = chartLeft + i * stepX;
      ctx.fillStyle = tertiaryText;
      ctx.font = '9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(getShortDate(dateKey), x, h - 8);
    }
  });
}

function renderProductivityTrend(dates, dailyTotals, dailyProductive) {
  const canvas = document.getElementById('month-productivity-chart');
  const ctx = canvas.getContext('2d');
  const w = canvas.parentElement.clientWidth || 340;
  const h = 120;

  canvas.width = w * DPR;
  canvas.height = h * DPR;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.scale(DPR, DPR);
  ctx.clearRect(0, 0, w, h);

  const chartLeft = 40;
  const chartRight = w - 10;
  const chartTop = 10;
  const chartBottom = h - 25;
  const chartHeight = chartBottom - chartTop;

  const stepX = (chartRight - chartLeft) / Math.max(dates.length - 1, 1);

  const colors = getComputedStyle(document.body);
  const successColor = colors.getPropertyValue('--tm-success').trim() || '#22C55E';
  const dangerColor = colors.getPropertyValue('--tm-danger').trim() || '#EF4444';
  const tertiaryText = colors.getPropertyValue('--tm-text-tertiary').trim() || '#94A3B8';
  const borderColor = colors.getPropertyValue('--tm-border').trim() || '#E2E8F0';

  /* 50% reference line */
  const midY = chartTop + chartHeight / 2;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 0.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(chartLeft, midY);
  ctx.lineTo(chartRight, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = tertiaryText;
  ctx.font = '9px Inter, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('100%', chartLeft - 4, chartTop + 3);
  ctx.fillText('50%', chartLeft - 4, midY + 3);
  ctx.fillText('0%', chartLeft - 4, chartBottom + 3);

  /* Draw bars */
  const barW = stepX * 0.6;
  dates.forEach((dateKey, i) => {
    const total = dailyTotals[dateKey] || 0;
    const productive = dailyProductive[dateKey] || 0;
    if (total === 0) return;

    const pct = productive / total;
    const x = chartLeft + i * stepX - barW / 2;
    const barH = pct * chartHeight;

    ctx.fillStyle = pct >= 0.5 ? successColor : dangerColor;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.roundRect(x, chartBottom - barH, barW, barH, [2, 2, 0, 0]);
    ctx.fill();
    ctx.globalAlpha = 1;
  });
}

/* ---- Insights Tab ---- */
async function renderInsights() {
  try {
    const [todayResponse, weekResponse, streakResponse] = await Promise.all([
      chrome.runtime.sendMessage({ type: 'GET_TODAY' }),
      chrome.runtime.sendMessage({
        type: 'GET_RANGE',
        ...getDateRange('week')
      }),
      chrome.runtime.sendMessage({ type: 'GET_STREAKS' })
    ]);

    const todayData = todayResponse.data || {};
    const weekData = weekResponse.data || {};
    streaks = streakResponse.streaks || {};

    const insights = [];

    /* Today total */
    let todayTotal = 0, todayProductive = 0;
    const todayCats = {};
    Object.values(todayData).forEach(e => {
      todayTotal += e.totalMs;
      if (e.productive) todayProductive += e.totalMs;
      if (!todayCats[e.category]) todayCats[e.category] = 0;
      todayCats[e.category] += e.totalMs;
    });

    /* Productivity insight */
    if (todayTotal > 0) {
      const pct = Math.round((todayProductive / todayTotal) * 100);
      if (pct >= 70) {
        insights.push({
          icon: '🚀',
          text: `You're <strong>${pct}% productive</strong> today — crushing it! Your focused time is paying off.`,
          type: 'productive'
        });
      } else if (pct >= 40) {
        insights.push({
          icon: '⚡',
          text: `Your productivity is at <strong>${pct}%</strong> today. Good, but you can push higher — try closing some distracting tabs.`,
          type: 'info'
        });
      } else if (todayTotal > 1800000) {
        insights.push({
          icon: '⚠️',
          text: `Only <strong>${pct}% productive</strong> today. You've spent ${formatDuration(todayTotal - todayProductive)} on non-productive sites.`,
          type: 'warning'
        });
      }
    }

    /* Top time sink */
    const topEntries = Object.values(todayData).sort((a, b) => b.totalMs - a.totalMs);
    if (topEntries.length > 0 && todayTotal > 600000) {
      const top = topEntries[0];
      const pct = Math.round((top.totalMs / todayTotal) * 100);
      if (pct > 30) {
        insights.push({
          icon: '🎯',
          text: `<strong>${top.domain}</strong> accounts for <strong>${pct}%</strong> of your browsing today (${formatDuration(top.totalMs)}).`,
          type: 'info'
        });
      }
    }

    /* Streak */
    if (streaks.currentStreak >= 7) {
      insights.push({
        icon: '🔥',
        text: `You're on a <strong>${streaks.currentStreak}-day streak!</strong> Your longest ever is ${streaks.longestStreak} days.`,
        type: 'streak'
      });
    } else if (streaks.currentStreak >= 3) {
      insights.push({
        icon: '⚡',
        text: `<strong>${streaks.currentStreak}-day streak!</strong> Keep it going. Best: ${streaks.longestStreak} days.`,
        type: 'streak'
      });
    }

    /* Week comparison */
    const dates = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      dates.push(toDateKey(d));
    }

    const dayTotals = dates.map(dk => {
      let total = 0;
      Object.values(weekData[dk] || {}).forEach(e => total += e.totalMs);
      return total;
    });

    const weekAvg = dayTotals.reduce((a, b) => a + b, 0) / Math.max(dayTotals.filter(d => d > 0).length, 1);
    if (todayTotal > 0 && weekAvg > 0) {
      const diff = ((todayTotal - weekAvg) / weekAvg) * 100;
      if (diff > 20) {
        insights.push({
          icon: '📈',
          text: `You're browsing <strong>${Math.abs(Math.round(diff))}% more</strong> than your weekly average today.`,
          type: 'warning'
        });
      } else if (diff < -20) {
        insights.push({
          icon: '📉',
          text: `<strong>${Math.abs(Math.round(diff))}% less</strong> browsing than your weekly average — more focused day!`,
          type: 'productive'
        });
      }
    }

    /* Category insights */
    const topCat = Object.entries(todayCats).sort((a, b) => b[1] - a[1])[0];
    if (topCat && todayTotal > 600000) {
      const catPct = Math.round((topCat[1] / todayTotal) * 100);
      insights.push({
        icon: '📊',
        text: `Your top category today is <strong>${topCat[0]}</strong> at <strong>${catPct}%</strong> of total time (${formatDuration(topCat[1])}).`,
        type: 'info'
      });
    }

    /* Social media warning */
    const socialTime = todayCats['Social Media'] || 0;
    if (socialTime > 3600000) {
      insights.push({
        icon: '📱',
        text: `You've spent <strong>${formatDuration(socialTime)}</strong> on social media today. That's ${Math.round(socialTime / 3600000)}+ hours.`,
        type: 'warning'
      });
    }

    /* Render insights */
    const container = document.getElementById('insights-container');
    if (insights.length === 0) {
      container.innerHTML = `
        <div class="tm-insight-card">
          <div class="tm-insight-icon">⏳</div>
          <div class="tm-insight-text">Browse a bit more and insights will appear here. We need at least 10 minutes of data.</div>
        </div>`;
    } else {
      container.innerHTML = insights.map(ins =>
        `<div class="tm-insight-card tm-insight-${ins.type}">
           <div class="tm-insight-icon">${ins.icon}</div>
           <div class="tm-insight-text">${ins.text}</div>
         </div>`
      ).join('');
    }

  } catch (e) {
    console.error('Error rendering insights:', e);
  }
}

/* ---- Settings ---- */
async function loadSettings() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
    settings = response.settings || {};

    document.getElementById('setting-badge-format').value = settings.badgeFormat || 'hours';
    document.getElementById('setting-show-badge').checked = settings.showBadge !== false;
    document.getElementById('setting-idle-threshold').value = settings.idleThreshold || 60;
    document.getElementById('setting-data-retention').value = settings.dataRetention || 90;

    renderExcludedDomains();
  } catch (e) {
    /* Background not ready */
  }
}

function initSettings() {
  const modal = document.getElementById('settings-modal');
  const btnOpen = document.getElementById('btn-settings');
  const btnClose = document.getElementById('btn-close-settings');

  btnOpen.addEventListener('click', () => {
    modal.hidden = false;
    loadSettings();
  });

  btnClose.addEventListener('click', () => modal.hidden = true);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.hidden = true;
  });

  /* Settings change handlers */
  document.getElementById('setting-badge-format').addEventListener('change', async (e) => {
    await chrome.runtime.sendMessage({
      type: 'UPDATE_SETTINGS',
      settings: { badgeFormat: e.target.value }
    });
  });

  document.getElementById('setting-show-badge').addEventListener('change', async (e) => {
    await chrome.runtime.sendMessage({
      type: 'UPDATE_SETTINGS',
      settings: { showBadge: e.target.checked }
    });
  });

  document.getElementById('setting-idle-threshold').addEventListener('change', async (e) => {
    const val = Math.max(15, Math.min(600, parseInt(e.target.value) || 60));
    e.target.value = val;
    await chrome.runtime.sendMessage({
      type: 'UPDATE_SETTINGS',
      settings: { idleThreshold: val }
    });
  });

  document.getElementById('setting-data-retention').addEventListener('change', async (e) => {
    const val = Math.max(7, Math.min(365, parseInt(e.target.value) || 90));
    e.target.value = val;
    await chrome.runtime.sendMessage({
      type: 'UPDATE_SETTINGS',
      settings: { dataRetention: val }
    });
  });

  /* Add excluded domain */
  document.getElementById('btn-add-exclude').addEventListener('click', async () => {
    const input = document.getElementById('input-exclude-domain');
    const domain = input.value.trim().toLowerCase();
    if (!domain) return;

    if (!settings.excludedDomains) settings.excludedDomains = [];
    if (!settings.excludedDomains.includes(domain)) {
      settings.excludedDomains.push(domain);
      await chrome.runtime.sendMessage({
        type: 'UPDATE_SETTINGS',
        settings: { excludedDomains: settings.excludedDomains }
      });
      renderExcludedDomains();
    }
    input.value = '';
  });

  /* Clear all data */
  document.getElementById('btn-clear-all-data').addEventListener('click', async () => {
    if (confirm('Are you sure you want to delete all tracking data? This cannot be undone.')) {
      await chrome.runtime.sendMessage({ type: 'CLEAR_DATA' });
      modal.hidden = true;
      await refreshCurrentTab();
    }
  });
}

function renderExcludedDomains() {
  const container = document.getElementById('excluded-list');
  const domains = settings.excludedDomains || [];

  container.innerHTML = domains.map(domain =>
    `<span class="tm-excluded-tag">
       ${escapeHtml(domain)}
       <button data-domain="${escapeHtml(domain)}" title="Remove" aria-label="Remove ${domain}">×</button>
     </span>`
  ).join('');

  container.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', async () => {
      const domain = btn.dataset.domain;
      settings.excludedDomains = (settings.excludedDomains || []).filter(d => d !== domain);
      await chrome.runtime.sendMessage({
        type: 'UPDATE_SETTINGS',
        settings: { excludedDomains: settings.excludedDomains }
      });
      renderExcludedDomains();
    });
  });
}

/* ---- Export ---- */
function initExport() {
  document.getElementById('btn-export').addEventListener('click', async () => {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'EXPORT_DATA' });
      const blob = new Blob([JSON.stringify(response.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tabmetrics-export-${toDateKey(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);

      if (typeof EngagementTracker !== 'undefined') {
        EngagementTracker.track('export');
      }
    } catch (e) {
      console.error('Export failed:', e);
    }
  });
}

/* ---- Helpers ---- */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
