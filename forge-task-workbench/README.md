# Forge — Task Workbench

A small full-stack mini project: a kanban-style task manager where each task
has a "heat" (priority) that glows brighter the more urgent it is, and moves
through three stages — **Raw → Forging → Tempered**.

It's built to be easy to read end-to-end in one sitting, and to run with
**zero installs** — no `npm install`, no database server, nothing to
configure.

## Why this counts as full-stack

| Layer | What it is | Where it lives |
|---|---|---|
| Client | HTML/CSS/JS rendered in the browser, talks to the API with `fetch` | `public/` |
| Server | A Node.js HTTP server exposing a REST API | `server.js` |
| Persistence | A JSON file acting as the datastore, read/written on every request | `data/tasks.json` |

The frontend never touches the file system directly — it only ever talks to
the server over HTTP, exactly like it would talk to any real backend. That
boundary is the whole point of "full-stack": swap the JSON file for
PostgreSQL later and the frontend code doesn't change at all.

## Running it

You need Node.js 18 or newer. No dependencies to install.

```bash
node server.js
```

Then open **http://localhost:3000** in a browser.

(Optional) run it on a different port:

```bash
PORT=4000 node server.js
```

## Project structure

```
forge-task-workbench/
├── server.js          # HTTP server: static file serving + REST API
├── package.json
├── data/
│   └── tasks.json      # persisted task data (auto-created/updated)
└── public/
    ├── index.html
    ├── style.css
    └── script.js        # fetch() calls + DOM rendering
```

## API reference

All responses are JSON.

| Method | Route | Description | Body |
|---|---|---|---|
| GET | `/api/tasks` | List tasks. Supports `?status=` and `?priority=` filters | — |
| GET | `/api/stats` | Counts of tasks by stage | — |
| POST | `/api/tasks` | Create a task | `{ title, description?, priority?, status? }` |
| PUT | `/api/tasks/:id` | Update a task (partial) | any subset of `{ title, description, priority, status }` |
| DELETE | `/api/tasks/:id` | Delete a task | — |

Valid `priority` values: `low`, `medium`, `high`.
Valid `status` values: `raw`, `forging`, `tempered`.

Example:

```bash
curl -X POST http://localhost:3000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Write the report","priority":"high"}'
```

## What's intentionally left out (good next steps)

This is a mini project, so a few things are simplified on purpose — each one
is a natural extension exercise:

- **No real database.** Swapping `data/tasks.json` for SQLite or Postgres is
  a good next step once you want concurrent writers or querying at scale.
- **No auth.** Everyone who loads the page shares the same task list.
  Adding a login and scoping tasks per-user is a natural v2.
- **No tests.** Since there are no dependencies, you could add tests with
  Node's built-in `node:test` module without installing anything.
- **Single JSON file, not thread-safe.** Fine for a mini project or a
  handful of users; a real database is needed for concurrent writes at scale.

## Tech stack

- **Backend:** Node.js (`http`, `fs/promises`, `path` — all built in)
- **Frontend:** Vanilla HTML, CSS, and JavaScript (no framework, no build step)
- **Storage:** A single JSON file
