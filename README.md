# DevPulse
DevPulse — Your Developer Journey, Visualized

DevPulse is a responsive, browser-only developer productivity workspace. Track projects, skills, and coding sessions alongside public GitHub profile and repository data.

## Features

- Overview of public GitHub profile statistics and saved workspace activity.
- Public GitHub REST API integration for profiles and repositories; no access token is requested or stored.
- Search, language filtering, and sorting for fetched public repositories.
- GitHub-inspired weekly and yearly activity maps based only on sessions you manually record.
- Project and skill management with editable progress, status, dates, priorities, categories, and goals.
- User-entered coding-session logging with weekly and monthly charts, trends, totals, and streaks.
- Achievements and developer levels with scoring rules shown in the app.
- Data export/import, local theme preference, responsive navigation, confirmation dialogs, and local persistence.

## Run locally

No build step, package manager, backend, or terminal command is required. Open `index.html` in a modern browser, or serve the folder with any static web server. Internet access is required to load Chart.js, web fonts, and public GitHub API data.

Projects, skills, sessions, preferences, and cached GitHub data are stored in this browser's `localStorage`; they are not synchronized between devices. Export a JSON backup from **Settings** before clearing browser data. Importing a backup replaces the current workspace only after confirmation.

## Data accuracy and privacy

- GitHub profile counts come from `api.github.com/users/{username}`. Star totals are calculated only from repositories DevPulse fetched, and are labeled accordingly.
- The unauthenticated GitHub REST API does not provide the full contribution calendar. DevPulse does not fabricate contribution totals; its heatmap uses only sessions that you manually record.
- DevPulse does not monitor computer usage or infer time spent coding.
- No personal access token is needed. Public API rate limits apply.
- Workspace records stay in browser storage except for public profile/repository requests made when you look up a username. Chart.js and Google Fonts load from their respective CDNs.

## Deploy to GitHub Pages

1. Push the repository to GitHub.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the default branch (usually `main`) and repository root (`/`), then save.
5. Visit the Pages URL shown in Settings after deployment completes.

The app uses relative `style.css` and `script.js` paths and works from a project Pages URL. No secrets or environment variables are required.

## Files

- `index.html` — application shell, navigation, and modal/toast regions.
- `style.css` — responsive dark/light themes and component styling.
- `script.js` — local persistence, GitHub API integration, CRUD, calculations, and charts.
