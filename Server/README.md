# Backend Python de Tienda Vicky

Desde esta carpeta, con Python 3.11 o posterior:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python manage.py migrate
.\.venv\Scripts\python manage.py check
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 3001
```

Mantén el frontend en otra terminal: desde `Client`, ejecuta `npm run dev` y abre `http://localhost:5173`. Vite envía las solicitudes `/api` al backend Python.

`Server/.env` conserva la conexión existente de Neon. No lo publiques en Git. El comando de migración utiliza `DATABASE_URL_UNPOOLED`, si existe, o deriva la conexión directa de la URL pooled de Neon. Las rutas normales usan la conexión configurada en `DATABASE_URL`.

## Migraciones y catálogo

- `001_initial.sql` es el esquema original de usuarios, sesiones, preferencias, catálogo, compras e inventario. El cambio a Python conserva los datos existentes.
- `002_chat.sql` agrega conversaciones y mensajes, con contexto separado por propietario. No borra ni reemplaza el historial anterior.
- `schema_migration` evita aplicar una versión dos veces. Las migraciones se ejecutan en una transacción.
- `python manage.py seed` carga únicamente el catálogo de ejemplo si falta. No modifica precios existentes ni repone stock. En una base que ya contiene la semilla no es necesario repetirlo.
- `data/catalog.json` contiene las 16 prendas originales. No requiere Node.js para cargar datos en el backend Python.
- `python manage.py check` consulta conteos y no modifica datos.

La semilla usa 10 unidades por variante nueva para desarrollo. No representa el inventario real de la tienda. El asistente puede recomendar solo las partes de un conjunto que existan y tengan talla/stock: no inventa zapatos, accesorios ni otras prendas para aparentar que hay un conjunto completo.

## Datos de atención

Horario: lunes a sábado, de 9 a. m. a 9 p. m. (Perú).

Tienda física: Jr. Amazonas 729, Chachapoyas, Perú.

Única red social: [Instagram @vickychachapoyas](https://www.instagram.com/vickychachapoyas/).
