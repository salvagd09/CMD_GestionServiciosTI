-- =====================================================================
--  Soporte para las tareas programadas del backend (Spring Boot)
--  Ejecutar en Supabase → SQL Editor después de 01_esquema.sql.
--
--   · recordatorios_cobro : avisos de ventas confirmadas con saldo pendiente
--                           (los genera el backend; los ve el vendedor y el administrador)
--   · ejecuciones_tarea   : bitácora de cada ejecución de las tareas programadas
--   · atender_recordatorio: RPC para marcar un recordatorio como gestionado
-- =====================================================================

create table if not exists recordatorios_cobro (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references empresas(id),
  venta_id       uuid not null references ventas(id) on delete cascade,
  vendedor_id    uuid not null references perfiles(id),
  saldo          numeric(12,2) not null check (saldo > 0),
  dias_pendiente int not null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  notificado_en  timestamptz,              -- envío por correo (si el backend tiene SMTP)
  atendido_en    timestamptz,              -- gestionado por el vendedor o cerrado al pagarse
  atendido_por   uuid references perfiles(id),
  cierre         text                      -- 'GESTIONADO' | 'PAGADO' | 'ANULADA'
);
-- Solo un recordatorio abierto por venta
create unique index if not exists recordatorios_abierto_uk on recordatorios_cobro (venta_id) where atendido_en is null;
create index if not exists recordatorios_empresa_idx on recordatorios_cobro (empresa_id, vendedor_id) where atendido_en is null;

create table if not exists ejecuciones_tarea (
  id      bigint generated always as identity primary key,
  tarea   text not null,
  origen  text not null default 'PROGRAMADA',   -- PROGRAMADA | INICIO | MANUAL
  inicio  timestamptz not null default now(),
  fin     timestamptz,
  exito   boolean,
  filas   int not null default 0,
  detalle text not null default ''
);
create index if not exists ejecuciones_tarea_idx on ejecuciones_tarea (tarea, inicio desc);

-- RLS: el vendedor ve sus recordatorios; el administrador, los de toda la empresa.
-- La bitácora de ejecuciones solo la usa el backend (sin políticas = inaccesible desde la app).
alter table recordatorios_cobro enable row level security;
alter table ejecuciones_tarea  enable row level security;

drop policy if exists recordatorios_leer on recordatorios_cobro;
create policy recordatorios_leer on recordatorios_cobro for select to authenticated
  using (empresa_id = mi_empresa() and (mi_rol() = 'ADMIN' or vendedor_id = auth.uid()));

revoke all on recordatorios_cobro, ejecuciones_tarea from anon, authenticated;
grant select on recordatorios_cobro to authenticated;

-- Marcar un recordatorio como gestionado (p. ej. ya se llamó al cliente)
create or replace function atender_recordatorio(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r recordatorios_cobro; v_num text;
begin
  perform set_config('app.origen_rpc', 'on', true);
  if mi_rol() is null then raise exception 'Sesión no válida o usuario inactivo.'; end if;
  select * into r from recordatorios_cobro
  where id = p_id and empresa_id = mi_empresa() and atendido_en is null
    and (mi_rol() = 'ADMIN' or vendedor_id = auth.uid())
  for update;
  if r.id is null then raise exception 'El recordatorio no existe o ya fue atendido.'; end if;
  update recordatorios_cobro set atendido_en = now(), atendido_por = auth.uid(), cierre = 'GESTIONADO' where id = r.id;
  select numero into v_num from ventas where id = r.venta_id;
  perform _auditar('Gestionar recordatorio de cobro', 'Pagos y saldos', v_num || ' · saldo S/ ' || r.saldo);
end $$;

revoke execute on function atender_recordatorio(uuid) from public, anon;
grant execute on function atender_recordatorio(uuid) to authenticated;
