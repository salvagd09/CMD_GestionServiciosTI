package pe.consorciodiaz.gestorventas;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Capa de aplicación del Sistema gestor de ventas (monolito modular).
 *
 * <p>Módulos:
 * <ul>
 *   <li>{@code proformas}: vencimiento automático de proformas.</li>
 *   <li>{@code cobranza}: recordatorios de saldos pendientes de cobro.</li>
 *   <li>{@code tareas}: planificación, bitácora y ejecución manual de las tareas.</li>
 *   <li>{@code compartido}: controles transversales (auditoría y configuración).</li>
 * </ul>
 * La persistencia es la base PostgreSQL de Supabase (mismo esquema que usa el frontend).
 */
@SpringBootApplication
@EnableScheduling
@ConfigurationPropertiesScan
public class GestorVentasBackendApplication {

  public static void main(String[] args) {
    SpringApplication.run(GestorVentasBackendApplication.class, args);
  }
}
