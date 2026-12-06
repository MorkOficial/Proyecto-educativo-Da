const $ = (selector) => document.querySelector(selector);
const getToken = () => localStorage.getItem('study-token') || '';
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
  const [courses, teachers, lessons, labs, exercises, evaluations, projects, competencies, progress] = await Promise.all([
    api('/api/courses'), api('/api/teachers'), api('/api/lessons'), api('/api/labs'), api('/api/exercises'), api('/api/evaluations'), api('/api/projects'), api('/api/competencies'), api('/api/progress')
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
}
$('#courses').addEventListener('click', async event => {
  const button = event.target.closest('[data-lesson]');
  if (!button) return;
  await api('/api/progress', { method: 'POST', body: JSON.stringify({ lessonId: button.dataset.lesson, courseId: button.dataset.courseId, status: 'completed' }) });
  button.textContent = 'Actividad registrada ✓'; button.disabled = true; await load();
});
$('#ask-form').addEventListener('submit', async event => {
  event.preventDefault(); const input = $('#question'); const message = input.value.trim(); if (!message) return;
  const box = $('#conversation'); box.insertAdjacentHTML('beforeend', `<p class="message user">${escapeHtml(message)}</p>`); input.value = '';
  const submit = event.currentTarget.querySelector('button'); submit.disabled = true;
  try { const result = await api('/api/tutor', { method: 'POST', body: JSON.stringify({ message }) }); box.insertAdjacentHTML('beforeend', `<p class="message assistant">${escapeHtml(result.answer).replaceAll('\n', '<br>')}</p>`); }
  catch (error) { box.insertAdjacentHTML('beforeend', `<p class="message error">${escapeHtml(error.message)}</p>`); }
  finally { submit.disabled = false; box.scrollTop = box.scrollHeight; }
});
$('.menu-button').addEventListener('click', () => $('.sidebar').classList.toggle('open'));
let installPrompt; window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('#install').classList.remove('hidden'); });
$('#install').addEventListener('click', async () => { if (installPrompt) { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
load().catch(error => { $('#courses').innerHTML = `<div class="panel error-panel">${escapeHtml(error.message)}<br><small>Revisa que el servidor esté en marcha y vuelve a cargar.</small></div>`; });
