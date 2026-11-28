import { createPool } from './db.js'
import { createApp } from './app.js'
const pool=createPool()
const server=createApp(pool).listen(Number(process.env.PORT || 3001),()=>console.log('API Vicky lista en el puerto',process.env.PORT || 3001))
process.on('SIGTERM',()=>server.close(async()=>{await pool.end();process.exit(0)}))
