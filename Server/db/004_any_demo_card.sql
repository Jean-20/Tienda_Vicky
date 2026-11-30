ALTER TABLE tarjeta_prueba DROP CONSTRAINT IF EXISTS tarjeta_prueba_ultimos_cuatro_check;
ALTER TABLE tarjeta_prueba ADD CONSTRAINT tarjeta_prueba_ultimos_cuatro_check CHECK (ultimos_cuatro ~ '^[0-9]{4}$');
