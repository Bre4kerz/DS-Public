-- Logo de cada cliente, compartido por DS (encabezado de ClientView) y Tik (tarjetas de tickets).
-- El archivo vive en el bucket publico client-logos; cmdb_clients.logo_path guarda su nombre.
-- Sin logo (NULL) las apps muestran las iniciales del cliente.

ALTER TABLE public.cmdb_clients ADD COLUMN IF NOT EXISTS logo_path text;

ALTER TABLE public.cmdb_clients DROP CONSTRAINT IF EXISTS cmdb_clients_logo_path_format;
ALTER TABLE public.cmdb_clients ADD CONSTRAINT cmdb_clients_logo_path_format
  CHECK (logo_path IS NULL OR logo_path ~ '^[a-z0-9][a-z0-9-]*\.(png|svg)$');

COMMENT ON COLUMN public.cmdb_clients.logo_path IS
  'Nombre del archivo del logo en el bucket client-logos (p. ej. tgk.png). NULL = iniciales.';

-- Bucket publico: las apps leen el logo por su URL publica, sin politica de lectura.
-- No hay politicas de escritura: solo la llave de servicio (CLI) sube o reemplaza logos.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('client-logos', 'client-logos', true, 524288, ARRAY['image/png', 'image/svg+xml'])
ON CONFLICT (id) DO NOTHING;
