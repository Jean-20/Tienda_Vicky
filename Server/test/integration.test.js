import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import request from 'supertest'
import { migrate } from '../scripts/migrate.js'
import { seed } from '../scripts/seed.js'
import { createApp } from '../src/app.js'
import { detectOccasion, rankProducts } from '../src/recommend.js'

let engine, pool, app, alice, bob, aliceId
const origin='http://localhost:5173'
const credentials={name:'Alice Test',email:'alice@example.test',password:'UnaClaveSegura123!'}
const item={id:'camisa-lino',size:'S',color:'Blanco',quantity:1}
const delivery={name:'Alice Test',email:'alice@example.test',phone:'999999999',address:'Calle Prueba 123',city:'Lima',department:'Lima',reference:''}
function post(agent,path,body){return agent.post(path).set('Origin',origin).send(body)}

before(async()=>{
  engine=new PGlite()
  async function query(sql,args){
    if(!args && sql.includes('CREATE TABLE rol')){await engine.exec(sql);return {rows:[],rowCount:0}}
    const r=await engine.query(sql,args)
    return {...r,rowCount:r.rows.length || r.affectedRows || 0}
  }
  pool={query,connect:async()=>({query,release(){}})}
  await migrate(pool);await migrate(pool);await seed(pool);await seed(pool)
  app=createApp(pool)
  alice=request.agent(app);bob=request.agent(app)
})
after(async()=>{await engine.close()})

test('registro, contraseña protegida, sesión, duplicados y aislamiento',async()=>{
  const registered=await post(alice,'/api/auth/register',credentials).expect(201)
  aliceId=registered.body.user.id
  assert.match(registered.headers['set-cookie'][0],/HttpOnly/)
  const stored=(await pool.query('SELECT contrasena_hash FROM usuario WHERE id=$1',[aliceId])).rows[0].contrasena_hash
  assert.notEqual(stored,credentials.password)
  await post(bob,'/api/auth/login',{...credentials,password:'incorrecta'}).expect(401)
  await post(bob,'/api/auth/register',{...credentials,email:'ALICE@EXAMPLE.TEST'}).expect(409)
  await post(bob,'/api/auth/register',{...credentials,email:'bob@example.test'}).expect(201)
  await alice.put('/api/preferences').set('Origin',origin).send({size:'S',occasions:['playa'],gender:'Mujer',budget:120}).expect(200)
  assert.equal((await bob.get('/api/preferences')).body.preferences.size,undefined)
  assert.equal((await alice.get('/api/preferences')).body.preferences.size,'S')
  await request(app).get('/api/orders').expect(401)
  await alice.put('/api/preferences').set('Origin','https://evil.example').send({}).expect(403)
})

test('catálogo, carrito y favoritos persistentes',async()=>{
  const products=(await alice.get('/api/products').expect(200)).body.products
  assert.equal(products.length,16)
  assert.ok(products.find(p=>p.id==='camisa-lino').occasions.playa)
  await alice.put('/api/cart').set('Origin',origin).send([item]).expect(200)
  assert.equal((await alice.get('/api/cart')).body.cart[0].quantity,1)
  assert.equal((await bob.get('/api/cart')).body.cart.length,0)
  await alice.put('/api/favorites/camisa-lino').set('Origin',origin).send({active:true}).expect(200)
  assert.deepEqual((await alice.get('/api/favorites')).body.favorites,['camisa-lino'])
  assert.deepEqual((await bob.get('/api/favorites')).body.favorites,[])
})

test('checkout usa precios del servidor, idempotencia, stock y cancelación',async()=>{
  const payload={items:[{...item,price:0.01}],delivery,idempotencyKey:randomUUID(),total:0.01}
  const first=await post(alice,'/api/orders',payload).expect(201)
  assert.equal(Number(first.body.order.total),104.9)
  const second=await post(alice,'/api/orders',payload).expect(201)
  assert.equal(first.body.order.id,second.body.order.id)
  assert.equal((await pool.query('SELECT count(*)::int n FROM pedido')).rows[0].n,1)
  assert.equal((await pool.query("SELECT stock FROM variante_producto WHERE sku='camisa-lino-S-Blanco'")).rows[0].stock,9)
  await post(alice,'/api/orders',{...payload,items:[{...item,quantity:2}]}).expect(409)
  await post(alice,'/api/orders',{...payload,idempotencyKey:randomUUID(),items:[{...item,quantity:10}]}).expect(409)
  assert.equal((await pool.query('SELECT count(*)::int n FROM pedido')).rows[0].n,1)
  assert.equal((await bob.get('/api/orders')).body.orders.length,0)
  await post(bob,`/api/orders/${first.body.order.id}/cancel`,{}).expect(404)
  await post(alice,`/api/orders/${first.body.order.id}/cancel`,{}).expect(200)
  await post(alice,`/api/orders/${first.body.order.id}/cancel`,{}).expect(200)
  assert.equal((await pool.query("SELECT stock FROM variante_producto WHERE sku='camisa-lino-S-Blanco'")).rows[0].stock,10)
  assert.equal((await pool.query('SELECT count(*)::int n FROM venta')).rows[0].n,0)
})

test('venta solo después de confirmación administrativa del pago',async()=>{
  const {body}=await post(alice,'/api/orders',{items:[item],delivery,idempotencyKey:randomUUID()}).expect(201)
  const path=`/api/admin/orders/${body.order.id}/confirm-payment`
  await post(alice,path,{reference:'transferencia-test'}).expect(403)
  await pool.query("UPDATE usuario SET id_rol=(SELECT id FROM rol WHERE nombre='admin') WHERE id=$1",[aliceId])
  await post(alice,path,{reference:'transferencia-test'}).expect(200)
  assert.equal((await pool.query('SELECT count(*)::int n FROM venta')).rows[0].n,1)
  await post(alice,`/api/orders/${body.order.id}/cancel`,{}).expect(409)
})

test('recomendaciones de playa aplican presupuesto, talla y colección; guardan historial',async()=>{
  const result=await post(alice,'/api/recommendations',{message:'Voy a la playa'}).expect(200)
  assert.equal(result.body.occasion,'playa')
  assert.equal(result.body.engine,'reglas')
  assert.ok(result.body.products.length)
  assert.ok(result.body.products.every(p=>p.price<=120 && p.gender==='Mujer' && p.occasions.playa))
  assert.equal((await pool.query('SELECT count(*)::int n FROM interaccion_chatbot')).rows[0].n,1)
  assert.equal(detectOccasion('Una ocasión especial'),'especial')
  assert.deepEqual(rankProducts([{id:'agotado',occasions:{playa:100},variants:[{stock:0}]}],{},'playa'),[])
})

test('logout revoca sesión y login restaura cuenta',async()=>{
  await post(alice,'/api/auth/logout',{}).expect(200)
  await alice.get('/api/auth/me').expect(401)
  await post(alice,'/api/auth/login',credentials).expect(200)
  assert.equal((await alice.get('/api/auth/me')).body.user.id,aliceId)
})
