-- Only test-card display metadata. Never store PAN or CVV.
CREATE TABLE tarjeta_prueba (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_usuario uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    titular varchar(100) NOT NULL,
    marca text NOT NULL DEFAULT 'Visa' CHECK (marca = 'Visa'),
    ultimos_cuatro text NOT NULL DEFAULT '4242' CHECK (ultimos_cuatro = '4242'),
    mes smallint NOT NULL CHECK (mes BETWEEN 1 AND 12),
    anio smallint NOT NULL CHECK (anio BETWEEN 2026 AND 2100),
    creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tarjeta_prueba(id_usuario);
