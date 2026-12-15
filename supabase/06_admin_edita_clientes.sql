-- =====================================================================
-- Sistema gestor de ventas · Consorcio Metálicos Díaz
-- 06 · El administrador también registra y edita clientes
-- Ejecutar en Supabase (SQL Editor) después de 01 a 05.
--
-- Antes solo el vendedor podía hacerlo. Cada cambio sigue quedando en la
-- auditoría con el usuario que lo hizo. Se puede ejecutar más de una vez.
-- =====================================================================

alter policy clientes_crear on clientes
  with check (empresa_id = mi_empresa() and mi_rol() in ('VENDEDOR', 'ADMIN'));

alter policy clientes_editar on clientes
  using (empresa_id = mi_empresa() and mi_rol() in ('VENDEDOR', 'ADMIN'))
  with check (empresa_id = mi_empresa());
