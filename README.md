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

Los datos se guardan en el `localStorage` del navegador. Desde **Mi cuenta → Empresa y suscripción**
se pueden descargar/restaurar respaldos o volver a los datos demo.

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
