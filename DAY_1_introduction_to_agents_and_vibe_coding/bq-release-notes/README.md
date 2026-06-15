# BigQuery Release Pulse 🛰️

A premium, interactive web application built with **Python Flask** and **Vanilla HTML/CSS/JS** that fetches Google BigQuery release notes and provides an intelligent dashboard with Twitter/X sharing capabilities.

## 🚀 Features

- **Automated RSS/Atom Parser**: Retrieves and parses live release notes directly from [docs.cloud.google.com/feeds/bigquery-release-notes.xml](https://docs.cloud.google.com/feeds/bigquery-release-notes.xml).
- **Interactive Analytics Grid**: Displays dynamic statistics summarizing total updates, features, changes, and announcements.
- **Advanced Filtering & Search**: Filter updates by category pills (Features, Changes, Announcements, Deprecations) and search content using keywords in real time.
- **Smart Sorting**: Instantly toggle between newest-first and oldest-first order.
- **Tweet Composer Integration**: 
  - Click on any release card (or click the Twitter icon on hover) to select it.
  - Automatically compiles single or multiple updates into an optimized draft.
  - Character counter displaying counts relative to the X/Twitter limit (280 characters), incorporating t.co link shortening logic.
  - Quick action buttons to insert custom headers or tech hashtags (`#BigQuery #GoogleCloud #GCP`).
- **Caching Mechanism**: Caches the feed for 5 minutes in memory to ensure quick load times, with a refresh button to bypass cache and query the live feed.
- **Stunning Aesthetics**: Built using a sleek dark mode design with vibrant HSL colors, responsive animations, and loading skeleton screen placeholders.

## 📁 File Structure

The project has a modular layout standard for Flask:

```
bq-release-notes/
├── app.py                     # Flask application (routing, feed fetching & caching API)
├── README.md                  # Project documentation
├── templates/
│   └── index.html             # UI Structure & Skeletons
└── static/
    ├── css/
    │   └── style.css          # Rich design tokens, HSL layout & animations
    └── js/
        └── app.js             # Client state management, filtering & X integration
```

## 🛠️ How to Run

1. Make sure Python 3 and Flask are installed:
   ```bash
   pip install flask
   ```
2. Run the application from this directory:
   ```bash
   python app.py
   ```
3. Open your browser and navigate to:
   ```
   http://127.0.0.1:5000
   ```
