import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export const collections = ['courses', 'teachers', 'lessons', 'labs', 'exercises', 'evaluations', 'projects', 'competencies', 'progress', 'conversations', 'learnerProfiles'];

const starter = {
  courses: [
    { id: 'fundamentos-programacion', title: 'Fundamentos de programación', area: 'Programación', semester: 1, description: 'Modelar problemas, diseñar algoritmos y expresar soluciones con código.' },
    { id: 'sistemas-computacionales', title: 'Sistemas computacionales', area: 'Sistemas', semester: 1, description: 'Comprender cómo colaboran el hardware, el sistema operativo y las aplicaciones.' },
    { id: 'matematicas-discretas', title: 'Matemáticas discretas', area: 'Matemáticas', semester: 1, description: 'Lógica, conjuntos, relaciones, combinatoria y grafos para computación.' },
    { id: 'bases-de-datos', title: 'Bases de datos', area: 'Datos', semester: 2, description: 'Modelado relacional, SQL, transacciones e integridad de datos.' },
    { id: 'ingenieria-software', title: 'Ingeniería de software', area: 'Ingeniería', semester: 2, description: 'Requisitos, diseño, pruebas, mantenimiento y trabajo profesional.' }
  ],
  teachers: [
    { id: 'prof-programacion', courseId: 'fundamentos-programacion', name: 'Docente de Programación', specialty: 'Algoritmos, diseño y depuración', teachingStyle: 'Ejemplos paso a paso y preguntas socráticas.' },
    { id: 'prof-sistemas', courseId: 'sistemas-computacionales', name: 'Docente de Sistemas', specialty: 'Arquitectura, sistemas operativos y redes', teachingStyle: 'Conecta el código con lo que ocurre en la máquina.' },
    { id: 'prof-matematicas', courseId: 'matematicas-discretas', name: 'Docente de Matemáticas', specialty: 'Lógica, pruebas y estructuras discretas', teachingStyle: 'Construye intuición y después formaliza.' },
    { id: 'prof-datos', courseId: 'bases-de-datos', name: 'Docente de Datos', specialty: 'Modelado, SQL y transacciones', teachingStyle: 'Parte de casos reales y reglas del dominio.' },
    { id: 'prof-ingenieria', courseId: 'ingenieria-software', name: 'Docente de Ingeniería', specialty: 'Requisitos, arquitectura y calidad', teachingStyle: 'Relaciona decisiones técnicas con consecuencias de mantenimiento.' }
  ],
  lessons: [
    { id: 'algoritmos-modelar', courseId: 'fundamentos-programacion', title: 'Pensar en algoritmos', kind: 'clase', order: 1, body: 'Un algoritmo es un procedimiento finito y preciso que transforma entradas en resultados. Antes de programar, identifica el estado inicial, las decisiones y la condición de término.' },
    { id: 'memoria-proceso', courseId: 'sistemas-computacionales', title: 'Programa, proceso y memoria', kind: 'clase', order: 1, body: 'Un programa es una descripción almacenada; un proceso es un programa en ejecución con estado, recursos y espacio de direcciones.' },
    { id: 'logica-proposicional', courseId: 'matematicas-discretas', title: 'Lógica proposicional', kind: 'clase', order: 1, body: 'Las proposiciones tienen valor de verdad. Conectores como AND, OR y NOT permiten construir expresiones y razonar sobre condiciones.' },
    { id: 'modelo-relacional', courseId: 'bases-de-datos', title: 'Del problema al modelo relacional', kind: 'clase', order: 1, body: 'Las entidades y sus relaciones se traducen a tablas, claves y restricciones que preservan reglas importantes del dominio.' },
    { id: 'ciclo-software', courseId: 'ingenieria-software', title: 'Ciclo de vida del software', kind: 'clase', order: 1, body: 'El software evoluciona mediante ciclos de comprensión, diseño, construcción, evaluación y mantenimiento. La retroalimentación reduce el costo de corregir supuestos.' }
  ],
  labs: [
    { id: 'lab-algoritmo', courseId: 'fundamentos-programacion', title: 'Trazador de algoritmos', instructions: 'Escribe los pasos para encontrar el mayor de tres números. Registra cada comparación y el estado de las variables.' },
    { id: 'lab-memoria', courseId: 'sistemas-computacionales', title: 'Inspección de procesos', instructions: 'Ejecuta un programa pequeño y observa su PID, consumo de memoria y duración. Explica qué recursos pertenecen al proceso.' },
    { id: 'lab-logica', courseId: 'matematicas-discretas', title: 'Tabla de verdad', instructions: 'Construye la tabla de (p AND q) OR NOT p. Identifica cuándo la expresión es verdadera.' },
    { id: 'lab-sql', courseId: 'bases-de-datos', title: 'Modelo de biblioteca', instructions: 'Diseña tablas para libros, ejemplares y préstamos. Define claves y una regla que impida prestar el mismo ejemplar dos veces.' },
    { id: 'lab-requisitos', courseId: 'ingenieria-software', title: 'Requisitos verificables', instructions: 'Convierte “el sistema debe ser rápido” en un requisito que se pueda medir y probar.' }
  ],
  exercises: [
    { id: 'ej-algoritmo', courseId: 'fundamentos-programacion', title: 'Descomponer un problema', prompt: 'Diseña un algoritmo que reciba una lista de calificaciones y calcule promedio y cantidad aprobada. Explica casos límite.' },
    { id: 'ej-proceso', courseId: 'sistemas-computacionales', title: 'Aislar errores de proceso', prompt: 'Explica por qué cerrar una ventana no siempre termina un proceso y propone cómo comprobarlo.' },
    { id: 'ej-logica', courseId: 'matematicas-discretas', title: 'Negar una condición', prompt: 'Escribe la negación de “el usuario está autenticado y tiene permiso” y verifica tu respuesta con una tabla.' },
    { id: 'ej-relacional', courseId: 'bases-de-datos', title: 'Elegir claves', prompt: 'Propón una clave primaria para una tabla de inscripciones y explica por qué el nombre del alumno no es suficiente.' },
    { id: 'ej-requisitos', courseId: 'ingenieria-software', title: 'Criterio de aceptación', prompt: 'Redacta un criterio de aceptación comprobable para el inicio de sesión de una aplicación.' }
  ],
  evaluations: [
    { id: 'eval-fundamentos', courseId: 'fundamentos-programacion', title: 'Diagnóstico de pensamiento algorítmico', passingScore: 70, questions: ['¿Qué entradas y salidas define un algoritmo?', '¿Cómo detectas que un ciclo puede no terminar?', 'Describe un caso límite para calcular un promedio.'] },
    { id: 'eval-sistemas', courseId: 'sistemas-computacionales', title: 'Comprensión de procesos', passingScore: 70, questions: ['Distingue programa y proceso.', '¿Qué información forma parte del estado de un proceso?', '¿Por qué la memoria virtual no equivale a memoria RAM física?'] }
  ],
  projects: [
    { id: 'proyecto-portafolio', courseId: 'fundamentos-programacion', title: 'Proyecto integrador: portafolio de aprendizaje', status: 'planned', milestones: ['Definir requisitos', 'Modelar datos', 'Implementar una función', 'Escribir pruebas', 'Explicar decisiones'] }
  ],
  competencies: [
    { id: 'comp-modelado', courseId: 'fundamentos-programacion', name: 'Modelado algorítmico', description: 'Descompone problemas y define pasos finitos, entradas y salidas.' },
    { id: 'comp-sistemas', courseId: 'sistemas-computacionales', name: 'Razonamiento de sistemas', description: 'Explica la relación entre programa, proceso y recursos de cómputo.' },
    { id: 'comp-logica', courseId: 'matematicas-discretas', name: 'Razonamiento lógico', description: 'Formaliza condiciones y justifica conclusiones.' },
    { id: 'comp-datos', courseId: 'bases-de-datos', name: 'Modelado de datos', description: 'Diseña entidades, claves y restricciones coherentes.' },
    { id: 'comp-calidad', courseId: 'ingenieria-software', name: 'Comunicación de requisitos', description: 'Expresa necesidades en criterios verificables.' }
  ], progress: [], conversations: [], learnerProfiles: [
    { id: 'learner-default', pace: 'brief', explanationStyle: 'visual-example', challengeLevel: 1, understoodCount: 0, updatedAt: null }
  ]
};

export function createStore(directory) {
  const file = path.join(directory, 'learning-data.json');
  let state;
  let chain = Promise.resolve();

  async function persist() {
    const temp = `${file}.${process.pid}.tmp`;
    await writeFile(temp, JSON.stringify(state, null, 2), { mode: 0o600 });
    await rename(temp, file);
  }
  async function init() {
    await mkdir(directory, { recursive: true });
    try { state = JSON.parse(await readFile(file, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      state = structuredClone(starter);
      await persist();
    }
    let migrated = false;
    for (const name of collections) if (!Array.isArray(state[name])) { state[name] = []; migrated = true; }
    if (state.learnerProfiles.length === 0) {
      state.learnerProfiles.push(structuredClone(starter.learnerProfiles[0]));
      migrated = true;
    }
    if (migrated) await persist();
  }
  function serialize(operation) {
    const next = chain.then(operation);
    chain = next.catch(() => {});
    return next;
  }
  return {
    init,
    list(name) { return collections.includes(name) ? structuredClone(state[name]) : null; },
    get(name, id) { return collections.includes(name) ? structuredClone(state[name].find(row => row.id === id) ?? null) : null; },
    create(name, values) { return serialize(async () => {
      if (!collections.includes(name)) return null;
      const record = { id: randomUUID(), createdAt: new Date().toISOString(), ...values };
      state[name].push(record); await persist(); return structuredClone(record);
    }); },
    update(name, id, values) { return serialize(async () => {
      if (!collections.includes(name)) return null;
      const index = state[name].findIndex(row => row.id === id);
      if (index < 0) return undefined;
      state[name][index] = { ...state[name][index], ...values, id, updatedAt: new Date().toISOString() };
      await persist(); return structuredClone(state[name][index]);
    }); },
    remove(name, id) { return serialize(async () => {
      if (!collections.includes(name)) return null;
      const index = state[name].findIndex(row => row.id === id);
      if (index < 0) return false;
      state[name].splice(index, 1); await persist(); return true;
    }); }
  };
}

