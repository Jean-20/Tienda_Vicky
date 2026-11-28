export async function catalog(db) {
  const { rows } = await db.query(`SELECT p.*, c.nombre categoria,
    (SELECT jsonb_agg(jsonb_build_object('id',v.id,'size',t.nombre,'color',co.nombre,'stock',v.stock) ORDER BY t.nombre,co.nombre)
      FROM variante_producto v JOIN talla t ON t.id=v.id_talla JOIN color co ON co.id=v.id_color WHERE v.id_producto=p.id) variantes,
    (SELECT jsonb_object_agg(o.codigo,po.afinidad) FROM producto_ocasion po JOIN ocasion o ON o.id=po.id_ocasion WHERE po.id_producto=p.id) ocasiones
    FROM producto p JOIN categoria c ON c.id=p.id_categoria WHERE p.activo ORDER BY p.id`)
  return rows.map(p => ({ id:p.id,name:p.nombre,description:p.descripcion,price:Number(p.precio),oldPrice:p.precio_anterior ? Number(p.precio_anterior) : undefined,
    image:p.imagen_url,material:p.material,gender:p.genero,fit:p.ajuste,tag:p.etiqueta,category:p.categoria,variants:p.variantes || [],
    sizes:[...new Set((p.variantes || []).map(v=>v.size))],colors:[...new Set((p.variantes || []).map(v=>v.color))],occasions:p.ocasiones || {} }))
}
