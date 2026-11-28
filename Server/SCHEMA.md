# Modelo de datos

El diagrama original se conserva como punto de partida, con estas mejoras:

| Área | Tablas | Decisión |
| --- | --- | --- |
| Identidad | rol, usuario, sesion | Contraseñas con hash; tokens almacenados como hash, con expiración. |
| Preferencias | preferencia_usuario | Una fila por usuario; JSONB validado por el servidor permite extender medidas y gustos. |
| Catálogo | categoria, producto, ocasion, producto_ocasion | Relación muchos a muchos, con afinidad de 1 a 100 por ocasión. |
| Variantes | talla, color, variante_producto | Stock por combinación, SKU único y stock nunca negativo. |
| Compra | favorito, carrito, detalle_carrito | Datos aislados por propietario. El carrito no reserva stock. |
| Pedidos | pedido, detalle_pedido, pago | Precio histórico, PEN, entrega congelada, clave para evitar duplicados. |
| Inventario | movimiento_inventario | Cantidad con signo; entrada inicial, salida por pedido y devolución por cancelación. |
| Asistente | interaccion_chatbot, recomendacion, recomendacion_producto | Historial del motor, ocasión y selección explicable. |

```mermaid
erDiagram
  rol ||--o{ usuario : asigna
  usuario ||--o{ sesion : inicia
  usuario ||--o| preferencia_usuario : guarda
  categoria ||--o{ producto : agrupa
  producto ||--o{ producto_ocasion : admite
  ocasion ||--o{ producto_ocasion : clasifica
  producto ||--o{ variante_producto : tiene
  talla ||--o{ variante_producto : define
  color ||--o{ variante_producto : define
  usuario ||--o{ favorito : guarda
  producto ||--o{ favorito : recibe
  usuario ||--o| carrito : posee
  carrito ||--o{ detalle_carrito : contiene
  variante_producto ||--o{ detalle_carrito : seleccionada
  usuario ||--o{ pedido : realiza
  pedido ||--|{ detalle_pedido : incluye
  variante_producto ||--o{ detalle_pedido : vendida
  pedido ||--o{ pago : registra
  variante_producto ||--o{ movimiento_inventario : audita
  pedido |o--o{ movimiento_inventario : origina
  usuario ||--o{ interaccion_chatbot : consulta
  interaccion_chatbot ||--o{ recomendacion : genera
  ocasion ||--o{ recomendacion : orienta
  recomendacion ||--o{ recomendacion_producto : selecciona
  producto ||--o{ recomendacion_producto : sugerido
```

## Por qué no hay una sola columna de ocasión en producto

Una camisa de lino puede tener afinidad 95 para playa, 90 para casual y 65 para elegante. Guardar solo una ocasión perdería esa flexibilidad; guardar texto separado por comas dificultaría validarlo y consultarlo. `producto_ocasion` mantiene las etiquetas normalizadas. La API expone el apartado `occasions` de cada producto para mostrarlo en la tienda.

Ejemplo para consultar prendas adecuadas para un evento:

```sql
SELECT p.nombre, p.precio, o.nombre AS ocasion, po.afinidad
FROM producto p
JOIN producto_ocasion po ON po.id_producto=p.id
JOIN ocasion o ON o.id=po.id_ocasion
WHERE p.activo AND o.codigo='elegante'
AND EXISTS (SELECT 1 FROM variante_producto v WHERE v.id_producto=p.id AND v.stock>0)
ORDER BY po.afinidad DESC;
```

Un zapato o taco se clasifica por el diseño concreto de la prenda, no exclusivamente por su categoría. El esquema permite agregar esas categorías; la semilla mantiene las 16 prendas existentes, sin inventar modelos que la tienda todavía no tiene.

## Integridad de ventas

El backend bloquea variantes antes de descontar existencias. Pedido, detalles, pago pendiente, movimientos y vaciado del carrito se confirman juntos o se revierten juntos. El precio no se toma del navegador. La cancelación repone stock únicamente si el pedido seguía pendiente. La vista `venta` requiere pago confirmado y estado válido; no confunde la intención de compra con ingreso recibido.

La cuenta de la aplicación es la frontera de autorización: todas las rutas privadas derivan el usuario de la sesión, nunca de un identificador enviado por el cliente. PostgreSQL no se expone directamente al navegador. Los índices cubren usuarios, consultas por ocasión, pedidos e historial; las claves únicas evitan duplicados.
