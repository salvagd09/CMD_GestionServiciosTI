-- =====================================================================
--  Sistema gestor de ventas · Consorcio Metálicos Díaz
--  Capa de persistencia (PostgreSQL en Supabase)
--
--  Ejecutar completo en: Supabase → SQL Editor → New query → Run
--  Después ejecutar 02_datos_demo.sql (opcional).
--
--  Contenido
--   1. Tipos (enums)
--   2. Tablas
--   3. Funciones de contexto (empresa y rol del usuario autenticado)
--   4. Correlativos (V-00001, PF-00001, CT-00001, CMD-001)
--   5. Auditoría
--   6. Reglas en triggers (stock protegido, límites del plan, estados)
--   7. Alta de usuarios por invitación (Supabase Auth)
--   8. Funciones de negocio (RPC): ventas, pagos, inventario, proformas, plan
--   9. Vistas para listados y reportes
--  10. Row Level Security (aislamiento por empresa y rol)
--  11. Permisos (GRANT / REVOKE)
--
--  Reglas del proceso (BPMN) implementadas en la base:
--   - Canales directos (tienda, WhatsApp, llamada): la venta se confirma al registrarse.
--   - Canal web: solo catálogo; queda PENDIENTE hasta validar el abono
--     (80 % Lima con 20 % contra entrega, 100 % provincia).
--   - El stock se descuenta solo al confirmar la venta; la anulación lo devuelve.
--   - Proformas y cotizaciones a medida no mueven inventario.
--   - Matriz de permisos idéntica a src/core/permissions.ts.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TIPOS
-- ---------------------------------------------------------------------
create type plan_id          as enum ('BASICO', 'PYME', 'MULTISEDE');
create type rol_usuario      as enum ('ADMIN', 'VENDEDOR');
create type canal_venta      as enum ('TIENDA', 'WHATSAPP', 'TELEFONO', 'WEB');
create type destino_entrega  as enum ('LIMA', 'PROVINCIA');
create type metodo_pago      as enum ('EFECTIVO', 'YAPE', 'PLIN', 'TRANSFERENCIA', 'TARJETA');
create type tipo_documento   as enum ('DNI', 'RUC', 'CE');
create type tipo_movimiento  as enum ('ENTRADA', 'SALIDA', 'AJUSTE', 'VENTA', 'ANULACION');
create type estado_proforma  as enum ('VIGENTE', 'CONVERTIDA', 'VENCIDA', 'ANULADA');
create type estado_cotizacion as enum ('EN_EVALUACION', 'ACEPTADA', 'RECHAZADA', 'CONVERTIDA');
create type estado_venta     as enum ('PENDIENTE', 'CONFIRMADA', 'ANULADA');
create type origen_venta     as enum ('CATALOGO', 'PROFORMA', 'COTIZACION');
create type estado_pago      as enum ('POR_VALIDAR', 'VALIDADO', 'RECHAZADO');
create type tipo_pago        as enum ('PAGO_TOTAL', 'ABONO', 'SALDO');

-- ---------------------------------------------------------------------
-- 2. TABLAS
-- ---------------------------------------------------------------------

-- Planes de suscripción SaaS (Tabla 8 del proyecto)
create table planes (
  id                      plan_id primary key,
  nombre                  text not null,
  max_usuarios            int  not null,
  max_establecimientos    int  not null,
  reportes_vendedor_canal boolean not null,
  reportes_por_sede       boolean not null,
  soporte_prioritario     boolean not null,
  mensualidad             numeric(10,2) not null,
  implementacion          numeric(10,2) not null,
  disponible              boolean not null default true
);

insert into planes values
  ('BASICO',    'Básico',     2, 1, false, false, false, 119, 350, true),
  ('PYME',      'PYME',       5, 1, true,  false, false, 219, 500, true),
  ('MULTISEDE', 'Multisede', 15, 3, true,  true,  true,  349, 700, false);

-- Empresa cliente del SaaS (contexto de empresa / tenant)
create table empresas (
  id               uuid primary key default gen_random_uuid(),
  codigo           text not null unique check (codigo ~ '^[a-z0-9-]{3,40}$'),
  razon_social     text not null,
  nombre_comercial text not null,
  ruc              char(11) not null check (ruc ~ '^\d{11}$'),
  direccion        text not null default '',
  telefono         text not null default '',
  plan             plan_id not null default 'BASICO' references planes(id),
  creado_en        timestamptz not null default now()
);

-- Perfil de cada usuario de Supabase Auth dentro de una empresa
create table perfiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  empresa_id uuid not null references empresas(id),
  nombre     text not null check (length(trim(nombre)) >= 3),
  email      text not null,
  rol        rol_usuario not null,
  activo     boolean not null default true,
  creado_en  timestamptz not null default now()
);
create unique index perfiles_email_uk on perfiles (lower(email));
create index perfiles_empresa_idx on perfiles (empresa_id);

-- El administrador invita a un correo; al registrarse en Auth se crea su perfil
create table invitaciones (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  email      text not null check (email ~ '^\S+@\S+\.\S+$'),
  nombre     text not null check (length(trim(nombre)) >= 3),
  rol        rol_usuario not null default 'VENDEDOR',
  usada_en   timestamptz,
  creada_por uuid references perfiles(id),
  creado_en  timestamptz not null default now()
);
create unique index invitaciones_email_pendiente_uk on invitaciones (lower(email)) where usada_en is null;

create table clientes (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id),
  tipo_doc   tipo_documento not null,
  num_doc    text not null,
  nombre     text not null check (length(trim(nombre)) >= 3),
  telefono   text not null default '',
  email      text not null default '',
  direccion  text not null default '',
  distrito   text not null default '',
  notas      text not null default '',
  creado_en  timestamptz not null default now(),
  unique (empresa_id, tipo_doc, num_doc),
  check (
    (tipo_doc = 'DNI' and num_doc ~ '^\d{8}$') or
    (tipo_doc = 'RUC' and num_doc ~ '^\d{11}$') or
    (tipo_doc = 'CE'  and num_doc ~ '^[A-Za-z0-9]{6,12}$')
  )
);
create index clientes_empresa_idx on clientes (empresa_id);

create table productos (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references empresas(id),
  codigo       text not null,             -- CMD-001 (lo asigna un trigger)
  nombre       text not null check (length(trim(nombre)) > 0),
  categoria    text not null check (length(trim(categoria)) > 0),
  descripcion  text not null default '',
  medidas      text not null default '',
  color        text not null default '',
  precio       numeric(12,2) not null check (precio > 0),
  stock        int not null default 0 check (stock >= 0),
  stock_minimo int not null default 0 check (stock_minimo >= 0),
  activo       boolean not null default true,
  creado_en    timestamptz not null default now(),
  unique (empresa_id, codigo)
);
create index productos_empresa_idx on productos (empresa_id);

-- Kardex: cada cambio de stock queda registrado
create table movimientos_inventario (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null references empresas(id),
  fecha            timestamptz not null default now(),
  producto_id      uuid not null references productos(id),
  tipo             tipo_movimiento not null,
  cantidad         int not null,         -- positivo entra, negativo sale
  stock_resultante int not null check (stock_resultante >= 0),
  motivo           text not null,
  usuario_id       uuid references perfiles(id),
  referencia       uuid                  -- id de la venta, si corresponde
);
create index movimientos_producto_idx on movimientos_inventario (producto_id, fecha desc);
create index movimientos_empresa_idx on movimientos_inventario (empresa_id, fecha desc);

create table proformas (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references empresas(id),
  numero       text not null,
  fecha        timestamptz not null default now(),
  cliente_id   uuid not null references clientes(id),
  vendedor_id  uuid not null references perfiles(id),
  canal        canal_venta not null check (canal <> 'WEB'),
  descuento    numeric(12,2) not null default 0 check (descuento >= 0),
  validez_dias int not null check (validez_dias between 1 and 60),
  notas        text not null default '',
  estado       estado_proforma not null default 'VIGENTE',
  venta_id     uuid,
  unique (empresa_id, numero)
);
create index proformas_empresa_idx on proformas (empresa_id, fecha desc);

create table proforma_items (
  proforma_id uuid not null references proformas(id) on delete cascade,
  producto_id uuid not null references productos(id),
  cantidad    int not null check (cantidad > 0),
  precio_unit numeric(12,2) not null check (precio_unit >= 0),
  primary key (proforma_id, producto_id)
);

create table cotizaciones (
  id                 uuid primary key default gen_random_uuid(),
  empresa_id         uuid not null references empresas(id),
  numero             text not null,
  fecha              timestamptz not null default now(),
  cliente_id         uuid not null references clientes(id),
  vendedor_id        uuid not null references perfiles(id),
  canal              canal_venta not null check (canal <> 'WEB'),
  tipo_mueble        text not null check (length(trim(tipo_mueble)) > 0),
  descripcion        text not null default '',
  ancho              numeric(8,2) not null check (ancho > 0),        -- cm
  alto               numeric(8,2) not null check (alto > 0),
  profundidad        numeric(8,2) not null check (profundidad > 0),
  material           text not null check (length(trim(material)) > 0),
  color              text not null default '',
  especificaciones   text not null default '',
  precio_acordado    numeric(12,2) not null check (precio_acordado > 0),
  plazo_entrega_dias int not null check (plazo_entrega_dias > 0),
  estado             estado_cotizacion not null default 'EN_EVALUACION',
  venta_id           uuid,
  unique (empresa_id, numero)
);
create index cotizaciones_empresa_idx on cotizaciones (empresa_id, fecha desc);

create table ventas (
  id                 uuid primary key default gen_random_uuid(),
  empresa_id         uuid not null references empresas(id),
  numero             text not null,
  fecha              timestamptz not null default now(),
  fecha_confirmacion timestamptz,
  cliente_id         uuid not null references clientes(id),
  vendedor_id        uuid not null references perfiles(id),
  canal              canal_venta not null,
  origen             origen_venta not null,
  proforma_id        uuid references proformas(id),
  cotizacion_id      uuid references cotizaciones(id),
  descuento          numeric(12,2) not null default 0 check (descuento >= 0),
  total              numeric(12,2) not null check (total > 0),
  destino            destino_entrega not null default 'LIMA',
  direccion_entrega  text not null default '',
  estado             estado_venta not null default 'PENDIENTE',
  stock_descontado   boolean not null default false,
  comprobante_sunat  text not null default '',   -- referencia de la boleta/factura emitida en SUNAT
  notas              text not null default '',
  unique (empresa_id, numero),
  check (not (canal = 'WEB' and origen <> 'CATALOGO')),        -- web: solo catálogo
  check (origen <> 'COTIZACION' or cotizacion_id is not null),
  check (origen <> 'PROFORMA' or proforma_id is not null)
);
create index ventas_empresa_fecha_idx on ventas (empresa_id, fecha desc);
create index ventas_vendedor_idx on ventas (vendedor_id, fecha desc);
create index ventas_cliente_idx on ventas (cliente_id);
create index ventas_estado_idx on ventas (empresa_id, estado);

alter table proformas    add foreign key (venta_id) references ventas(id);
alter table cotizaciones add foreign key (venta_id) references ventas(id);

create table venta_items (
  venta_id    uuid not null references ventas(id) on delete cascade,
  producto_id uuid not null references productos(id),
  cantidad    int not null check (cantidad > 0),
  precio_unit numeric(12,2) not null check (precio_unit >= 0),
  primary key (venta_id, producto_id)
);

create table pagos (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references empresas(id),
  venta_id       uuid not null references ventas(id) on delete cascade,
  fecha          timestamptz not null default now(),
  monto          numeric(12,2) not null check (monto > 0),
  metodo         metodo_pago not null,
  tipo           tipo_pago not null,
  nro_operacion  text not null default '',
  estado         estado_pago not null,
  registrado_por uuid not null references perfiles(id),
  validado_por   uuid references perfiles(id),
  observacion    text not null default ''
);
create index pagos_venta_idx on pagos (venta_id);
create index pagos_por_validar_idx on pagos (empresa_id) where estado = 'POR_VALIDAR';

-- Registro de auditoría (control transversal)
create table auditoria (
  id         bigint generated always as identity primary key,
  empresa_id uuid not null references empresas(id),
  fecha      timestamptz not null default now(),
  usuario_id uuid references perfiles(id),
  accion     text not null,
  modulo     text not null,
  detalle    text not null default ''
);
create index auditoria_empresa_idx on auditoria (empresa_id, fecha desc);

-- Correlativos por empresa (uso interno)
create table correlativos (
  empresa_id uuid not null references empresas(id) on delete cascade,
  serie      text not null,          -- 'V', 'PF', 'CT', 'CMD'
  ultimo     int  not null default 0,
  primary key (empresa_id, serie)
);

-- ---------------------------------------------------------------------
-- 3. CONTEXTO DEL USUARIO AUTENTICADO
-- ---------------------------------------------------------------------
-- security definer: leen perfiles sin pasar por RLS (evita recursión en las políticas)
create or replace function mi_empresa() returns uuid
language sql stable security definer set search_path = public as $$
  select empresa_id from perfiles where id = auth.uid() and activo
$$;

create or replace function mi_rol() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid() and activo
$$;

-- Lanza error si el usuario no está activo o no tiene el rol requerido
create or replace function _exigir_rol(p_rol rol_usuario) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_rol rol_usuario;
begin
  -- Marca la transacción como originada en un RPC (el trigger de auditoría genérico la omite)
  perform set_config('app.origen_rpc', 'on', true);
  v_rol := mi_rol();
  if v_rol is null then raise exception 'Sesión no válida o usuario inactivo.' using errcode = 'P0001'; end if;
  if v_rol <> p_rol then raise exception 'No tienes permisos para realizar esta acción.' using errcode = 'P0001'; end if;
  return mi_empresa();
end $$;

-- ---------------------------------------------------------------------
-- 4. CORRELATIVOS
-- ---------------------------------------------------------------------
create or replace function _siguiente_numero(p_empresa uuid, p_serie text, p_ancho int default 5) returns text
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  insert into correlativos (empresa_id, serie, ultimo) values (p_empresa, p_serie, 1)
  on conflict (empresa_id, serie) do update set ultimo = correlativos.ultimo + 1
  returning ultimo into v;
  return p_serie || '-' || lpad(v::text, p_ancho, '0');
end $$;

create or replace function _asignar_numero() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'productos' then
    if new.codigo is null or new.codigo = '' then new.codigo := _siguiente_numero(new.empresa_id, 'CMD', 3); end if;
  elsif new.numero is null or new.numero = '' then
    new.numero := _siguiente_numero(new.empresa_id, tg_argv[0]);
  end if;
  return new;
end $$;

create trigger productos_codigo    before insert on productos    for each row execute function _asignar_numero();
create trigger ventas_numero       before insert on ventas       for each row execute function _asignar_numero('V');
create trigger proformas_numero    before insert on proformas    for each row execute function _asignar_numero('PF');
create trigger cotizaciones_numero before insert on cotizaciones for each row execute function _asignar_numero('CT');

-- ---------------------------------------------------------------------
-- 5. AUDITORÍA
-- ---------------------------------------------------------------------
create or replace function _auditar(p_accion text, p_modulo text, p_detalle text, p_empresa uuid default null) returns void
language sql security definer set search_path = public as $$
  insert into auditoria (empresa_id, usuario_id, accion, modulo, detalle)
  values (coalesce(p_empresa, mi_empresa()), auth.uid(), p_accion, p_modulo, coalesce(p_detalle, ''));
$$;

-- Audita los cambios hechos directamente desde la app (los RPC registran su propia auditoría)
create or replace function _auditar_cambio() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r jsonb := to_jsonb(coalesce(new, old));
  etiqueta text := concat_ws(' · ', r->>'numero', r->>'codigo', coalesce(r->>'nombre', r->>'tipo_mueble', r->>'email'));
  accion text := case tg_op when 'INSERT' then 'Crear' when 'UPDATE' then 'Actualizar' else 'Eliminar' end;
begin
  if auth.uid() is not null and coalesce(current_setting('app.origen_rpc', true), '') <> 'on' then
    perform _auditar(accion || ' ' || tg_argv[1], tg_argv[0], etiqueta, (r->>'empresa_id')::uuid);
  end if;
  return coalesce(new, old);
end $$;

create trigger clientes_auditoria     after insert or update on clientes     for each row execute function _auditar_cambio('Clientes', 'cliente');
create trigger productos_auditoria    after insert or update on productos    for each row execute function _auditar_cambio('Productos e inventario', 'producto');
create trigger cotizaciones_auditoria after insert or update on cotizaciones for each row execute function _auditar_cambio('Cotizaciones a medida', 'cotización');
create trigger perfiles_auditoria     after update on perfiles               for each row execute function _auditar_cambio('Usuarios y roles', 'usuario');
create trigger invitaciones_auditoria after insert on invitaciones           for each row execute function _auditar_cambio('Usuarios y roles', 'invitación');
create trigger empresas_auditoria     after update on empresas               for each row execute function _auditar_cambio('Empresa', 'datos de empresa');
create trigger ventas_auditoria       after update of comprobante_sunat on ventas for each row execute function _auditar_cambio('Ventas y pedidos', 'comprobante SUNAT');

-- ---------------------------------------------------------------------
-- 6. REGLAS EN TRIGGERS
--    current_user = 'authenticated' → el cambio viene directo de la app.
--    Dentro de las funciones RPC (security definer) current_user es el dueño,
--    así que solo ellas pueden hacer los cambios protegidos.
-- ---------------------------------------------------------------------

-- El stock solo cambia mediante movimientos de inventario (kardex)
create or replace function _proteger_stock() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' and new.stock <> 0 then
      raise exception 'Crea el producto con stock 0 y registra el stock inicial con una ENTRADA de inventario.';
    elsif tg_op = 'UPDATE' and (new.stock <> old.stock or new.codigo <> old.codigo or new.empresa_id <> old.empresa_id) then
      raise exception 'El stock y el código no se editan directamente; usa un movimiento de inventario.';
    end if;
  end if;
  return new;
end $$;
create trigger productos_proteger before insert or update on productos for each row execute function _proteger_stock();

-- Límite de usuarios activos según el plan (perfiles activos + invitaciones pendientes)
create or replace function _cupo_usuarios(p_empresa uuid) returns int
language sql stable security definer set search_path = public as $$
  select p.max_usuarios
       - (select count(*) from perfiles where empresa_id = p_empresa and activo)
       - (select count(*) from invitaciones where empresa_id = p_empresa and usada_en is null)
  from empresas e join planes p on p.id = e.plan where e.id = p_empresa
$$;

create or replace function _validar_invitacion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.email := lower(trim(new.email));
  if exists (select 1 from perfiles where lower(email) = new.email) then
    raise exception 'Ya existe un usuario con ese correo.';
  end if;
  if _cupo_usuarios(new.empresa_id) <= 0 then
    raise exception 'Tu plan no permite más usuarios activos. Desactiva uno o mejora tu plan.';
  end if;
  if new.creada_por is null then new.creada_por := auth.uid(); end if;
  return new;
end $$;
create trigger invitaciones_validar before insert on invitaciones for each row execute function _validar_invitacion();

create or replace function _validar_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.empresa_id <> old.empresa_id or new.id <> old.id or lower(new.email) <> lower(old.email) then
    raise exception 'La empresa y el correo del usuario no se pueden cambiar.';
  end if;
  if new.id = auth.uid() and (new.rol <> 'ADMIN' or not new.activo) and old.rol = 'ADMIN' then
    raise exception 'No puedes quitarte el rol de administrador ni desactivar tu propia cuenta.';
  end if;
  if new.activo and not old.activo and _cupo_usuarios(new.empresa_id) <= 0 then
    raise exception 'Tu plan no permite más usuarios activos.';
  end if;
  return new;
end $$;
create trigger perfiles_validar before update on perfiles for each row execute function _validar_perfil();

-- La empresa no cambia su código ni su plan directamente (el plan va por cambiar_plan)
create or replace function _proteger_empresa() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' and (new.plan <> old.plan or new.codigo <> old.codigo) then
    raise exception 'El plan se cambia con la función cambiar_plan y el código de empresa es fijo.';
  end if;
  return new;
end $$;
create trigger empresas_proteger before update on empresas for each row execute function _proteger_empresa();

-- Cotizaciones: solo se editan en evaluación; CONVERTIDA solo al registrar la venta
create or replace function _validar_cotizacion() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      new.estado := 'EN_EVALUACION'; new.venta_id := null; new.vendedor_id := auth.uid();
    else
      if old.estado <> 'EN_EVALUACION' then raise exception 'Solo se pueden modificar cotizaciones en evaluación.'; end if;
      if new.estado not in ('EN_EVALUACION', 'ACEPTADA', 'RECHAZADA') then raise exception 'Estado de cotización no permitido.'; end if;
      if new.venta_id is distinct from old.venta_id or new.vendedor_id <> old.vendedor_id
         or new.numero <> old.numero or new.empresa_id <> old.empresa_id then
        raise exception 'Campos de la cotización no editables.';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger cotizaciones_validar before insert or update on cotizaciones for each row execute function _validar_cotizacion();

-- Proformas: desde la app solo se permite anular una vigente
create or replace function _validar_proforma() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    if not (old.estado = 'VIGENTE' and new.estado = 'ANULADA'
            and (to_jsonb(new) - 'estado') = (to_jsonb(old) - 'estado')) then
      raise exception 'Solo se pueden anular proformas vigentes.';
    end if;
  end if;
  return new;
end $$;
create trigger proformas_validar before update on proformas for each row execute function _validar_proforma();

-- ---------------------------------------------------------------------
-- 7. ALTA DE USUARIOS POR INVITACIÓN
--    Solo puede registrarse en Auth un correo invitado por un administrador.
--    Para el primer administrador: crea la empresa e inserta su invitación desde
--    el SQL Editor y luego crea el usuario en Authentication → Users → Add user.
-- ---------------------------------------------------------------------
create or replace function _crear_perfil_desde_invitacion() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv invitaciones;
begin
  select * into inv from invitaciones
  where lower(email) = lower(new.email) and usada_en is null
  order by creado_en desc limit 1;

  if inv.id is null then
    raise exception 'El correo % no tiene una invitación vigente.', new.email;
  end if;

  insert into perfiles (id, empresa_id, nombre, email, rol)
  values (new.id, inv.empresa_id, inv.nombre, lower(new.email), inv.rol);
  update invitaciones set usada_en = now() where id = inv.id;
  perform _auditar('Alta de usuario', 'Usuarios y roles', inv.nombre || ' · ' || inv.rol, inv.empresa_id);
  return new;
end $$;

create trigger al_crear_usuario_auth
  after insert on auth.users
  for each row execute function public._crear_perfil_desde_invitacion();

-- ---------------------------------------------------------------------
-- 8. FUNCIONES DE NEGOCIO (llamar desde el frontend con supabase.rpc)
-- ---------------------------------------------------------------------

-- % de abono exigido antes de confirmar un pedido web
create or replace function abono_requerido(p_total numeric, p_canal canal_venta, p_destino destino_entrega) returns numeric
language sql immutable as $$
  select round(p_total * case when p_canal <> 'WEB' then 0 when p_destino = 'LIMA' then 0.80 else 1 end, 2)
$$;

create or replace function _pagado(p_venta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(monto), 0) from pagos where venta_id = p_venta and estado = 'VALIDADO'
$$;

create or replace function _por_validar(p_venta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(monto), 0) from pagos where venta_id = p_venta and estado = 'POR_VALIDAR'
$$;

-- Mueve stock y registra el kardex. Bloquea la fila del producto (concurrencia).
create or replace function _mover_stock(p_producto uuid, p_tipo tipo_movimiento, p_delta int, p_motivo text, p_ref uuid default null)
returns int
language plpgsql security definer set search_path = public as $$
declare p productos;
begin
  select * into p from productos where id = p_producto for update;
  if p.id is null then raise exception 'Uno de los productos ya no existe en el catálogo.'; end if;
  if p.stock + p_delta < 0 then
    raise exception 'Stock insuficiente para "%": disponible %, solicitado %.', p.nombre, p.stock, -p_delta;
  end if;
  update productos set stock = stock + p_delta where id = p_producto;
  insert into movimientos_inventario (empresa_id, producto_id, tipo, cantidad, stock_resultante, motivo, usuario_id, referencia)
  values (p.empresa_id, p_producto, p_tipo, p_delta, p.stock + p_delta, p_motivo, auth.uid(), p_ref);
  return p.stock + p_delta;
end $$;

-- Confirma la venta: descuenta stock (si es de catálogo) y la marca CONFIRMADA
create or replace function _confirmar_venta(p_venta uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v ventas; it record;
begin
  select * into v from ventas where id = p_venta for update;
  if v.origen <> 'COTIZACION' and not v.stock_descontado then
    for it in select producto_id, cantidad from venta_items where venta_id = p_venta order by producto_id loop
      perform _mover_stock(it.producto_id, 'VENTA', -it.cantidad, 'Venta ' || v.numero, v.id);
    end loop;
    update ventas set stock_descontado = true where id = p_venta;
  end if;
  update ventas set estado = 'CONFIRMADA', fecha_confirmacion = now() where id = p_venta;
end $$;

-- Valida los ítems [{producto_id, cantidad, precio_unit}] y devuelve el subtotal
create or replace function _validar_items(p_empresa uuid, p_items jsonb) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare it jsonb; v_sub numeric := 0; v_cant numeric; v_precio numeric;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Agrega al menos un producto del catálogo.';
  end if;
  if (select count(distinct x->>'producto_id') from jsonb_array_elements(p_items) as e(x)) <> jsonb_array_length(p_items) then
    raise exception 'Un producto aparece más de una vez; suma las cantidades en una sola línea.';
  end if;
  for it in select e.x from jsonb_array_elements(p_items) as e(x) loop
    v_cant := (it->>'cantidad')::numeric;
    v_precio := (it->>'precio_unit')::numeric;
    if v_cant is null or v_cant <= 0 or v_cant <> trunc(v_cant) then
      raise exception 'Las cantidades deben ser enteros mayores a cero.';
    end if;
    if v_precio is null or v_precio < 0 then raise exception 'El precio unitario no es válido.'; end if;
    if not exists (select 1 from productos where id = (it->>'producto_id')::uuid and empresa_id = p_empresa and activo) then
      raise exception 'Uno de los productos no existe o está inactivo.';
    end if;
    v_sub := v_sub + v_cant * v_precio;
  end loop;
  return round(v_sub, 2);
end $$;

/*  registrar_venta
    p_items: [{"producto_id": "...", "cantidad": 2, "precio_unit": 110}]  (vacío si origen = COTIZACION)
    p_pago : {"monto": 500, "metodo": "YAPE", "nro_operacion": "123", "observacion": ""}  o null
    Devuelve el id de la venta.                                                         */
create or replace function registrar_venta(
  p_cliente_id uuid,
  p_canal canal_venta,
  p_origen origen_venta,
  p_items jsonb default '[]',
  p_descuento numeric default 0,
  p_destino destino_entrega default 'LIMA',
  p_direccion_entrega text default '',
  p_comprobante_sunat text default '',
  p_notas text default '',
  p_proforma_id uuid default null,
  p_cotizacion_id uuid default null,
  p_pago jsonb default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_emp uuid := _exigir_rol('VENDEDOR');
  v_total numeric; v_desc numeric := coalesce(p_descuento, 0);
  v_id uuid; v_num text; v_monto numeric;
  pf proformas; ct cotizaciones;
begin
  if not exists (select 1 from clientes where id = p_cliente_id and empresa_id = v_emp) then
    raise exception 'Selecciona o registra al cliente.';
  end if;
  if p_canal = 'WEB' and p_origen <> 'CATALOGO' then
    raise exception 'La página web es un canal exclusivo para productos de catálogo.';
  end if;

  if p_origen = 'COTIZACION' then
    select * into ct from cotizaciones where id = p_cotizacion_id and empresa_id = v_emp for update;
    if ct.id is null then raise exception 'Selecciona la cotización a medida que se convertirá en venta.'; end if;
    if ct.estado not in ('EN_EVALUACION', 'ACEPTADA') then raise exception 'La cotización ya fue convertida o rechazada.'; end if;
    v_total := ct.precio_acordado; v_desc := 0; p_items := '[]';
  else
    if p_origen = 'PROFORMA' then
      select * into pf from proformas where id = p_proforma_id and empresa_id = v_emp for update;
      if pf.id is null then raise exception 'Proforma no encontrada.'; end if;
      if pf.estado <> 'VIGENTE' or pf.fecha + make_interval(days => pf.validez_dias) < now() then
        raise exception 'La proforma no está vigente.';
      end if;
    end if;
    if v_desc < 0 then raise exception 'El descuento no puede ser negativo.'; end if;
    v_total := round(_validar_items(v_emp, p_items) - v_desc, 2);
    if v_total <= 0 then raise exception 'El total de la venta debe ser mayor a cero.'; end if;
  end if;

  if p_pago is not null then
    v_monto := round((p_pago->>'monto')::numeric, 2);
    if v_monto is null or v_monto <= 0 then raise exception 'El monto del pago debe ser mayor a cero.'; end if;
    if v_monto > v_total + 0.009 then raise exception 'El pago no puede superar el total de la venta.'; end if;
  end if;

  insert into ventas (empresa_id, cliente_id, vendedor_id, canal, origen, proforma_id, cotizacion_id,
                      descuento, total, destino, direccion_entrega, comprobante_sunat, notas)
  values (v_emp, p_cliente_id, auth.uid(), p_canal, p_origen, pf.id, ct.id,
          v_desc, v_total, p_destino, coalesce(p_direccion_entrega, ''), trim(coalesce(p_comprobante_sunat, '')), coalesce(p_notas, ''))
  returning id, numero into v_id, v_num;

  insert into venta_items (venta_id, producto_id, cantidad, precio_unit)
  select v_id, (x->>'producto_id')::uuid, (x->>'cantidad')::int, round((x->>'precio_unit')::numeric, 2)
  from jsonb_array_elements(p_items) as e(x);

  if p_pago is not null then
    -- Pagos web en línea quedan POR_VALIDAR; en canales directos se validan al registrar
    insert into pagos (empresa_id, venta_id, monto, metodo, tipo, nro_operacion, estado, registrado_por, validado_por, observacion)
    values (v_emp, v_id, v_monto, (p_pago->>'metodo')::metodo_pago,
            case when v_monto >= v_total - 0.009 then 'PAGO_TOTAL' else 'ABONO' end::tipo_pago,
            coalesce(p_pago->>'nro_operacion', ''),
            case when p_canal = 'WEB' then 'POR_VALIDAR' else 'VALIDADO' end::estado_pago,
            auth.uid(), case when p_canal = 'WEB' then null else auth.uid() end,
            coalesce(p_pago->>'observacion', ''));
  end if;

  -- Canales directos: compra confirmada → venta efectiva y descuento de stock
  if p_canal <> 'WEB' then perform _confirmar_venta(v_id); end if;

  if pf.id is not null then update proformas set estado = 'CONVERTIDA', venta_id = v_id where id = pf.id; end if;
  if ct.id is not null then update cotizaciones set estado = 'CONVERTIDA', venta_id = v_id where id = ct.id; end if;

  perform _auditar(case when p_canal = 'WEB' then 'Registrar solicitud web' else 'Registrar venta' end, 'Ventas y pedidos',
                   v_num || ' · ' || p_canal || ' · S/ ' || v_total || case when p_canal = 'WEB' then ' (pendiente de validar abono)' else '' end);
  return v_id;
end $$;

-- Registra un pago o abono. p_contra_entrega = saldo cobrado al entregar (se valida al registrar)
create or replace function registrar_pago(
  p_venta_id uuid, p_monto numeric, p_metodo metodo_pago,
  p_nro_operacion text default '', p_observacion text default '', p_contra_entrega boolean default false
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_emp uuid := _exigir_rol('VENDEDOR');
  v ventas; v_pend numeric; v_req boolean; v_tipo tipo_pago; v_id uuid;
begin
  select * into v from ventas where id = p_venta_id and empresa_id = v_emp for update;
  if v.id is null then raise exception 'Venta no encontrada.'; end if;
  if v.estado = 'ANULADA' then raise exception 'La venta está anulada.'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'El monto debe ser mayor a cero.'; end if;
  v_pend := v.total - _pagado(v.id) - _por_validar(v.id);
  if p_monto > v_pend + 0.009 then raise exception 'El monto supera lo pendiente de pago (S/ %).', round(v_pend, 2); end if;
  if v.canal = 'WEB' and v.estado = 'PENDIENTE' and p_contra_entrega then
    raise exception 'El saldo contra entrega solo se registra cuando el pedido ya fue confirmado.';
  end if;

  v_req := v.canal = 'WEB' and not p_contra_entrega;
  v_tipo := case when v.estado = 'CONFIRMADA' and _pagado(v.id) > 0 then 'SALDO'
                 when p_monto >= v.total - 0.009 then 'PAGO_TOTAL' else 'ABONO' end;

  insert into pagos (empresa_id, venta_id, monto, metodo, tipo, nro_operacion, estado, registrado_por, validado_por, observacion)
  values (v_emp, v.id, round(p_monto, 2), p_metodo, v_tipo, coalesce(p_nro_operacion, ''),
          case when v_req then 'POR_VALIDAR' else 'VALIDADO' end::estado_pago, auth.uid(),
          case when v_req then null else auth.uid() end,
          case when p_contra_entrega then 'Saldo cobrado contra entrega' else coalesce(p_observacion, '') end)
  returning id into v_id;

  perform _auditar(case when p_contra_entrega then 'Registrar saldo contra entrega' else 'Registrar pago' end, 'Pagos y saldos',
                   v.numero || ' · S/ ' || round(p_monto, 2) || case when v_req then ' (por validar)' else '' end);
  return v_id;
end $$;

-- Valida o rechaza un abono web. Si se alcanza el abono requerido, confirma el pedido y descuenta stock.
-- Si no hay stock, toda la operación se revierte y el pago sigue POR_VALIDAR.
create or replace function validar_pago(p_pago_id uuid, p_aprobar boolean, p_observacion text default '')
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_emp uuid := _exigir_rol('VENDEDOR');
  p pagos; v ventas; v_conf boolean := false;
begin
  select * into p from pagos where id = p_pago_id and empresa_id = v_emp for update;
  if p.id is null or p.estado <> 'POR_VALIDAR' then raise exception 'El pago ya fue procesado.'; end if;
  select * into v from ventas where id = p.venta_id for update;

  update pagos set estado = case when p_aprobar then 'VALIDADO' else 'RECHAZADO' end::estado_pago,
                   validado_por = auth.uid(),
                   observacion = case when coalesce(p_observacion, '') <> '' then p_observacion else observacion end
  where id = p.id;

  if p_aprobar and v.estado = 'PENDIENTE' and _pagado(v.id) >= abono_requerido(v.total, v.canal, v.destino) - 0.009 then
    perform _confirmar_venta(v.id);
    v_conf := true;
  end if;

  perform _auditar(case when p_aprobar then 'Validar abono' else 'Rechazar abono' end, 'Pagos y saldos',
                   v.numero || ' · S/ ' || p.monto || case when v_conf then ' → pedido confirmado y stock descontado' else '' end);
  return v_conf;
end $$;

-- Anula una venta (solo administrador) y devuelve el stock si ya se había descontado
create or replace function anular_venta(p_venta_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_emp uuid := _exigir_rol('ADMIN'); v ventas; it record;
begin
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo de la anulación.'; end if;
  select * into v from ventas where id = p_venta_id and empresa_id = v_emp for update;
  if v.id is null or v.estado = 'ANULADA' then raise exception 'La venta no existe o ya está anulada.'; end if;
  if v.stock_descontado then
    for it in select producto_id, cantidad from venta_items where venta_id = v.id order by producto_id loop
      perform _mover_stock(it.producto_id, 'ANULACION', it.cantidad, 'Anulación ' || v.numero, v.id);
    end loop;
  end if;
  update ventas set estado = 'ANULADA', stock_descontado = false,
                    notas = trim(notas || E'\nAnulada: ' || trim(p_motivo))
  where id = v.id;
  perform _auditar('Anular venta', 'Ventas y pedidos', v.numero || ' · ' || trim(p_motivo));
end $$;

-- Movimiento manual de inventario (solo administrador). AJUSTE: p_cantidad = conteo físico
create or replace function ajustar_stock(p_producto_id uuid, p_tipo tipo_movimiento, p_cantidad int, p_motivo text)
returns int
language plpgsql security definer set search_path = public as $$
declare v_emp uuid := _exigir_rol('ADMIN'); p productos; v_delta int; v_res int;
begin
  if p_tipo not in ('ENTRADA', 'SALIDA', 'AJUSTE') then raise exception 'Tipo de movimiento no permitido.'; end if;
  if p_cantidad is null or p_cantidad < 0 then raise exception 'La cantidad debe ser un número entero positivo.'; end if;
  if p_tipo <> 'AJUSTE' and p_cantidad = 0 then raise exception 'La cantidad debe ser mayor a cero.'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo del movimiento.'; end if;
  select * into p from productos where id = p_producto_id and empresa_id = v_emp;
  if p.id is null then raise exception 'Producto no encontrado.'; end if;
  v_delta := case p_tipo when 'ENTRADA' then p_cantidad when 'SALIDA' then -p_cantidad else p_cantidad - p.stock end;
  v_res := _mover_stock(p.id, p_tipo, v_delta, trim(p_motivo));
  perform _auditar('Movimiento de inventario', 'Productos e inventario',
                   p_tipo || ' ' || case when v_delta > 0 then '+' else '' end || v_delta || ' · ' || p.codigo || ' (' || v_res || ' en stock)');
  return v_res;
end $$;

-- Genera una proforma con sus ítems (no mueve inventario)
create or replace function crear_proforma(
  p_cliente_id uuid, p_canal canal_venta, p_items jsonb,
  p_descuento numeric default 0, p_validez_dias int default 7, p_notas text default ''
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_emp uuid := _exigir_rol('VENDEDOR'); v_sub numeric; v_id uuid; v_num text;
begin
  if p_canal = 'WEB' then raise exception 'Las proformas se emiten por canales directos.'; end if;
  if not exists (select 1 from clientes where id = p_cliente_id and empresa_id = v_emp) then
    raise exception 'Selecciona o registra al cliente.';
  end if;
  if p_validez_dias not between 1 and 60 then raise exception 'La validez debe estar entre 1 y 60 días.'; end if;
  if coalesce(p_descuento, 0) < 0 then raise exception 'El descuento no puede ser negativo.'; end if;
  v_sub := _validar_items(v_emp, p_items);
  if v_sub - coalesce(p_descuento, 0) <= 0 then raise exception 'El total debe ser mayor a cero.'; end if;

  insert into proformas (empresa_id, cliente_id, vendedor_id, canal, descuento, validez_dias, notas)
  values (v_emp, p_cliente_id, auth.uid(), p_canal, coalesce(p_descuento, 0), p_validez_dias, coalesce(p_notas, ''))
  returning id, numero into v_id, v_num;

  insert into proforma_items (proforma_id, producto_id, cantidad, precio_unit)
  select v_id, (x->>'producto_id')::uuid, (x->>'cantidad')::int, round((x->>'precio_unit')::numeric, 2)
  from jsonb_array_elements(p_items) as e(x);

  perform _auditar('Generar proforma', 'Proformas', v_num || ' · S/ ' || round(v_sub - coalesce(p_descuento, 0), 2));
  return v_id;
end $$;

-- Cambio de plan de suscripción (solo administrador)
create or replace function cambiar_plan(p_plan plan_id) returns void
language plpgsql security definer set search_path = public as $$
declare v_emp uuid := _exigir_rol('ADMIN'); pl planes; v_activos int; v_ant plan_id;
begin
  select * into pl from planes where id = p_plan;
  if not pl.disponible then raise exception 'El plan % es una ampliación futura y aún no está disponible.', pl.nombre; end if;
  select count(*) into v_activos from perfiles where empresa_id = v_emp and activo;
  if v_activos > pl.max_usuarios then
    raise exception 'Tienes % usuarios activos; el plan % permite %.', v_activos, pl.nombre, pl.max_usuarios;
  end if;
  select plan into v_ant from empresas where id = v_emp;
  update empresas set plan = p_plan where id = v_emp;
  perform _auditar('Cambiar plan de suscripción', 'Suscripción', v_ant || ' → ' || p_plan);
end $$;

-- Registro de inicio de sesión en la auditoría (lo llama el frontend tras autenticarse)
create or replace function registrar_inicio_sesion() returns void
language plpgsql security definer set search_path = public as $$
begin
  if mi_empresa() is not null then
    perform _auditar('Inicio de sesión', 'Autenticación', (select email from perfiles where id = auth.uid()));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 9. VISTAS (security_invoker: respetan el RLS del usuario que consulta)
-- ---------------------------------------------------------------------
create view v_ventas with (security_invoker = true) as
select v.*,
       c.nombre  as cliente_nombre,
       u.nombre  as vendedor_nombre,
       coalesce(pg.pagado, 0)      as pagado,
       coalesce(pg.por_validar, 0) as por_validar,
       v.total - coalesce(pg.pagado, 0) as saldo,
       abono_requerido(v.total, v.canal, v.destino) as abono_requerido,
       case when coalesce(pg.pagado, 0) >= v.total - 0.009 then 'PAGADO'
            when coalesce(pg.pagado, 0) > 0 then 'SALDO' else 'SIN_PAGO' end as estado_cobro
from ventas v
join clientes c on c.id = v.cliente_id
join perfiles u on u.id = v.vendedor_id
left join lateral (
  select sum(monto) filter (where estado = 'VALIDADO')    as pagado,
         sum(monto) filter (where estado = 'POR_VALIDAR') as por_validar
  from pagos where venta_id = v.id
) pg on true;

create view v_proformas with (security_invoker = true) as
select p.*,
       case when p.estado = 'VIGENTE' and p.fecha + make_interval(days => p.validez_dias) < now()
            then 'VENCIDA'::estado_proforma else p.estado end as estado_efectivo,
       coalesce((select sum(cantidad * precio_unit) from proforma_items i where i.proforma_id = p.id), 0) - p.descuento as total
from proformas p;

-- Ventas efectivas (confirmadas) por día, canal y vendedor: base de los reportes
create view v_reporte_ventas with (security_invoker = true) as
select v.empresa_id,
       (coalesce(v.fecha_confirmacion, v.fecha) at time zone 'America/Lima')::date as dia,
       v.canal, v.vendedor_id, u.nombre as vendedor_nombre,
       count(*) as cantidad, sum(v.total) as total
from ventas v join perfiles u on u.id = v.vendedor_id
where v.estado = 'CONFIRMADA'
group by 1, 2, 3, 4, 5;

create view v_stock_bajo with (security_invoker = true) as
select * from productos where activo and stock <= stock_minimo;

-- ---------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table planes                 enable row level security;
alter table empresas               enable row level security;
alter table perfiles               enable row level security;
alter table invitaciones           enable row level security;
alter table clientes               enable row level security;
alter table productos              enable row level security;
alter table movimientos_inventario enable row level security;
alter table proformas              enable row level security;
alter table proforma_items         enable row level security;
alter table cotizaciones           enable row level security;
alter table ventas                 enable row level security;
alter table venta_items            enable row level security;
alter table pagos                  enable row level security;
alter table auditoria              enable row level security;
alter table correlativos           enable row level security;   -- sin políticas: inaccesible desde la app

create policy planes_leer on planes for select to authenticated using (true);

create policy empresa_leer on empresas for select to authenticated using (id = mi_empresa());
create policy empresa_editar on empresas for update to authenticated
  using (id = mi_empresa() and mi_rol() = 'ADMIN') with check (id = mi_empresa());

create policy perfiles_leer on perfiles for select to authenticated using (empresa_id = mi_empresa());
create policy perfiles_editar on perfiles for update to authenticated
  using (empresa_id = mi_empresa() and mi_rol() = 'ADMIN') with check (empresa_id = mi_empresa());

create policy invitaciones_admin on invitaciones for all to authenticated
  using (empresa_id = mi_empresa() and mi_rol() = 'ADMIN')
  with check (empresa_id = mi_empresa() and mi_rol() = 'ADMIN');

-- Clientes: todos ven; registra/edita el vendedor (permiso clientes.editar)
create policy clientes_leer on clientes for select to authenticated using (empresa_id = mi_empresa());
create policy clientes_crear on clientes for insert to authenticated
  with check (empresa_id = mi_empresa() and mi_rol() = 'VENDEDOR');
create policy clientes_editar on clientes for update to authenticated
  using (empresa_id = mi_empresa() and mi_rol() = 'VENDEDOR') with check (empresa_id = mi_empresa());

-- Productos: todos ven el catálogo; gestiona el administrador
create policy productos_leer on productos for select to authenticated using (empresa_id = mi_empresa());
create policy productos_crear on productos for insert to authenticated
  with check (empresa_id = mi_empresa() and mi_rol() = 'ADMIN');
create policy productos_editar on productos for update to authenticated
  using (empresa_id = mi_empresa() and mi_rol() = 'ADMIN') with check (empresa_id = mi_empresa());

-- Kardex: solo administrador (inventario.gestionar). Se escribe solo vía RPC.
create policy movimientos_leer on movimientos_inventario for select to authenticated
  using (empresa_id = mi_empresa() and mi_rol() = 'ADMIN');

-- Proformas: se crean vía RPC; el vendedor puede anular
create policy proformas_leer on proformas for select to authenticated using (empresa_id = mi_empresa());
create policy proformas_anular on proformas for update to authenticated
  using (empresa_id = mi_empresa() and mi_rol() = 'VENDEDOR') with check (empresa_id = mi_empresa());
create policy proforma_items_leer on proforma_items for select to authenticated
  using (exists (select 1 from proformas p where p.id = proforma_id and p.empresa_id = mi_empresa()));

-- Cotizaciones a medida: el vendedor registra y edita mientras están en evaluación
create policy cotizaciones_leer on cotizaciones for select to authenticated using (empresa_id = mi_empresa());
create policy cotizaciones_crear on cotizaciones for insert to authenticated
  with check (empresa_id = mi_empresa() and mi_rol() = 'VENDEDOR');
create policy cotizaciones_editar on cotizaciones for update to authenticated
  using (empresa_id = mi_empresa() and mi_rol() = 'VENDEDOR') with check (empresa_id = mi_empresa());

-- Ventas y pagos: lectura por empresa; escritura solo vía RPC, salvo el comprobante SUNAT
create policy ventas_leer on ventas for select to authenticated using (empresa_id = mi_empresa());
create policy ventas_comprobante on ventas for update to authenticated
  using (empresa_id = mi_empresa()) with check (empresa_id = mi_empresa());
create policy venta_items_leer on venta_items for select to authenticated
  using (exists (select 1 from ventas v where v.id = venta_id and v.empresa_id = mi_empresa()));
create policy pagos_leer on pagos for select to authenticated using (empresa_id = mi_empresa());

-- Auditoría: solo administrador
create policy auditoria_leer on auditoria for select to authenticated
  using (empresa_id = mi_empresa() and mi_rol() = 'ADMIN');

-- ---------------------------------------------------------------------
-- 11. PERMISOS
--    Supabase da todos los privilegios a anon/authenticated por defecto;
--    aquí se dejan solo los necesarios. Escrituras sensibles → solo RPC.
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on all tables in schema public to authenticated;
revoke select on correlativos from authenticated;

grant update (razon_social, nombre_comercial, ruc, direccion, telefono) on empresas to authenticated;
grant update (nombre, rol, activo) on perfiles to authenticated;
grant insert (empresa_id, email, nombre, rol), delete on invitaciones to authenticated;
grant insert (empresa_id, tipo_doc, num_doc, nombre, telefono, email, direccion, distrito, notas),
      update (tipo_doc, num_doc, nombre, telefono, email, direccion, distrito, notas) on clientes to authenticated;
grant insert (empresa_id, nombre, categoria, descripcion, medidas, color, precio, stock_minimo, activo),
      update (nombre, categoria, descripcion, medidas, color, precio, stock_minimo, activo) on productos to authenticated;
grant insert (empresa_id, cliente_id, canal, tipo_mueble, descripcion, ancho, alto, profundidad, material, color,
              especificaciones, precio_acordado, plazo_entrega_dias),
      update (cliente_id, canal, tipo_mueble, descripcion, ancho, alto, profundidad, material, color,
              especificaciones, precio_acordado, plazo_entrega_dias, estado) on cotizaciones to authenticated;
grant update (estado) on proformas to authenticated;
grant update (comprobante_sunat) on ventas to authenticated;

-- Funciones: las internas (_*) no se exponen; las RPC solo para usuarios autenticados
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  mi_empresa(), mi_rol(), abono_requerido(numeric, canal_venta, destino_entrega),
  registrar_venta(uuid, canal_venta, origen_venta, jsonb, numeric, destino_entrega, text, text, text, uuid, uuid, jsonb),
  registrar_pago(uuid, numeric, metodo_pago, text, text, boolean),
  validar_pago(uuid, boolean, text),
  anular_venta(uuid, text),
  ajustar_stock(uuid, tipo_movimiento, int, text),
  crear_proforma(uuid, canal_venta, jsonb, numeric, int, text),
  cambiar_plan(plan_id),
  registrar_inicio_sesion()
to authenticated;
-- Necesario para que Auth pueda ejecutar el trigger de alta de usuarios
grant execute on function _crear_perfil_desde_invitacion() to supabase_auth_admin;

-- Las funciones nuevas que se creen después tampoco quedan expuestas por defecto
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
