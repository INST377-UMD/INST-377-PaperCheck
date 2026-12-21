# PaperCheck

**Is this paper trustworthy?** PaperCheck tells you whether a scholarly paper, or any paper it cites, has been retracted, corrected, or flagged by its publisher.

Live site: [YOUR VERCEL URL]

## Description

Retracted papers keep getting cited because readers rarely see the retraction notice. Notices sit on publisher websites and in specialist databases, and a PDF saved before a retraction looks exactly the same afterward.

PaperCheck puts that record in front of the reader. Paste a DOI, a doi.org link, or a paper title, and PaperCheck:

- shows the paper's status: **no notices**, **corrected**, **expression of concern**, or **retracted**, with the date, source and a link to each notice;
- checks up to 40 of the paper's cited works and flags any that were retracted;
- charts retraction notices across all of Crossref by year and by publisher;
- saves every check to a shared "Recently checked" list.

Data comes from the [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/), which includes the [Retraction Watch](https://retractionwatch.com/) database. The app is built with an Express API on Vercel, a Supabase Postgres database, and a front end in HTML, CSS and JavaScript using Chart.js and SweetAlert2.

Stakeholders: students checking sources before citing them, researchers and labs vetting reading lists, librarians teaching research skills, science journalists, and anyone checking a study they saw online.

## Target browsers

PaperCheck is a responsive web app with no install step. It is built and tested for current versions of:

| Platform | Browsers |
| --- | --- |
| Desktop (Windows, macOS, Linux) | Chrome, Edge, Firefox and Safari, latest two versions |
| iOS and iPadOS 15+ | Safari, and Chrome for iOS |
| Android 10+ | Chrome for Android, Samsung Internet |

It uses CSS Grid, Flexbox, custom properties, `clamp()` and `min()`, and the Fetch API, so Internet Explorer is not supported. Layouts collapse to one column below 860px wide.

## Developer documentation

For setup, deployment, tests, the full API reference, known bugs and the roadmap, read the [Developer Manual](docs/DeveloperManual.md). It is also included below.

---

# Developer Manual

This manual is for developers taking over PaperCheck. It assumes you know Node.js, Express, REST APIs and Git, but nothing about how this system is built.

## Contents

- [System overview](#system-overview)
- [Project structure](#project-structure)
- [Installing the application](#installing-the-application)
- [Setting up the database](#setting-up-the-database)
- [Running the application](#running-the-application)
- [Deploying to Vercel](#deploying-to-vercel)
- [Running the tests](#running-the-tests)
- [Server API reference](#server-api-reference)
- [Known bugs and limitations](#known-bugs-and-limitations)
- [Roadmap](#roadmap)

## System overview

PaperCheck has three parts:

| Part | Technology | Role |
| --- | --- | --- |
| Front end | HTML, CSS, vanilla JavaScript, Chart.js, SweetAlert2 | Four pages served as static files. All data is loaded with `fetch` from our own `/api` routes; the browser never calls Crossref or Supabase directly. |
| Back end | Node.js 18+ and Express 4 (`index.js`) | Serves the static pages and the REST API. Runs as a single serverless function on Vercel. |
| Data | Crossref REST API and Supabase (Postgres) | Crossref supplies paper metadata, retraction notices (publisher and Retraction Watch) and retraction statistics. Supabase stores every successful lookup for the "Recently checked" lists. |

Request flow for a paper check:

1. The browser calls `GET /api/paper?doi=…`.
2. The server normalizes the DOI and calls `https://api.crossref.org/works/{doi}`.
3. The server reads the `updated-by` field to find retraction, correction and expression-of-concern notices, and picks the most serious one as the paper's status.
4. The server takes up to 40 cited works that have DOIs and checks them in one more Crossref call (`filter=update-type:retraction,updates:{doi},…`).
5. The browser renders the result, then calls `POST /api/lookups` to save the check to Supabase and refreshes the recent list with `GET /api/lookups`.

## Project structure

```
papercheck/
├── index.js               Express app: API routes, page routes, error handling
├── lib/
│   ├── crossref.js        Crossref calls and the functions that summarize its responses
│   └── db.js              Supabase client, input validation, lookups table queries
├── public/                Static front end served by Express
│   ├── index.html         Home: search box, retraction charts, recently checked
│   ├── check.html         Core feature: check a paper by DOI or title
│   ├── about.html         The problem, data sources and expectations
│   ├── help.html          How to use the app and what each status means
│   ├── css/styles.css     All styles (CSS custom properties, grid, flexbox)
│   └── js/
│       ├── common.js      Shared helpers: fetch wrapper, status badges, recent list
│       ├── home.js        Home page charts and stats (Chart.js)
│       └── check.js       Check page logic (Chart.js, SweetAlert2)
├── supabase/schema.sql    Table, index and row-level security policies
├── tests/                 Node built-in test runner suites and fixtures
├── docs/                  This manual and a copy of the README
├── vercel.json            Vercel build and routing config
├── .env.example           Environment variables the app expects
└── package.json
```

Front-end libraries are loaded from the jsDelivr CDN with pinned versions: Chart.js 4.4.1 and SweetAlert2 11.10.5. Fonts come from Google Fonts. There is no build step.

## Installing the application

Requirements: Node.js 18 or newer (the server uses the built-in `fetch`), npm, Git, and a free Supabase account.

```bash
git clone <your-repo-url> papercheck
cd papercheck
npm install
cp .env.example .env
```

Then fill in `.env`:

| Variable | Required | Description |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Project URL from Supabase, Project Settings > API. |
| `SUPABASE_KEY` | Yes | The project's `anon` public key from the same page. The row-level security policies in `schema.sql` limit it to reading and adding lookups. |
| `CROSSREF_MAILTO` | Recommended | A contact email. Crossref routes requests that include one to its faster, more reliable "polite pool". |
| `PORT` | No | Local port, default `3000`. Vercel ignores it. |

`.env` is listed in `.gitignore`. Never commit it.

## Setting up the database

1. Create a project at [supabase.com](https://supabase.com).
2. Open the SQL Editor, paste the contents of `supabase/schema.sql`, and run it.
3. Confirm a `lookups` table now exists under Table Editor.

The table:

| Column | Type | Notes |
| --- | --- | --- |
| `id` | bigint | Identity primary key |
| `doi` | text | Lower-case DOI |
| `title` | text | Paper title |
| `journal` | text | Journal or container title |
| `status` | text | One of `ok`, `corrected`, `concern`, `retracted` (check constraint) |
| `notice_count` | integer | Number of notices on the paper |
| `flagged_reference_count` | integer | Number of cited works found to be retracted |
| `created_at` | timestamptz | Defaults to `now()` |

Row-level security is on. Two policies allow anyone to select and insert; there is no update or delete policy, so the API cannot change or remove rows.

## Running the application

```bash
npm start      # node index.js
npm run dev    # restarts on file changes (node --watch)
```

Open http://localhost:3000. Pages are served at `/`, `/check`, `/about` and `/help`; the API lives under `/api`.

If Supabase is not configured, the pages and Crossref features still work, and the lookup endpoints return `503` with a message explaining which variables are missing.

## Deploying to Vercel

The app deploys as one Node serverless function. `vercel.json` builds `index.js` with `@vercel/node`, bundles the `public/` folder with it (`includeFiles`), and routes every path to the Express app.

1. Push the repository to GitHub.
2. In Vercel, choose Add New > Project and import the repository. Leave the framework preset as Other and the build settings empty.
3. Under Settings > Environment Variables, add `SUPABASE_URL`, `SUPABASE_KEY` and `CROSSREF_MAILTO` for Production and Preview.
4. Deploy. Every push to the main branch redeploys automatically.
5. Check `https://<your-app>.vercel.app/api/trends` returns JSON, then open the site and check a DOI to confirm a row is added in Supabase.

`GET /api/trends` sends a `Cache-Control` header so Vercel's CDN caches it for a day, which keeps the home page fast and limits Crossref calls.

## Running the tests

```bash
npm test
```

This runs Node's built-in test runner (`node --test`) over `tests/*.test.js`. No extra packages are needed, and the tests do not touch the network or the database: `tests/api.test.js` replaces `fetch` for `api.crossref.org` with fixtures in `tests/fixtures.js` (shaped like real Crossref responses), and blanks the Supabase variables.

| Suite | What it covers |
| --- | --- |
| `tests/crossref.test.js` | DOI normalization, notice de-duplication, status ranking, mapping a Crossref record, trends summary |
| `tests/api.test.js` | Every API endpoint's success and error responses, validation on `POST /api/lookups`, the `503` when Supabase is missing, JSON 404s, and the four page routes |

There are no automated browser tests. Check the front end by hand in Chrome, Firefox, Safari and Edge before a release.

## Server API reference

All endpoints return JSON. Errors have the shape `{ "error": "message" }`.

### `GET /api/paper`

Looks up one paper on Crossref and checks its cited works. External data source.

| Query parameter | Required | Description |
| --- | --- | --- |
| `doi` | Yes | A DOI, `https://doi.org/` link, or `doi:` prefixed DOI |

Response `200`:

```json
{
  "doi": "10.1177/1758835920922055",
  "title": "…",
  "journal": "Therapeutic Advances in Medical Oncology",
  "publisher": "SAGE Publications",
  "year": 2020,
  "citedBy": 40,
  "referenceCount": 0,
  "url": "https://doi.org/10.1177/1758835920922055",
  "status": "retracted",
  "notices": [
    {
      "doi": "10.1177/17588359231172420",
      "type": "retraction",
      "label": "Retraction",
      "source": "retraction-watch",
      "date": "2023-04-22T00:00:00Z"
    }
  ],
  "referenceCheck": {
    "checked": 0,
    "flagged": [],
    "error": null
  }
}
```

`status` is the most serious notice: `retracted` (retraction, withdrawal, removal) > `concern` (expression of concern) > `corrected` (correction, erratum, corrigendum) > `ok`. Each entry in `referenceCheck.flagged` has `doi`, `title`, `year` and `noticeDoi`. If the cited-works call fails, the paper still returns and `referenceCheck.error` explains why.

Errors: `400` invalid DOI, `404` DOI not in Crossref, `502` Crossref error.

### `GET /api/search`

Finds papers by title so users without a DOI can pick one. External data source.

| Query parameter | Required | Description |
| --- | --- | --- |
| `q` | Yes | At least 3 characters of a title or citation |

Response `200`: `{ "results": [ { "doi", "title", "journal", "publisher", "year" } ] }` with up to 6 matches, best first. Errors: `400` query too short, `502` Crossref error.

### `GET /api/trends`

Counts of retraction notices across Crossref, for the home page charts. External data source; cached for 24 hours by the CDN.

Response `200`:

```json
{
  "total": 81614,
  "byYear": [ { "year": 2023, "count": 15590 } ],
  "byPublisher": [ { "name": "Elsevier BV", "count": 20587 } ]
}
```

`byYear` covers the last 15 years in ascending order; the current year is partial. `byPublisher` has the top 8 publishers, largest first.

### `GET /api/lookups`

Reads the most recent checks from Supabase.

| Query parameter | Required | Description |
| --- | --- | --- |
| `limit` | No | 1 to 50, default 10 |

Response `200`: `{ "lookups": [ { "id", "doi", "title", "journal", "status", "notice_count", "flagged_reference_count", "created_at" } ] }`, newest first. Errors: `503` Supabase not configured, `500` database error.

### `POST /api/lookups`

Writes one check to Supabase. The check page calls it after every successful paper lookup.

Request body:

```json
{
  "doi": "10.1177/1758835920922055",
  "title": "…",
  "journal": "Therapeutic Advances in Medical Oncology",
  "status": "retracted",
  "noticeCount": 2,
  "flaggedReferenceCount": 0
}
```

`doi` (must start with `10.`) and `status` (`ok`, `corrected`, `concern` or `retracted`) are required. Text fields are trimmed to safe lengths. Response `201`: `{ "lookup": { …the saved row… } }`. Errors: `400` validation failed, `503` Supabase not configured, `500` database error.

### Which page uses which endpoint

| Page | Endpoints |
| --- | --- |
| Home (`/`) | `GET /api/trends`, `GET /api/lookups` |
| Check a paper (`/check`) | `GET /api/paper`, `GET /api/search`, `POST /api/lookups`, `GET /api/lookups` |
| About, Help | None (static) |

## Known bugs and limitations

- **Only Crossref DOIs work.** Many preprints and datasets use DataCite DOIs, which return "not found".
- **Cited works are partly checked.** Only references that include a DOI are checked, capped at 40 per paper, and only retractions are flagged, not corrections or expressions of concern. Some publishers do not share reference lists, so `referenceCheck.checked` can be 0.
- **Duplicate lookups.** Every check adds a row, so checking the same paper twice lists it twice in "Recently checked".
- **Open writes.** `POST /api/lookups` has no authentication or rate limit, so anyone can add rows. Data is validated but could be spammed.
- **Notice dates.** Crossref gives notice dates at day precision; they are shown in UTC.
- **Trend counts lag.** The home page totals are cached for up to a day, and the current year's bar is partial.
- **No automated front-end tests.**

## Roadmap

1. Bibliography check: paste or upload a reference list and check every DOI at once.
2. Saved reading lists with alerts when a saved paper's status changes, using a scheduled Vercel Cron job.
3. De-duplicate lookups and show how many times each paper was checked.
4. Add rate limiting and Supabase auth for writes.
5. Support DataCite DOIs through the DataCite REST API.
6. Flag corrections and expressions of concern among cited works, not only retractions.
7. Add browser tests (for example Playwright) and move the server to TypeScript.
