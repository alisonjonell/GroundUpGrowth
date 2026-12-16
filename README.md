# GroundUpGrowth

*Save time. Calculate. Question. Strategize. Then, invest.*

A free, interactive growth and marketing strategy platform for small businesses, startups and subscription companies. Plain HTML, CSS and JavaScript: no backend, no database, no build step, no paid services or APIs. Everything is calculated in the visitor's browser, and nothing they enter is sent anywhere.

## What's included
Introduction page, Overview dashboard, Growth Simulator, Scenario Comparison, 12-month Growth Forecast, Goal Planner, rule-based Strategic Advisor, printable Reports (save as PDF, CSV export) and a Methodology page. A fictional demo company ("Fernlane Tea Club") is preloaded, with a reset button.

## Publish on GitHub Pages (free)
1. Create a repository on GitHub (any name).
2. Upload **everything in this folder** so that `index.html` is at the top level of the repository, with `css`, `js` and `assets` beside it.
3. Go to **Settings > Pages**, set *Source* to **Deploy from a branch**, choose your **main** branch and the **/ (root)** folder, then **Save**.
4. After about a minute your site is live at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

To add it to an existing site, upload the files into a subfolder (for example `growth/`) and link to `/growth/`. All paths are relative, so it works in a subfolder or a project repository.

## Run it locally
Open `index.html` in a browser. No server needed.

## Notes
- Visitors' inputs and scenarios are saved in their own browser (localStorage) for that web address only.
- The only outside request is the free Google Fonts stylesheet for Nunito Sans. If it cannot load, a rounded system font is used. Remove the three `<link>` lines for fonts in `index.html` if you want zero external requests.
- "Print or save as PDF" and the CSV downloads work on the published site, though some embedded previews block them.

## Structure
```
index.html          page shell and script order
.nojekyll           tells GitHub Pages to serve files as-is
css/styles.css      design tokens, layout, components, dark theme, print styles
js/format.js        number formatting and parsing
js/metrics.js       plain-language metric definitions
js/state.js         inputs, validation, demo data, localStorage
js/model.js         financial model and forecast (pure functions)
js/charts.js        dependency-free SVG/HTML charts
js/ui.js            tiles, info popovers, tooltips, toast
js/views.js         Welcome, Overview, Simulator, Methodology
js/scenarios.js     Scenario Comparison
js/forecast.js      Growth Forecast
js/goals.js         Goal Planner
js/advisor.js       Strategic Advisor (rule-based)
js/reports.js       Reports and CSV exports
js/app.js           routing and global actions
assets/favicon.svg  site icon
```
