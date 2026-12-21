# PaperCheck
 
Live site: [(https://inst-377-paper-check.vercel.app/)]
 
## Description
 
PaperCheck shows whether a scholarly paper has been retracted, corrected, or flagged by its publisher. Paste a DOI or title to see the paper's status and notices, check its cited works for retractions, and browse charts of retractions by year and publisher. Data comes from the Crossref REST API, which includes the Retraction Watch database.
 
## Target browsers
 
Current versions of Chrome, Edge, Firefox and Safari on desktop, Safari on iOS 15+, and Chrome on Android 10+. Internet Explorer is not supported.
 
## Developer Manual
 
See the [Developer Manual](DeveloperManual.md), also included below.
 
---
 
# Developer Manual
 
For developers taking over PaperCheck. The app is an Express server (`index.js`) that serves the pages in `public/` and an API under `/api`. It gets paper data from the Crossref REST API and stores lookups in Supabase.
 
## Install
 
Requires Node.js 18+ and a Supabase project.
 
```bash
git clone <repo-url>
cd papercheck
npm install
cp .env.example .env
```
 
Fill in `.env` with `SUPABASE_URL` and `SUPABASE_KEY` (Supabase anon key). `CROSSREF_MAILTO` is optional. Then run `supabase/schema.sql` in the Supabase SQL Editor to create the `lookups` table.
 
## Run
 
```bash
npm start
```
 
Open http://localhost:3000.
 
To deploy, import the GitHub repo into Vercel and add `SUPABASE_URL` and `SUPABASE_KEY` as environment variables. `vercel.json` handles the rest.
 
## Tests
 
```bash
npm test
```
 
Runs the unit and API tests in `tests/` with Node's built-in test runner. Crossref responses are mocked, so no network or database is needed.
 
## API
 
 Method | Endpoint | What it does 

 GET | `/api/paper?doi=` | Gets a paper from Crossref and returns its status (`ok`, `corrected`, `concern`, `retracted`), notices, and any retracted cited works 
 GET | `/api/search?q=` | Searches Crossref by title, returns up to 6 matches 
 GET | `/api/trends` | Gets retraction counts by year and publisher from Crossref 
 GET | `/api/lookups?limit=` | Reads recent checks from Supabase 
 POST | `/api/lookups` | Saves a check to Supabase. Body: `doi`, `status`, optional `title`, `journal`, `noticeCount`, `flaggedReferenceCount` 
 
Errors return `{ "error": "message" }` with status 400, 404, 502 or 503.
 
## Known bugs
 
- Only Crossref DOIs work. DataCite DOIs (many preprints and datasets) show as not found.
- Only 40 cited works per paper are checked, and only for retractions.
- Checking the same paper twice adds it to "Recently checked" twice.
- `POST /api/lookups` has no rate limiting.
 
## Roadmap
 
- Check a whole bibliography at once.
- Alerts when a saved paper's status changes.
- Remove duplicate lookups.
- Add rate limiting and DataCite support.
 
