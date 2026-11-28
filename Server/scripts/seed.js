import { products, colors } from '../../Client/src/Data/products.js'
import { createPool, transaction } from '../src/db.js'

const occasions = {
  'camisa-lino': { casual: 90, playa: 95, elegante: 65 },
  'pantalon-siena': { elegante: 100, especial: 90, fiesta: 75 },
  'vestido-olivia': { especial: 100, fiesta: 95, elegante: 90 },
  'blazer-emma': { elegante: 100, especial: 85, casual: 60 },
  'top-luna': { casual: 95, playa: 70 },
  'jean-azul': { casual: 100 },
  'vestido-flora': { especial: 85, casual: 80, playa: 75 },
  'bolso-ines': { casual: 85, elegante: 80, fiesta: 75, especial: 80 },
  'saco-vicente': { elegante: 100, especial: 95, fiesta: 85 },
  'casaca-norte': { casual: 95 },
  'camisa-bruno': { elegante: 90, especial: 85, casual: 75 },
  'polo-olmo': { casual: 100, playa: 80 },
  'pantalon-diego': { casual: 95, elegante: 65 },
  'short-rio': { playa: 100, casual: 85 },
  'zapatillas-origen': { casual: 100 },
  'reloj-sierra': { elegante: 90, especial: 85, casual: 80 },
}

export async function seed(pool) {
  await transaction(pool, async db => {
    for (const p of products) {
      await db.query('INSERT INTO categoria(nombre) VALUES ($1) ON CONFLICT DO NOTHING', [p.category])
      await db.query(`INSERT INTO producto(id,id_categoria,nombre,descripcion,precio,precio_anterior,imagen_url,material,genero,etiqueta)
        SELECT $1,id,$3,$4,$5,$6,$7,$8,$9,$10 FROM categoria WHERE nombre=$2 ON CONFLICT DO NOTHING`,
      [p.id,p.category,p.name,p.description,p.price,p.oldPrice || null,p.image,p.material,p.gender,p.tag || null])
      for (const [code, score] of Object.entries(occasions[p.id])) {
        await db.query('INSERT INTO producto_ocasion SELECT $1,id,$3 FROM ocasion WHERE codigo=$2 ON CONFLICT DO NOTHING', [p.id,code,score])
      }
      for (const size of p.sizes) {
        await db.query('INSERT INTO talla(nombre) VALUES ($1) ON CONFLICT DO NOTHING', [size])
        for (const color of p.colors) {
          await db.query('INSERT INTO color(nombre,codigo_hex) VALUES ($1,$2) ON CONFLICT DO NOTHING', [color,colors[color]])
          const { rows } = await db.query(`INSERT INTO variante_producto(id_producto,id_talla,id_color,sku,stock)
            SELECT $1,t.id,c.id,$4,10 FROM talla t CROSS JOIN color c WHERE t.nombre=$2 AND c.nombre=$3
            ON CONFLICT DO NOTHING RETURNING id`, [p.id,size,color,`${p.id}-${size}-${color}`])
          if (rows.length) await db.query("INSERT INTO movimiento_inventario(id_variante,cantidad,motivo) VALUES ($1,10,'Stock inicial de ejemplo')", [rows[0].id])
        }
      }
    }
  })
}
if (process.argv[1]?.endsWith('seed.js')) {
  const pool = createPool()
  try { await seed(pool); console.log('Catálogo de ejemplo cargado; el stock existente se conserva.') } finally { await pool.end() }
}
