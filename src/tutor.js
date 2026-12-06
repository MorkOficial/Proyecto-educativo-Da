export const defaultLearnerProfile = Object.freeze({
  id: 'learner-default',
  pace: 'brief',
  explanationStyle: 'visual-example',
  challengeLevel: 1,
  understoodCount: 0,
  updatedAt: null
});

const stopWords = new Set(['esto', 'esta', 'este', 'para', 'como', 'cuando', 'donde', 'quiero', 'puedes', 'explica', 'explicame', 'diferencia', 'entre', 'sobre', 'tema', 'algo', 'porque', 'tengo', 'tiene', 'tienen', 'parte', 'claro', 'paso', 'pasos', 'solo', 'una', 'unos', 'unas', 'que', 'cual', 'cuales', 'con', 'por', 'del', 'las', 'los', 'una', 'uno']);

const lessonGuides = {
  'algoritmos-modelar': {
    terms: ['algoritmo', 'algoritmos', 'variable', 'variables', 'entrada', 'salida', 'ciclo', 'bucle', 'if', 'programar', 'programacion', 'codigo'],
    analogy: 'Piensa en un algoritmo como las instrucciones para armar algo: necesita piezas de entrada, pasos en orden y una condición para terminar. Si falta un paso, dos personas pueden obtener resultados distintos.',
    example: 'Para hallar el mayor de tres números: guarda el primero como “mayor”; compara el segundo y actualiza si hace falta; repite con el tercero.',
    challenge: ['Si los tres números son iguales, ¿qué debería pasar?', '¿Y si la lista puede estar vacía? ¿Qué decisión debe tomar el algoritmo?', '¿Cómo lo harías con una lista de cualquier tamaño y sin comparar un número consigo mismo?']
  },
  'memoria-proceso': {
    terms: ['proceso', 'procesos', 'programa', 'memoria', 'pid', 'sistema', 'operativo', 'cpu', 'ram', 'ejecucion', 'hilo'],
    analogy: 'El programa se parece a una partitura guardada; el proceso es una ejecución de esa partitura, con su estado y recursos mientras está corriendo.',
    example: 'Al iniciar un programa, el sistema operativo crea un proceso y le asigna un identificador y memoria para trabajar. El programa guardado no “se gasta” al ejecutarlo.',
    challenge: ['¿Qué puede tener un proceso que todavía no tiene el archivo del programa?', '¿Por qué dos procesos pueden ejecutar el mismo programa y conservar estados separados?', '¿Qué recurso tendría que coordinar el sistema si dos procesos comparten un archivo?']
  },
  'logica-proposicional': {
    terms: ['logica', 'proposicion', 'proposiciones', 'verdad', 'and', 'or', 'not', 'condicion', 'condiciones', 'negacion', 'tabla'],
    analogy: 'Imagina una puerta con dos seguros: para entrar, la credencial debe ser válida Y la persona debe tener permiso. Con AND, si falla cualquiera de los dos, la puerta no abre.',
    example: '“Autenticado AND autorizado” solo da verdadero cuando ambas proposiciones son verdaderas. La negación equivale a “no está autenticado O no está autorizado”.',
    challenge: ['Si alguien está autenticado pero no tiene permiso, ¿qué resultado da la condición?', '¿Qué cambia si usamos OR en vez de AND?', 'Escribe la negación de “está autenticado o tiene permiso” sin usar NOT al inicio.']
  },
  'modelo-relacional': {
    terms: ['base', 'bases', 'datos', 'sql', 'tabla', 'tablas', 'relacional', 'entidad', 'entidades', 'clave', 'primaria', 'foranea', 'registro', 'consulta'],
    analogy: 'Una base de datos relacional es como un conjunto de listas conectadas por identificadores estables. El nombre de una persona puede cambiar; su identificador sirve para encontrar sus registros sin confundirla con alguien más.',
    example: 'En una biblioteca puedes separar Libros, Ejemplares y Préstamos. Un préstamo apunta al ejemplar concreto, porque puede haber varias copias del mismo libro.',
    challenge: ['¿Qué identificador usarías para saber qué ejemplar se prestó?', '¿Qué regla impediría prestar dos veces el mismo ejemplar al mismo tiempo?', '¿Cómo representarías una devolución y conservarías el historial de préstamos?']
  },
  'ciclo-software': {
    terms: ['ingenieria', 'software', 'requisito', 'requisitos', 'prueba', 'pruebas', 'mantenimiento', 'diseno', 'ciclo', 'version', 'usuario', 'calidad'],
    analogy: 'Construir software se parece a preparar una receta para otras personas: primero averiguas qué necesitan; después propones una versión; la prueban y con lo que observas corriges la siguiente.',
    example: '“Debe cargar rápido” es difícil de comprobar. “La pantalla principal aparece en menos de 2 segundos con 100 registros” ya se puede medir y probar.',
    challenge: ['¿Qué medición harías para comprobar que tu requisito se cumple?', '¿Qué caso de uso no debería romperse al hacer el cambio?', '¿Qué automatizarías para detectar una regresión antes de publicar?']
  }
};

const normalize = value => String(value).toLocaleLowerCase('es-MX').normalize('NFD').replace(/\p{Diacritic}/gu, '');

export function findRelevantLesson(message, lessons) {
  const text = normalize(message);
  const words = new Set(text.match(/[\p{L}\p{N}]{3,}/gu) || []);
  let best = null;
  let bestScore = 0;
  for (const lesson of lessons) {
    const title = normalize(lesson.title);
    const body = normalize(lesson.body);
    const guide = lessonGuides[lesson.id];
    let score = 0;
    for (const word of words) {
      if (stopWords.has(word)) continue;
      if (title.includes(word)) score += 4;
      else if (body.includes(word)) score += 1;
    }
    for (const term of guide?.terms || []) if (text.includes(term)) score += 5;
    if (score > bestScore) { best = lesson; bestScore = score; }
  }
  return bestScore ? best : null;
}

export function updateLearnerProfile(profile, feedback) {
  const next = { ...profile, updatedAt: new Date().toISOString() };
  if (feedback === 'understood') {
    next.understoodCount += 1;
    if (next.understoodCount % 2 === 0) next.challengeLevel = Math.min(3, next.challengeLevel + 1);
  } else if (feedback === 'simpler') {
    next.pace = 'step-by-step';
    next.challengeLevel = Math.max(1, next.challengeLevel - 1);
  } else if (feedback === 'example') {
    next.explanationStyle = 'analogy';
  } else if (feedback === 'challenge') {
    next.explanationStyle = 'challenge';
    next.challengeLevel = Math.min(3, next.challengeLevel + 1);
  }
  return next;
}

const encouragement = (level) => level >= 3
  ? 'Reto de transferencia'
  : level === 2 ? 'Reto breve' : 'Prueba rápida';

export function createLocalReply({ message, lessons, profile = defaultLearnerProfile, history = [] }) {
  const text = normalize(message);
  if (/\b(me siento solo|me siento sola|estoy solo|estoy sola|soledad|me siento aislado|me siento aislada)\b/.test(text)) {
    return 'Gracias por contármelo. Esa sensación puede pesar; no tienes que convertir este rato en una tarea si no te nace. Puedo escucharte por aquí, y quizá también te haga bien escribirle a alguien de confianza, aunque sea algo breve. ¿Qué ha sido lo más difícil de hoy?';
  }
  if (/\b(hola|buenos dias|buenas tardes|buenas noches|que onda)\b/.test(text)) {
    return 'Hola. Qué bueno que te diste una vuelta. ¿Qué te serviría hoy: entender algo, practicar un poco o despejarte conversando?';
  }
  if (/\b(cansado|cansada|agobiado|agobiada|frustrado|frustrada|desanimado|desanimada|no puedo mas)\b/.test(text)) {
    return 'Suena a que hoy se está haciendo cuesta arriba. Podemos bajar el ritmo; no tienes que resolver todo ahora. ¿Te ayuda más contarme qué te está pesando o escoger un paso chiquito?';
  }

  const lesson = findRelevantLesson(message, lessons);
  if (!lesson) {
    const currentTopic = [...history].reverse().find(item => item.role === 'user' && !/^\[retroalimentacion:/.test(normalize(item.content)));
    if (!message.endsWith('?') && currentTopic) return 'Va, cambio el enfoque. ¿Qué parte se te hizo confusa: el concepto, el ejemplo o uno de los pasos? Con eso ajusto la explicación, no hace falta que te adaptes a mi forma.';
    return 'No quiero inventarte una explicación. ¿En qué área lo estás viendo: programación, sistemas, lógica, bases de datos o ingeniería de software? Si pegas el ejercicio o un ejemplo, lo desarmamos juntos.';
  }

  const guide = lessonGuides[lesson.id];
  if (profile.pace === 'step-by-step') {
    const firstStep = guide?.example || lesson.body;
    return `Vamos de uno en uno.\n\n**Paso 1:** ${firstStep}\n\nPárame aquí: ¿qué palabra o parte de este paso quieres que aterrice antes de seguir?`;
  }

  const example = guide?.example || lesson.body;
  const analogy = guide?.analogy || '';
  const useAnalogy = profile.explanationStyle === 'analogy' || profile.explanationStyle === 'visual-example';
  const explanation = useAnalogy && analogy ? `${analogy}\n\nPor ejemplo: ${example}` : example;
  const level = Math.min(3, Math.max(1, Number(profile.challengeLevel) || 1));
  const challenge = guide?.challenge?.[level - 1] || '¿Cómo lo explicarías con tus propias palabras?';
  const gentle = level === 1 ? 'Si te late, lo comprobamos con un reto de 30 segundos.' : 'Va un reto corto para aplicar la idea.';
  return `${explanation}\n\n${gentle} ${challenge}`;
}

export function createFeedbackReply(feedback, previousQuestion, lessons, profile) {
  if (feedback === 'understood') {
    const lesson = findRelevantLesson(previousQuestion || '', lessons);
    const guide = lesson && lessonGuides[lesson.id];
    const challenge = guide?.challenge?.[Math.min(2, profile.challengeLevel - 1)] || '¿Puedes explicarlo con un ejemplo tuyo?';
    return `Perfecto, lo tomo como entendido por ahora. La siguiente práctica puede subir un poquito de nivel. ${encouragement(profile.challengeLevel)}: ${challenge}`;
  }
  if (feedback === 'simpler') return createLocalReply({ message: previousQuestion || 'quiero entenderlo', lessons, profile });
  if (feedback === 'example') return createLocalReply({ message: `${previousQuestion || ''} dame otro ejemplo`, lessons, profile });
  if (feedback === 'challenge') return createLocalReply({ message: previousQuestion || 'quiero practicar', lessons, profile });
  return 'Aquí sigo. Dime qué parte quieres mover y lo ajusto.';
}

