const API = '/api/tasks';
const STATS_API = '/api/stats';

const state = {
  tasks: [],
  priorityFilter: '',
};

const els = {
  lists: {
    raw: document.getElementById('list-raw'),
    forging: document.getElementById('list-forging'),
    tempered: document.getElementById('list-tempered'),
  },
  statTotal: document.getElementById('stat-total'),
  statRaw: document.getElementById('stat-raw'),
  statForging: document.getElementById('stat-forging'),
  statTempered: document.getElementById('stat-tempered'),
  form: document.getElementById('task-form'),
  formError: document.getElementById('form-error'),
  openFormBtn: document.getElementById('open-form-btn'),
  cancelFormBtn: document.getElementById('cancel-form-btn'),
  priorityFilters: document.getElementById('priority-filters'),
  cardTemplate: document.getElementById('task-card-template'),
};

const EMPTY_COPY = {
  raw: 'Nothing on the anvil yet — forge your first task.',
  forging: 'Nothing heating up right now.',
  tempered: 'Nothing finished yet. Give it time.',
};

// ---------- data ----------

async function loadTasks() {
  const url = state.priorityFilter ? `${API}?priority=${state.priorityFilter}` : API;
  const res = await fetch(url);
  state.tasks = await res.json();
  render();
}

async function loadStats() {
  const res = await fetch(STATS_API);
  const stats = await res.json();
  els.statTotal.textContent = stats.total ?? 0;
  els.statRaw.textContent = stats.raw ?? 0;
  els.statForging.textContent = stats.forging ?? 0;
  els.statTempered.textContent = stats.tempered ?? 0;
}

async function createTask(payload) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error((err.errors && err.errors.join(', ')) || 'Could not create task');
  }
  return res.json();
}

async function updateTask(id, payload) {
  const res = await fetch(`${API}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Could not update task');
  return res.json();
}

async function deleteTask(id) {
  const res = await fetch(`${API}/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Could not delete task');
}

// ---------- rendering ----------

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function render() {
  const grouped = { raw: [], forging: [], tempered: [] };
  for (const task of state.tasks) grouped[task.status]?.push(task);

  for (const status of Object.keys(els.lists)) {
    const listEl = els.lists[status];
    listEl.innerHTML = '';
    const items = grouped[status];

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'column__empty';
      empty.textContent = EMPTY_COPY[status];
      listEl.appendChild(empty);
      continue;
    }

    for (const task of items) {
      listEl.appendChild(buildCard(task));
    }
  }
}

function buildCard(task) {
  const node = els.cardTemplate.content.cloneNode(true);
  const card = node.querySelector('.card');
  card.dataset.priority = task.priority;
  card.dataset.id = task.id;

  node.querySelector('.card__title').textContent = task.title;
  const desc = node.querySelector('.card__desc');
  if (task.description) {
    desc.textContent = task.description;
  } else {
    desc.remove();
  }
  node.querySelector('.card__date').textContent = formatDate(task.createdAt);

  const moveSelect = node.querySelector('.card__move');
  moveSelect.value = task.status;
  moveSelect.addEventListener('change', async (e) => {
    await updateTask(task.id, { status: e.target.value });
    await Promise.all([loadTasks(), loadStats()]);
  });

  node.querySelector('.card__delete').addEventListener('click', async () => {
    await deleteTask(task.id);
    await Promise.all([loadTasks(), loadStats()]);
  });

  return node;
}

// ---------- form ----------

function showForm() {
  els.form.classList.remove('hidden');
  els.formError.hidden = true;
  document.getElementById('title').focus();
}

function hideForm() {
  els.form.classList.add('hidden');
  els.form.reset();
  els.formError.hidden = true;
}

els.openFormBtn.addEventListener('click', showForm);
els.cancelFormBtn.addEventListener('click', hideForm);

els.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(els.form);
  const payload = {
    title: formData.get('title'),
    description: formData.get('description'),
    priority: formData.get('priority'),
    status: formData.get('status'),
  };

  try {
    await createTask(payload);
    hideForm();
    await Promise.all([loadTasks(), loadStats()]);
  } catch (err) {
    els.formError.textContent = err.message;
    els.formError.hidden = false;
  }
});

// ---------- filters ----------

els.priorityFilters.addEventListener('click', async (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  [...els.priorityFilters.children].forEach((b) => b.classList.remove('is-active'));
  btn.classList.add('is-active');
  state.priorityFilter = btn.dataset.priority;
  await loadTasks();
});

// ---------- init ----------

(async function init() {
  await Promise.all([loadTasks(), loadStats()]);
})();
