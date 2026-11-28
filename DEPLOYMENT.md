# Render + Vercel

El backend es Python/FastAPI en Render, el frontend React/Vite en Vercel y PostgreSQL permanece en Neon.

## Render

Importar `https://github.com/Jean-20/Tienda_Vicky` usando `render.yaml` o un servicio Python con:

- Root directory: `Server`
- Build: `pip install -r requirements.txt`
- Start: `python manage.py migrate && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health: `/api/health`
- Python: `3.13.5`
- `DATABASE_URL`: conexión Neon actual, como secreto.
- `NODE_ENV`: `production` (cookies Secure).
- `APP_ORIGIN`: URL de producción exacta de Vercel, sin barra final.

El arranque aplica solo migraciones pendientes y no ejecuta la semilla ni repone stock. Nunca subir `.env` ni `.env.test` a Git.

## Vercel

Usar el mismo repositorio con Root Directory `Client`, framework Vite, build `npm run build` y output `dist`.

Una vez conocida la URL real de Render, desde `Client`:

```powershell
node scripts/configure-vercel.mjs https://TU-SERVICIO.onrender.com
```

Esto genera `Client/vercel.json` con un proxy `/api` al servicio. Publicar ese archivo junto al código. El navegador usa `/api` bajo el dominio Vercel y conserva las cookies HttpOnly sin depender de cookies de terceros. No colocar la conexión Neon en variables `VITE_*`.

Finalmente actualizar `APP_ORIGIN` en Render con el dominio de producción real de Vercel. Las vistas previas de otros dominios no quedan autorizadas para mutaciones automáticamente.

## Verificar publicación

1. `/api/health` devuelve `ok: true` desde Render y desde Vercel.
2. El catálogo carga en el frontend publicado.
3. Registro/login, recarga de sesión, preferencias y cierre de sesión funcionan.
4. Chat y pedidos consultan el backend publicado.

Las tarjetas continúan en modo de prueba, sin cobros. Publicar no habilita una pasarela de pagos.
