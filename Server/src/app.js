import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { transaction } from './db.js'
import { hashPassword, verifyPassword, tokenHash, newToken } from './security.js'
import { catalog } from './catalog.js'
import { detectOccasion, rankProducts, explainRecommendations } from './recommend.js'

const fail = (status, message) => Object.assign(new Error(message), { status })
const email = z.string().trim().toLowerCase().email().max(254)
const occasion = z.enum(['fiesta','especial','elegante','casual','playa'])
const preferencesSchema = z.object({
  size:z.enum(['','XS','S','M','L','XL']).default(''),
  height:z.union([z.literal(''),z.coerce.number().positive().max(250)]).default(''),
  weight:z.union([z.literal(''),z.coerce.number().positive().max(300)]).default(''),
  fit:z.enum(['','Ajustada','Relajada','Oversize']).default(''),
  skin:z.string().regex(/^$|^#[a-fA-F0-9]{6}$/).default(''),
  tones:z.array(z.enum(['Arena & lino','Verde pino','Negro noche','Mostaza ocre','Oliva suave','Palo de rosa'])).max(6).default([]),
  occasions:z.array(occasion).max(5).default([]),
  gender:z.enum(['','Mujer','Hombre','Unisex']).default(''),
  budget:z.union([z.literal(''),z.coerce.number().positive().max(100000)]).default(''),
  address:z.string().trim().max(250).default(''),city:z.string().trim().max(100).default(''),phone:z.string().regex(/^$|^[0-9]{9}$/).default(''),
})
const cartSchema = z.array(z.object({ id:z.string().max(100),size:z.string().max(20),color:z.string().max(30),quantity:z.number().int().min(1).max(10) })).max(50)
const deliverySchema = z.object({ name:z.string().trim().min(2).max(150),email,phone:z.string().regex(/^[0-9]{9}$/),address:z.string().trim().min(5).max(250),city:z.string().trim().min(2).max(100),department:z.string().trim().min(2).max(100),reference:z.string().max(250).default('') })
function canonicalItems(items) {
  const result = items.slice().sort((a,b)=>JSON.stringify([a.id,a.size,a.color]).localeCompare(JSON.stringify([b.id,b.size,b.color])))
  if (new Set(result.map(i=>JSON.stringify([i.id,i.size,i.color]))).size !== result.length) throw fail(400,'No repitas una variante en el pedido.')
  return result
}
async function resolveVariant(db, item) {
  const {rows} = await db.query(`SELECT v.id,v.stock,p.precio,p.nombre,t.nombre talla,c.nombre color FROM variante_producto v
    JOIN producto p ON p.id=v.id_producto JOIN talla t ON t.id=v.id_talla JOIN color c ON c.id=v.id_color
    WHERE p.activo AND p.id=$1 AND t.nombre=$2 AND c.nombre=$3 FOR UPDATE OF v`,[item.id,item.size,item.color])
  if (!rows.length) throw fail(400,'La variante seleccionada no está disponible.')
  if (rows[0].stock < item.quantity) throw fail(409,`Stock insuficiente para ${rows[0].nombre}.`)
  return rows[0]
}

export function createApp(pool, { origin=process.env.APP_ORIGIN || 'http://localhost:5173', secure=process.env.NODE_ENV === 'production' } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(express.json({limit:'32kb'}))
  app.use('/api', (req,res,next) => {
    res.set('Cache-Control','no-store')
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('origin') !== origin) return next(fail(403,'Origen de solicitud no permitido.'))
    next()
  })
  app.use('/api',rateLimit({windowMs:60000,limit:180,standardHeaders:'draft-8',legacyHeaders:false}))
  const authLimit = rateLimit({windowMs:15*60000,limit:25,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Demasiados intentos. Intenta nuevamente más tarde.'}})
  const cookieOptions = {httpOnly:true,secure,sameSite:'lax',path:'/api',maxAge:7*86400000}
  const cookieToken = req => req.headers.cookie?.split(';').map(c=>c.trim()).find(c=>c.startsWith('vicky_session='))?.slice(14) || ''
  async function requireUser(req,res,next) {
    const token = cookieToken(req)
    const {rows} = await pool.query(`SELECT u.id,u.nombre AS name,u.correo AS email,r.nombre AS role
      FROM sesion s JOIN usuario u ON u.id=s.id_usuario JOIN rol r ON r.id=u.id_rol
      WHERE s.token_hash=$1 AND s.expira_en>now() AND u.activo`,[tokenHash(token)])
    if (!rows.length) throw fail(401,'Inicia sesión para continuar.')
    req.user=rows[0]
    next()
  }
  async function session(db,userId) {
    const token = newToken()
    await db.query("INSERT INTO sesion(token_hash,id_usuario,expira_en) VALUES ($1,$2,now()+interval '7 days')",[tokenHash(token),userId])
    await db.query('DELETE FROM sesion WHERE expira_en < now()')
    return token
  }
  app.get('/api/health',async(req,res)=>{await pool.query('SELECT 1');res.json({ok:true})})
  app.post('/api/auth/register',authLimit,async(req,res)=>{
    const input = z.object({name:z.string().trim().min(2).max(150),email,password:z.string().min(10).max(128)}).parse(req.body)
    const hash = await hashPassword(input.password)
    const result = await transaction(pool,async db=>{
      const {rows} = await db.query("INSERT INTO usuario(nombre,correo,contrasena_hash,id_rol) SELECT $1,$2,$3,id FROM rol WHERE nombre='cliente' RETURNING id,nombre AS name,correo AS email",[input.name,input.email,hash])
      return {user:rows[0],token:await session(db,rows[0].id)}
    })
    res.cookie('vicky_session',result.token,cookieOptions).status(201).json({user:result.user})
  })
  app.post('/api/auth/login',authLimit,async(req,res)=>{
    const input = z.object({email,password:z.string().min(1).max(128)}).parse(req.body)
    const {rows} = await pool.query('SELECT * FROM usuario WHERE correo=$1 AND activo',[input.email])
    // Same expensive hash path for unknown accounts, without disclosing membership.
    const stored = rows[0]?.contrasena_hash || `${'0'.repeat(32)}:${'0'.repeat(128)}`
    if (!await verifyPassword(input.password,stored) || !rows.length) throw fail(401,'Correo o contraseña incorrectos.')
    const token = await session(pool,rows[0].id)
    res.cookie('vicky_session',token,cookieOptions).json({user:{id:rows[0].id,name:rows[0].nombre,email:rows[0].correo}})
  })
  app.post('/api/auth/logout',async(req,res)=>{
    await pool.query('DELETE FROM sesion WHERE token_hash=$1',[tokenHash(cookieToken(req))])
    res.clearCookie('vicky_session',{...cookieOptions,maxAge:undefined}).json({ok:true})
  })
  app.get('/api/auth/me',requireUser,(req,res)=>res.json({user:req.user}))
  app.get('/api/products',async(req,res)=>res.json({products:await catalog(pool)}))
  app.get('/api/preferences',requireUser,async(req,res)=>{
    const {rows} = await pool.query('SELECT datos FROM preferencia_usuario WHERE id_usuario=$1',[req.user.id])
    res.json({preferences:rows[0]?.datos || {}})
  })
  app.put('/api/preferences',requireUser,async(req,res)=>{
    const data = preferencesSchema.parse(req.body)
    await pool.query(`INSERT INTO preferencia_usuario(id_usuario,datos) VALUES ($1,$2)
      ON CONFLICT(id_usuario) DO UPDATE SET datos=$2,actualizado_en=now()`,[req.user.id,JSON.stringify(data)])
    res.json({preferences:data})
  })
  app.get('/api/favorites',requireUser,async(req,res)=>res.json({favorites:(await pool.query('SELECT id_producto FROM favorito WHERE id_usuario=$1',[req.user.id])).rows.map(r=>r.id_producto)}))
  app.put('/api/favorites/:id',requireUser,async(req,res)=>{
    const {active} = z.object({active:z.boolean()}).parse(req.body)
    if (active) await pool.query('INSERT INTO favorito VALUES ($1,$2) ON CONFLICT DO NOTHING',[req.user.id,req.params.id])
    else await pool.query('DELETE FROM favorito WHERE id_usuario=$1 AND id_producto=$2',[req.user.id,req.params.id])
    res.json({ok:true})
  })
  app.get('/api/cart',requireUser,async(req,res)=>{
    const {rows} = await pool.query(`SELECT p.id,t.nombre size,c.nombre color,d.cantidad quantity
      FROM detalle_carrito d JOIN variante_producto v ON v.id=d.id_variante JOIN producto p ON p.id=v.id_producto
      JOIN talla t ON t.id=v.id_talla JOIN color c ON c.id=v.id_color WHERE d.id_usuario=$1`,[req.user.id])
    res.json({cart:rows.map(i=>({...i,key:`${i.id}-${i.size}-${i.color}`}))})
  })
  app.put('/api/cart',requireUser,async(req,res)=>{
    const items = canonicalItems(cartSchema.parse(req.body))
    await transaction(pool,async db=>{
      await db.query('SELECT id FROM usuario WHERE id=$1 FOR UPDATE',[req.user.id])
      await db.query('INSERT INTO carrito VALUES ($1,now()) ON CONFLICT(id_usuario) DO UPDATE SET actualizado_en=now()',[req.user.id])
      await db.query('DELETE FROM detalle_carrito WHERE id_usuario=$1',[req.user.id])
      for (const item of items) {
        const v = await resolveVariant(db,item)
        await db.query('INSERT INTO detalle_carrito VALUES ($1,$2,$3)',[req.user.id,v.id,item.quantity])
      }
    })
    res.json({ok:true})
  })
  app.get('/api/orders',requireUser,async(req,res)=>{
    const {rows} = await pool.query(`SELECT p.*, (SELECT jsonb_agg(d) FROM detalle_pedido d WHERE d.id_pedido=p.id) detalles
      FROM pedido p WHERE id_usuario=$1 ORDER BY creado_en DESC LIMIT 100`,[req.user.id])
    res.json({orders:rows})
  })
  app.post('/api/orders',requireUser,async(req,res)=>{
    const input = z.object({items:cartSchema.min(1),delivery:deliverySchema,idempotencyKey:z.uuid()}).parse(req.body)
    const items = canonicalItems(input.items)
    const request = {items,delivery:input.delivery}
    const order = await transaction(pool,async db=>{
      // Serializes checkout per user; variant locks protect stock across users.
      await db.query('SELECT id FROM usuario WHERE id=$1 FOR UPDATE',[req.user.id])
      const prior = await db.query('SELECT * FROM pedido WHERE id_usuario=$1 AND clave_idempotencia=$2',[req.user.id,input.idempotencyKey])
      if (prior.rows.length) {
        const old = prior.rows[0].solicitud
        if (JSON.stringify(canonicalItems(old.items)) !== JSON.stringify(items) || Object.keys(input.delivery).some(k=>old.delivery[k]!==input.delivery[k])) throw fail(409,'La clave de este pedido ya se utilizó con otros datos.')
        return prior.rows[0]
      }
      const lines = []
      let cents = 0
      for (const item of items) {
        const v = await resolveVariant(db,item)
        cents += Math.round(Number(v.precio)*100)*item.quantity
        lines.push({...v,quantity:item.quantity})
      }
      const {rows} = await db.query(`INSERT INTO pedido(id_usuario,clave_idempotencia,solicitud,entrega,subtotal,envio)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,[req.user.id,input.idempotencyKey,JSON.stringify(request),JSON.stringify(input.delivery),cents/100,cents>=19900?0:15])
      const order = rows[0]
      for (const line of lines) {
        await db.query('UPDATE variante_producto SET stock=stock-$2 WHERE id=$1',[line.id,line.quantity])
        await db.query(`INSERT INTO detalle_pedido(id_pedido,id_variante,nombre_producto,talla,color,cantidad,precio_unitario)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`,[order.id,line.id,line.nombre,line.talla,line.color,line.quantity,line.precio])
        await db.query("INSERT INTO movimiento_inventario(id_variante,id_usuario,id_pedido,cantidad,motivo) VALUES ($1,$2,$3,$4,'Pedido pendiente de pago')",[line.id,req.user.id,order.id,-line.quantity])
      }
      await db.query("INSERT INTO pago(id_pedido,monto,metodo) VALUES ($1,$2,'transferencia')",[order.id,order.total])
      await db.query('DELETE FROM detalle_carrito WHERE id_usuario=$1',[req.user.id])
      return order
    })
    res.status(201).json({order})
  })
  app.post('/api/orders/:id/cancel',requireUser,async(req,res)=>{
    const id = z.uuid().parse(req.params.id)
    await transaction(pool,async db=>{
      const {rows} = await db.query('SELECT * FROM pedido WHERE id=$1 AND id_usuario=$2 FOR UPDATE',[id,req.user.id])
      if (!rows.length) throw fail(404,'Pedido no encontrado.')
      if (rows[0].estado==='cancelado') return
      if (rows[0].estado!=='pendiente_pago') throw fail(409,'Solo puedes cancelar pedidos pendientes de pago.')
      const details = await db.query('SELECT * FROM detalle_pedido WHERE id_pedido=$1 ORDER BY id_variante',[id])
      for (const d of details.rows) {
        await db.query('UPDATE variante_producto SET stock=stock+$2 WHERE id=$1',[d.id_variante,d.cantidad])
        await db.query("INSERT INTO movimiento_inventario(id_variante,id_usuario,id_pedido,cantidad,motivo) VALUES ($1,$2,$3,$4,'Cancelación')",[d.id_variante,req.user.id,id,d.cantidad])
      }
      await db.query("UPDATE pedido SET estado='cancelado' WHERE id=$1",[id])
      await db.query("UPDATE pago SET estado='fallido' WHERE id_pedido=$1 AND estado='pendiente'",[id])
    })
    res.json({ok:true})
  })
  app.post('/api/admin/orders/:id/confirm-payment',requireUser,async(req,res)=>{
    if (req.user.role!=='admin') throw fail(403,'Solo administración puede confirmar pagos verificados.')
    const id=z.uuid().parse(req.params.id)
    const {reference}=z.object({reference:z.string().trim().min(3).max(150)}).parse(req.body)
    await transaction(pool,async db=>{
      const {rows}=await db.query('SELECT * FROM pedido WHERE id=$1 FOR UPDATE',[id])
      if (!rows.length) throw fail(404,'Pedido no encontrado.')
      if (rows[0].estado!=='pendiente_pago') throw fail(409,'El pedido ya no está pendiente.')
      await db.query("UPDATE pago SET estado='confirmado',codigo_transaccion=$2,proveedor='verificacion_manual' WHERE id_pedido=$1 AND estado='pendiente'",[id,reference])
      await db.query("UPDATE pedido SET estado='pagado' WHERE id=$1",[id])
    })
    res.json({ok:true})
  })
  app.post('/api/recommendations',requireUser,rateLimit({windowMs:60000,limit:10}),async(req,res)=>{
    const input=z.object({message:z.string().trim().min(2).max(1000),occasion:occasion.optional()}).parse(req.body)
    const {rows}=await pool.query('SELECT datos FROM preferencia_usuario WHERE id_usuario=$1',[req.user.id])
    const prefs=rows[0]?.datos || {}
    const code=input.occasion || detectOccasion(input.message) || prefs.occasions?.[0]
    if (!code) return res.json({text:'¿Buscas ropa para fiesta, ocasión especial, elegante, casual o playa?',products:[],engine:'reglas'})
    const items=rankProducts(await catalog(pool),prefs,code)
    const answer=await explainRecommendations(items,code)
    await transaction(pool,async db=>{
      const interaction=await db.query('INSERT INTO interaccion_chatbot(id_usuario,consulta,respuesta,motor) VALUES ($1,$2,$3,$4) RETURNING id',[req.user.id,input.message,answer.text,answer.engine])
      const rec=await db.query('INSERT INTO recomendacion(id_interaccion,id_ocasion,preferencias_aplicadas) SELECT $1,id,$3 FROM ocasion WHERE codigo=$2 RETURNING id',[interaction.rows[0].id,code,JSON.stringify({size:prefs.size,fit:prefs.fit,tones:prefs.tones,gender:prefs.gender,budget:prefs.budget})])
      for (const p of items) await db.query('INSERT INTO recomendacion_producto VALUES ($1,$2,$3,$4)',[rec.rows[0].id,p.id,p.score,p.reason])
    })
    res.json({...answer,products:items,occasion:code})
  })
  app.use('/api',(req,res)=>res.status(404).json({error:'Ruta no encontrada.'}))
  app.use((error,req,res,next)=>{ // eslint-disable-line no-unused-vars
    if (error instanceof z.ZodError) return res.status(400).json({error:'Revisa los datos del formulario.',details:error.issues.map(i=>({field:i.path.join('.'),message:i.message}))})
    if (error.code==='23505') return res.status(409).json({error:'Ya existe un registro con esos datos.'})
    if (error.code==='23503') return res.status(400).json({error:'El registro relacionado no existe.'})
    if (error.type==='entity.parse.failed') return res.status(400).json({error:'JSON inválido.'})
    if (!error.status) console.error('API error:',error.code || error.name)
    res.status(error.status || 500).json({error:error.status ? error.message : 'No se pudo completar la operación. Intenta nuevamente.'})
  })
  return app
}
