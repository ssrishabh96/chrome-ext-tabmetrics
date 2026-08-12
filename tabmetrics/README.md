# TabMetrics: Browser Usage Analytics

📊 **Track how you spend time online with beautiful analytics.**

TabMetrics automatically tracks your browsing time, categorizes websites, and presents beautiful analytics — all 100% private, with zero data leaving your browser.

## Features

### ⏱️ Automatic Time Tracking
- Tracks time spent on every website automatically in the background
- Idle detection — pauses tracking when you step away
- Window focus detection — only counts time when Chrome is active
- Per-session tracking with accurate timestamps

### 📊 Beautiful Analytics Dashboard
- **Today View**: Real-time summary, donut chart by category, hourly activity timeline, top sites
- **Week View**: 7-day bar chart, daily averages, category breakdown bars
- **Month View**: 30-day trend line, productivity trend visualization, comprehensive site list
- **Insights**: Smart AI-free analytics — productivity warnings, time sink detection, streak tracking, week-over-week comparisons

### 🏷️ Smart Website Categories
10 built-in categories with 100+ pre-classified domains:
- Social Media (Facebook, Instagram, Reddit, etc.)
- Productivity (Notion, Google Docs, Asana, etc.)
- Development (GitHub, StackOverflow, VS Code, etc.)
- Communication (Gmail, Slack, Zoom, etc.)
- Entertainment (YouTube, Netflix, Twitch, etc.)
- News & Media (HackerNews, TechCrunch, etc.)
- Shopping (Amazon, eBay, etc.)
- Finance (Robinhood, TradingView, etc.)
- Education (Coursera, LeetCode, etc.)
- Search (Google, DuckDuckGo, etc.)

### 🔥 Productivity Scoring
- Real-time productive vs. unproductive time ratio
- Badge shows either total time or productivity percentage
- Color-coded indicators (green = productive, red = distracting)

### 🎯 Smart Insights
- Productivity level detection with actionable tips
- Top time-sink identification
- Social media usage warnings
- Week-over-week trend comparisons
- Daily streak tracking

### ⚙️ Customizable
- Toggle tracking on/off from context menu or status bar
- Exclude specific domains from tracking
- Configurable idle timeout (15–600 seconds)
- Data retention period (7–365 days)
- Badge display format (hours or productivity %)
- Full data export (JSON)

### 🔒 Privacy First
- **100% local** — all data stored in `chrome.storage.local`
- **Zero network requests** — nothing is ever sent anywhere
- **No analytics** — we don't track you tracking yourself
- **You own your data** — export or delete anytime

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+M` (`Cmd+Shift+M` on Mac) | Open TabMetrics dashboard |

## Installation

1. Download or clone this repository
2. Open `chrome://extensions/` in Chrome
3. Enable "Developer mode" (top right)
4. Click "Load unpacked" and select the `tabmetrics` folder
5. Pin the 📊 icon in your toolbar for quick access

## Technical Details

- **Manifest V3** — fully compliant with Chrome's latest extension platform
- **Side Panel API** — persistent dashboard alongside your browsing
- **Idle Detection API** — accurate active/idle time tracking
- **Canvas-based charts** — lightweight, dependency-free visualizations
- **~2,500+ lines of code** — clean, well-commented, production-ready

## Permissions

| Permission | Purpose |
|-----------|---------|
| `tabs` | Read URL and title of active tab for time tracking |
| `storage` | Store browsing data locally on your device |
| `idle` | Detect when you're away to pause tracking |
| `alarms` | Periodic data saves and badge updates |
| `sidePanel` | Render the analytics dashboard |
| `activeTab` | Detect current tab for tracking |
| `contextMenus` | Right-click menu for quick controls |

## License

MIT License — free to use, modify, and distribute.
