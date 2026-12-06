# Estudio · Ingeniería

Plataforma privada de aprendizaje de Ingeniería en Software y Sistemas Computacionales. Es un proyecto independiente, sin asociación con marcas o aplicaciones personales.

## Alcance inicial

- Node.js 20+, Express y API CRUD para currículo, clases, ejercicios, evaluaciones, proyectos, competencias, progreso y conversaciones.
- Currículo semilla con fundamentos de programación, sistemas, matemáticas discretas, bases de datos e ingeniería de software.
- Interfaz adaptable para escritorio y móvil, con manifiesto PWA, caché del shell y sugerencia de instalación.
- Nora incluye tutoría local guiada: adapta ritmo, estilo de explicación y dificultad con retroalimentación que se guarda en el servidor; no requiere API ni cobra por respuesta.
- Puede conectarse a Ollama en una computadora propia mediante Tailscale Serve privado. Si esa computadora se duerme o se desconecta, la plataforma cambia al tutor de currículo integrado y conserva el acceso al estudio.
- Su método combina corrección respetuosa, motivos comprobables, ejemplos visuales y práctica. Nora no le da la razón al estudiante por convivir; explica errores y recomienda un siguiente paso. El modelo generativo local no se entrena con conversaciones privadas: usa instrucciones y currículo de la materia.
- Nora conserva preferencias de aprendizaje y ofrece lectura en voz alta: prioriza voces mexicanas, incluidas las regionales si el dispositivo ofrece alguna, y nunca cae en una voz de España. Si el dispositivo no tiene Español (México), lo indica para que se instale una; el audio no se envía a servicios externos.
- Persistencia JSON atómica en volumen de datos local.
- Acceso privado con `APP_ACCESS_TOKEN`; la API no queda abierta cuando falta configuración.

La disponibilidad 24/7 es un objetivo del despliegue y depende de energía, conectividad, salud del servidor y mantenimiento. La ejecución en segundo plano y las notificaciones dependen de los permisos y capacidades del navegador y sistema operativo; esta primera versión instala como PWA y permite caché de la interfaz, pero no implementa notificaciones push.

## Desarrollo local

Requiere Node.js 20 o posterior.

```powershell
npm install
Copy-Item .env.example .env
```

Edita `.env` y define una clave larga y aleatoria para `APP_ACCESS_TOKEN`. Nunca subas `.env` ni claves de proveedores. Luego ejecuta `npm start` y abre `http://localhost:3000`.

## Variables de entorno

| Variable | Uso |
|---|---|
| `PORT` | Puerto interno del servidor (3000 por omisión). |
| `DATA_DIR` | Directorio privado de persistencia. |
| `APP_ACCESS_TOKEN` | Clave de acceso para toda la API. Obligatoria. |
| `AI_PROVIDER` | `ollama` para la API nativa de Ollama; `openai-compatible` para `/chat/completions`. |
| `AI_BASE_URL` | URL base del endpoint privado o proveedor (opcional; con Ollama, se agrega `/chat`). |
| `AI_API_KEY` | Clave privada del proveedor compatible; no se usa para Ollama local. |
| `AI_MODEL` | Identificador del modelo instalado en Ollama (por ejemplo, `qwen3:1.7b`). |
| `HOST_PORT` | Puerto loopback expuesto por Compose (3080 por omisión). |

## Despliegue

Usa una VM o un host Docker aislado. Compose limita memoria, CPU y procesos, quita capacidades Linux, monta el sistema de archivos raíz como solo lectura y enlaza el puerto de publicación a `127.0.0.1`. Para acceso remoto, coloca HTTPS y autenticación delante del servicio con un proxy privado o una VPN.

1. Clona el repositorio en un directorio propio del proyecto.
2. Crea `.env` a partir de `.env.example` y define un `APP_ACCESS_TOKEN` largo y aleatorio. Si conectas Ollama desde otra computadora, limita su acceso a la red privada y configura la URL en `AI_BASE_URL` junto con el nombre exacto del modelo en `AI_MODEL`. No publiques el puerto de Ollama en Internet.
3. Ejecuta `docker compose up -d --build` y comprueba `docker compose ps` y `curl http://127.0.0.1:3080/api/health`.
4. Configura HTTPS y restringe el acceso a dispositivos autorizados. La PWA requiere un origen HTTPS para instalarse y usar las funciones compatibles del navegador.
5. Introduce el `APP_ACCESS_TOKEN` en la app cuando lo pida. Guárdalo en un gestor de contraseñas; no lo publiques ni lo agregues a Git.

No ejecutar el despliegue hasta revisar el sistema, recursos, Docker, puertos y proxy del servidor destino.

## Persistencia y backups

Los datos se guardan en el volumen Docker `estudio_data` dentro de `/app/data/learning-data.json`. Haz una copia con el servicio detenido o crea un snapshot consistente del volumen. Ejemplo:

```sh
docker compose stop estudio
docker run --rm -v estudio_data:/data -v "$PWD/backups:/backup" alpine tar czf /backup/estudio-$(date +%F).tgz -C /data .
docker compose start estudio
```

Guarda las copias cifradas en un destino separado y prueba periódicamente la restauración. Conserva `.env` aparte en un gestor de secretos o copia cifrada, nunca en Git. Define una política de rotación y verifica el espacio disponible antes de conservar copias nuevas.

## Validación

```sh
npm test
```

## Límites actuales

La cuenta es de usuario único compartida mediante una clave de acceso; no hay gestión de múltiples perfiles. El modelo IA es opcional y, si vive en una laptop, solo responderá mientras esté encendida y conectada; el tutor de currículo queda disponible cuando no lo esté. La PWA no promete ejecución permanente ni notificaciones push en sistemas que suspenden procesos en segundo plano. El archivo JSON es apropiado para un piloto de un solo servicio; migrar a PostgreSQL cuando haya concurrencia o crecimiento de datos.
