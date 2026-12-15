# Sistema Gestor de Ventas · Consorcio Metálicos Díaz

Frontend del sistema web de gestión comercial, ventas e inventario propuesto en el proyecto del curso
**Gestión de Servicios de TI** (cliente piloto: Consorcio Metálicos Díaz S.R.Ltda.).

Construido con React 19 + TypeScript + Vite, sin dependencias adicionales. Los colores y la
tipografía siguen la página web actual de la tienda (barra azul, menú en mayúsculas con activo
en rojo, cajas laterales con listas numeradas, botón flotante verde).

## Ejecutar

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # compilación de producción en dist/
```

Cuentas de demostración (código de empresa `consorcio-diaz`):

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@consorciodiaz.pe | admin123 |
| Vendedor | lucia@consorciodiaz.pe | venta123 |
| Vendedor | jorge@consorciodiaz.pe | venta123 |

Sin configuración, la app funciona en **modo demostración**: los datos se guardan en el `localStorage`
del navegador y desde **Mi cuenta → Empresa y suscripción** se pueden descargar/restaurar respaldos o
volver a los datos demo. El login muestra dos botones para entrar como administrador o vendedor con un clic.

### Publicar la demo en Render

**New → Static Site**, rama `main`, Build Command `npm ci && npm run build`, Publish Directory `dist` y **sin**
variables `VITE_SUPABASE_*`. Cada visitante trabaja con sus propios datos ficticios, guardados en su navegador.

## Conectar con Supabase (PostgreSQL)

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor** ejecuta en orden `supabase/01_esquema.sql`, `02_datos_demo.sql` (crea la empresa, el
   catálogo, los clientes y las invitaciones), `03_tareas_programadas.sql`, `04_reponer_stock.sql`
   (permite que los vendedores registren la llegada de stock nuevo), `05_imagenes_productos.sql`
   (fotos de los productos en Supabase Storage) y `06_admin_edita_clientes.sql` (el administrador también
   registra y edita clientes).
3. Copia `.env.example` como `.env.local` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`
   (**Project Settings → API**). Reinicia `npm run dev`.
4. Cada usuario invitado entra a la app, elige **«Me invitaron: crear mi cuenta»** y se registra con su
   correo (o el administrador lo crea en **Authentication → Users → Add user**). Solo los correos
   invitados pueden registrarse; el perfil y el rol se crean automáticamente.
5. Para invitar más usuarios: **Usuarios y roles → Nuevo usuario** (respeta el límite del plan).
6. Fotos de productos: el administrador entra a **Productos → Editar (lápiz) → Subir foto**. La app reduce la foto a
   800 px y la guarda en el bucket público `productos`; sin foto se muestra el ícono de la categoría.

Opcional: en **Authentication → URL Configuration** pon la URL donde se publica la app (para los enlaces
de confirmación y de recuperación de contraseña). Si desactivas *Confirm email* en **Authentication →
Providers → Email**, las cuentas invitadas pueden ingresar sin confirmar el correo.

## Backend (Spring Boot) · tareas programadas

La carpeta [`backend/`](backend/README.md) contiene la capa de aplicación en Spring Boot, conectada a la
misma base de Supabase. Ejecuta cada día el **vencimiento de proformas** y los **recordatorios de saldos
pendientes de cobro** (visibles en *Pagos y saldos → Recordatorios de cobro*). Requiere ejecutar antes
`supabase/03_tareas_programadas.sql`.

En modo Supabase las reglas de negocio (stock, abonos web, anulaciones, límites del plan, permisos por rol
y auditoría) se validan también en la base con funciones PostgreSQL y Row Level Security; el frontend solo
llama a esas funciones (`src/data/remoto.ts`).

## Arquitectura (monolito modular de 3 capas)

```
src/
├─ components/        Capa de presentación: layout, tablas, gráficos, modales
├─ modules/           Pantallas por módulo
│  ├─ auth/            Iniciar sesión (código de empresa + usuario)
│  ├─ dashboard/       Panel de inicio por rol
│  ├─ ventas/          Ventas y pedidos (registro, supervisión, detalle)
│  ├─ pagos/           Pagos y saldos (validación de abonos web, saldos)
│  ├─ clientes/        Clientes e historial unificado
│  ├─ productos/       Catálogo/stock y gestión de inventario (kardex)
│  ├─ proformas/       Proformas de catálogo (imprimibles)
│  ├─ cotizaciones/    Cotizaciones de muebles a medida (imprimibles)
│  ├─ reportes/        Reportes por periodo, vendedor, canal y producto
│  ├─ usuarios/        Usuarios y roles
│  ├─ auditoria/       Registro de auditoría (control transversal)
│  └─ configuracion/   Empresa, plan SaaS y copias de seguridad
├─ services/          Capa de aplicación y negocio (reglas, validaciones)
├─ core/              Autenticación, autorización por rol, contexto de empresa,
│                     enrutador, tipos y formato
└─ data/seed.ts       Capa de persistencia simulada (datos demo)
```

Los servicios son funciones puras `(db, contexto, datos) → nueva db + registro de auditoría`, de modo
que pueden reemplazarse por llamadas HTTPS/API a un backend real sin cambiar las pantallas.

## Reglas del proceso comercial implementadas (BPMN)

- Canales: tienda física, WhatsApp, llamada telefónica y página web; cada venta guarda canal y vendedor.
- Canales directos: la venta se confirma al registrarse; proformas y cotizaciones **no** mueven inventario.
- Canal web: solo catálogo; el pedido queda pendiente hasta validar manualmente el abono
  (80 % Lima con 20 % contra entrega, 100 % provincias).
- El stock de catálogo se descuenta solo al confirmar la venta efectiva; los pedidos a medida no afectan stock.
- Planes Básico / PYME / Multisede: límite de usuarios y reportes por vendedor y canal desde PYME.
- Fuera del alcance: fabricación, transporte, contabilidad, almacén físico y emisión de comprobantes
  (solo se guarda la referencia del comprobante emitido en SUNAT).
