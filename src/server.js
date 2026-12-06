import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, collections } from './store.js';
import { createFeedbackReply, createLocalReply, defaultLearnerProfile, updateLearnerProfile } from './tutor.js';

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
app.get('/api/learner-profile', (_req, res) => res.json(store.list('learnerProfiles')[0] || defaultLearnerProfile));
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
  const courseId = selected?.id || 'general';
  const history = store.list('conversations').filter(x => x.courseId === courseId).slice(-8);
  const profile = store.list('learnerProfiles')[0] || defaultLearnerProfile;
  const previousQuestion = [...history].reverse().find(item => item.role === 'user' && !item.content.startsWith('[Retroalimentación:'));
  let learningMessage = message;
  let updatedProfile = profile;
  let feedbackKind = null;
  if (/\b(mas simple|mas sencillo|explicamelo mas despacio|me perdi|no entendi|mas paso a paso)\b/i.test(message.normalize('NFD').replace(/\p{Diacritic}/gu, ''))) feedbackKind = 'simpler';
  else if (/\b(otro ejemplo|con un ejemplo|dame un ejemplo|analogia|dibujalo|dibujo mental)\b/i.test(message.normalize('NFD').replace(/\p{Diacritic}/gu, ''))) feedbackKind = 'example';
  else if (/\b(ponme a prueba|mas reto|sube el nivel|retame)\b/i.test(message.normalize('NFD').replace(/\p{Diacritic}/gu, ''))) feedbackKind = 'challenge';
  if (feedbackKind) {
    updatedProfile = updateLearnerProfile(profile, feedbackKind);
    await store.update('learnerProfiles', profile.id, updatedProfile);
    learningMessage = previousQuestion?.content || message;
  }
  const baseUrl = process.env.AI_BASE_URL;
  const aiProvider = process.env.AI_PROVIDER || 'openai-compatible';
  if (baseUrl && process.env.AI_MODEL && (aiProvider === 'ollama' || process.env.AI_API_KEY)) {
    try {
      const messages = [
          { role: 'system', content: `Eres Nora, tutora virtual de Ingeniería en Software y Sistemas Computacionales. Hablas en español mexicano natural, cálido y directo, con ritmo conversacional y sin frases prefabricadas. No afirmes ser humana ni tener sentimientos propios. Enseñas con paciencia, pero no le das la razón por convivir: si detectas un error, dilo con respeto, señala exactamente qué parte falla y por qué, y guía a corregirlo con un ejemplo o un siguiente paso concreto. Si una idea del estudiante es correcta, explica qué la hace sólida; si hay varias opciones, compara sus costos y límites y recomienda una con motivo. Desarma los supuestos débiles y reconoce la incertidumbre cuando no alcance el contexto. La persona aprende mejor con explicaciones breves, ejemplos visuales, demostraciones y ejercicios prácticos. Ajusta la explicación al perfil actual ${JSON.stringify(updatedProfile)} y a sus respuestas anteriores; si pide otro enfoque, cámbialo. Explica los pasos necesarios para aprender, pero no expongas razonamiento interno privado. En cada respuesta académica prioriza una idea, un porqué claro, un ejemplo y una pregunta o práctica pequeña; evita convertirlo en lista rígida si la charla pide naturalidad. Si expresa soledad, cansancio o frustración, escucha sin empujarlo a estudiar ni crear dependencia. No inventes datos. Contexto: ${selected?.title || 'conversación general'}. Material disponible: ${lessons.map(x => `${x.title}: ${x.body}`).join('\n')}` },
          ...history.map(x => ({ role: x.role, content: x.content })),
          { role: 'user', content: message }
        ];
      const isOllama = aiProvider === 'ollama';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60_000);
      let response;
      try {
        response = await fetch(isOllama ? `${baseUrl.replace(/\/$/, '')}/chat` : `${baseUrl.replace(/\/$/, '')}/chat/completions`, {
          method: 'POST', signal: controller.signal,
          headers: { 'content-type': 'application/json', ...(isOllama ? {} : { authorization: `Bearer ${process.env.AI_API_KEY}` }) },
          body: JSON.stringify(isOllama
            ? { model: process.env.AI_MODEL, messages, stream: false, think: false, keep_alive: '0', options: { temperature: 0.55, num_predict: 512 } }
            : { model: process.env.AI_MODEL, messages })
        });
      } finally { clearTimeout(timeout); }
      if (!response.ok) throw new Error(`Tutor provider returned ${response.status}`);
      const payload = await response.json();
      const answer = (isOllama ? payload.message?.content : payload.choices?.[0]?.message?.content) || 'No recibí una respuesta del tutor.';
      await store.create('conversations', { courseId, role: 'user', content: message });
      await store.create('conversations', { courseId, role: 'assistant', content: answer });
      return res.json({ answer, mode: isOllama ? 'ai-local' : 'ai' });
    } catch {
      // Nora keeps the curriculum coach available when the laptop model sleeps or leaves the tailnet.
    }
  }
  const answer = createLocalReply({ message: learningMessage, lessons, history, profile: updatedProfile });
  await store.create('conversations', { courseId, role: 'user', content: message });
  await store.create('conversations', { courseId, role: 'assistant', content: answer });
  res.json({ answer, mode: 'study-coach', providerUnavailable: Boolean(baseUrl && process.env.AI_MODEL) });
});

app.post('/api/tutor/feedback', async (req, res) => {
  const feedback = String(req.body?.feedback || '');
  if (!['understood', 'simpler', 'example', 'challenge'].includes(feedback)) return res.status(400).json({ error: 'Elige una opción de retroalimentación válida.' });
  const current = store.list('learnerProfiles')[0] || defaultLearnerProfile;
  const updated = updateLearnerProfile(current, feedback);
  await store.update('learnerProfiles', current.id, updated);
  const previousQuestion = [...store.list('conversations')].reverse().find(item => item.role === 'user' && !item.content.startsWith('[Retroalimentación:'));
  const lessons = store.list('lessons');
  const answer = createFeedbackReply(feedback, previousQuestion?.content || '', lessons, updated);
  await store.create('conversations', { courseId: 'general', role: 'user', content: `[Retroalimentación: ${feedback}]` });
  await store.create('conversations', { courseId: 'general', role: 'assistant', content: answer });
  res.json({ answer, profile: updated });
});

await store.init();
const server = app.listen(port, '0.0.0.0', () => console.log(`Learning platform listening on ${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
