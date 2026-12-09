import { defineMorphIcon } from './vendor/morphicons/element.js';
import { svgToIcon } from './vendor/morphicons/adapters.js';
import { readTasks, writeTasks, remainingLabel } from './store.js';

defineMorphIcon();
const svg = inner => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const icons = Object.fromEntries(Object.entries({
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z"/>',
  unchecked: '<rect x="3" y="3" width="18" height="18" rx="6"/>',
  checked: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
}).map(([name, path]) => [name, svgToIcon(svg(path))]));
const $ = id => document.getElementById(id);
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let manualTheme = false;
try { manualTheme = ['dark', 'light'].includes(localStorage.getItem('poryadok.theme')); } catch {}
// Access localStorage inside the store's try/catch: some privacy modes block the getter itself.
const storage = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};
let { tasks, error: loadError } = readTasks(storage);
let filter = 'all';
let deleted = null;
let toastTimer;
const rows = new Map();
const removing = new Set();

function updateTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  $('theme-icon').morphTo(dark ? icons.moon : icons.sun);
  $('theme').setAttribute('aria-label', `Включить ${dark ? 'светлую' : 'тёмную'} тему`);
  $('theme').title = dark ? 'Светлая тема' : 'Тёмная тема';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#151923' : '#eef1f7';
}
$('theme').onclick = () => {
  manualTheme = true;
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('poryadok.theme', next); } catch {}
  updateTheme();
};
systemTheme.addEventListener('change', e => {
  if (!manualTheme) { document.documentElement.dataset.theme = e.matches ? 'dark' : 'light'; updateTheme(); }
});

function save() {
  const ok = writeTasks(storage, tasks);
  $('storage-status').textContent = ok ? 'Задачи сохраняются в этом браузере' : 'Не удалось сохранить. Не закрывайте страницу.';
  return ok;
}
function setComposer(open, restoreFocus = true) {
  $('composer').hidden = !open;
  $('add').setAttribute('aria-expanded', String(open));
  $('add-icon').morphTo(open ? icons.close : icons.plus);
  $('add-label').textContent = open ? 'Закрыть' : 'Новая задача';
  $('add').setAttribute('aria-label', open ? 'Закрыть добавление задачи' : 'Новая задача');
  $('empty-add').hidden = open || tasks.length > 0;
  if (open) $('task-input').focus();
  else if (restoreFocus) $('add').focus();
}
$('add').onclick = () => setComposer($('composer').hidden);
$('empty-add').onclick = () => {
  if (filter !== 'all') { filter = 'all'; render(); }
  setComposer(true);
};
$('task-input').oninput = () => { $('input-error').textContent = ''; $('task-input').removeAttribute('aria-invalid'); };
$('composer').onsubmit = e => {
  e.preventDefault();
  const title = $('task-input').value.trim();
  if (!title) {
    $('input-error').textContent = 'Напишите название задачи';
    $('task-input').setAttribute('aria-invalid', 'true');
    $('task-input').focus();
    return;
  }
  tasks.push({ id: crypto.randomUUID(), title, done: false });
  if (filter === 'done') filter = 'active';
  save();
  render();
  $('task-input').value = '';
  $('task-input').focus();
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('composer').hidden) setComposer(false);
});
document.querySelectorAll('[data-filter]').forEach(button => {
  button.onclick = () => { filter = button.dataset.filter; render(); };
});

function dismissToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
  deleted = null;
}
$('dismiss-toast').onclick = dismissToast;
$('undo').onclick = () => {
  if (!deleted) return;
  const { task, index } = deleted;
  tasks.splice(Math.min(index, tasks.length), 0, task);
  if (filter === 'active' && task.done || filter === 'done' && !task.done) filter = 'all';
  dismissToast();
  save(); render();
  rows.get(task.id)?.querySelector('.check-button').focus();
};

function makeRow(task) {
  const row = document.createElement('li');
  row.className = 'task';
  row.dataset.id = task.id;
  const check = document.createElement('button');
  check.className = 'check-button';
  check.setAttribute('role', 'checkbox');
  const icon = document.createElement('morph-icon');
  icon.setAttribute('size', '24');
  icon.setAttribute('aria-hidden', 'true');
  check.append(icon);
  const title = document.createElement('span');
  title.className = 'task-title';
  const remove = document.createElement('button');
  remove.className = 'icon-button delete-button';
  remove.innerHTML = svg('<path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6m4-6v6"/>');
  remove.title = 'Удалить задачу';
  check.onclick = () => {
    task.done = !task.done;
    save();
    // Keep the live morph element for transitions between check states.
    render();
    if (row.hidden) document.querySelector(`[data-filter="${filter}"]`).focus();
  };
  remove.onclick = async () => {
    if (removing.has(task.id)) return;
    removing.add(task.id);
    row.classList.add('removing');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise(resolve => setTimeout(resolve, 180));
    // A cross-tab update may have already removed this task.
    const index = tasks.findIndex(item => item.id === task.id);
    removing.delete(task.id);
    if (index < 0) return;
    deleted = { task, index };
    tasks.splice(index, 1);
    save(); render();
    $('toast-text').textContent = 'Задача удалена';
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(dismissToast, 8000);
    const visible = [...rows.values()].filter(item => !item.hidden);
    (visible[Math.min(index, visible.length - 1)]?.querySelector('.delete-button') || $('add')).focus({ preventScroll: true });
  };
  row.append(check, title, remove);
  return row;
}

function render() {
  const done = tasks.filter(task => task.done).length;
  const active = tasks.length - done;
  const visible = tasks.filter(task => filter === 'all' || (filter === 'done' ? task.done : !task.done));
  $('count-all').textContent = tasks.length;
  $('count-active').textContent = active;
  $('count-done').textContent = done;
  document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));
  for (const [id, row] of rows) {
    if (!tasks.some(task => task.id === id)) { row.remove(); rows.delete(id); }
  }
  for (const task of tasks) {
    let row = rows.get(task.id);
    if (!row) { row = makeRow(task); rows.set(task.id, row); $('task-list').append(row); }
    row.hidden = filter !== 'all' && (filter === 'done' ? !task.done : task.done);
    row.classList.toggle('done', task.done);
    row.querySelector('.task-title').textContent = task.title;
    const check = row.querySelector('.check-button');
    check.setAttribute('aria-label', task.title);
    check.setAttribute('aria-checked', String(task.done));
    check.title = task.done ? 'Вернуть в активные' : 'Отметить выполненной';
    check.querySelector('morph-icon').morphTo(task.done ? icons.checked : icons.unchecked);
    row.querySelector('.delete-button').setAttribute('aria-label', `Удалить: ${task.title}`);
  }
  // Restore list order when undo inserts a task between existing rows.
  tasks.forEach((task, index) => {
    const row = rows.get(task.id);
    const current = $('task-list').children[index];
    if (current !== row) $('task-list').insertBefore(row, current || null);
  });
  $('empty').hidden = visible.length > 0;
  $('task-list').hidden = visible.length === 0;
  $('empty-add').hidden = !$('composer').hidden || tasks.length > 0;
  if (!tasks.length) {
    $('empty-title').innerHTML = 'Большие дела начинаются<br>с маленького списка';
    $('empty-text').innerHTML = 'Добавьте первую задачу.<br>Пусть у каждой мысли будет своё место.';
  } else if (filter === 'active') {
    $('empty-title').textContent = 'Всё готово. Можно выдохнуть.';
    $('empty-text').textContent = 'Все задачи выполнены. Новые дела подождут — или добавьте их сейчас.';
  } else {
    $('empty-title').textContent = 'Здесь будут ваши маленькие победы';
    $('empty-text').textContent = 'Отметьте задачу выполненной — и она появится здесь.';
  }
  $('summary').textContent = !tasks.length ? 'Чистый лист. Хорошее начало.' : active ? remainingLabel(active) : 'Все задачи выполнены';
  $('progress').hidden = tasks.length === 0;
  const percentage = tasks.length ? Math.round(done / tasks.length * 100) : 0;
  $('progress-label').textContent = `${done} из ${tasks.length}`;
  $('progress-fill').style.width = `${percentage}%`;
  document.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', percentage);
}
window.addEventListener('storage', e => {
  if (e.key === 'poryadok.tasks' || e.key === null) {
    const state = readTasks(storage);
    if (state.error) { $('storage-status').textContent = state.error; return; }
    tasks = state.tasks;
    // Event handlers close over their task object; recreate rows for external changes.
    rows.forEach(row => row.remove()); rows.clear();
    dismissToast(); render();
  }
  if (e.key === 'poryadok.theme' || e.key === null) {
    const theme = e.key === null ? null : e.newValue;
    manualTheme = theme === 'dark' || theme === 'light';
    document.documentElement.dataset.theme = manualTheme ? theme : systemTheme.matches ? 'dark' : 'light';
    updateTheme();
  }
});
$('date').textContent = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' }).format(new Date());
updateTheme();
$('add-icon').morphTo(icons.plus);
render();
if (loadError) $('storage-status').textContent = loadError;
