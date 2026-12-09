export const KEY = 'poryadok.tasks';

export function readTasks(storage) {
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return { tasks: [], error: null };
    const tasks = JSON.parse(raw);
    const ids = new Set();
    if (!Array.isArray(tasks) || !tasks.every(task => {
      if (!task || typeof task.id !== 'string' || ids.has(task.id) || typeof task.title !== 'string' || !task.title.trim() || task.title.length > 300 || typeof task.done !== 'boolean') return false;
      ids.add(task.id);
      return true;
    })) throw new Error('Invalid tasks');
    return { tasks, error: null };
  } catch {
    return { tasks: [], error: 'Не удалось прочитать задачи. Проверьте доступ к хранилищу браузера.' };
  }
}

export function writeTasks(storage, tasks) {
  try { storage.setItem(KEY, JSON.stringify(tasks)); return true; }
  catch { return false; }
}

export function remainingLabel(count) {
  const last = count % 10, lastTwo = count % 100;
  if (last === 1 && lastTwo !== 11) return `Осталась ${count} задача`;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return `Осталось ${count} задачи`;
  return `Осталось ${count} задач`;
}
