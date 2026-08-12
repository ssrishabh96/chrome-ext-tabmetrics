/* ===================================================================
 * TabMetrics — Engagement Tracker
 * Tracks usage metrics, streaks, and milestones locally via
 * chrome.storage.local. Zero external calls.
 * =================================================================== */

const EngagementTracker = (() => {
  'use strict';

  const STORAGE_KEY = 'tabmetrics_engagement';

  function defaultData() {
    return {
      installDate: new Date().toISOString(),
      totalOpens: 0,
      totalExports: 0,
      totalSettingsChanges: 0,
      totalTabSwitches: 0,
      totalInsightsViews: 0,
      totalPauses: 0,
      totalResumes: 0,
      totalExclusions: 0,
      totalDataClears: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: null,
      activeDays: [],
      milestones: [],
      sessions: []
    };
  }

  async function load() {
    return new Promise((resolve) => {
      chrome.storage.local.get(STORAGE_KEY, (result) => {
        resolve(result[STORAGE_KEY] || defaultData());
      });
    });
  }

  async function save(data) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [STORAGE_KEY]: data }, resolve);
    });
  }

  function todayStr() {
    return new Date().toISOString().split('T')[0];
  }

  function updateStreak(data) {
    const today = todayStr();
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

    if (data.lastActiveDate === today) return;

    if (data.lastActiveDate === yesterday) {
      data.currentStreak++;
    } else if (data.lastActiveDate !== today) {
      data.currentStreak = 1;
    }

    if (data.currentStreak > data.longestStreak) {
      data.longestStreak = data.currentStreak;
    }

    data.lastActiveDate = today;

    if (!data.activeDays.includes(today)) {
      data.activeDays.push(today);
      if (data.activeDays.length > 90) {
        data.activeDays = data.activeDays.slice(-90);
      }
    }
  }

  function checkMilestones(data) {
    const checks = [
      { id: 'first_open', label: 'First Dashboard View', condition: () => data.totalOpens >= 1 },
      { id: 'explorer_10', label: 'Dashboard Explorer (10 opens)', condition: () => data.totalOpens >= 10 },
      { id: 'analyst_50', label: 'Data Analyst (50 opens)', condition: () => data.totalOpens >= 50 },
      { id: 'power_user', label: 'Power User (100 opens)', condition: () => data.totalOpens >= 100 },
      { id: 'first_export', label: 'First Data Export', condition: () => data.totalExports >= 1 },
      { id: 'customizer', label: 'Customizer (5 settings changes)', condition: () => data.totalSettingsChanges >= 5 },
      { id: 'insight_seeker', label: 'Insight Seeker (10 insights views)', condition: () => data.totalInsightsViews >= 10 },
      { id: 'streak_3', label: '3-Day Streak', condition: () => data.longestStreak >= 3 },
      { id: 'streak_7', label: '7-Day Streak', condition: () => data.longestStreak >= 7 },
      { id: 'streak_30', label: '30-Day Streak', condition: () => data.longestStreak >= 30 }
    ];

    const earned = data.milestones.map(m => m.id);
    for (const check of checks) {
      if (!earned.includes(check.id) && check.condition()) {
        data.milestones.push({
          id: check.id,
          label: check.label,
          earnedAt: new Date().toISOString()
        });
      }
    }
  }

  async function track(event, meta = {}) {
    const data = await load();
    updateStreak(data);

    switch (event) {
      case 'open': data.totalOpens++; break;
      case 'export': data.totalExports++; break;
      case 'settingsChange': data.totalSettingsChanges++; break;
      case 'tabSwitch': data.totalTabSwitches++; break;
      case 'insightsView': data.totalInsightsViews++; break;
      case 'pause': data.totalPauses++; break;
      case 'resume': data.totalResumes++; break;
      case 'exclude': data.totalExclusions++; break;
      case 'clearData': data.totalDataClears++; break;
    }

    checkMilestones(data);
    await save(data);
    return data;
  }

  async function getStats() {
    return load();
  }

  async function reset() {
    await save(defaultData());
  }

  return { track, getStats, reset, STORAGE_KEY };
})();

if (typeof globalThis !== 'undefined') {
  globalThis.EngagementTracker = EngagementTracker;
}
