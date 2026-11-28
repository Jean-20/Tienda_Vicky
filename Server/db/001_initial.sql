CREATE TABLE rol (
  id smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL UNIQUE CHECK (nombre IN ('cliente','admin'))
);
INSERT INTO rol(nombre) VALUES ('cliente'),('admin');
CREATE TABLE usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre varchar(150) NOT NULL,
  correo varchar(254) NOT NULL UNIQUE CHECK (correo = lower(correo)),
  contrasena_hash text NOT NULL,
  id_rol smallint NOT NULL REFERENCES rol(id),
  activo boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sesion (
  token_hash text PRIMARY KEY,
  id_usuario uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  expira_en timestamptz NOT NULL
);
CREATE INDEX ON sesion(id_usuario);
CREATE INDEX ON sesion(expira_en);
CREATE TABLE preferencia_usuario (
  id_usuario uuid PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
  datos jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(datos) = 'object'),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE categoria (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, nombre text NOT NULL UNIQUE);
CREATE TABLE ocasion (
  id smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo text NOT NULL UNIQUE,
  nombre text NOT NULL UNIQUE
);
INSERT INTO ocasion(codigo,nombre) VALUES ('fiesta','Fiesta'),('especial','Ocasión especial'),('elegante','Elegante'),('casual','Casual'),('playa','Playa');
CREATE TABLE producto (
  id text PRIMARY KEY,
  id_categoria integer NOT NULL REFERENCES categoria(id),
  nombre text NOT NULL,
  descripcion text NOT NULL,
  precio numeric(12,2) NOT NULL CHECK (precio > 0),
  precio_anterior numeric(12,2) CHECK (precio_anterior > 0),
  imagen_url text NOT NULL,
  material text NOT NULL DEFAULT '',
  genero text NOT NULL CHECK (genero IN ('Mujer','Hombre','Unisex')),
  ajuste text NOT NULL DEFAULT 'Relajada' CHECK (ajuste IN ('Ajustada','Relajada','Oversize')),
  etiqueta text,
  activo boolean NOT NULL DEFAULT true
);
CREATE INDEX ON producto(id_categoria);
-- Una camisa puede servir para varias ocasiones, con distinta afinidad.
CREATE TABLE producto_ocasion (
  id_producto text NOT NULL REFERENCES producto(id) ON DELETE CASCADE,
  id_ocasion smallint NOT NULL REFERENCES ocasion(id),
  afinidad smallint NOT NULL CHECK (afinidad BETWEEN 1 AND 100),
  PRIMARY KEY(id_producto,id_ocasion)
);
CREATE INDEX ON producto_ocasion(id_ocasion);
CREATE TABLE talla (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, nombre text NOT NULL UNIQUE);
CREATE TABLE color (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, nombre text NOT NULL UNIQUE, codigo_hex text CHECK(codigo_hex ~ '^#[0-9a-fA-F]{6}$'));
CREATE TABLE variante_producto (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_producto text NOT NULL REFERENCES producto(id),
  id_talla integer NOT NULL REFERENCES talla(id),
  id_color integer NOT NULL REFERENCES color(id),
  sku text NOT NULL UNIQUE,
  stock integer NOT NULL DEFAULT 0 CHECK(stock >= 0),
  stock_minimo integer NOT NULL DEFAULT 2 CHECK(stock_minimo >= 0),
  UNIQUE(id_producto,id_talla,id_color)
);
CREATE TABLE favorito (
  id_usuario uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  id_producto text NOT NULL REFERENCES producto(id),
  PRIMARY KEY(id_usuario,id_producto)
);
CREATE TABLE carrito (
  id_usuario uuid PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE detalle_carrito (
  id_usuario uuid NOT NULL REFERENCES carrito(id_usuario) ON DELETE CASCADE,
  id_variante uuid NOT NULL REFERENCES variante_producto(id),
  cantidad integer NOT NULL CHECK (cantidad BETWEEN 1 AND 10),
  PRIMARY KEY(id_usuario,id_variante)
);
CREATE TABLE pedido (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario uuid NOT NULL REFERENCES usuario(id),
  clave_idempotencia uuid NOT NULL,
  solicitud jsonb NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente_pago' CHECK(estado IN ('pendiente_pago','pagado','enviado','entregado','cancelado')),
  entrega jsonb NOT NULL,
  subtotal numeric(12,2) NOT NULL CHECK(subtotal >= 0),
  envio numeric(12,2) NOT NULL CHECK(envio >= 0),
  total numeric(12,2) GENERATED ALWAYS AS (subtotal + envio) STORED,
  moneda text NOT NULL DEFAULT 'PEN' CHECK(moneda = 'PEN'),
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id_usuario,clave_idempotencia)
);
CREATE INDEX ON pedido(id_usuario,creado_en DESC);
CREATE TABLE detalle_pedido (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_pedido uuid NOT NULL REFERENCES pedido(id),
  id_variante uuid NOT NULL REFERENCES variante_producto(id),
  nombre_producto text NOT NULL,
  talla text NOT NULL,
  color text NOT NULL,
  cantidad integer NOT NULL CHECK(cantidad > 0),
  precio_unitario numeric(12,2) NOT NULL CHECK(precio_unitario > 0),
  subtotal numeric(12,2) GENERATED ALWAYS AS (cantidad * precio_unitario) STORED,
  UNIQUE(id_pedido,id_variante)
);
CREATE TABLE pago (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_pedido uuid NOT NULL REFERENCES pedido(id),
  monto numeric(12,2) NOT NULL CHECK(monto > 0),
  metodo text NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente','confirmado','fallido','reembolsado')),
  proveedor text,
  codigo_transaccion text UNIQUE,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON pago(id_pedido);
CREATE TABLE movimiento_inventario (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_variante uuid NOT NULL REFERENCES variante_producto(id),
  id_usuario uuid REFERENCES usuario(id),
  id_pedido uuid REFERENCES pedido(id),
  cantidad integer NOT NULL CHECK(cantidad <> 0),
  motivo text NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON movimiento_inventario(id_variante,creado_en DESC);
CREATE TABLE interaccion_chatbot (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  consulta text NOT NULL,
  respuesta text NOT NULL,
  motor text NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON interaccion_chatbot(id_usuario,creado_en DESC);
CREATE TABLE recomendacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_interaccion uuid NOT NULL REFERENCES interaccion_chatbot(id) ON DELETE CASCADE,
  id_ocasion smallint NOT NULL REFERENCES ocasion(id),
  preferencias_aplicadas jsonb NOT NULL
);
CREATE TABLE recomendacion_producto (
  id_recomendacion uuid NOT NULL REFERENCES recomendacion(id) ON DELETE CASCADE,
  id_producto text NOT NULL REFERENCES producto(id),
  puntuacion integer NOT NULL,
  motivo text NOT NULL,
  PRIMARY KEY(id_recomendacion,id_producto)
);
-- Las ventas reconocidas excluyen pedidos sin pago confirmado y cancelaciones.
CREATE VIEW venta AS SELECT p.* FROM pedido p
WHERE p.estado IN ('pagado','enviado','entregado')
AND (SELECT coalesce(sum(monto),0) FROM pago WHERE id_pedido=p.id AND estado='confirmado') >= p.total;
