const $ = (selector) => document.querySelector(selector);
const getToken = () => localStorage.getItem('study-token') || '';
let activeSpeechButton = null;
let voiceEnabled = localStorage.getItem('nora-voice-v2') !== 'off';
const voiceToggle = $('#voice-toggle');
const voiceStatus = $('#voice-status');
const voiceInput = $('#voice-input');
let voiceRecognition = null;
let voiceListening = false;
function updateVoiceToggle() {
  voiceToggle.setAttribute('aria-pressed', String(voiceEnabled));
  voiceToggle.textContent = voiceEnabled ? '🔊 Voz automática' : '🔈 Activar voz';
}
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
async function findMexicanVoice() {
  const voices = await getDeviceSpeechVoices();
  const mexican = voices.filter(voice => voice.localService !== false && /^es-(mx|419)$/i.test(voice.lang.replace('_', '-')));
  return mexican.find(item => /yucatan|yucat[aá]n|merida|m[eé]rida/i.test(item.name))
    || mexican.find(item => /^es-mx$/i.test(item.lang.replace('_', '-')) && /sabina|dalia|helena|paulina|female|femenina/i.test(item.name))
    || mexican.find(item => /^es-mx$/i.test(item.lang.replace('_', '-')) && /natural/i.test(item.name))
    || mexican.find(item => /^es-mx$/i.test(item.lang.replace('_', '-')))
    || mexican.find(item => /^es-419$/i.test(item.lang.replace('_', '-')))
    || null;
}
async function speakTutorText(text, button = null) {
  if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
    voiceStatus.textContent = 'Este navegador no ofrece lectura en voz alta. Prueba Chrome o Edge actualizado.';
    return false;
  }
  const voice = await findMexicanVoice();
  if (!voice) {
    voiceEnabled = false; localStorage.setItem('nora-voice-v2', 'off'); updateVoiceToggle();
    voiceStatus.textContent = 'No encuentro una voz de México instalada en este navegador. En Windows revisa Configuración → Hora e idioma → Voz y agrega una voz de Español (México); Nora no usará una voz de España.';
    return false;
  }
  stopTutorSpeech();
  const cleanText = String(text).replace(/\*\*/g, '').replace(/^\s*[-#]+\s*/gm, '').replace(/\n+/g, '. ');
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.voice = voice; utterance.lang = voice.lang; utterance.rate = 0.96; utterance.volume = 1;
  const reset = () => {
    if (activeSpeechButton === button) activeSpeechButton = null;
    if (button) { button.dataset.speaking = 'false'; button.textContent = 'Escuchar'; }
  };
  utterance.onstart = () => { voiceStatus.textContent = `Nora está hablando con la voz ${voice.name}.`; };
  utterance.onend = () => { reset(); voiceStatus.textContent = voiceEnabled ? 'Voz lista; leeré también las próximas respuestas.' : 'Prueba de voz terminada.'; };
  utterance.onerror = event => {
    reset(); voiceStatus.textContent = `El navegador no pudo reproducir la voz (${event.error || 'error de audio'}). Revisa volumen, salida de audio y permisos del navegador.`;
  };
  if (button) { button.dataset.speaking = 'true'; button.textContent = 'Detener audio'; activeSpeechButton = button; }
  window.speechSynthesis.cancel();
  window.speechSynthesis.resume();
  window.speechSynthesis.speak(utterance);
  window.setTimeout(() => {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return;
    reset();
    voiceStatus.textContent = 'El navegador no inició el audio. Comprueba el volumen y que la salida de sonido esté conectada.';
  }, 2500);
  return true;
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
  const submit = event.currentTarget.querySelector('button[type="submit"]'); submit.disabled = true;
  const thinking = document.createElement('p'); thinking.className = 'message assistant thinking'; thinking.setAttribute('aria-label', 'Nora está preparando su respuesta'); thinking.innerHTML = '<span></span><span></span><span></span>'; box.append(thinking); box.scrollTop = box.scrollHeight;
  if (voiceRecognition && voiceListening) { voiceRecognition.abort(); voiceListening = false; voiceInput.setAttribute('aria-pressed', 'false'); voiceInput.textContent = '🎙 Hablarle'; }
  try { const result = await api('/api/tutor', { method: 'POST', body: JSON.stringify({ message }) }); thinking.remove(); appendMessage('assistant', result.answer, true); if (voiceEnabled) await speakTutorText(result.answer); }
  catch (error) { thinking.remove(); appendMessage('error', error.message); }
  finally { submit.disabled = false; box.scrollTop = box.scrollHeight; }
});
$('#question').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  if (!$('#ask-form').querySelector('button[type="submit"]').disabled) $('#ask-form').requestSubmit();
});
voiceToggle.addEventListener('click', async () => {
  if (voiceEnabled) {
    voiceEnabled = false; localStorage.setItem('nora-voice-v2', 'off'); stopTutorSpeech(); updateVoiceToggle();
    voiceStatus.textContent = 'Lectura automática desactivada. Puedes escuchar una respuesta con “Escuchar” o volver a activar la voz.';
    return;
  }
  voiceEnabled = true; localStorage.setItem('nora-voice-v2', 'on'); updateVoiceToggle();
  const started = await speakTutorText('Hola, soy Nora. Ya puedo leerte en voz alta. ¿Qué te gustaría aprender hoy?');
  if (started) voiceStatus.textContent = 'Probando mi voz…';
});
updateVoiceToggle();
if (voiceEnabled) voiceStatus.textContent = 'La lectura está encendida: Nora hablará después de cada respuesta. Usa “Probar sonido de Nora” para verificar el audio.';
$('#voice-test').addEventListener('click', async () => { await speakTutorText('Hola, soy Nora. ¿Ya me escuchas? Cuando me escribas o me hables, te responderé en voz alta.'); });
voiceInput.addEventListener('click', () => {
  // The push-to-talk control is also Nora's interruption signal.
  stopTutorSpeech();
  if (voiceListening && voiceRecognition) {
    voiceRecognition.stop();
    voiceStatus.textContent = 'Termino de escuchar…';
    return;
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    voiceStatus.textContent = 'Este navegador no ofrece dictado local. Prueba Chrome actualizado con el paquete de voz español (México); el micrófono del teclado también puede dictar.';
    return;
  }
  const probe = new SpeechRecognition();
  if (!('processLocally' in probe) || typeof SpeechRecognition.available !== 'function') {
    voiceStatus.textContent = 'Este navegador aún no permite dictado local en español. Actualiza Chrome o usa el dictado del teclado; Nora no enviará tu audio a un servicio externo.';
    return;
  }
  voiceInput.disabled = true;
  voiceStatus.textContent = 'Comprobando el paquete de voz español (México) para dictar directamente en tu dispositivo…';
  (async () => {
    try {
      let availability = await SpeechRecognition.available({ langs: ['es-MX'], processLocally: true });
      if (availability === 'downloadable' && typeof SpeechRecognition.install === 'function') {
        voiceStatus.textContent = 'Descargando una sola vez el paquete de voz para español (México)…';
        const installed = await SpeechRecognition.install({ langs: ['es-MX'] });
        availability = installed ? await SpeechRecognition.available({ langs: ['es-MX'], processLocally: true }) : 'unavailable';
      }
      if (availability !== 'available') {
        voiceStatus.textContent = 'No está disponible el reconocimiento local es-MX en este navegador. No enviaré tu voz por internet; actualiza Chrome y vuelve a probar, o usa el dictado del teclado.';
        return;
      }
      startLocalVoiceRecognition(SpeechRecognition);
    } catch (error) {
      voiceStatus.textContent = `No pude preparar el dictado local (${error.message || 'error del navegador'}). Tu audio no se envió a Nora.`;
    } finally { voiceInput.disabled = false; }
  })();
});
function startLocalVoiceRecognition(SpeechRecognition) {
  const recognition = new SpeechRecognition();
  voiceRecognition = recognition;
  recognition.processLocally = true;
  recognition.lang = 'es-MX'; recognition.interimResults = true; recognition.continuous = false; recognition.maxAlternatives = 1;
  let finalTranscript = '';
  $('#question').value = '';
  recognition.onstart = () => {
    voiceListening = true; voiceInput.setAttribute('aria-pressed', 'true'); voiceInput.textContent = '■ Terminar';
    voiceStatus.textContent = 'Te escucho. Al terminar de hablar enviaré lo que entendí y Nora responderá en voz alta.';
  };
  recognition.onresult = event => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const phrase = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) finalTranscript += `${phrase} `;
      else interim += phrase;
    }
    $('#question').value = `${finalTranscript}${interim}`.trimStart();
    if (interim) voiceStatus.textContent = `Te escucho: “${interim.trim()}”`;
  };
  recognition.onerror = event => {
    const errors = {
      'not-allowed': 'No tengo permiso para usar el micrófono. Permite el micrófono para este sitio en Chrome y vuelve a tocar “Hablarle”.',
      'service-not-allowed': 'No está disponible el dictado local. Nora no enviará tu voz a un servicio externo.',
      'audio-capture': 'No encuentro un micrófono conectado a este dispositivo.',
      'no-speech': 'No alcancé a escuchar una frase. Toca “Hablarle” e inténtalo de nuevo.',
      network: 'El reconocimiento local es-MX no pudo iniciar.',
      'language-not-supported': 'No está instalado el paquete es-MX para el dictado local.'
    };
    voiceStatus.textContent = errors[event.error] || `No pude iniciar el dictado (${event.error}).`;
  };
  recognition.onend = () => {
    voiceListening = false; voiceInput.setAttribute('aria-pressed', 'false'); voiceInput.textContent = '🎙 Hablarle';
    const transcript = finalTranscript.trim();
    if (transcript) {
      $('#question').value = transcript;
      voiceStatus.textContent = 'Enviando tu mensaje…';
      $('#ask-form').requestSubmit();
    } else if (!voiceStatus.textContent.startsWith('No ') && !voiceStatus.textContent.includes('permiso') && !voiceStatus.textContent.includes('bloqueó')) {
      voiceStatus.textContent = 'No recibí una frase completa. Toca “Hablarle” para intentarlo otra vez.';
    }
  };
  try { recognition.start(); }
  catch { voiceListening = false; voiceInput.setAttribute('aria-pressed', 'false'); voiceInput.textContent = '🎙 Hablarle'; voiceStatus.textContent = 'No pude activar el micrófono. Espera un momento y vuelve a tocar “Hablarle”.'; }
}
$('#conversation').addEventListener('click', async event => {
  const speechButton = event.target.closest('[data-speak]');
  if (speechButton) {
    if (speechButton.dataset.speaking === 'true') {
      stopTutorSpeech();
      return;
    }
    await speakTutorText(speechButton.dataset.speak, speechButton);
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
