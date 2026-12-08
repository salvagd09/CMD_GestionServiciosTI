-- =====================================================================
-- Sistema gestor de ventas · Consorcio Metálicos Díaz
-- 04 · Reposición de stock por vendedores
-- Ejecutar en Supabase (SQL Editor) después de 01, 02 y 03.
--
-- Cuando llega mercadería nueva de fábrica, cualquier usuario activo
-- (vendedor o administrador) registra la ENTRADA de stock. Las salidas y
-- los ajustes por conteo físico siguen siendo solo del administrador
-- (ajustar_stock). Cada reposición queda en el kardex con el usuario que
-- la registró y en la auditoría.
-- =====================================================================

create or replace function reponer_stock(p_producto_id uuid, p_cantidad int, p_motivo text)
returns int
language plpgsql security definer set search_path = public as $$
declare v_emp uuid; p productos; v_res int;
begin
  -- Origen RPC: el trigger de auditoría genérico omite estos cambios (se audita abajo)
  perform set_config('app.origen_rpc', 'on', true);
  v_emp := mi_empresa();
  if v_emp is null or mi_rol() is null then raise exception 'Sesión no válida o usuario inactivo.'; end if;
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'La cantidad debe ser un número entero mayor a cero.'; end if;
  if p_cantidad > 10000 then raise exception 'La cantidad es demasiado grande; revisa el número ingresado.'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo o la guía de la reposición.'; end if;

  select * into p from productos where id = p_producto_id and empresa_id = v_emp;
  if p.id is null then raise exception 'Producto no encontrado.'; end if;

  v_res := _mover_stock(p.id, 'ENTRADA', p_cantidad, trim(p_motivo));
  perform _auditar('Reposición de stock', 'Productos e inventario',
                   'ENTRADA +' || p_cantidad || ' · ' || p.codigo || ' (' || v_res || ' en stock)');
  return v_res;
end $$;

revoke execute on function reponer_stock(uuid, int, text) from public, anon;
grant execute on function reponer_stock(uuid, int, text) to authenticated;
