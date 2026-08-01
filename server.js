/**
 * FORGE — Task Workbench
 * ----------------------
 * A tiny full-stack mini project with zero external dependencies.
 * The whole backend runs on Node's built-in `http` and `fs` modules,
 * so there is nothing to `npm install` — just `node server.js`.
 *
 * Responsibilities of this file:
 *   1. Serve the static frontend from /public
 *   2. Expose a REST API under /api/tasks backed by data/tasks.json
 */

const http = require('http');
const fs = require('fs/promises');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_FILE = path.join(__dirname, 'data', 'tasks.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const VALID_STATUSES = ['raw', 'forging', 'tempered'];
const VALID_PRIORITIES = ['low', 'medium', 'high'];

// ---------- data access layer ----------

async function readTasks() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

async function writeTasks(tasks) {
  await fs.writeFile(DATA_FILE, JSON.stringify(tasks, null, 2), 'utf-8');
}

function nextId(tasks) {
  return tasks.reduce((max, t) => Math.max(max, t.id), 0) + 1;
}

// ---------- helpers ----------

function sendJSON(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let chunks = '';
    req.on('data', (chunk) => {
      chunks += chunk;
      if (chunks.length > 1e6) req.destroy(); // 1MB guard
    });
    req.on('end', () => {
      if (!chunks) return resolve({});
      try {
        resolve(JSON.parse(chunks));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function validateTaskInput(input, { partial = false } = {}) {
  const errors = [];
  if (!partial || input.title !== undefined) {
    if (typeof input.title !== 'string' || !input.title.trim()) {
      errors.push('title is required and must be a non-empty string');
    }
  }
  if (input.priority !== undefined && !VALID_PRIORITIES.includes(input.priority)) {
    errors.push(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }
  if (input.status !== undefined && !VALID_STATUSES.includes(input.status)) {
    errors.push(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  return errors;
}

// ---------- API route handlers ----------

async function handleGetTasks(req, res, query) {
  let tasks = await readTasks();
  if (query.status) tasks = tasks.filter((t) => t.status === query.status);
  if (query.priority) tasks = tasks.filter((t) => t.priority === query.priority);
  sendJSON(res, 200, tasks);
}

async function handleGetStats(req, res) {
  const tasks = await readTasks();
  const stats = { total: tasks.length, raw: 0, forging: 0, tempered: 0 };
  for (const t of tasks) stats[t.status] = (stats[t.status] || 0) + 1;
  sendJSON(res, 200, stats);
}

async function handleCreateTask(req, res) {
  const input = await readBody(req);
  const errors = validateTaskInput(input);
  if (errors.length) return sendJSON(res, 400, { errors });

  const tasks = await readTasks();
  const task = {
    id: nextId(tasks),
    title: input.title.trim(),
    description: (input.description || '').trim(),
    priority: input.priority || 'medium',
    status: input.status || 'raw',
    createdAt: new Date().toISOString(),
  };
  tasks.push(task);
  await writeTasks(tasks);
  sendJSON(res, 201, task);
}

async function handleUpdateTask(req, res, id) {
  const input = await readBody(req);
  const errors = validateTaskInput(input, { partial: true });
  if (errors.length) return sendJSON(res, 400, { errors });

  const tasks = await readTasks();
  const idx = tasks.findIndex((t) => t.id === id);
  if (idx === -1) return sendJSON(res, 404, { error: `Task ${id} not found` });

  tasks[idx] = {
    ...tasks[idx],
    ...('title' in input ? { title: input.title.trim() } : {}),
    ...('description' in input ? { description: input.description.trim() } : {}),
    ...('priority' in input ? { priority: input.priority } : {}),
    ...('status' in input ? { status: input.status } : {}),
  };
  await writeTasks(tasks);
  sendJSON(res, 200, tasks[idx]);
}

async function handleDeleteTask(req, res, id) {
  const tasks = await readTasks();
  const idx = tasks.findIndex((t) => t.id === id);
  if (idx === -1) return sendJSON(res, 404, { error: `Task ${id} not found` });

  const [removed] = tasks.splice(idx, 1);
  await writeTasks(tasks);
  sendJSON(res, 200, removed);
}

// ---------- static file serving ----------

async function serveStatic(req, res, pathname) {
  let filePath = pathname === '/' ? '/index.html' : pathname;
  filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, filePath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  try {
    const data = await fs.readFile(fullPath);
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  } catch {
    try {
      const fallback = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fallback);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  }
}

// ---------- router ----------

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const { pathname } = url;
  const query = Object.fromEntries(url.searchParams);

  try {
    if (pathname === '/api/tasks' && req.method === 'GET') {
      return await handleGetTasks(req, res, query);
    }
    if (pathname === '/api/stats' && req.method === 'GET') {
      return await handleGetStats(req, res);
    }
    if (pathname === '/api/tasks' && req.method === 'POST') {
      return await handleCreateTask(req, res);
    }
    const taskMatch = pathname.match(/^\/api\/tasks\/(\d+)$/);
    if (taskMatch && req.method === 'PUT') {
      return await handleUpdateTask(req, res, Number(taskMatch[1]));
    }
    if (taskMatch && req.method === 'DELETE') {
      return await handleDeleteTask(req, res, Number(taskMatch[1]));
    }
    if (pathname.startsWith('/api/')) {
      return sendJSON(res, 404, { error: 'Unknown API route' });
    }

    return await serveStatic(req, res, pathname);
  } catch (err) {
    sendJSON(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`Forge is running → http://localhost:${PORT}`);
});
