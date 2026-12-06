# Estudio · Ingeniería

Plataforma privada de aprendizaje de Ingeniería en Software y Sistemas Computacionales. Es un proyecto independiente, sin asociación con marcas o aplicaciones personales.

## Alcance inicial

- Node.js 20+, Express y API CRUD para currículo, clases, ejercicios, evaluaciones, proyectos, competencias, progreso y conversaciones.
- Currículo semilla con fundamentos de programación, sistemas, matemáticas discretas, bases de datos e ingeniería de software.
- Interfaz adaptable para escritorio y móvil, con manifiesto PWA, caché del shell y sugerencia de instalación.
- Tutor de estudio guiado integrado. Puede conectarse a cualquier servicio compatible con la API de chat completions mediante variables de entorno.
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
| `AI_BASE_URL` | URL base de un proveedor compatible con `/chat/completions` (opcional). |
| `AI_API_KEY` | Clave privada del proveedor de IA (opcional). |
| `AI_MODEL` | Identificador del modelo (opcional). |
| `HOST_PORT` | Puerto loopback expuesto por Compose (3080 por omisión). |

## Despliegue con Docker Compose

1. Clona el repositorio en un directorio propio del proyecto.
2. Crea `.env` a partir de `.env.example`, define `APP_ACCESS_TOKEN` y, si corresponde, las variables del proveedor IA.
3. Ejecuta `docker compose up -d --build`.
4. La aplicación escucha por defecto en `127.0.0.1:3080`; configura un proxy inverso existente con HTTPS para permitir instalación PWA y acceso móvil seguro. El puerto no se expone a la red pública directamente.
5. Comprueba `docker compose ps` y `curl http://127.0.0.1:3080/api/health`.

No ejecutar el despliegue hasta revisar el sistema, recursos, Docker, puertos y proxy del servidor destino.

## Persistencia y backups

Los datos se guardan en el volumen Docker `estudio_data` dentro de `/app/data/learning-data.json`. Haz una copia con el servicio detenido o crea un snapshot consistente del volumen. Ejemplo:

```sh
docker compose stop estudio
docker run --rm -v estudio_data:/data -v "$PWD/backups:/backup" alpine tar czf /backup/estudio-$(date +%F).tgz -C /data .
docker compose start estudio
```

Guarda las copias cifradas fuera del servidor y prueba periódicamente la restauración. Conserva `.env` aparte en un gestor de secretos o copia cifrada, nunca en Git.

## Validación

```sh
npm test
```

## Límites actuales

La cuenta es de usuario único compartida mediante una clave de acceso; no hay gestión de múltiples perfiles. El proveedor IA es opcional. La PWA no promete ejecución permanente ni notificaciones push en sistemas que suspenden procesos en segundo plano. El archivo JSON es apropiado para un piloto de un solo servicio; migrar a PostgreSQL cuando haya concurrencia o crecimiento de datos.
