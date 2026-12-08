-- =====================================================================
-- Sistema gestor de ventas · Consorcio Metálicos Díaz
-- 05 · Fotos de los productos
-- Ejecutar en Supabase (SQL Editor) después de 01 a 04.
--
-- Las fotos se guardan en Supabase Storage (bucket público "productos"),
-- en una carpeta por empresa: <empresa_id>/<archivo>.jpg. Cualquiera puede
-- verlas (el catálogo es público), pero solo el administrador de la empresa
-- puede subirlas, reemplazarlas o borrarlas, y solo dentro de su carpeta.
-- La app reduce cada foto a 800 px en JPEG antes de subirla.
-- =====================================================================

-- 1. Dirección (URL) de la foto en cada producto ('' = sin foto: se muestra el ícono de la categoría)
alter table productos add column if not exists imagen_url text not null default '';
alter table productos drop constraint if exists productos_imagen_url_check;
alter table productos add constraint productos_imagen_url_check
  check (imagen_url = '' or imagen_url like 'https://%');
grant insert (imagen_url), update (imagen_url) on productos to authenticated;

-- 2. Bucket público, máximo 2 MB por archivo y solo imágenes
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 3. Permisos sobre los archivos: solo el administrador, en la carpeta de su empresa
-- (Storage también pide permiso de lectura para borrar o reemplazar archivos por la API)
drop policy if exists productos_fotos_leer on storage.objects;
create policy productos_fotos_leer on storage.objects for select to authenticated
  using (bucket_id = 'productos' and (storage.foldername(name))[1] = public.mi_empresa()::text);

drop policy if exists productos_fotos_subir on storage.objects;
create policy productos_fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'productos'
              and public.mi_rol() = 'ADMIN'
              and (storage.foldername(name))[1] = public.mi_empresa()::text);

drop policy if exists productos_fotos_reemplazar on storage.objects;
create policy productos_fotos_reemplazar on storage.objects for update to authenticated
  using (bucket_id = 'productos' and public.mi_rol() = 'ADMIN'
         and (storage.foldername(name))[1] = public.mi_empresa()::text)
  with check (bucket_id = 'productos' and public.mi_rol() = 'ADMIN'
              and (storage.foldername(name))[1] = public.mi_empresa()::text);

drop policy if exists productos_fotos_borrar on storage.objects;
create policy productos_fotos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'productos' and public.mi_rol() = 'ADMIN'
         and (storage.foldername(name))[1] = public.mi_empresa()::text);
