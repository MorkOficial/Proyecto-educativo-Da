import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../src/store.js';

test('initializes curriculum and persists CRUD records across restarts', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'estudio-test-'));
  try {
    const store = createStore(dir); await store.init();
    assert.equal(store.list('courses').length, 5);
    const created = await store.create('projects', { title: 'Mini shell', status: 'planned' });
    assert.equal(store.get('projects', created.id).title, 'Mini shell');
    const updated = await store.update('projects', created.id, { status: 'active' });
    assert.equal(updated.status, 'active');
    const reopened = createStore(dir); await reopened.init();
    assert.equal(reopened.get('projects', created.id).status, 'active');
    assert.equal(await reopened.remove('projects', created.id), true);
    assert.equal(reopened.get('projects', created.id), null);
    assert.ok(JSON.parse(await readFile(path.join(dir, 'learning-data.json'), 'utf8')));
  } finally { await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test('serializes concurrent writes without losing records', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'estudio-test-'));
  try {
    const store = createStore(dir); await store.init();
    const initialCount = store.list('exercises').length;
    await Promise.all(Array.from({ length: 20 }, (_, i) => store.create('exercises', { title: `Exercise ${i}` })));
    assert.equal(store.list('exercises').length, initialCount + 20);
  } finally { await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});
