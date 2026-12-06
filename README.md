# Estudio · Ingeniería

Plataforma privada de aprendizaje de Ingeniería en Software y Sistemas Computacionales. Es un proyecto independiente, sin asociación con marcas o aplicaciones personales.

## Alcance inicial

- Node.js 20+, Express y API CRUD para currículo, clases, ejercicios, evaluaciones, proyectos, competencias, progreso y conversaciones.
- Currículo semilla con fundamentos de programación, sistemas, matemáticas discretas, bases de datos e ingeniería de software.
- Interfaz adaptable para escritorio y móvil, con manifiesto PWA, caché del shell y sugerencia de instalación.
- Nora es un tutor local guiado: adapta el ritmo, los ejemplos y la dificultad con feedback guardado en el servidor, sin proveedor externo ni cobro por respuesta. No es un modelo generativo entrenado; se basa en material curricular y reglas pedagógicas locales.
- La lectura en voz alta prioriza español de México y voces regionales si el dispositivo ofrece alguna; nunca elige español de España. Si falta esa voz, Nora lo avisa para que instales Español (México). El audio no sale del navegador.
- El proveedor generativo sigue opcional; al configurarlo, mensajes y contexto se envían a ese servicio y pueden tener un costo.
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
| `AI_BASE_URL` | URL base de un proveedor compatible con `/chat/completions` (opcional; los mensajes salen del servidor al proveedor). |
| `AI_API_KEY` | Clave privada del proveedor de IA (opcional). |
| `AI_MODEL` | Identificador del modelo (opcional). |
| `HOST_PORT` | Puerto loopback expuesto por Compose (3080 por omisión). |

## Despliegue privado en Proxmox

Despliega en la VM Docker dedicada, no en el nodo Proxmox. El Compose limita memoria, CPU y procesos, quita capacidades Linux, monta el sistema de archivos raíz como solo lectura y enlaza el puerto de publicación a `127.0.0.1`.

1. Clona el repositorio en un directorio propio del proyecto.
2. Crea `.env` a partir de `.env.example` y define un `APP_ACCESS_TOKEN` largo y aleatorio. Añade las variables del proveedor IA solo si ya tienes una clave guardada de forma segura.
3. Ejecuta `docker compose up -d --build` y comprueba `docker compose ps` y `curl http://127.0.0.1:3080/api/health`.
4. Para HTTPS y la instalación PWA en los dispositivos de tu tailnet, habilita HTTPS en Tailscale y ejecuta en la VM Docker `sudo tailscale serve --bg 3080`. Abre la URL MagicDNS `https://<dispositivo>.<tailnet>.ts.net`. Tailscale Serve restringe el servicio al tailnet y aplica sus reglas de acceso. No actives Funnel ni publiques el puerto Docker.
5. Introduce el `APP_ACCESS_TOKEN` en la app cuando lo pida. Guárdalo en un gestor de contraseñas; no lo publiques ni lo agregues a Git.

No ejecutar el despliegue hasta revisar el sistema, recursos, Docker, puertos y proxy del servidor destino.

## Persistencia y backups

Los datos se guardan en el volumen Docker `estudio_data` dentro de `/app/data/learning-data.json`. Haz una copia con el servicio detenido o crea un snapshot consistente del volumen. Ejemplo:

```sh
docker compose stop estudio
docker run --rm -v estudio_data:/data -v "$PWD/backups:/backup" alpine tar czf /backup/estudio-$(date +%F).tgz -C /data .
docker compose start estudio
```

Guarda las copias cifradas fuera del servidor y prueba periódicamente la restauración. Conserva `.env` aparte en un gestor de secretos o copia cifrada, nunca en Git. El almacenamiento de backup compartido del servidor ya supera el 80% de uso; vigila su espacio antes de aumentar retención.

## Validación

```sh
npm test
```

## Límites actuales

La cuenta es de usuario único compartida mediante una clave de acceso; no hay gestión de múltiples perfiles. El proveedor IA es opcional. La PWA no promete ejecución permanente ni notificaciones push en sistemas que suspenden procesos en segundo plano. El archivo JSON es apropiado para un piloto de un solo servicio; migrar a PostgreSQL cuando haya concurrencia o crecimiento de datos.

