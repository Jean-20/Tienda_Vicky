"""Python API for Tienda Vicky. Run: python -m uvicorn app.main:app --port 3001."""
import certifi
import logging
import os
import secrets
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from decimal import Decimal
from pathlib import Path
from threading import Lock
from typing import Annotated
from uuid import UUID

from dotenv import load_dotenv
from fastapi import FastAPI, Request, Response, HTTPException, Depends, Body
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from psycopg import errors, OperationalError
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool, PoolTimeout

from .models import Register, Login, Preferences, CartItem, OrderInput, FavoriteInput, PaymentInput, ChatInput
from .security import hash_password, verify_password, token_hash
from .catalog import catalog
from .cards import DemoCard, card_view
from .chat import respond

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / '.env')


def canonical_items(items):
    result = sorted([i.model_dump() for i in items], key=lambda i: (i['id'], i['size'], i['color']))
    if len({(i['id'], i['size'], i['color']) for i in result}) != len(result):
        raise HTTPException(400, 'No repitas una variante en el pedido.')
    return result


def resolve_variant(db, item):
    v = db.execute('''SELECT v.id,v.stock,p.precio,p.nombre,t.nombre talla,c.nombre color
        FROM variante_producto v JOIN producto p ON p.id=v.id_producto
        JOIN talla t ON t.id=v.id_talla JOIN color c ON c.id=v.id_color
        WHERE p.activo AND p.id=%s AND t.nombre=%s AND c.nombre=%s FOR UPDATE OF v''',
        (item['id'], item['size'], item['color'])).fetchone()
    if not v:
        raise HTTPException(400, 'La variante seleccionada no está disponible.')
    if v['stock'] < item['quantity']:
        raise HTTPException(409, f"Stock insuficiente para {v['nombre']}.")
    return v


def create_app(database_url=None, supplied_pool=None):
    @asynccontextmanager
    async def lifespan(app):
        url = database_url or os.getenv('DATABASE_URL')
        if supplied_pool is None:
            if not url:
                raise RuntimeError('Configura DATABASE_URL en Server/.env.')
            app.state.pool = ConnectionPool(url, min_size=0, max_size=8, timeout=15,
                kwargs={'row_factory': dict_row, 'connect_timeout': 10, 'prepare_threshold': None, 'sslrootcert': certifi.where()}, open=True)
        else:
            app.state.pool = supplied_pool
        yield
        if supplied_pool is None:
            app.state.pool.close()

    app = FastAPI(title='Tienda Vicky API', version='2.0.0', lifespan=lifespan)
    origin = os.getenv('APP_ORIGIN', 'http://localhost:5173').rstrip('/')
    secure = os.getenv('NODE_ENV') == 'production'
    attempts = defaultdict(deque)
    rate_lock = Lock()

    @app.middleware('http')
    async def guards(request, call_next):
        if request.url.path.startswith('/api'):
            if request.method not in ('GET', 'HEAD', 'OPTIONS'):
                if request.headers.get('origin') != origin:
                    return JSONResponse({'error': 'Origen de solicitud no permitido.'}, status_code=403)
                if len(await request.body()) > 32768:
                    return JSONResponse({'error': 'Solicitud demasiado grande.'}, status_code=413)
            path = request.url.path
            group = 'auth' if path in ('/api/auth/register', '/api/auth/login') else 'chat' if path in ('/api/chat', '/api/recommendations') else 'api'
            limit, window = {'auth': (25, 900), 'chat': (20, 60), 'api': (180, 60)}[group]
            now = time.monotonic()
            key = (request.client.host if request.client else 'unknown', group)
            with rate_lock:
                # Expire inactive keys too, bounding long-lived process memory.
                for old in list(attempts):
                    if not attempts[old] or attempts[old][-1] < now - 900:
                        del attempts[old]
                queue = attempts[key]
                while queue and queue[0] <= now - window:
                    queue.popleft()
                if len(queue) >= limit:
                    return JSONResponse({'error': 'Demasiados intentos. Intenta nuevamente más tarde.'}, status_code=429, headers={'Retry-After': str(window)})
                queue.append(now)
        response = await call_next(request)
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['X-Frame-Options'] = 'DENY'
        response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        if request.url.path.startswith('/api'):
            response.headers['Cache-Control'] = 'no-store'
        return response

    @app.exception_handler(HTTPException)
    async def http_error(request, error):
        return JSONResponse({'error': error.detail}, status_code=error.status_code)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, error):
        return JSONResponse({'error': 'Revisa los datos del formulario.', 'details': [
            {'field': '.'.join(str(x) for x in e['loc']), 'message': e['msg']} for e in error.errors()]}, status_code=400)

    @app.exception_handler(errors.UniqueViolation)
    async def duplicate(request, error):
        return JSONResponse({'error': 'Ya existe un registro con esos datos.'}, status_code=409)

    @app.exception_handler(errors.ForeignKeyViolation)
    async def foreign_key(request, error):
        return JSONResponse({'error': 'El registro relacionado no existe.'}, status_code=400)

    @app.exception_handler(PoolTimeout)
    @app.exception_handler(OperationalError)
    async def unavailable(request, error):
        logging.warning('Database unavailable: %s', type(error).__name__)
        return JSONResponse({'error': 'No se pudo conectar con la tienda. Intenta nuevamente.'}, status_code=503)

    @app.exception_handler(Exception)
    async def internal(request, error):
        logging.error('API failure: %s', type(error).__name__)
        return JSONResponse({'error': 'No se pudo completar la operación.'}, status_code=500)

    def connection():
        return app.state.pool.connection()

    def optional_user(request: Request):
        token = request.cookies.get('vicky_session', '')
        if not token:
            return None
        with connection() as db:
            return db.execute('''SELECT u.id,u.nombre AS name,u.correo AS email,r.nombre AS role
                FROM sesion s JOIN usuario u ON u.id=s.id_usuario JOIN rol r ON r.id=u.id_rol
                WHERE s.token_hash=%s AND s.expira_en>now() AND u.activo''', (token_hash(token),)).fetchone()

    def require_user(user=Depends(optional_user)):
        if not user:
            raise HTTPException(401, 'Inicia sesión para continuar.')
        return user

    def set_session(response, token):
        response.set_cookie('vicky_session', token, max_age=7*86400, httponly=True, secure=secure, samesite='lax', path='/api')

    def new_session(db, user_id):
        token = secrets.token_hex(32)
        db.execute("INSERT INTO sesion VALUES (%s,%s,now()+interval '7 days')", (token_hash(token), user_id))
        db.execute('DELETE FROM sesion WHERE expira_en < now()')
        return token

    @app.get('/api/health')
    def health():
        with connection() as db:
            db.execute('SELECT 1')
        return {'ok': True, 'backend': 'python'}

    @app.post('/api/auth/register', status_code=201)
    def register(data: Register, response: Response):
        hashed = hash_password(data.password)
        with connection() as db:
            user = db.execute("""INSERT INTO usuario(nombre,correo,contrasena_hash,id_rol)
                SELECT %s,%s,%s,id FROM rol WHERE nombre='cliente'
                RETURNING id,nombre AS name,correo AS email""", (data.name, str(data.email), hashed)).fetchone()
            token = new_session(db, user['id'])
        set_session(response, token)
        return {'user': user}

    @app.post('/api/auth/login')
    def login(data: Login, response: Response):
        with connection() as db:
            user = db.execute('SELECT * FROM usuario WHERE correo=%s AND activo', (str(data.email),)).fetchone()
            stored = user['contrasena_hash'] if user else f"{'0'*32}:{'0'*128}"
            if not verify_password(data.password, stored) or not user:
                raise HTTPException(401, 'Correo o contraseña incorrectos.')
            token = new_session(db, user['id'])
        set_session(response, token)
        return {'user': {'id': user['id'], 'name': user['nombre'], 'email': user['correo']}}

    @app.post('/api/auth/logout')
    def logout(request: Request, response: Response):
        with connection() as db:
            db.execute('DELETE FROM sesion WHERE token_hash=%s', (token_hash(request.cookies.get('vicky_session', '')),))
        response.delete_cookie('vicky_session', path='/api', secure=secure, httponly=True, samesite='lax')
        response.delete_cookie('vicky_guest', path='/api', secure=secure, httponly=True, samesite='lax')
        return {'ok': True}

    @app.get('/api/auth/me')
    def me(user=Depends(require_user)):
        return {'user': user}

    @app.get('/api/products')
    def products():
        with connection() as db:
            return {'products': catalog(db)}

    @app.get('/api/cards')
    def saved_cards(user=Depends(require_user)):
        with connection() as db:
            rows = db.execute('SELECT * FROM tarjeta_prueba WHERE id_usuario=%s ORDER BY creado_en DESC', (user['id'],)).fetchall()
        return {'cards': [card_view(row) for row in rows], 'mode': 'demo'}

    @app.post('/api/cards', status_code=201)
    def save_card(data: DemoCard, user=Depends(require_user)):
        with connection() as db:
            db.execute('SELECT id FROM usuario WHERE id=%s FOR UPDATE', (user['id'],))
            count = db.execute('SELECT count(*) n FROM tarjeta_prueba WHERE id_usuario=%s', (user['id'],)).fetchone()['n']
            if count >= 5:
                raise HTTPException(400, 'Puedes guardar hasta cinco tarjetas de prueba.')
            row = db.execute('''INSERT INTO tarjeta_prueba(id_usuario,titular,mes,anio,ultimos_cuatro)
                VALUES (%s,%s,%s,%s,%s) RETURNING *''', (user['id'], data.holder, data.month, data.year, data.last4)).fetchone()
        return {'card': card_view(row)}

    @app.delete('/api/cards/{card_id}')
    def delete_card(card_id: UUID, user=Depends(require_user)):
        with connection() as db:
            result = db.execute('DELETE FROM tarjeta_prueba WHERE id=%s AND id_usuario=%s', (card_id, user['id']))
            if not result.rowcount:
                raise HTTPException(404, 'Tarjeta no encontrada.')
        return {'ok': True}

    @app.get('/api/preferences')
    def preferences(user=Depends(require_user)):
        with connection() as db:
            row = db.execute('SELECT datos FROM preferencia_usuario WHERE id_usuario=%s', (user['id'],)).fetchone()
            return {'preferences': row['datos'] if row else {}}

    @app.put('/api/preferences')
    def save_preferences(data: Preferences, user=Depends(require_user)):
        values = data.model_dump()
        with connection() as db:
            db.execute('''INSERT INTO preferencia_usuario(id_usuario,datos) VALUES (%s,%s)
                ON CONFLICT(id_usuario) DO UPDATE SET datos=excluded.datos,actualizado_en=now()''', (user['id'], Jsonb(values)))
        return {'preferences': values}

    @app.get('/api/favorites')
    def favorites(user=Depends(require_user)):
        with connection() as db:
            return {'favorites': [r['id_producto'] for r in db.execute('SELECT id_producto FROM favorito WHERE id_usuario=%s', (user['id'],)).fetchall()]}

    @app.put('/api/favorites/{product_id}')
    def save_favorite(product_id: str, data: FavoriteInput, user=Depends(require_user)):
        with connection() as db:
            if data.active:
                db.execute('INSERT INTO favorito VALUES (%s,%s) ON CONFLICT DO NOTHING', (user['id'], product_id))
            else:
                db.execute('DELETE FROM favorito WHERE id_usuario=%s AND id_producto=%s', (user['id'], product_id))
        return {'ok': True}

    @app.get('/api/cart')
    def cart(user=Depends(require_user)):
        with connection() as db:
            rows = db.execute('''SELECT p.id,t.nombre size,c.nombre color,d.cantidad quantity FROM detalle_carrito d
                JOIN variante_producto v ON v.id=d.id_variante JOIN producto p ON p.id=v.id_producto
                JOIN talla t ON t.id=v.id_talla JOIN color c ON c.id=v.id_color WHERE d.id_usuario=%s''', (user['id'],)).fetchall()
        return {'cart': [{**i, 'key': f"{i['id']}-{i['size']}-{i['color']}"} for i in rows]}

    @app.put('/api/cart')
    def save_cart(items: Annotated[list[CartItem], Body(max_length=50)], user=Depends(require_user)):
        items = canonical_items(items)
        with connection() as db:
            db.execute('SELECT id FROM usuario WHERE id=%s FOR UPDATE', (user['id'],))
            db.execute('INSERT INTO carrito VALUES (%s,now()) ON CONFLICT(id_usuario) DO UPDATE SET actualizado_en=now()', (user['id'],))
            db.execute('DELETE FROM detalle_carrito WHERE id_usuario=%s', (user['id'],))
            for item in items:
                variant = resolve_variant(db, item)
                db.execute('INSERT INTO detalle_carrito VALUES (%s,%s,%s)', (user['id'], variant['id'], item['quantity']))
        return {'ok': True}

    @app.get('/api/orders')
    def orders(user=Depends(require_user)):
        with connection() as db:
            rows = db.execute('''SELECT p.*, (SELECT jsonb_agg(d) FROM detalle_pedido d WHERE d.id_pedido=p.id) detalles
                FROM pedido p WHERE id_usuario=%s ORDER BY creado_en DESC LIMIT 100''', (user['id'],)).fetchall()
        return {'orders': rows}

    @app.post('/api/orders', status_code=201)
    def create_order(data: OrderInput, user=Depends(require_user)):
        items = canonical_items(data.items)
        payload = {'items': items, 'delivery': data.delivery.model_dump(mode='json')}
        if data.paymentMethod == 'tarjeta_prueba':
            if bool(data.demoCard) == bool(data.savedCardId):
                raise HTTPException(400, 'Selecciona una tarjeta guardada o completa la tarjeta de prueba.')
            payload['payment'] = {'method': 'tarjeta_prueba', 'card': data.demoCard.model_dump() if data.demoCard else None,
                                  'savedCardId': str(data.savedCardId) if data.savedCardId else None}
        elif data.demoCard or data.savedCardId:
            raise HTTPException(400, 'El método de pago no coincide con la tarjeta.')
        with connection() as db:
            db.execute('SELECT id FROM usuario WHERE id=%s FOR UPDATE', (user['id'],))
            prior = db.execute('SELECT * FROM pedido WHERE id_usuario=%s AND clave_idempotencia=%s', (user['id'], data.idempotencyKey)).fetchone()
            if prior:
                if prior['solicitud'] != payload:
                    raise HTTPException(409, 'La clave del pedido ya se utilizó con otros datos.')
                return {'order': prior}
            if data.savedCardId:
                saved = db.execute('SELECT * FROM tarjeta_prueba WHERE id=%s AND id_usuario=%s', (data.savedCardId, user['id'])).fetchone()
                if not saved:
                    raise HTTPException(404, 'Tarjeta no encontrada en tu cuenta.')
                try:
                    DemoCard(token='demo_visa_4242', holder=saved['titular'], month=saved['mes'], year=saved['anio'])
                except ValueError:
                    raise HTTPException(400, 'La tarjeta guardada está vencida. Añade una nueva.')
            lines = [{**resolve_variant(db, i), 'quantity': i['quantity']} for i in items]
            subtotal = sum((v['precio'] * v['quantity'] for v in lines), Decimal('0'))
            shipping = Decimal('0') if subtotal >= 199 else Decimal('15')
            order = db.execute('''INSERT INTO pedido(id_usuario,clave_idempotencia,solicitud,entrega,subtotal,envio)
                VALUES (%s,%s,%s,%s,%s,%s) RETURNING *''', (user['id'], data.idempotencyKey, Jsonb(payload), Jsonb(payload['delivery']), subtotal, shipping)).fetchone()
            for line in lines:
                db.execute('UPDATE variante_producto SET stock=stock-%s WHERE id=%s', (line['quantity'], line['id']))
                db.execute('''INSERT INTO detalle_pedido(id_pedido,id_variante,nombre_producto,talla,color,cantidad,precio_unitario)
                    VALUES (%s,%s,%s,%s,%s,%s,%s)''', (order['id'], line['id'], line['nombre'], line['talla'], line['color'], line['quantity'], line['precio']))
                db.execute("INSERT INTO movimiento_inventario(id_variante,id_usuario,id_pedido,cantidad,motivo) VALUES (%s,%s,%s,%s,'Pedido pendiente de pago')", (line['id'], user['id'], order['id'], -line['quantity']))
            simulated = data.paymentMethod == 'tarjeta_prueba'
            db.execute('''INSERT INTO pago(id_pedido,monto,metodo,estado,proveedor,codigo_transaccion)
                VALUES (%s,%s,%s,%s,%s,%s)''', (order['id'], order['total'], data.paymentMethod,
                'confirmado' if simulated else 'pendiente', 'simulador' if simulated else None,
                'SIM-' + str(order['id']) if simulated else None))
            if simulated:
                order = db.execute("UPDATE pedido SET estado='pagado' WHERE id=%s RETURNING *", (order['id'],)).fetchone()
            db.execute('DELETE FROM detalle_carrito WHERE id_usuario=%s', (user['id'],))
        return {'order': order}

    @app.post('/api/orders/{order_id}/cancel')
    def cancel_order(order_id: UUID, user=Depends(require_user)):
        with connection() as db:
            order = db.execute('SELECT * FROM pedido WHERE id=%s AND id_usuario=%s FOR UPDATE', (order_id, user['id'])).fetchone()
            if not order:
                raise HTTPException(404, 'Pedido no encontrado.')
            if order['estado'] == 'cancelado':
                return {'ok': True}
            if order['estado'] != 'pendiente_pago':
                raise HTTPException(409, 'Solo puedes cancelar pedidos pendientes de pago.')
            # Same product/size/color ordering as checkout to avoid lock inversions.
            lines = db.execute('''SELECT d.* FROM detalle_pedido d JOIN variante_producto v ON v.id=d.id_variante
                JOIN talla t ON t.id=v.id_talla JOIN color c ON c.id=v.id_color
                WHERE d.id_pedido=%s ORDER BY v.id_producto,t.nombre,c.nombre''', (order_id,)).fetchall()
            for line in lines:
                db.execute('UPDATE variante_producto SET stock=stock+%s WHERE id=%s', (line['cantidad'], line['id_variante']))
                db.execute("INSERT INTO movimiento_inventario(id_variante,id_usuario,id_pedido,cantidad,motivo) VALUES (%s,%s,%s,%s,'Cancelación')", (line['id_variante'], user['id'], order_id, line['cantidad']))
            db.execute("UPDATE pedido SET estado='cancelado' WHERE id=%s", (order_id,))
            db.execute("UPDATE pago SET estado='fallido' WHERE id_pedido=%s AND estado='pendiente'", (order_id,))
        return {'ok': True}

    @app.post('/api/admin/orders/{order_id}/confirm-payment')
    def confirm_payment(order_id: UUID, data: PaymentInput, user=Depends(require_user)):
        if user['role'] != 'admin':
            raise HTTPException(403, 'Solo administración puede confirmar pagos verificados.')
        with connection() as db:
            order = db.execute('SELECT * FROM pedido WHERE id=%s FOR UPDATE', (order_id,)).fetchone()
            if not order:
                raise HTTPException(404, 'Pedido no encontrado.')
            if order['estado'] != 'pendiente_pago':
                raise HTTPException(409, 'El pedido ya no está pendiente.')
            if db.execute("SELECT 1 FROM pago WHERE id_pedido=%s AND metodo='tarjeta_prueba'", (order_id,)).fetchone():
                raise HTTPException(409, 'Una tarjeta de prueba no confirma un pago real.')
            updated = db.execute("UPDATE pago SET estado='confirmado',codigo_transaccion=%s,proveedor='verificacion_manual' WHERE id_pedido=%s AND estado='pendiente'", (data.reference, order_id))
            if updated.rowcount != 1:
                raise HTTPException(409, 'Revisa los pagos del pedido antes de confirmarlo.')
            db.execute("UPDATE pedido SET estado='pagado' WHERE id=%s", (order_id,))
        return {'ok': True}

    @app.post('/api/recommendations')
    @app.post('/api/chat')
    def chat(data: ChatInput, request: Request, response: Response, user=Depends(optional_user)):
        guest = request.cookies.get('vicky_guest') or secrets.token_hex(32)
        owner = token_hash(request.cookies.get('vicky_session', '') if user else guest)
        with connection() as db:
            if data.conversationId:
                conv = db.execute('SELECT * FROM conversacion_chat WHERE id=%s FOR UPDATE', (data.conversationId,)).fetchone()
                if not conv or (user and conv['id_usuario'] != user['id']) or (not user and (conv['id_usuario'] is not None or conv['propietario_hash'] != owner)):
                    raise HTTPException(404, 'Conversación no encontrada. Inicia un nuevo chat.')
            else:
                conv = db.execute('INSERT INTO conversacion_chat(id_usuario,propietario_hash) VALUES (%s,%s) RETURNING *', (user['id'] if user else None, owner)).fetchone()
            prefs = db.execute('SELECT datos FROM preferencia_usuario WHERE id_usuario=%s', (user['id'],)).fetchone() if user else None
            values = prefs['datos'] if prefs else {}
            result = respond(data.message, catalog(db), values, context=conv['contexto'], occasion=data.occasion, product_id=data.productId)
            if not user and result.get('intent') == 'outfit':
                result.update(text='Para combinar prendas con tus tallas y preferencias, inicia sesión y completa tu perfil. Ya tengo la ocasión; después podremos armar tu look.', products=[], needsLogin=True)
            db.execute('UPDATE conversacion_chat SET contexto=%s,actualizado_en=now() WHERE id=%s', (Jsonb(result.get('context', {})), conv['id']))
            db.execute('INSERT INTO mensaje_chat(id_conversacion,consulta,respuesta,motor) VALUES (%s,%s,%s,%s)', (conv['id'], data.message, result['text'], result.get('engine', 'reglas')))
            if user:
                interaction = db.execute('INSERT INTO interaccion_chatbot(id_usuario,consulta,respuesta,motor) VALUES (%s,%s,%s,%s) RETURNING id', (user['id'], data.message, result['text'], result.get('engine', 'reglas'))).fetchone()
                if result.get('occasion') and result.get('intent') == 'outfit':
                    rec = db.execute('INSERT INTO recomendacion(id_interaccion,id_ocasion,preferencias_aplicadas) SELECT %s,id,%s FROM ocasion WHERE codigo=%s RETURNING id',
                        (interaction['id'], Jsonb({k: values.get(k) for k in ('size', 'bottomSize', 'shoeSize', 'fit', 'tones', 'gender', 'budget')}), result['occasion'])).fetchone()
                    for product in result.get('products', []):
                        db.execute('INSERT INTO recomendacion_producto VALUES (%s,%s,%s,%s)', (rec['id'], product['id'], int(product.get('score', 0)), product.get('reason', 'Selección por ocasión')))
        response.set_cookie('vicky_guest', guest, max_age=86400, httponly=True, secure=secure, samesite='lax', path='/api')
        return {**result, 'conversationId': str(conv['id'])}

    @app.api_route('/api/{path:path}', methods=['GET', 'POST', 'PUT', 'DELETE'])
    def missing(path: str):
        raise HTTPException(404, 'Ruta no encontrada.')

    # A production build can be served by Python itself, under the same origin.
    dist = ROOT.parent / 'Client' / 'dist'
    if dist.is_dir():
        app.mount('/', StaticFiles(directory=dist, html=True), name='frontend')
    return app


app = create_app()
