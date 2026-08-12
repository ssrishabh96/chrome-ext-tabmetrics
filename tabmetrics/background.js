/* ===================================================================
 * TabMetrics — Background Service Worker
 * Tracks active tab time, idle detection, domain classification,
 * and periodic data persistence. Zero external API calls.
 * =================================================================== */

'use strict';

/* ---- Constants ---- */
const STORAGE_KEYS = {
  DAILY_DATA: 'tm_daily',
  SETTINGS: 'tm_settings',
  TRACKING_STATE: 'tm_state',
  CATEGORIES: 'tm_categories',
  GOALS: 'tm_goals',
  STREAKS: 'tm_streaks'
};

const IDLE_THRESHOLD_SECONDS = 60;
const SAVE_INTERVAL_MINUTES = 1;
const DATA_RETENTION_DAYS = 90;

/* ---- Default Categories ---- */
const DEFAULT_CATEGORIES = {
  'Social Media': {
    color: '#E74C3C',
    icon: '💬',
    domains: [
      'facebook.com', 'instagram.com', 'twitter.com', 'x.com',
      'tiktok.com', 'snapchat.com', 'reddit.com', 'threads.net',
      'linkedin.com', 'pinterest.com', 'tumblr.com', 'mastodon.social',
      'bsky.app', 'discord.com'
    ],
    productive: false
  },
  'Productivity': {
    color: '#27AE60',
    icon: '⚡',
    domains: [
      'notion.so', 'docs.google.com', 'sheets.google.com',
      'slides.google.com', 'drive.google.com', 'calendar.google.com',
      'asana.com', 'trello.com', 'monday.com', 'linear.app',
      'jira.atlassian.com', 'clickup.com', 'todoist.com',
      'airtable.com', 'figma.com', 'miro.com', 'slack.com'
    ],
    productive: true
  },
  'Development': {
    color: '#3498DB',
    icon: '💻',
    domains: [
      'github.com', 'gitlab.com', 'bitbucket.org', 'stackoverflow.com',
      'developer.mozilla.org', 'npmjs.com', 'pypi.org', 'crates.io',
      'hub.docker.com', 'vercel.com', 'netlify.com', 'heroku.com',
      'aws.amazon.com', 'console.cloud.google.com', 'portal.azure.com',
      'codepen.io', 'codesandbox.io', 'replit.com', 'localhost'
    ],
    productive: true
  },
  'Communication': {
    color: '#9B59B6',
    icon: '📧',
    domains: [
      'mail.google.com', 'outlook.live.com', 'outlook.office.com',
      'mail.yahoo.com', 'protonmail.com', 'zoom.us', 'meet.google.com',
      'teams.microsoft.com', 'webex.com', 'whereby.com'
    ],
    productive: true
  },
  'Entertainment': {
    color: '#F39C12',
    icon: '🎬',
    domains: [
      'youtube.com', 'netflix.com', 'hulu.com', 'disneyplus.com',
      'twitch.tv', 'spotify.com', 'music.apple.com', 'soundcloud.com',
      'vimeo.com', 'crunchyroll.com', 'primevideo.com', 'hbomax.com',
      'peacocktv.com', 'paramountplus.com'
    ],
    productive: false
  },
  'News & Media': {
    color: '#1ABC9C',
    icon: '📰',
    domains: [
      'cnn.com', 'bbc.com', 'nytimes.com', 'washingtonpost.com',
      'theguardian.com', 'reuters.com', 'apnews.com', 'bloomberg.com',
      'techcrunch.com', 'theverge.com', 'arstechnica.com', 'wired.com',
      'hackernews.com', 'news.ycombinator.com', 'medium.com', 'substack.com'
    ],
    productive: false
  },
  'Shopping': {
    color: '#E67E22',
    icon: '🛒',
    domains: [
      'amazon.com', 'ebay.com', 'walmart.com', 'target.com',
      'bestbuy.com', 'etsy.com', 'shopify.com', 'aliexpress.com',
      'wish.com', 'costco.com', 'homedepot.com', 'ikea.com'
    ],
    productive: false
  },
  'Finance': {
    color: '#2C3E50',
    icon: '💰',
    domains: [
      'robinhood.com', 'chase.com', 'bankofamerica.com', 'wellsfargo.com',
      'fidelity.com', 'schwab.com', 'vanguard.com', 'coinbase.com',
      'tradingview.com', 'finance.yahoo.com', 'mint.com', 'ynab.com',
      'personal.capital.com', 'nerdwallet.com'
    ],
    productive: true
  },
  'Education': {
    color: '#8E44AD',
    icon: '📚',
    domains: [
      'coursera.org', 'udemy.com', 'edx.org', 'khanacademy.org',
      'udacity.com', 'pluralsight.com', 'skillshare.com',
      'duolingo.com', 'brilliant.org', 'leetcode.com', 'hackerrank.com',
      'wikipedia.org', 'scholar.google.com', 'arxiv.org'
    ],
    productive: true
  },
  'Search': {
    color: '#95A5A6',
    icon: '🔍',
    domains: [
      'google.com', 'bing.com', 'duckduckgo.com', 'brave.com',
      'search.yahoo.com', 'startpage.com'
    ],
    productive: false
  }
};

/* ---- Tracking State ---- */
let currentState = {
  activeTabId: null,
  activeDomain: null,
  activeUrl: null,
  activeTitle: null,
  startTime: null,
  isIdle: false,
  windowFocused: true
};

let dailyBuffer = {};
let categories = {};
let settings = {};

/* ---- Initialization ---- */
chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({ url: 'onboarding.html' });
    await chrome.storage.local.set({
      [STORAGE_KEYS.CATEGORIES]: DEFAULT_CATEGORIES,
      [STORAGE_KEYS.SETTINGS]: {
        trackingEnabled: true,
        idleThreshold: IDLE_THRESHOLD_SECONDS,
        dataRetention: DATA_RETENTION_DAYS,
        showBadge: true,
        badgeFormat: 'hours', // hours, productive
        dailyGoalMinutes: 0,
        productiveGoalPercent: 0,
        excludedDomains: [],
        theme: 'system'
      },
      [STORAGE_KEYS.STREAKS]: {
        currentStreak: 0,
        longestStreak: 0,
        lastActiveDate: null
      }
    });
  }

  /* Context menu */
  chrome.contextMenus.create({
    id: 'tm-open-dashboard',
    title: 'Open TabMetrics Dashboard',
    contexts: ['action']
  });
  chrome.contextMenus.create({
    id: 'tm-toggle-tracking',
    title: 'Pause Tracking',
    contexts: ['action']
  });
  chrome.contextMenus.create({
    id: 'tm-exclude-site',
    title: 'Exclude This Site',
    contexts: ['action']
  });

  await initTracking();
});

chrome.runtime.onStartup.addListener(async () => {
  await initTracking();
});

async function initTracking() {
  const result = await chrome.storage.local.get([
    STORAGE_KEYS.CATEGORIES,
    STORAGE_KEYS.SETTINGS,
    STORAGE_KEYS.TRACKING_STATE
  ]);

  categories = result[STORAGE_KEYS.CATEGORIES] || DEFAULT_CATEGORIES;
  settings = result[STORAGE_KEYS.SETTINGS] || { trackingEnabled: true, showBadge: true, badgeFormat: 'hours' };

  if (result[STORAGE_KEYS.TRACKING_STATE]) {
    currentState = { ...currentState, ...result[STORAGE_KEYS.TRACKING_STATE] };
  }

  /* Load today's buffer */
  const todayKey = getTodayKey();
  const dailyResult = await chrome.storage.local.get(STORAGE_KEYS.DAILY_DATA);
  const allDaily = dailyResult[STORAGE_KEYS.DAILY_DATA] || {};
  dailyBuffer = allDaily[todayKey] || {};

  /* Set up idle detection */
  chrome.idle.setDetectionInterval(settings.idleThreshold || IDLE_THRESHOLD_SECONDS);

  /* Set up save alarm */
  chrome.alarms.create('tm-save', { periodInMinutes: SAVE_INTERVAL_MINUTES });
  chrome.alarms.create('tm-badge-update', { periodInMinutes: 0.5 });
  chrome.alarms.create('tm-daily-cleanup', { periodInMinutes: 60 });

  /* Start tracking the current active tab */
  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (activeTab) {
      startTracking(activeTab.id, activeTab.url, activeTab.title);
    }
  } catch (e) {
    /* Tab query can fail if no windows open */
  }
}

/* ---- Domain Extraction ---- */
function extractDomain(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol === 'chrome:' || u.protocol === 'chrome-extension:' ||
        u.protocol === 'about:' || u.protocol === 'devtools:') {
      return null;
    }
    let hostname = u.hostname;
    /* Strip www. prefix */
    if (hostname.startsWith('www.')) {
      hostname = hostname.substring(4);
    }
    return hostname || null;
  } catch {
    return null;
  }
}

function getTodayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/* ---- Category Matching ---- */
function categorize(domain) {
  if (!domain) return { name: 'Other', color: '#BDC3C7', icon: '🌐', productive: false };

  for (const [catName, cat] of Object.entries(categories)) {
    for (const d of cat.domains) {
      if (domain === d || domain.endsWith('.' + d)) {
        return { name: catName, color: cat.color, icon: cat.icon, productive: cat.productive };
      }
    }
  }

  return { name: 'Other', color: '#BDC3C7', icon: '🌐', productive: false };
}

/* ---- Time Tracking ---- */
function startTracking(tabId, url, title) {
  /* Flush previous tracking */
  flushCurrentSession();

  const domain = extractDomain(url);
  if (!domain || !settings.trackingEnabled) {
    currentState.activeTabId = tabId;
    currentState.activeDomain = null;
    currentState.startTime = null;
    return;
  }

  /* Check exclusions */
  if (settings.excludedDomains && settings.excludedDomains.includes(domain)) {
    currentState.activeTabId = tabId;
    currentState.activeDomain = null;
    currentState.startTime = null;
    return;
  }

  currentState = {
    activeTabId: tabId,
    activeDomain: domain,
    activeUrl: url,
    activeTitle: title || domain,
    startTime: Date.now(),
    isIdle: false,
    windowFocused: true
  };
}

function flushCurrentSession() {
  if (!currentState.activeDomain || !currentState.startTime || currentState.isIdle) {
    return;
  }

  const elapsed = Date.now() - currentState.startTime;
  if (elapsed < 1000) return; /* Ignore sub-second visits */

  const domain = currentState.activeDomain;
  const todayKey = getTodayKey();

  if (!dailyBuffer[domain]) {
    const cat = categorize(domain);
    dailyBuffer[domain] = {
      domain,
      totalMs: 0,
      visits: 0,
      firstVisit: currentState.startTime,
      lastVisit: Date.now(),
      category: cat.name,
      categoryColor: cat.color,
      categoryIcon: cat.icon,
      productive: cat.productive,
      titles: new Set(),
      sessions: []
    };
  }

  const entry = dailyBuffer[domain];
  entry.totalMs += elapsed;
  entry.visits++;
  entry.lastVisit = Date.now();

  if (currentState.activeTitle) {
    if (entry.titles instanceof Set) {
      entry.titles.add(currentState.activeTitle);
    } else if (Array.isArray(entry.titles)) {
      if (!entry.titles.includes(currentState.activeTitle)) {
        entry.titles.push(currentState.activeTitle);
      }
    }
  }

  /* Keep last 20 sessions for detail view */
  if (entry.sessions.length < 20) {
    entry.sessions.push({
      start: currentState.startTime,
      end: Date.now(),
      duration: elapsed,
      title: currentState.activeTitle
    });
  }

  /* Reset start time for continuing session */
  currentState.startTime = Date.now();
}

/* ---- Event Listeners ---- */
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    startTracking(activeInfo.tabId, tab.url, tab.title);
  } catch (e) {
    /* Tab may have been closed already */
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tabId === currentState.activeTabId && changeInfo.url) {
    startTracking(tabId, changeInfo.url, tab.title);
  }
  if (tabId === currentState.activeTabId && changeInfo.title) {
    currentState.activeTitle = changeInfo.title;
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === currentState.activeTabId) {
    flushCurrentSession();
    currentState.activeTabId = null;
    currentState.activeDomain = null;
    currentState.startTime = null;
  }
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    /* Browser lost focus */
    flushCurrentSession();
    currentState.windowFocused = false;
    currentState.startTime = null;
  } else {
    currentState.windowFocused = true;
    /* Restart tracking for the current domain */
    if (currentState.activeDomain && !currentState.isIdle) {
      currentState.startTime = Date.now();
    }
  }
});

chrome.idle.onStateChanged.addListener((state) => {
  if (state === 'idle' || state === 'locked') {
    flushCurrentSession();
    currentState.isIdle = true;
    currentState.startTime = null;
  } else if (state === 'active') {
    currentState.isIdle = false;
    if (currentState.activeDomain && currentState.windowFocused) {
      currentState.startTime = Date.now();
    }
  }
});

/* ---- Context Menu ---- */
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'tm-open-dashboard') {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  } else if (info.menuItemId === 'tm-toggle-tracking') {
    settings.trackingEnabled = !settings.trackingEnabled;
    if (!settings.trackingEnabled) {
      flushCurrentSession();
    }
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
    chrome.contextMenus.update('tm-toggle-tracking', {
      title: settings.trackingEnabled ? 'Pause Tracking' : 'Resume Tracking'
    });
  } else if (info.menuItemId === 'tm-exclude-site') {
    const domain = extractDomain(tab.url);
    if (domain) {
      if (!settings.excludedDomains) settings.excludedDomains = [];
      if (!settings.excludedDomains.includes(domain)) {
        settings.excludedDomains.push(domain);
        await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
        flushCurrentSession();
        currentState.activeDomain = null;
        currentState.startTime = null;
      }
    }
  }
});

/* ---- Alarms ---- */
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'tm-save') {
    await persistData();
  } else if (alarm.name === 'tm-badge-update') {
    await updateBadge();
  } else if (alarm.name === 'tm-daily-cleanup') {
    await cleanupOldData();
  }
});

/* ---- Data Persistence ---- */
async function persistData() {
  flushCurrentSession();

  /* Serialize Sets to Arrays for storage */
  const serializable = {};
  for (const [domain, data] of Object.entries(dailyBuffer)) {
    serializable[domain] = {
      ...data,
      titles: data.titles instanceof Set ? [...data.titles] : (data.titles || [])
    };
  }

  const todayKey = getTodayKey();
  const result = await chrome.storage.local.get(STORAGE_KEYS.DAILY_DATA);
  const allDaily = result[STORAGE_KEYS.DAILY_DATA] || {};
  allDaily[todayKey] = serializable;

  await chrome.storage.local.set({
    [STORAGE_KEYS.DAILY_DATA]: allDaily,
    [STORAGE_KEYS.TRACKING_STATE]: {
      activeTabId: currentState.activeTabId,
      activeDomain: currentState.activeDomain,
      activeUrl: currentState.activeUrl,
      activeTitle: currentState.activeTitle,
      startTime: currentState.startTime,
      isIdle: currentState.isIdle,
      windowFocused: currentState.windowFocused
    }
  });

  /* Update streak */
  await updateStreak();
}

async function updateStreak() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.STREAKS);
  const streaks = result[STORAGE_KEYS.STREAKS] || {
    currentStreak: 0,
    longestStreak: 0,
    lastActiveDate: null
  };

  const today = getTodayKey();
  if (streaks.lastActiveDate === today) return;

  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  if (streaks.lastActiveDate === yesterday) {
    streaks.currentStreak++;
  } else if (streaks.lastActiveDate !== today) {
    streaks.currentStreak = 1;
  }

  if (streaks.currentStreak > streaks.longestStreak) {
    streaks.longestStreak = streaks.currentStreak;
  }

  streaks.lastActiveDate = today;
  await chrome.storage.local.set({ [STORAGE_KEYS.STREAKS]: streaks });
}

async function cleanupOldData() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.DAILY_DATA);
  const allDaily = result[STORAGE_KEYS.DAILY_DATA] || {};
  const retention = (settings.dataRetention || DATA_RETENTION_DAYS) * 86400000;
  const cutoff = Date.now() - retention;
  let changed = false;

  for (const dateKey of Object.keys(allDaily)) {
    const date = new Date(dateKey);
    if (date.getTime() < cutoff) {
      delete allDaily[dateKey];
      changed = true;
    }
  }

  if (changed) {
    await chrome.storage.local.set({ [STORAGE_KEYS.DAILY_DATA]: allDaily });
  }
}

/* ---- Badge Update ---- */
async function updateBadge() {
  if (!settings.showBadge) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }

  flushCurrentSession();

  let totalMs = 0;
  let productiveMs = 0;
  for (const data of Object.values(dailyBuffer)) {
    totalMs += data.totalMs;
    if (data.productive) productiveMs += data.totalMs;
  }

  let text = '';
  let bgColor = '#3498DB';

  if (settings.badgeFormat === 'productive') {
    const pct = totalMs > 0 ? Math.round((productiveMs / totalMs) * 100) : 0;
    text = pct + '%';
    bgColor = pct >= 70 ? '#27AE60' : pct >= 40 ? '#F39C12' : '#E74C3C';
  } else {
    const hours = totalMs / 3600000;
    if (hours >= 1) {
      text = hours.toFixed(1) + 'h';
    } else {
      text = Math.round(totalMs / 60000) + 'm';
    }
  }

  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color: bgColor });
}

/* ---- Message Handling ---- */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message).then(sendResponse);
  return true; /* Keep channel open for async */
});

async function handleMessage(message) {
  switch (message.type) {
    case 'GET_TODAY': {
      flushCurrentSession();
      const serializable = {};
      for (const [domain, data] of Object.entries(dailyBuffer)) {
        serializable[domain] = {
          ...data,
          titles: data.titles instanceof Set ? [...data.titles] : (data.titles || [])
        };
      }
      return { data: serializable, date: getTodayKey() };
    }

    case 'GET_RANGE': {
      const result = await chrome.storage.local.get(STORAGE_KEYS.DAILY_DATA);
      const allDaily = result[STORAGE_KEYS.DAILY_DATA] || {};
      const range = {};

      /* Include today's live buffer */
      const todayKey = getTodayKey();
      if (message.startDate <= todayKey && message.endDate >= todayKey) {
        flushCurrentSession();
        const serializable = {};
        for (const [domain, data] of Object.entries(dailyBuffer)) {
          serializable[domain] = {
            ...data,
            titles: data.titles instanceof Set ? [...data.titles] : (data.titles || [])
          };
        }
        range[todayKey] = serializable;
      }

      for (const [dateKey, dayData] of Object.entries(allDaily)) {
        if (dateKey >= message.startDate && dateKey <= message.endDate && dateKey !== todayKey) {
          range[dateKey] = dayData;
        }
      }

      return { data: range };
    }

    case 'GET_SETTINGS': {
      return { settings };
    }

    case 'UPDATE_SETTINGS': {
      settings = { ...settings, ...message.settings };
      await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
      if (message.settings.idleThreshold) {
        chrome.idle.setDetectionInterval(message.settings.idleThreshold);
      }
      return { ok: true };
    }

    case 'GET_CATEGORIES': {
      return { categories };
    }

    case 'UPDATE_CATEGORIES': {
      categories = message.categories;
      await chrome.storage.local.set({ [STORAGE_KEYS.CATEGORIES]: categories });
      return { ok: true };
    }

    case 'GET_STREAKS': {
      const result = await chrome.storage.local.get(STORAGE_KEYS.STREAKS);
      return { streaks: result[STORAGE_KEYS.STREAKS] || { currentStreak: 0, longestStreak: 0 } };
    }

    case 'EXPORT_DATA': {
      const result = await chrome.storage.local.get(STORAGE_KEYS.DAILY_DATA);
      const allDaily = result[STORAGE_KEYS.DAILY_DATA] || {};
      return { data: allDaily };
    }

    case 'CLEAR_DATA': {
      dailyBuffer = {};
      await chrome.storage.local.set({
        [STORAGE_KEYS.DAILY_DATA]: {},
        [STORAGE_KEYS.STREAKS]: { currentStreak: 0, longestStreak: 0, lastActiveDate: null }
      });
      return { ok: true };
    }

    case 'GET_TRACKING_STATUS': {
      return {
        enabled: settings.trackingEnabled,
        currentDomain: currentState.activeDomain,
        isIdle: currentState.isIdle,
        windowFocused: currentState.windowFocused
      };
    }

    default:
      return { error: 'Unknown message type' };
  }
}

/* ---- Side Panel Open ---- */
chrome.action.onClicked.addListener(async (tab) => {
  await chrome.sidePanel.open({ windowId: tab.windowId });
});
