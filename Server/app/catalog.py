def catalog(db):
    rows = db.execute("""SELECT p.*, c.nombre categoria,
        (SELECT jsonb_agg(jsonb_build_object('id',v.id,'size',t.nombre,'color',co.nombre,'stock',v.stock) ORDER BY t.nombre,co.nombre)
         FROM variante_producto v JOIN talla t ON t.id=v.id_talla JOIN color co ON co.id=v.id_color WHERE v.id_producto=p.id) variantes,
        (SELECT jsonb_object_agg(o.codigo,po.afinidad) FROM producto_ocasion po JOIN ocasion o ON o.id=po.id_ocasion WHERE po.id_producto=p.id) ocasiones
        FROM producto p JOIN categoria c ON c.id=p.id_categoria WHERE p.activo ORDER BY p.id""").fetchall()
    return [dict(id=p['id'], name=p['nombre'], description=p['descripcion'], price=float(p['precio']),
                 oldPrice=float(p['precio_anterior']) if p['precio_anterior'] else None,
                 image=p['imagen_url'], material=p['material'], gender=p['genero'], fit=p['ajuste'],
                 tag=p['etiqueta'], category=p['categoria'], variants=p['variantes'] or [],
                 sizes=list(dict.fromkeys(v['size'] for v in p['variantes'] or [])),
                 colors=list(dict.fromkeys(v['color'] for v in p['variantes'] or [])),
                 occasions=p['ocasiones'] or {}) for p in rows]
