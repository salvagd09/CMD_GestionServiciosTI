# Backend · Sistema gestor de ventas (Spring Boot)

Capa de aplicación del monolito modular propuesto en el proyecto. Usa la **misma base PostgreSQL de
Supabase** que el frontend y ejecuta las tareas programadas del sistema:

| Tarea | Cuándo (hora de Lima) | Qué hace |
|---|---|---|
| `vencer-proformas` | Todos los días, 00:05 | Marca como **VENCIDA** cada proforma vigente cuyo plazo de validez pasó y lo registra en la auditoría. No toca el stock. |
| `recordar-saldos` | Lunes a sábado, 08:00 | Crea un **recordatorio de cobro** por cada venta confirmada con saldo pendiente (de al menos 2 días), actualiza los abiertos y cierra los de ventas ya pagadas o anuladas. Opcionalmente envía un correo a cada vendedor con sus saldos. |

Los recordatorios aparecen en la app en **Pagos y saldos → Recordatorios de cobro**: el vendedor ve
los suyos y el administrador los de toda la empresa. «Gestionado» cierra el recordatorio; si la venta
sigue con saldo, se vuelve a recordar a los 3 días.

## Estructura (monolito modular)

```
src/main/java/pe/consorciodiaz/gestorventas/
├─ proformas/   VencimientoProformasServicio      módulo Proformas
├─ cobranza/    RecordatorioSaldosServicio         módulo Pagos y saldos
│               NotificadorCorreo, MensajeRecordatorio
├─ tareas/      PlanificadorTareas (@Scheduled)    planificación y ejecución
│               TareasController (API manual)
└─ compartido/  Auditoria, BitacoraTareas,         controles transversales
                TareasProperties
```

- **Persistencia:** JDBC (`JdbcClient`) sobre PostgreSQL de Supabase. Cada tarea corre en una transacción.
- **Auditoría:** cada acción se registra en la tabla `auditoria` con usuario «Sistema».
- **Bitácora:** cada ejecución (inicio, fin, éxito, filas, detalle o error) queda en `ejecuciones_tarea`.
- **Recuperación:** al arrancar, ejecuta las tareas que no corrieron en las últimas 20 horas
  (útil si el hosting gratuito apaga el servidor por inactividad).

## Requisitos

- Java 21 o superior (probado con Java 25). Maven no hace falta: se usa el *wrapper* `mvnw`.
- Haber ejecutado en Supabase `supabase/01_esquema.sql` y **`supabase/03_tareas_programadas.sql`**.

## Configuración

Copia `.env.example` como `.env` (este archivo no se sube a git) y completa:

- `DB_URL`, `DB_USER`, `DB_PASSWORD`: en Supabase, botón **Connect → Connection string → JDBC →
  Session pooler**. El usuario tiene la forma `postgres.<referencia-del-proyecto>` y la contraseña es
  la de la base de datos (no la clave anon).
- `TAREAS_API_KEY`: clave para ejecutar las tareas a mano.
- `MAIL_*` (opcional): servidor SMTP para enviar los recordatorios por correo. Sin él, los
  recordatorios solo se ven en la app.

> El backend se conecta con el usuario `postgres`, que no pasa por las políticas RLS: es un proceso de
> sistema que trabaja para todas las empresas. Guarda esas credenciales solo en el servidor.

## Ejecutar

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

O compilar y ejecutar el `.jar`:

```powershell
.\mvnw.cmd package
java -jar target\gestor-ventas-backend-0.1.0.jar
```

## Ejecutar una tarea a mano (pruebas o demostración)

```powershell
curl.exe -X POST -H "X-Api-Key: tu-clave" http://localhost:8080/api/tareas/vencer-proformas
curl.exe -X POST -H "X-Api-Key: tu-clave" http://localhost:8080/api/tareas/recordar-saldos
curl.exe -H "X-Api-Key: tu-clave" http://localhost:8080/api/tareas/ejecuciones
```

Estado del servicio: `GET http://localhost:8080/actuator/health`.

Los horarios y plazos se cambian en `src/main/resources/application.yml` (`tareas.*`).

## Desplegar en Render

El backend se despliega como un **Web Service** aparte del frontend, usando el `Dockerfile` de esta carpeta.

1. En Render: **New → Web Service** → conecta el repositorio.
2. Configura:
   - **Root Directory:** `backend`
   - **Language / Runtime:** `Docker` (Render detecta el `Dockerfile`)
   - **Branch:** la rama que tenga esta carpeta (`main` después de fusionar el PR)
   - **Health Check Path:** `/actuator/health`
3. En **Environment** agrega las mismas variables de tu `.env`: `DB_URL`, `DB_USER`, `DB_PASSWORD`,
   `TAREAS_API_KEY` (y `MAIL_*` si usas correo). `PORT` lo pone Render; no lo agregues.
4. **Create Web Service.** La primera compilación tarda unos minutos.

Prueba: `https://<tu-servicio>.onrender.com/actuator/health` debe responder `{"status":"UP"}`.

**Plan gratuito:** el servicio se duerme tras 15 minutos sin visitas y, dormido, no ejecuta las tareas
de las 00:05 y 08:00. Al despertar se pone al día solo (tareas sin ejecutar en las últimas 20 horas).
Para que corran a su hora, programa en un servicio gratuito como [cron-job.org](https://cron-job.org)
dos llamadas `POST` con la cabecera `X-Api-Key`:

| Hora (Lima) | URL |
|---|---|
| 00:05 todos los días | `https://<tu-servicio>.onrender.com/api/tareas/vencer-proformas` |
| 08:00 lunes a sábado | `https://<tu-servicio>.onrender.com/api/tareas/recordar-saldos` |

Si el servicio estaba dormido, la primera llamada puede tardar hasta ~1 minuto en responder mientras arranca.
