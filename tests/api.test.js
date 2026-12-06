import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import net from 'node:net';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';

async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('API requires the private token and supports study CRUD and tutor flow', async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'estudio-api-test-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: process.cwd(), stdio: 'ignore',
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, APP_ACCESS_TOKEN: 'test-private-token', AI_PROVIDER: 'ollama', AI_BASE_URL: 'http://127.0.0.1:1/api', AI_API_KEY: '', AI_MODEL: 'qwen3:1.7b' }
  });
  const base = `http://127.0.0.1:${port}`;
  const headers = { authorization: 'Bearer test-private-token', 'content-type': 'application/json' };
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      try { if ((await fetch(`${base}/api/health`)).ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(ready, true, 'server should become healthy');
    assert.equal((await fetch(`${base}/api/courses`)).status, 401);
    const courses = await (await fetch(`${base}/api/courses`, { headers })).json();
    assert.equal(courses.length, 5);
    const created = await fetch(`${base}/api/progress`, { method: 'POST', headers, body: JSON.stringify({ courseId: courses[0].id, lessonId: 'algoritmos-modelar', status: 'completed' }) });
    assert.equal(created.status, 201);
    const progress = await created.json();
    assert.equal(progress.status, 'completed');
    const tutor = await fetch(`${base}/api/tutor`, { method: 'POST', headers, body: JSON.stringify({ courseId: courses[0].id, message: '¿Qué es un algoritmo?' }) });
    assert.equal(tutor.status, 200);
    const firstReply = await tutor.json();
    assert.equal(firstReply.mode, 'study-coach');
    assert.equal(firstReply.providerUnavailable, true);
    assert.match(firstReply.answer, /instrucciones para armar/i);
    const preferences = await (await fetch(`${base}/api/learner-profile`, { headers })).json();
    assert.equal(preferences.pace, 'brief');
    const feedback = await fetch(`${base}/api/tutor/feedback`, { method: 'POST', headers, body: JSON.stringify({ feedback: 'simpler' }) });
    assert.equal(feedback.status, 200);
    assert.equal((await feedback.json()).profile.pace, 'step-by-step');
    const adjusted = await fetch(`${base}/api/tutor`, { method: 'POST', headers, body: JSON.stringify({ courseId: courses[0].id, message: '¿Qué es un algoritmo?' }) });
    assert.match((await adjusted.json()).answer, /Paso 1:/);
    const removed = await fetch(`${base}/api/progress/${progress.id}`, { method: 'DELETE', headers });
    assert.equal(removed.status, 204);
  } finally {
    child.kill('SIGTERM');
    await new Promise(resolve => { if (child.exitCode !== null) resolve(); else child.once('exit', resolve); });
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test('Ollama tutor uses private native chat API with thinking disabled', async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'estudio-ollama-test-'));
  const port = await freePort();
  let received;
  const modelServer = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    received = JSON.parse(raw);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ message: { content: 'Una clave primaria identifica cada fila. ¿Qué tabla diseñarías primero?' } }));
  });
  await new Promise(resolve => modelServer.listen(0, '127.0.0.1', resolve));
  const modelPort = modelServer.address().port;
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: process.cwd(), stdio: 'ignore',
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, APP_ACCESS_TOKEN: 'test-private-token', AI_PROVIDER: 'ollama', AI_BASE_URL: `http://127.0.0.1:${modelPort}/api`, AI_API_KEY: '', AI_MODEL: 'qwen3:1.7b' }
  });
  const base = `http://127.0.0.1:${port}`;
  const headers = { authorization: 'Bearer test-private-token', 'content-type': 'application/json' };
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      try { if ((await fetch(`${base}/api/health`)).ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(ready, true, 'server should become healthy');
    const response = await fetch(`${base}/api/tutor`, { method: 'POST', headers, body: JSON.stringify({ message: 'Explícame las claves primarias.' }) });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.mode, 'ai-local');
    assert.match(result.answer, /clave primaria/i);
    assert.equal(received.model, 'qwen3:1.7b');
    assert.equal(received.think, false);
    assert.equal(received.stream, false);
    assert.match(received.messages[0].content, /si detectas un error/i);
  } finally {
    child.kill('SIGTERM');
    await new Promise(resolve => { if (child.exitCode !== null) resolve(); else child.once('exit', resolve); });
    await new Promise(resolve => modelServer.close(resolve));
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
