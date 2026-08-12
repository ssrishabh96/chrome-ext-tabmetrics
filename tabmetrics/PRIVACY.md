# Privacy Policy — TabMetrics

**Last updated:** August 9, 2026

## Overview

TabMetrics is a browser usage analytics extension that tracks your browsing time locally on your device. We are committed to protecting your privacy.

## Data Collection

**TabMetrics does NOT collect, transmit, or share any personal data.**

### What is stored locally:
- URLs and titles of websites you visit (domain only, not full path)
- Time spent on each website
- Visit counts and session timestamps
- Category classifications
- Your settings and preferences

### What is NOT collected:
- Page content, text, or images
- Form data or passwords
- Personal information (name, email, etc.)
- Browsing data from incognito/private windows
- IP addresses or location data

## Data Storage

All data is stored locally on your device using Chrome's `chrome.storage.local` API. Data never leaves your browser.

## Data Retention

By default, data is retained for 90 days. You can configure this in Settings (7–365 days). You can also clear all data at any time from the Settings panel.

## Data Export

You can export your full dataset as a JSON file at any time. This file stays on your computer — we don't have access to it.

## Third-Party Services

TabMetrics makes **zero** network requests. No third-party analytics, advertising, or tracking services are used.

## Permissions

- **tabs**: Required to detect which website you're viewing (URL and title only)
- **storage**: Required to save tracking data locally
- **idle**: Required to detect when you're away from the computer
- **alarms**: Required for periodic data persistence
- **sidePanel**: Required to display the analytics dashboard
- **activeTab**: Required to identify the current active tab
- **contextMenus**: Required for right-click menu shortcuts

## Contact

If you have any questions about this privacy policy, please open an issue on our GitHub repository.

## Changes

We may update this privacy policy from time to time. Changes will be noted in the CHANGELOG.
