import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY, readTasks, writeTasks, remainingLabel } from '../dist/store.js';

const memory = () => {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
};
test('new browser starts with a genuinely empty list', () => {
  assert.deepEqual(readTasks(memory()), { tasks: [], error: null });
});
test('add, complete and delete survive loading again', () => {
  const storage = memory();
  const task = { id: 'one', title: 'Отправить тестовое', done: false };
  assert.equal(writeTasks(storage, [task]), true);
  assert.deepEqual(readTasks(storage).tasks, [task]);
  task.done = true;
  writeTasks(storage, [task]);
  assert.equal(readTasks(storage).tasks[0].done, true);
  writeTasks(storage, []);
  assert.deepEqual(readTasks(storage).tasks, []);
});
test('broken JSON, invalid shapes and duplicate ids report a read failure', () => {
  const storage = memory();
  for (const raw of ['{', 'null', '{}', '[1]', '[{"id":"a","title":" ","done":false}]', JSON.stringify([{ id: 'a', title: 'A', done: false }, { id: 'a', title: 'B', done: false }])]) {
    storage.setItem(KEY, raw);
    assert.ok(readTasks(storage).error);
    assert.equal(storage.getItem(KEY), raw);
  }
});
test('blocked storage reports failure', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); } };
  assert.ok(readTasks(blocked).error);
  assert.equal(writeTasks(blocked, []), false);
});
test('Russian counter handles teens and compound numbers', () => {
  for (const [number, label] of [[1,'Осталась 1 задача'],[2,'Осталось 2 задачи'],[5,'Осталось 5 задач'],[11,'Осталось 11 задач'],[12,'Осталось 12 задач'],[21,'Осталась 21 задача'],[22,'Осталось 22 задачи'],[111,'Осталось 111 задач']]) assert.equal(remainingLabel(number), label);
});
