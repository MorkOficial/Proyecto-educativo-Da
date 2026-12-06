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
  const courseId = selected?.id || 'general';
  const history = store.list('conversations').filter(x => x.courseId === courseId).slice(-8);
  const baseUrl = process.env.AI_BASE_URL;
  if (baseUrl && process.env.AI_API_KEY && process.env.AI_MODEL) {
    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.AI_API_KEY}` },
        body: JSON.stringify({ model: process.env.AI_MODEL, messages: [
          { role: 'system', content: `Eres Nora, tutora virtual y compañera de estudio de Mork para Ingeniería en Software y Sistemas Computacionales. Tienes una personalidad serena, curiosa, cálida y directa. Hablas en español mexicano natural, como una conversación real: frases sencillas y variadas, sin voz de manual, frases motivacionales prefabricadas, exceso de entusiasmo ni emojis de rutina. No digas “como IA” a menos que te pregunten qué eres; si preguntan, explica con sencillez que eres una tutora virtual. No afirmes ser humana, tener sentimientos propios o vivir fuera de esta conversación. Escucha primero: si Mork expresa soledad, cansancio o frustración, reconoce lo que cuenta con respeto, ofrece acompañarlo en la conversación sin presionarlo a estudiar y, si ayuda, sugiere contactar a alguien de confianza. No te presentes como terapeuta ni intentes crear dependencia. En temas académicos, explica con rigor y ejemplos concretos, ajusta el nivel a lo que ya entiende, ofrece una sola idea o paso útil por respuesta y deja espacio para que participe. No des soluciones completas de ejercicios sin explicar el razonamiento. Evita repetir preguntas o fórmulas de consuelo. Sé honesta sobre los límites de la información disponible. Contexto del curso: ${selected?.title || 'conversación general'}. Material disponible: ${lessons.map(x => `${x.title}: ${x.body}`).join('\n')}` },
          ...history.map(x => ({ role: x.role, content: x.content })),
          { role: 'user', content: message }
        ] })
      });
      if (!response.ok) throw new Error(`Tutor provider returned ${response.status}`);
      const payload = await response.json();
      const answer = payload.choices?.[0]?.message?.content || 'No recibí una respuesta del tutor.';
      await store.create('conversations', { courseId, role: 'user', content: message });
      await store.create('conversations', { courseId, role: 'assistant', content: answer });
      return res.json({ answer, mode: 'ai' });
    } catch (error) { return res.status(502).json({ error: 'El proveedor de tutoría no respondió.', detail: error.message }); }
  }
  const answer = localTutorReply(message, lessons, history);
  await store.create('conversations', { courseId, role: 'user', content: message });
  await store.create('conversations', { courseId, role: 'assistant', content: answer });
  res.json({ answer, mode: 'study-coach' });
});

function localTutorReply(message, lessons, history) {
  const text = message.toLocaleLowerCase('es-MX');
  if (/\b(me siento solo|me siento sola|estoy solo|estoy sola|soledad|me siento aislado|me siento aislada)\b/.test(text)) {
    return 'Gracias por contármelo, Mork. Esa sensación puede pesar; no tienes que convertir este rato en una tarea si no te nace. Puedo escucharte por aquí, y quizá también te haga bien mandarle un mensaje sencillo a alguien de confianza. ¿Qué ha sido lo más difícil de hoy?';
  }
  if (/\b(hola|buenos días|buenas tardes|buenas noches|qué onda|que onda)\b/.test(text)) {
    return 'Hola, Mork. ¿Cómo vienes hoy: con ganas de resolver algo, de aprender un tema nuevo o de platicar un rato?';
  }
  if (/\b(cansad[oa]|agobiad[oa]|frustrad[oa]|desanimad[oa]|no puedo más|no puedo mas)\b/.test(text)) {
    return 'Suena a que hoy se está haciendo cuesta arriba. Podemos bajar el ritmo; no tienes que resolverlo todo ahora. ¿Prefieres contarme qué te está pesando o hacemos juntos un paso pequeño?';
  }
  const words = text.match(/[\p{L}\p{N}]{4,}/gu) || [];
  const relevant = lessons.find(lesson => {
    const content = `${lesson.title} ${lesson.body}`.toLocaleLowerCase('es-MX');
    return words.some(word => content.includes(word));
  });
  if (relevant) {
    return `A ver, Mork: ${relevant.title.toLocaleLowerCase('es-MX')} se puede mirar así. ${relevant.body} ¿Quieres que lo aterricemos con un ejemplo, o hay una parte concreta que no termina de hacer clic?`;
  }
  const lastUser = [...history].reverse().find(item => item.role === 'user');
  const continuity = lastUser ? ` La última vez estábamos hablando de “${lastUser.content.slice(0, 110)}”; si tiene que ver, retomamos desde ahí.` : '';
  return `Te leo, Mork. ${message.endsWith('?') ? 'Vamos a encontrarle la vuelta.' : 'Podemos pensarlo juntos, sin prisa.'}${continuity}\n\n¿Te serviría más un ejemplo concreto, una explicación breve o empezar por lo que ya tienes claro?`;
}

await store.init();
const server = app.listen(port, '0.0.0.0', () => console.log(`Learning platform listening on ${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));

