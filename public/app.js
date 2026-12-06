const $ = (selector) => document.querySelector(selector);
const getToken = () => localStorage.getItem('study-token') || '';
let activeSpeechButton = null;
function stopTutorSpeech() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (activeSpeechButton) { activeSpeechButton.dataset.speaking = 'false'; activeSpeechButton.textContent = 'Escuchar'; activeSpeechButton = null; }
}
async function getDeviceSpeechVoices() {
  const current = window.speechSynthesis.getVoices();
  if (current.length) return current;
  return new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', finish, { once: true });
    window.setTimeout(finish, 1200);
  });
}
async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'content-type': 'application/json', authorization: `Bearer ${getToken()}`, ...options.headers } });
  if (response.status === 503) throw new Error((await response.json()).error || 'El acceso privado aún no está configurado.');
  if (response.status === 401) {
    const entered = prompt('Introduce la clave de acceso privada configurada para este espacio:');
    if (!entered) throw new Error('La clave es necesaria para continuar.');
    localStorage.setItem('study-token', entered);
    return api(url, options);
  }
  if (!response.ok) throw new Error((await response.json()).error || 'No se pudo completar la solicitud.');
  return response.status === 204 ? null : response.json();
}
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
async function load() {
  const [courses, teachers, lessons, labs, exercises, evaluations, projects, competencies, progress, conversations, profile] = await Promise.all([
    api('/api/courses'), api('/api/teachers'), api('/api/lessons'), api('/api/labs'), api('/api/exercises'), api('/api/evaluations'), api('/api/projects'), api('/api/competencies'), api('/api/progress'), api('/api/conversations'), api('/api/learner-profile')
  ]);
  $('#course-count').textContent = String(courses.length).padStart(2, '0');
  $('#lesson-count').textContent = String(lessons.length).padStart(2, '0');
  $('#progress-count').textContent = String(progress.filter(x => x.status === 'completed').length).padStart(2, '0');
  const ratio = progress.length ? Math.round(progress.filter(x => x.status === 'completed').length / progress.length * 100) : 0;
  $('#progress-percent').textContent = `${ratio}%`;
  $('#courses').innerHTML = courses.map((course, index) => {
    const units = lessons.filter(lesson => lesson.courseId === course.id);
    const teacher = teachers.find(item => item.courseId === course.id);
    const courseLabs = labs.filter(item => item.courseId === course.id);
    const courseExercises = exercises.filter(item => item.courseId === course.id);
    const courseEvaluations = evaluations.filter(item => item.courseId === course.id);
    const courseProjects = projects.filter(item => item.courseId === course.id);
    const courseCompetencies = competencies.filter(item => item.courseId === course.id);
    return `<article class="course-card panel"><div class="course-top"><span class="course-number">0${index + 1}</span><span class="course-area">${escapeHtml(course.area)}</span></div><h3>${escapeHtml(course.title)}</h3><p>${escapeHtml(course.description || '')}</p>${teacher ? `<div class="teacher"><span>PROFESOR · ${escapeHtml(teacher.name)}</span><small>${escapeHtml(teacher.specialty)}</small></div>` : ''}<div class="course-bottom"><span>${units.length} clases · ${courseLabs.length} laboratorios</span><span>${courseCompetencies.length} competencias</span></div>${units.map(lesson => `<details class="lesson"><summary>${escapeHtml(lesson.title)} <span>+</span></summary><p>${escapeHtml(lesson.body)}</p><button class="complete-button" data-lesson="${escapeHtml(lesson.id)}" data-course-id="${escapeHtml(course.id)}">Marcar como estudiada</button></details>`).join('')}${courseLabs.map(lab => `<details class="lesson"><summary>Laboratorio · ${escapeHtml(lab.title)} <span>+</span></summary><p>${escapeHtml(lab.instructions)}</p></details>`).join('')}${courseExercises.map(exercise => `<details class="lesson"><summary>Ejercicio · ${escapeHtml(exercise.title)} <span>+</span></summary><p>${escapeHtml(exercise.prompt)}</p></details>`).join('')}${courseEvaluations.map(evaluation => `<details class="lesson"><summary>Evaluación · ${escapeHtml(evaluation.title)} <span>+</span></summary><p>${evaluation.questions.map((question, i) => `${i + 1}. ${escapeHtml(question)}`).join('<br>')}</p></details>`).join('')}${courseProjects.map(project => `<details class="lesson"><summary>Proyecto · ${escapeHtml(project.title)} <span>+</span></summary><p>Etapas: ${project.milestones.map(escapeHtml).join(' · ')}</p></details>`).join('')}</article>`;
  }).join('');
  const box = $('#conversation');
  const recent = conversations.slice(-24);
  box.replaceChildren();
  if (!recent.length) appendMessage('assistant', 'Hola. Podemos estudiar algo, resolver una duda con calma o simplemente conversar sobre un tema que te intrigue. ¿Qué traes hoy en la cabeza?');
  else recent.forEach((item, index) => appendMessage(item.role === 'user' ? 'user' : 'assistant', item.content, index === recent.length - 1 && item.role === 'assistant'));
  const pace = profile.pace === 'step-by-step' ? 'un paso a la vez' : 'respuestas breves';
  const style = profile.explanationStyle === 'analogy' ? 'analogías y ejemplos' : 'ejemplos visuales y práctica';
  $('#adaptation-note').textContent = `Lo que te funciona hasta ahora: ${pace}, ${style}. Dime “más simple”, “otro ejemplo” o “ponme a prueba” y lo reajusto.`;
  box.scrollTop = box.scrollHeight;
}
function appendMessage(role, content, showFeedback = false) {
  const message = document.createElement('p');
  message.className = `message ${role}`;
  message.textContent = content;
  $('#conversation').append(message);
  if (role === 'assistant' && showFeedback) {
    const controls = document.createElement('div');
    controls.className = 'tutor-feedback';
    controls.setAttribute('aria-label', 'Ajusta la explicación');
    controls.innerHTML = '<button type="button" data-speak>Escuchar</button><button type="button" data-feedback="understood">Me quedó</button><button type="button" data-feedback="simpler">Más simple</button><button type="button" data-feedback="example">Otro ejemplo</button><button type="button" data-feedback="challenge">Ponme a prueba</button>';
    controls.querySelector('[data-speak]').dataset.speak = content;
    $('#conversation').append(controls);
  }
}
$('#courses').addEventListener('click', async event => {
  const button = event.target.closest('[data-lesson]');
  if (!button) return;
  await api('/api/progress', { method: 'POST', body: JSON.stringify({ lessonId: button.dataset.lesson, courseId: button.dataset.courseId, status: 'completed' }) });
  button.textContent = 'Actividad registrada ✓'; button.disabled = true; await load();
});
$('#ask-form').addEventListener('submit', async event => {
  event.preventDefault(); const input = $('#question'); const message = input.value.trim(); if (!message) return;
  stopTutorSpeech();
  const box = $('#conversation'); box.querySelectorAll('.tutor-feedback').forEach(item => item.remove()); appendMessage('user', message); input.value = '';
  const submit = event.currentTarget.querySelector('button'); submit.disabled = true;
  const thinking = document.createElement('p'); thinking.className = 'message assistant thinking'; thinking.setAttribute('aria-label', 'Nora está preparando su respuesta'); thinking.innerHTML = '<span></span><span></span><span></span>'; box.append(thinking); box.scrollTop = box.scrollHeight;
  try { const result = await api('/api/tutor', { method: 'POST', body: JSON.stringify({ message }) }); thinking.remove(); appendMessage('assistant', result.answer, true); }
  catch (error) { thinking.remove(); appendMessage('error', error.message); }
  finally { submit.disabled = false; box.scrollTop = box.scrollHeight; }
});
$('#conversation').addEventListener('click', async event => {
  const speechButton = event.target.closest('[data-speak]');
  if (speechButton) {
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      appendMessage('error', 'Este navegador no tiene lectura en voz alta disponible.');
      return;
    }
    if (speechButton.dataset.speaking === 'true') {
      stopTutorSpeech();
      return;
    }
    stopTutorSpeech();
    const spokenText = speechButton.dataset.speak.replace(/\*\*/g, '').replace(/^\s*[-#]+\s*/gm, '').replace(/\n+/g, '. ');
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = 'es-MX';
    utterance.rate = 0.97;
    const voices = await getDeviceSpeechVoices();
    const mexicanVoices = voices.filter(voice => /^es-(mx|419)$/i.test(voice.lang.replace('_', '-')));
    const voice = mexicanVoices.find(item => /yucatan|yucat[aá]n|merida|m[eé]rida/i.test(item.name))
      || mexicanVoices.find(item => /^es-mx$/i.test(item.lang.replace('_', '-')) && /natural|paulina|dalia|helena|sabina/i.test(item.name))
      || mexicanVoices.find(item => /^es-mx$/i.test(item.lang.replace('_', '-')))
      || mexicanVoices.find(item => /^es-419$/i.test(item.lang.replace('_', '-')));
    if (!voice) {
      appendMessage('error', 'No encontré una voz mexicana instalada en este dispositivo. Nora no usará una voz de España. Instala Español (México) en los ajustes de voz del dispositivo y vuelve a intentarlo.');
      return;
    }
    utterance.voice = voice;
    utterance.lang = voice.lang;
    speechButton.dataset.speaking = 'true';
    speechButton.textContent = 'Detener audio';
    activeSpeechButton = speechButton;
    const reset = () => { if (activeSpeechButton === speechButton) activeSpeechButton = null; speechButton.dataset.speaking = 'false'; speechButton.textContent = 'Escuchar'; };
    utterance.onend = reset;
    utterance.onerror = reset;
    window.speechSynthesis.speak(utterance);
    return;
  }
  const button = event.target.closest('[data-feedback]');
  if (!button) return;
  const controls = button.closest('.tutor-feedback');
  controls.querySelectorAll('button').forEach(item => { item.disabled = true; });
  try {
    const result = await api('/api/tutor/feedback', { method: 'POST', body: JSON.stringify({ feedback: button.dataset.feedback }) });
    controls.remove(); appendMessage('assistant', result.answer, true); $('#conversation').scrollTop = $('#conversation').scrollHeight;
    const profile = result.profile;
    const pace = profile.pace === 'step-by-step' ? 'un paso a la vez' : 'respuestas breves';
    const style = profile.explanationStyle === 'analogy' ? 'analogías y ejemplos' : 'ejemplos visuales y práctica';
    $('#adaptation-note').textContent = `Lo que te funciona hasta ahora: ${pace}, ${style}. Dime “más simple”, “otro ejemplo” o “ponme a prueba” y lo reajusto.`;
  } catch (error) {
    controls.querySelectorAll('button').forEach(item => { item.disabled = false; });
    appendMessage('error', error.message);
  }
});
document.querySelectorAll('[data-prompt]').forEach(button => button.addEventListener('click', () => {
  $('#question').value = button.dataset.prompt;
  $('#question').focus();
}));
$('.menu-button').addEventListener('click', () => $('.sidebar').classList.toggle('open'));
let installPrompt; window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('#install').classList.remove('hidden'); });
$('#install').addEventListener('click', async () => { if (installPrompt) { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
load().catch(error => { $('#courses').innerHTML = `<div class="panel error-panel">${escapeHtml(error.message)}<br><small>Revisa que el servidor esté en marcha y vuelve a cargar.</small></div>`; });

