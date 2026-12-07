package pe.consorciodiaz.gestorventas.compartido;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** Configuración de las tareas programadas ({@code tareas.*} en application.yml). */
@ConfigurationProperties(prefix = "tareas")
public record TareasProperties(
    @DefaultValue("America/Lima") String zonaHoraria,
    @DefaultValue("") String apiKey,
    @DefaultValue("true") boolean ponerseAlDiaAlIniciar,
    @DefaultValue Proformas proformas,
    @DefaultValue Saldos saldos) {

  public record Proformas(@DefaultValue("0 5 0 * * *") String cron) {}

  public record Saldos(
      @DefaultValue("0 0 8 * * MON-SAT") String cron,
      @DefaultValue("2") int diasMinimos,
      @DefaultValue("3") int repetirCadaDias,
      @DefaultValue("no-responder@gestorventas.pe") String correoRemitente) {}
}
