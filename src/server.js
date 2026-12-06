import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, collections } from './store.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const store = createStore(path.resolve(process.env.DATA_DIR || '.data'));
const port = Number(process.env.PORT || 3000);
const token = process.env.APP_ACCESS_TOKEN || '';

app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api', (req, res, next) => {
  if (!token) return res.status(503).json({ error: 'Configura APP_ACCESS_TOKEN antes de usar la plataforma.' });
  if (req.get('authorization') !== `Bearer ${token}`) return res.status(401).json({ error: 'Acceso requerido.' });
  next();
});
app.use(express.static(path.join(root, '..', 'public'), { maxAge: '1h' }));

app.get('/api/overview', (_req, res) => {
  const courses = store.list('courses');
  const progress = store.list('progress');
  res.json({ courses: courses.length, lessons: store.list('lessons').length, completed: progress.filter(x => x.status === 'completed').length, progress });
});
app.get('/api/:collection', (req, res) => {
  const items = store.list(req.params.collection);
  if (!items) return res.status(404).json({ error: 'Colección no encontrada.' });
  res.json(items);
});
app.post('/api/:collection', async (req, res, next) => {
  if (req.params.collection === 'tutor') return next();
  if (!collections.includes(req.params.collection)) return res.status(404).json({ error: 'Colección no encontrada.' });
  if (!req.body || Array.isArray(req.body) || typeof req.body !== 'object') return res.status(400).json({ error: 'Envía un objeto JSON.' });
  const item = await store.create(req.params.collection, req.body);
  res.status(201).json(item);
});
app.put('/api/:collection/:id', async (req, res) => {
  if (!collections.includes(req.params.collection)) return res.status(404).json({ error: 'Colección no encontrada.' });
  if (!req.body || Array.isArray(req.body) || typeof req.body !== 'object') return res.status(400).json({ error: 'Envía un objeto JSON.' });
  const item = await store.update(req.params.collection, req.params.id, req.body);
  if (item === undefined) return res.status(404).json({ error: 'Registro no encontrado.' });
  res.json(item);
});
app.delete('/api/:collection/:id', async (req, res) => {
  if (!collections.includes(req.params.collection)) return res.status(404).json({ error: 'Colección no encontrada.' });
  const removed = await store.remove(req.params.collection, req.params.id);
  if (!removed) return res.status(404).json({ error: 'Registro no encontrado.' });
  res.status(204).end();
});
app.post('/api/tutor', async (req, res) => {
  const message = String(req.body?.message || '').trim().slice(0, 4000);
  if (!message) return res.status(400).json({ error: 'Escribe una pregunta.' });
  const selected = store.list('courses').find(course => course.id === req.body?.courseId);
  const lessons = store.list('lessons').filter(lesson => !selected || lesson.courseId === selected.id);
  const baseUrl = process.env.AI_BASE_URL;
  if (baseUrl && process.env.AI_API_KEY && process.env.AI_MODEL) {
    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.AI_API_KEY}` },
        body: JSON.stringify({ model: process.env.AI_MODEL, messages: [
          { role: 'system', content: `Eres un profesor universitario de Ingeniería en Software y Sistemas Computacionales. Enseña con rigor, ejemplos concretos, detecta supuestos y guía al estudiante con preguntas. Evita dar soluciones completas a ejercicios sin explicar. Contexto del curso: ${selected?.title || 'general'}. Material: ${lessons.map(x => `${x.title}: ${x.body}`).join('\n')}` },
          ...store.list('conversations').filter(x => x.courseId === (selected?.id || 'general')).slice(-8).map(x => ({ role: x.role, content: x.content })),
          { role: 'user', content: message }
        ] })
      });
      if (!response.ok) throw new Error(`Tutor provider returned ${response.status}`);
      const payload = await response.json();
      const answer = payload.choices?.[0]?.message?.content || 'No recibí una respuesta del tutor.';
      await store.create('conversations', { courseId: selected?.id || 'general', role: 'user', content: message });
      await store.create('conversations', { courseId: selected?.id || 'general', role: 'assistant', content: answer });
      return res.json({ answer, mode: 'ai' });
    } catch (error) { return res.status(502).json({ error: 'El proveedor de tutoría no respondió.', detail: error.message }); }
  }
  const context = lessons.map(x => `${x.title}: ${x.body}`).join('\n\n');
  const answer = `Vamos a descomponer tu pregunta: “${message}”\n\n${context ? `En el material disponible tenemos:\n${context}\n\n` : ''}Primero intenta explicar con tus palabras qué parte ya entiendes y dónde aparece la duda. Después podemos convertirla en un ejemplo y comprobar cada paso. Para activar respuestas generativas, configura AI_BASE_URL, AI_API_KEY y AI_MODEL en el entorno privado.`;
  await store.create('conversations', { courseId: selected?.id || 'general', role: 'user', content: message });
  await store.create('conversations', { courseId: selected?.id || 'general', role: 'assistant', content: answer });
  res.json({ answer, mode: 'study-coach' });
});

await store.init();
const server = app.listen(port, '0.0.0.0', () => console.log(`Learning platform listening on ${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
