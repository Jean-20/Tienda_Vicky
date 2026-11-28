-- Conversaciones separadas del historial legado: no se modifica ni elimina información.
CREATE TABLE conversacion_chat (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario uuid REFERENCES usuario(id) ON DELETE CASCADE,
  propietario_hash text NOT NULL,
  contexto jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(contexto) = 'object'),
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON conversacion_chat(id_usuario, actualizado_en DESC);
CREATE INDEX ON conversacion_chat(propietario_hash, actualizado_en DESC);

CREATE TABLE mensaje_chat (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_conversacion uuid NOT NULL REFERENCES conversacion_chat(id) ON DELETE CASCADE,
  consulta text NOT NULL CHECK (length(consulta) BETWEEN 1 AND 1000),
  respuesta text NOT NULL,
  motor text NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON mensaje_chat(id_conversacion, creado_en);
