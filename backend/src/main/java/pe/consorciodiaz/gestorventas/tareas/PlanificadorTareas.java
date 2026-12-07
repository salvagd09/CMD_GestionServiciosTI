package pe.consorciodiaz.gestorventas.tareas;

import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pe.consorciodiaz.gestorventas.cobranza.NotificadorCorreo;
import pe.consorciodiaz.gestorventas.cobranza.RecordatorioSaldosServicio;
import pe.consorciodiaz.gestorventas.compartido.BitacoraTareas;
import pe.consorciodiaz.gestorventas.compartido.ResultadoTarea;
import pe.consorciodiaz.gestorventas.compartido.TareasProperties;
import pe.consorciodiaz.gestorventas.proformas.VencimientoProformasServicio;

/** Programa las tareas (cron en hora de Lima) y las registra en la bitácora. */
@Component
public class PlanificadorTareas {

  public static final String VENCER_PROFORMAS = "vencer-proformas";
  public static final String RECORDAR_SALDOS = "recordar-saldos";

  private static final Logger log = LoggerFactory.getLogger(PlanificadorTareas.class);

  private final BitacoraTareas bitacora;
  private final VencimientoProformasServicio proformas;
  private final RecordatorioSaldosServicio saldos;
  private final NotificadorCorreo notificador;
  private final TareasProperties props;

  public PlanificadorTareas(BitacoraTareas bitacora, VencimientoProformasServicio proformas,
                            RecordatorioSaldosServicio saldos, NotificadorCorreo notificador, TareasProperties props) {
    this.bitacora = bitacora;
    this.proformas = proformas;
    this.saldos = saldos;
    this.notificador = notificador;
    this.props = props;
  }

  // ------------------------------------------------------------------ ejecuciones

  public ResultadoTarea vencerProformas(String origen) {
    return bitacora.ejecutar(VENCER_PROFORMAS, origen, proformas::vencerProformas);
  }

  public ResultadoTarea recordarSaldos(String origen) {
    return bitacora.ejecutar(RECORDAR_SALDOS, origen, () -> {
      RecordatorioSaldosServicio.Resultado r = saldos.generar();
      int correos = notificador.enviarPendientes();
      String detalle = "%d recordatorio(s) nuevo(s) por %s, %d actualizado(s), %d cerrado(s) por pago o anulación%s."
          .formatted(r.nuevos(), "S/ " + r.saldoNuevos().setScale(2), r.actualizados(), r.cerrados(),
              notificador.habilitado() ? ", " + correos + " correo(s) enviado(s)" : " (correo no configurado)");
      return new ResultadoTarea(r.nuevos(), detalle);
    });
  }

  public ResultadoTarea ejecutar(String tarea, String origen) {
    return switch (tarea) {
      case VENCER_PROFORMAS -> vencerProformas(origen);
      case RECORDAR_SALDOS -> recordarSaldos(origen);
      default -> throw new IllegalArgumentException("Tarea desconocida: " + tarea);
    };
  }

  // ------------------------------------------------------------------ programación

  @Scheduled(cron = "${tareas.proformas.cron}", zone = "${tareas.zona-horaria}")
  void vencerProformasProgramado() {
    ejecutarSinPropagar(VENCER_PROFORMAS, "PROGRAMADA");
  }

  @Scheduled(cron = "${tareas.saldos.cron}", zone = "${tareas.zona-horaria}")
  void recordarSaldosProgramado() {
    ejecutarSinPropagar(RECORDAR_SALDOS, "PROGRAMADA");
  }

  /**
   * Si el servidor estuvo apagado a la hora programada (p. ej. un hosting gratuito que se
   * suspende), al iniciar se ejecutan las tareas que no corrieron en las últimas 20 horas.
   */
  @EventListener(ApplicationReadyEvent.class)
  void ponerseAlDia() {
    if (!props.ponerseAlDiaAlIniciar()) return;
    for (String tarea : new String[] {VENCER_PROFORMAS, RECORDAR_SALDOS}) {
      try {
        if (!bitacora.exitosaDentroDe(tarea, Duration.ofHours(20))) ejecutarSinPropagar(tarea, "INICIO");
      } catch (RuntimeException e) {
        log.error("No se pudo revisar la bitácora de {}: {}", tarea, e.getMessage());
      }
    }
  }

  private void ejecutarSinPropagar(String tarea, String origen) {
    try {
      ejecutar(tarea, origen);
    } catch (BitacoraTareas.TareaEnCurso e) {
      log.info(e.getMessage());
    } catch (RuntimeException e) {
      // El error ya quedó en la bitácora; la próxima ejecución lo reintentará
    }
  }
}
