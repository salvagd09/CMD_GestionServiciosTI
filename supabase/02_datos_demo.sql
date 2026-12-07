-- =====================================================================
--  Datos iniciales del cliente piloto (ejecutar después de 01_esquema.sql)
--
--  Crea la empresa, las invitaciones de los 4 usuarios, el catálogo y los clientes.
--  Luego, en Supabase → Authentication → Users → "Add user" → "Create new user",
--  crea cada usuario con su correo (marca "Auto Confirm User"). Al crearlo, el
--  trigger de invitaciones genera su perfil con el rol indicado aquí.
--  Usa contraseñas propias: no reutilices las de la demo local.
-- =====================================================================

insert into empresas (codigo, razon_social, nombre_comercial, ruc, direccion, telefono, plan)
values ('consorcio-diaz', 'Consorcio Metálicos Díaz S.R.Ltda.', 'Consorcio Metálicos Díaz', '20512345678',
        'Av. Gerardo Unger 5501, Urb. Industrial Infantas, Los Olivos, Lima', '01 555 0101', 'PYME');

insert into invitaciones (empresa_id, email, nombre, rol)
select e.id, i.email, i.nombre, i.rol::rol_usuario
from empresas e,
     (values ('admin@consorciodiaz.pe',    'Teresa Díaz',     'ADMIN'),
             ('lucia@consorciodiaz.pe',    'Lucía Ramos',     'VENDEDOR'),
             ('jorge@consorciodiaz.pe',    'Jorge Paredes',   'VENDEDOR'),
             ('milagros@consorciodiaz.pe', 'Milagros Quispe', 'VENDEDOR')) as i(email, nombre, rol)
where e.codigo = 'consorcio-diaz';

-- Catálogo (el código CMD-001… lo asigna el trigger, en este orden)
insert into productos (empresa_id, nombre, categoria, medidas, color, precio, stock, stock_minimo)
select e.id, p.nombre, p.categoria, p.medidas, p.color, p.precio, p.stock, p.minimo
from empresas e,
     (values
       (1,  'Centro de entretenimiento Haya',          'Centro de entretenimiento',   '150 × 55 × 40 cm',      'Haya / Negro',    389,  9,  3),
       (2,  'Centro de entretenimiento Roble TV 55"',  'Centro de entretenimiento',   '180 × 60 × 40 cm',      'Roble',           459,  4,  3),
       (3,  'Comedor 4 sillas Masters',                'Comedores',                   'Mesa 120 × 75 × 75 cm', 'Blanco / Verde',  899,  5,  2),
       (4,  'Comedor 6 sillas Nórdico',                'Comedores',                   'Mesa 160 × 90 × 75 cm', 'Nogal',          1290,  2,  2),
       (5,  'Escritorio Trípode',                      'Escritorio',                  '100 × 50 × 75 cm',      'Roble / Negro',   249, 12,  4),
       (6,  'Escritorio en L Ejecutivo',               'Escritorio',                  '140 × 120 × 75 cm',     'Wengue',          529,  3,  2),
       (7,  'Silla Masters',                           'Sillas',                      '54 × 56 × 84 cm',       'Verde petróleo',  110, 30, 10),
       (8,  'Silla Eames Trípode',                     'Sillas',                      '46 × 53 × 82 cm',       'Blanco',          100, 22, 10),
       (9,  'Banco triple de espera',                  'Sillas',                      '170 × 60 × 80 cm',      'Azul',            420,  6,  2),
       (10, 'Planchador plegable',                     'Planchador',                  '110 × 33 × 90 cm',      'Gris',             89, 15,  5),
       (11, 'Carpeta unipersonal escolar',             'Carpetas para instituciones', '60 × 45 × 76 cm',       'Haya',            145, 40, 15),
       (12, 'Carpeta bipersonal',                      'Carpetas para instituciones', '110 × 45 × 76 cm',      'Haya',            235, 18,  8),
       (13, 'Multitodo desarmable',                    'Multitodo',                   '45 × 35 × 95 cm',       'Verde',            79, 25,  8),
       (14, 'Perchero clásico',                        'Percheros',                   '45 × 45 × 180 cm',      'Marrón',          129,  7,  3),
       (15, 'Ropero 3 puertas',                        'Roperos',                     '120 × 50 × 180 cm',     'Cedro',           699,  4,  2),
       (16, 'Ropero 2 puertas con espejo',             'Roperos',                     '90 × 50 × 180 cm',      'Blanco',          559,  1,  2),
       (17, 'Zapatera 4 niveles',                      'Zapateras',                   '60 × 30 × 90 cm',       'Wengue',          159, 11,  4),
       (18, 'Cómoda 5 cajones',                        'Dormitorio',                  '80 × 40 × 110 cm',      'Blanco / Roble',  389,  6,  2),
       (19, 'Velador 2 cajones',                       'Dormitorio',                  '45 × 35 × 50 cm',       'Roble',           129,  0,  4),
       (20, 'Repostero de cocina 1.20 m',              'Cocina',                      '120 × 45 × 180 cm',     'Blanco',          649,  3,  2)
     ) as p(orden, nombre, categoria, medidas, color, precio, stock, minimo)
where e.codigo = 'consorcio-diaz'
order by p.orden;

-- Kardex: stock inicial de cada producto
insert into movimientos_inventario (empresa_id, producto_id, tipo, cantidad, stock_resultante, motivo)
select empresa_id, id, 'ENTRADA', stock, stock, 'Stock inicial (carga de datos)'
from productos where stock > 0;

insert into clientes (empresa_id, tipo_doc, num_doc, nombre, telefono, distrito, direccion)
select e.id, c.tipo::tipo_documento, c.doc, c.nombre, c.tel, c.distrito, c.direccion
from empresas e,
     (values
       ('DNI', '45871236',    'María Fernanda López Ruiz',       '987 654 321', 'Los Olivos',           'Av. Carlos Izaguirre 1250'),
       ('DNI', '70214589',    'Carlos Alberto Huamán Soto',      '956 112 487', 'San Martín de Porres', 'Jr. Las Begonias 340'),
       ('RUC', '20604512378', 'I.E.P. San Gabriel S.A.C.',       '01 528 7744', 'Comas',                'Av. Túpac Amaru 4120'),
       ('DNI', '41258963',    'Rosa Elvira Chávez Medina',       '945 778 120', 'Independencia',        'Calle Los Sauces 155'),
       ('DNI', '72369014',    'Kevin Andrés Torres Vega',        '912 334 556', 'Puente Piedra',        'Mz. B Lt. 12 Asoc. Santa Rosa'),
       ('DNI', '46325871',    'Patricia Gómez Salazar',          '998 220 145', 'Arequipa',             'Calle Mercaderes 410'),
       ('RUC', '20553147896', 'Clínica Dental Sonrisa E.I.R.L.', '01 485 3321', 'Los Olivos',           'Av. Antúnez de Mayolo 820'),
       ('DNI', '43102587',    'Luis Miguel Rojas Paz',           '934 551 870', 'Trujillo',             'Av. España 1580'),
       ('DNI', '75896321',    'Andrea Valeria Campos Ríos',      '967 448 102', 'Surco',                'Calle Monte Rosa 233'),
       ('DNI', '40789512',    'Julio César Mendoza Flores',      '988 774 223', 'Callao',               'Av. Colonial 2950'),
       ('CE',  '001245789',   'Daniela Pérez Contreras',         '924 663 117', 'San Miguel',           'Av. La Marina 2210'),
       ('DNI', '47125896',    'Hugo Ernesto Vargas León',        '951 207 338', 'Cusco',                'Av. El Sol 640')
     ) as c(tipo, doc, nombre, tel, distrito, direccion)
where e.codigo = 'consorcio-diaz';
