package pe.consorciodiaz.gestorventas.cobranza;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class MensajeRecordatorioTest {

  private final UUID vendedor = UUID.randomUUID();

  private RecordatorioPendiente r(String venta, String saldo, int dias, boolean contraEntrega) {
    return new RecordatorioPendiente(UUID.randomUUID(), vendedor, "Lucía Ramos", "lucia@consorciodiaz.pe",
        "Consorcio Metálicos Díaz", venta, "María López", "987 654 321", new BigDecimal(saldo), dias, contraEntrega);
  }

  @Test
  void resumeLasVentasDelVendedorOrdenadasPorAntiguedad() {
    var m = MensajeRecordatorio.para(List.of(r("V-00010", "250.00", 3, false), r("V-00004", "1250.50", 9, true)));

    assertThat(m.asunto()).isEqualTo("Recordatorio de cobro: 2 ventas con saldo pendiente (S/ 1,500.50)");
    assertThat(m.cuerpo())
        .startsWith("Hola, Lucía:")
        .contains("V-00004 · María López (987 654 321) · saldo S/ 1,250.50 · 9 días · cobrar contra entrega")
        .contains("V-00010 · María López (987 654 321) · saldo S/ 250.00 · 3 días")
        .contains("Consorcio Metálicos Díaz");
    assertThat(m.cuerpo().indexOf("V-00004")).isLessThan(m.cuerpo().indexOf("V-00010"));
  }

  @Test
  void usaSingularConUnaSolaVenta() {
    var m = MensajeRecordatorio.para(List.of(r("V-00001", "80", 1, false)));
    assertThat(m.asunto()).isEqualTo("Recordatorio de cobro: 1 venta con saldo pendiente (S/ 80.00)");
    assertThat(m.cuerpo()).contains("Tienes 1 venta con saldo").contains("· 1 día\n");
  }

  @Test
  void rechazaListaVacia() {
    assertThatThrownBy(() -> MensajeRecordatorio.para(List.of())).isInstanceOf(IllegalArgumentException.class);
  }
}
