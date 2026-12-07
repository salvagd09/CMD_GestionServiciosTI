package pe.consorciodiaz.gestorventas.cobranza;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/** Redacta el correo de recordatorio de cobro que recibe cada vendedor. */
public final class MensajeRecordatorio {

  public record Mensaje(String asunto, String cuerpo) {}

  private MensajeRecordatorio() {}

  static String soles(BigDecimal monto) {
    NumberFormat f = NumberFormat.getNumberInstance(Locale.forLanguageTag("es-PE"));
    f.setMinimumFractionDigits(2);
    f.setMaximumFractionDigits(2);
    return "S/ " + f.format(monto.setScale(2, RoundingMode.HALF_UP));
  }

  public static Mensaje para(List<RecordatorioPendiente> recordatorios) {
    if (recordatorios.isEmpty()) throw new IllegalArgumentException("No hay recordatorios para notificar.");
    RecordatorioPendiente primero = recordatorios.getFirst();
    BigDecimal total = recordatorios.stream().map(RecordatorioPendiente::saldo).reduce(BigDecimal.ZERO, BigDecimal::add);

    StringBuilder cuerpo = new StringBuilder()
        .append("Hola, ").append(primero.vendedorNombre().split(" ")[0]).append(":\n\n")
        .append("Tienes ").append(recordatorios.size()).append(recordatorios.size() == 1 ? " venta" : " ventas")
        .append(" con saldo pendiente de cobro (total ").append(soles(total)).append("):\n\n");

    recordatorios.stream()
        .sorted(Comparator.comparingInt(RecordatorioPendiente::diasPendiente).reversed())
        .forEach(r -> cuerpo.append("  • ").append(r.numeroVenta()).append(" · ").append(r.cliente())
            .append(r.telefonoCliente().isBlank() ? "" : " (" + r.telefonoCliente() + ")")
            .append(" · saldo ").append(soles(r.saldo()))
            .append(" · ").append(r.diasPendiente()).append(r.diasPendiente() == 1 ? " día" : " días")
            .append(r.contraEntrega() ? " · cobrar contra entrega" : "")
            .append('\n'));

    cuerpo.append("\nRegistra el cobro en Pagos y saldos → Saldos por cobrar, o marca el recordatorio como ")
        .append("gestionado si ya coordinaste con el cliente.\n\n")
        .append("— Sistema gestor de ventas · ").append(primero.empresa()).append('\n');

    String asunto = "Recordatorio de cobro: " + recordatorios.size()
        + (recordatorios.size() == 1 ? " venta" : " ventas") + " con saldo pendiente (" + soles(total) + ")";
    return new Mensaje(asunto, cuerpo.toString());
  }
}
