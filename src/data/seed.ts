// Datos de demostración para el cliente piloto. Se generan una sola vez y se guardan en localStorage.
import { pad, round2 } from '../core/format'
import type {
  Canal, Cliente, Cotizacion, Database, MetodoPago, MovimientoInventario, Producto, Proforma, Usuario, Venta,
} from '../core/types'

export const DB_VERSION = 1

// Generador pseudoaleatorio determinista para que la demo siempre luzca igual
function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const usuarios: Usuario[] = [
  { id: 'u-admin', nombre: 'Teresa Díaz', email: 'admin@consorciodiaz.pe', password: 'admin123', rol: 'ADMIN', activo: true, creadoEn: '2026-01-05T09:00:00' },
  { id: 'u-v1', nombre: 'Lucía Ramos', email: 'lucia@consorciodiaz.pe', password: 'venta123', rol: 'VENDEDOR', activo: true, creadoEn: '2026-01-05T09:00:00' },
  { id: 'u-v2', nombre: 'Jorge Paredes', email: 'jorge@consorciodiaz.pe', password: 'venta123', rol: 'VENDEDOR', activo: true, creadoEn: '2026-01-05T09:00:00' },
  { id: 'u-v3', nombre: 'Milagros Quispe', email: 'milagros@consorciodiaz.pe', password: 'venta123', rol: 'VENDEDOR', activo: true, creadoEn: '2026-02-10T09:00:00' },
]

type P = [string, string, string, string, number, number, number]
// nombre, categoría, medidas, color, precio, stock, stock mínimo
const catalogo: P[] = [
  ['Centro de entretenimiento Haya', 'Centro de entretenimiento', '150 × 55 × 40 cm', 'Haya / Negro', 389, 9, 3],
  ['Centro de entretenimiento Roble TV 55"', 'Centro de entretenimiento', '180 × 60 × 40 cm', 'Roble', 459, 4, 3],
  ['Comedor 4 sillas Masters', 'Comedores', 'Mesa 120 × 75 × 75 cm', 'Blanco / Verde', 899, 5, 2],
  ['Comedor 6 sillas Nórdico', 'Comedores', 'Mesa 160 × 90 × 75 cm', 'Nogal', 1290, 2, 2],
  ['Escritorio Trípode', 'Escritorio', '100 × 50 × 75 cm', 'Roble / Negro', 249, 12, 4],
  ['Escritorio en L Ejecutivo', 'Escritorio', '140 × 120 × 75 cm', 'Wengue', 529, 3, 2],
  ['Silla Masters', 'Sillas', '54 × 56 × 84 cm', 'Verde petróleo', 110, 30, 10],
  ['Silla Eames Trípode', 'Sillas', '46 × 53 × 82 cm', 'Blanco', 100, 22, 10],
  ['Banco triple de espera', 'Sillas', '170 × 60 × 80 cm', 'Azul', 420, 6, 2],
  ['Planchador plegable', 'Planchador', '110 × 33 × 90 cm', 'Gris', 89, 15, 5],
  ['Carpeta unipersonal escolar', 'Carpetas para instituciones', '60 × 45 × 76 cm', 'Haya', 145, 40, 15],
  ['Carpeta bipersonal', 'Carpetas para instituciones', '110 × 45 × 76 cm', 'Haya', 235, 18, 8],
  ['Multitodo desarmable', 'Multitodo', '45 × 35 × 95 cm', 'Verde', 79, 25, 8],
  ['Perchero clásico', 'Percheros', '45 × 45 × 180 cm', 'Marrón', 129, 7, 3],
  ['Ropero 3 puertas', 'Roperos', '120 × 50 × 180 cm', 'Cedro', 699, 4, 2],
  ['Ropero 2 puertas con espejo', 'Roperos', '90 × 50 × 180 cm', 'Blanco', 559, 1, 2],
  ['Zapatera 4 niveles', 'Zapateras', '60 × 30 × 90 cm', 'Wengue', 159, 11, 4],
  ['Cómoda 5 cajones', 'Dormitorio', '80 × 40 × 110 cm', 'Blanco / Roble', 389, 6, 2],
  ['Velador 2 cajones', 'Dormitorio', '45 × 35 × 50 cm', 'Roble', 129, 0, 4],
  ['Repostero de cocina 1.20 m', 'Cocina', '120 × 45 × 180 cm', 'Blanco', 649, 3, 2],
]

const clientesBase: [Cliente['tipoDoc'], string, string, string, string, string][] = [
  ['DNI', '45871236', 'María Fernanda López Ruiz', '987 654 321', 'Los Olivos', 'Av. Carlos Izaguirre 1250'],
  ['DNI', '70214589', 'Carlos Alberto Huamán Soto', '956 112 487', 'San Martín de Porres', 'Jr. Las Begonias 340'],
  ['RUC', '20604512378', 'I.E.P. San Gabriel S.A.C.', '01 528 7744', 'Comas', 'Av. Túpac Amaru 4120'],
  ['DNI', '41258963', 'Rosa Elvira Chávez Medina', '945 778 120', 'Independencia', 'Calle Los Sauces 155'],
  ['DNI', '72369014', 'Kevin Andrés Torres Vega', '912 334 556', 'Puente Piedra', 'Mz. B Lt. 12 Asoc. Santa Rosa'],
  ['DNI', '46325871', 'Patricia Gómez Salazar', '998 220 145', 'Arequipa', 'Calle Mercaderes 410'],
  ['RUC', '20553147896', 'Clínica Dental Sonrisa E.I.R.L.', '01 485 3321', 'Los Olivos', 'Av. Antúnez de Mayolo 820'],
  ['DNI', '43102587', 'Luis Miguel Rojas Paz', '934 551 870', 'Trujillo', 'Av. España 1580'],
  ['DNI', '75896321', 'Andrea Valeria Campos Ríos', '967 448 102', 'Surco', 'Calle Monte Rosa 233'],
  ['DNI', '40789512', 'Julio César Mendoza Flores', '988 774 223', 'Callao', 'Av. Colonial 2950'],
  ['CE', '001245789', 'Daniela Pérez Contreras', '924 663 117', 'San Miguel', 'Av. La Marina 2210'],
  ['DNI', '47125896', 'Hugo Ernesto Vargas León', '951 207 338', 'Cusco', 'Av. El Sol 640'],
]

const metodos: MetodoPago[] = ['EFECTIVO', 'YAPE', 'PLIN', 'TRANSFERENCIA', 'TARJETA']

export function crearBaseDemo(): Database {
  const r = rng(20261204)
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]
  const hoy = new Date()
  const diasAtras = (d: number, h = 10) => {
    const x = new Date(hoy)
    x.setDate(x.getDate() - d)
    x.setHours(h, Math.floor(r() * 60), 0, 0)
    return x.toISOString()
  }

  const productos: Producto[] = catalogo.map((p, i) => ({
    id: `p-${i + 1}`,
    codigo: `CMD-${pad(i + 1, 3)}`,
    nombre: p[0],
    categoria: p[1],
    descripcion: `${p[0]} fabricado en melamina de 18 mm con cantos PVC.`,
    medidas: p[2],
    color: p[3],
    precio: p[4],
    stock: p[5],
    stockMinimo: p[6],
    activo: true,
  }))

  const clientes: Cliente[] = clientesBase.map((c, i) => ({
    id: `c-${i + 1}`,
    tipoDoc: c[0],
    numDoc: c[1],
    nombre: c[2],
    telefono: c[3],
    distrito: c[4],
    direccion: c[5],
    email: '',
    notas: i === 2 ? 'Compra mobiliario escolar cada inicio de año.' : '',
    creadoEn: diasAtras(200 - i * 7),
  }))

  const vendedores = usuarios.filter((u) => u.rol === 'VENDEDOR')
  const movimientos: MovimientoInventario[] = []
  const ventas: Venta[] = []
  let nVenta = 0
  const canales: Canal[] = ['TIENDA', 'TIENDA', 'TIENDA', 'WHATSAPP', 'WHATSAPP', 'TELEFONO', 'WEB', 'WEB']

  // Ventas históricas de los últimos ~6 meses (ya confirmadas)
  for (let d = 175; d >= 1; d -= 1 + Math.floor(r() * 4)) {
    const canal = pick(canales)
    const cliente = pick(clientes)
    const vendedor = pick(vendedores)
    const nItems = 1 + Math.floor(r() * 2)
    const items = Array.from({ length: nItems }, () => {
      const p = pick(productos)
      return { productoId: p.id, cantidad: p.categoria.startsWith('Carpetas') ? 10 + Math.floor(r() * 20) : 1 + Math.floor(r() * 2), precioUnit: p.precio }
    }).filter((it, idx, arr) => arr.findIndex((x) => x.productoId === it.productoId) === idx)
    const total = round2(items.reduce((s, it) => s + it.cantidad * it.precioUnit, 0))
    const destino = canal === 'WEB' && cliente.distrito.match(/Arequipa|Trujillo|Cusco/) ? 'PROVINCIA' : 'LIMA'
    const f = diasAtras(d, 9 + Math.floor(r() * 9))
    nVenta++
    const pagos = canal === 'WEB' && destino === 'LIMA'
      ? [
          { id: `pg-${nVenta}-a`, fecha: f, monto: round2(total * 0.8), metodo: 'TRANSFERENCIA' as const, tipo: 'ABONO' as const, nroOperacion: String(100000 + nVenta), estado: 'VALIDADO' as const, registradoPor: vendedor.id, validadoPor: vendedor.id },
          { id: `pg-${nVenta}-s`, fecha: f, monto: round2(total - round2(total * 0.8)), metodo: 'EFECTIVO' as const, tipo: 'SALDO' as const, nroOperacion: '', estado: 'VALIDADO' as const, registradoPor: vendedor.id, validadoPor: vendedor.id, observacion: 'Saldo cobrado contra entrega' },
        ]
      : [{ id: `pg-${nVenta}`, fecha: f, monto: total, metodo: canal === 'WEB' ? 'TRANSFERENCIA' as const : pick(metodos), tipo: 'PAGO_TOTAL' as const, nroOperacion: '', estado: 'VALIDADO' as const, registradoPor: vendedor.id, validadoPor: vendedor.id }]
    const v: Venta = {
      id: `v-${nVenta}`,
      numero: `V-${pad(nVenta)}`,
      fecha: f,
      fechaConfirmacion: f,
      clienteId: cliente.id,
      vendedorId: vendedor.id,
      canal,
      origen: 'CATALOGO',
      items,
      descuento: 0,
      total,
      destino,
      direccionEntrega: `${cliente.direccion}, ${cliente.distrito}`,
      pagos,
      estado: 'CONFIRMADA',
      stockDescontado: true,
      comprobanteSunat: `B001-${pad(1000 + nVenta, 6)}`,
      notas: '',
    }
    ventas.push(v)
    for (const it of items) {
      movimientos.push({ id: `m-${v.id}-${it.productoId}`, fecha: f, productoId: it.productoId, tipo: 'VENTA', cantidad: -it.cantidad, stockResultante: 0, motivo: `Venta ${v.numero}`, usuarioId: vendedor.id, referencia: v.id })
    }
  }

  // Cotizaciones a medida
  const cotizaciones: Cotizacion[] = [
    { tipoMueble: 'Closet empotrado', descripcion: 'Closet de piso a techo con 4 puertas corredizas', ancho: 240, alto: 250, profundidad: 60, material: 'Melamina 18 mm Pelíkano', color: 'Blanco nieve', especificaciones: 'Riel de aluminio, 2 cajoneras internas, barra para colgar doble y zapatera inferior.', precioAcordado: 2850, plazoEntregaDias: 15, estado: 'EN_EVALUACION' as const, dias: 2, cli: 0, ven: 0, canal: 'WHATSAPP' as const },
    { tipoMueble: 'Mueble de cocina', descripcion: 'Reposteros altos y bajos en L', ancho: 320, alto: 220, profundidad: 55, material: 'Melamina 18 mm hidrófuga', color: 'Gris grafito / Roble', especificaciones: 'Tablero postformado, bisagras cierre lento, espacio para cocina de 4 hornillas.', precioAcordado: 4200, plazoEntregaDias: 20, estado: 'ACEPTADA' as const, dias: 5, cli: 3, ven: 1, canal: 'TIENDA' as const },
    { tipoMueble: 'Módulo de recepción', descripcion: 'Counter de recepción para clínica', ancho: 200, alto: 110, profundidad: 70, material: 'Melamina 18 mm + vidrio templado 8 mm', color: 'Blanco / Azul', especificaciones: 'Logo en vinil frontal, pasacables y cajón con llave.', precioAcordado: 1950, plazoEntregaDias: 12, estado: 'CONVERTIDA' as const, dias: 30, cli: 6, ven: 2, canal: 'TELEFONO' as const },
    { tipoMueble: 'Biblioteca', descripcion: 'Biblioteca modular para sala', ancho: 180, alto: 200, profundidad: 35, material: 'Melamina 18 mm', color: 'Nogal', especificaciones: '6 repisas regulables y 2 puertas inferiores.', precioAcordado: 980, plazoEntregaDias: 10, estado: 'RECHAZADA' as const, dias: 40, cli: 8, ven: 0, canal: 'WHATSAPP' as const },
    { tipoMueble: 'Escritorio a medida', descripcion: 'Escritorio gamer con repisas laterales', ancho: 160, alto: 75, profundidad: 65, material: 'Melamina 25 mm', color: 'Negro', especificaciones: 'Cajonera de 3 cajones, soporte para CPU y pasacables.', precioAcordado: 720, plazoEntregaDias: 8, estado: 'EN_EVALUACION' as const, dias: 1, cli: 4, ven: 2, canal: 'TIENDA' as const },
  ].map((c, i) => ({
    id: `ct-${i + 1}`,
    numero: `CT-${pad(i + 1)}`,
    fecha: diasAtras(c.dias),
    clienteId: clientes[c.cli].id,
    vendedorId: vendedores[c.ven].id,
    canal: c.canal,
    tipoMueble: c.tipoMueble,
    descripcion: c.descripcion,
    ancho: c.ancho,
    alto: c.alto,
    profundidad: c.profundidad,
    material: c.material,
    color: c.color,
    especificaciones: c.especificaciones,
    precioAcordado: c.precioAcordado,
    plazoEntregaDias: c.plazoEntregaDias,
    estado: c.estado,
  }))

  // Venta generada desde la cotización convertida (no afecta stock)
  const ctConv = cotizaciones[2]
  nVenta++
  const vCt: Venta = {
    id: `v-${nVenta}`, numero: `V-${pad(nVenta)}`, fecha: diasAtras(28), fechaConfirmacion: diasAtras(28),
    clienteId: ctConv.clienteId, vendedorId: ctConv.vendedorId, canal: ctConv.canal, origen: 'COTIZACION', cotizacionId: ctConv.id,
    items: [], descuento: 0, total: ctConv.precioAcordado, destino: 'LIMA', direccionEntrega: 'Av. Antúnez de Mayolo 820, Los Olivos',
    pagos: [{ id: 'pg-ct-1', fecha: diasAtras(28), monto: 1000, metodo: 'TRANSFERENCIA', tipo: 'ABONO', nroOperacion: '558741', estado: 'VALIDADO', registradoPor: ctConv.vendedorId, validadoPor: ctConv.vendedorId }],
    estado: 'CONFIRMADA', stockDescontado: false, comprobanteSunat: '', notas: 'Pedido personalizado: saldo al recoger.',
  }
  ventas.push(vCt)
  ctConv.ventaId = vCt.id

  // Solicitudes web pendientes de validar abono
  const pendientes: [number, number, Venta['destino'], number, boolean][] = [
    [5, 2, 'PROVINCIA', 0, true], // abono registrado por validar
    [0, 6, 'LIMA', 1, true],
    [9, 4, 'LIMA', 0, false], // sin abono aún
  ]
  for (const [cli, prod, destino, dias, conAbono] of pendientes) {
    const p = productos[prod]
    const total = p.precio
    const req = destino === 'LIMA' ? 0.8 : 1
    nVenta++
    const vend = vendedores[nVenta % vendedores.length]
    ventas.push({
      id: `v-${nVenta}`, numero: `V-${pad(nVenta)}`, fecha: diasAtras(dias, 11), clienteId: clientes[cli].id, vendedorId: vend.id,
      canal: 'WEB', origen: 'CATALOGO', items: [{ productoId: p.id, cantidad: 1, precioUnit: p.precio }], descuento: 0, total,
      destino, direccionEntrega: `${clientes[cli].direccion}, ${clientes[cli].distrito}`,
      pagos: conAbono ? [{ id: `pg-w-${nVenta}`, fecha: diasAtras(dias, 12), monto: round2(total * req), metodo: 'TRANSFERENCIA', tipo: 'ABONO', nroOperacion: String(780000 + nVenta), estado: 'POR_VALIDAR', registradoPor: vend.id }] : [],
      estado: 'PENDIENTE', stockDescontado: false, comprobanteSunat: '', notas: 'Pedido recibido desde el formulario de la página web.',
    })
  }

  // Proformas de catálogo
  const proformas: Proforma[] = [
    { cli: 2, ven: 1, canal: 'TELEFONO' as const, items: [[10, 30], [11, 10]], dias: 3, estado: 'VIGENTE' as const, desc: 300 },
    { cli: 0, ven: 0, canal: 'TIENDA' as const, items: [[2, 1]], dias: 1, estado: 'VIGENTE' as const, desc: 0 },
    { cli: 9, ven: 2, canal: 'WHATSAPP' as const, items: [[14, 1], [16, 1]], dias: 12, estado: 'VENCIDA' as const, desc: 0 },
    { cli: 1, ven: 0, canal: 'WHATSAPP' as const, items: [[0, 1], [6, 2]], dias: 6, estado: 'VIGENTE' as const, desc: 20 },
  ].map((p, i) => ({
    id: `pf-${i + 1}`,
    numero: `PF-${pad(i + 1)}`,
    fecha: diasAtras(p.dias),
    clienteId: clientes[p.cli].id,
    vendedorId: vendedores[p.ven].id,
    canal: p.canal,
    items: p.items.map(([pi, q]) => ({ productoId: productos[pi].id, cantidad: q, precioUnit: productos[pi].precio })),
    descuento: p.desc,
    validezDias: 7,
    notas: '',
    estado: p.estado,
  }))

  // Movimientos de entrada iniciales y cálculo de stock resultante
  movimientos.sort((a, b) => a.fecha.localeCompare(b.fecha))
  const stockFinal = new Map(productos.map((p) => [p.id, p.stock]))
  const vendido = new Map<string, number>()
  for (const m of movimientos) vendido.set(m.productoId, (vendido.get(m.productoId) ?? 0) - m.cantidad)
  const iniciales: MovimientoInventario[] = productos.map((p) => {
    const inicial = (stockFinal.get(p.id) ?? 0) + (vendido.get(p.id) ?? 0)
    return { id: `m-ini-${p.id}`, fecha: diasAtras(180, 8), productoId: p.id, tipo: 'ENTRADA', cantidad: inicial, stockResultante: inicial, motivo: 'Inventario inicial (migración desde Excel)', usuarioId: 'u-admin' }
  })
  const corriente = new Map(iniciales.map((m) => [m.productoId, m.cantidad]))
  for (const m of movimientos) {
    const s = (corriente.get(m.productoId) ?? 0) + m.cantidad
    corriente.set(m.productoId, s)
    m.stockResultante = s
  }

  return {
    version: DB_VERSION,
    empresa: {
      id: 'emp-cmd',
      codigo: 'consorcio-diaz',
      razonSocial: 'Consorcio Metálicos Díaz S.R.Ltda.',
      nombreComercial: 'Consorcio Metálicos Díaz',
      ruc: '20512345678',
      direccion: 'Av. Gerardo Unger 5501, Urb. Industrial Infantas, Los Olivos, Lima',
      telefono: '01 555 0101',
      plan: 'PYME',
    },
    usuarios,
    clientes,
    productos,
    movimientos: [...iniciales, ...movimientos],
    proformas,
    cotizaciones,
    ventas,
    auditoria: [
      { id: 'a-1', fecha: diasAtras(180, 8), usuarioId: 'u-admin', accion: 'Migración de datos', modulo: 'Productos e inventario', detalle: 'Carga inicial de catálogo, clientes y stock desde Excel.' },
    ],
    seq: { venta: nVenta, proforma: proformas.length, cotizacion: cotizaciones.length, producto: productos.length },
  }
}
