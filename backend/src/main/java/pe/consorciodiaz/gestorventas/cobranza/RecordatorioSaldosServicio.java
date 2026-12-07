package pe.consorciodiaz.gestorventas.cobranza;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.consorciodiaz.gestorventas.compartido.Auditoria;
import pe.consorciodiaz.gestorventas.compartido.TareasProperties;

/**
 * Módulo Pagos y saldos (cobranza): mantiene un recordatorio abierto por cada venta CONFIRMADA
 * con saldo pendiente y cierra los que ya se pagaron o se anularon.
 *
 * <ul>
 *   <li>Solo se recuerdan ventas con al menos {@code dias-minimos} días de antigüedad.</li>
 *   <li>Si el vendedor marcó el recordatorio como gestionado y la venta sigue con saldo,
 *       se vuelve a recordar después de {@code repetir-cada-dias} días.</li>
 * </ul>
 */
@Service
public class RecordatorioSaldosServicio {

  public record Resultado(int nuevos, int actualizados, int cerrados, BigDecimal saldoNuevos) {}

  private final JdbcClient jdbc;
  private final Auditoria auditoria;
  private final TareasProperties props;

  public RecordatorioSaldosServicio(JdbcClient jdbc, Auditoria auditoria, TareasProperties props) {
    this.jdbc = jdbc;
    this.auditoria = auditoria;
    this.props = props;
  }

  /** Días transcurridos (en hora de Lima) desde la confirmación de la venta. */
  private String diasDesdeVenta() {
    return "((now() at time zone :zona)::date - (coalesce(v.fecha_confirmacion, v.fecha) at time zone :zona)::date)";
  }

  @Transactional
  public Resultado generar() {
    String zona = props.zonaHoraria();

    // 1. Cerrar recordatorios abiertos de ventas ya pagadas o anuladas
    int cerrados = jdbc.sql("""
        update recordatorios_cobro r
           set atendido_en = now(),
               cierre = case when v.estado = 'ANULADA' then 'ANULADA' else 'PAGADO' end
          from v_ventas v
         where v.id = r.venta_id and r.atendido_en is null
           and (v.estado <> 'CONFIRMADA' or v.saldo <= 0.009)
        """).update();

    // 2. Actualizar saldo y antigüedad de los que siguen abiertos (pudo haber pagos parciales)
    int actualizados = jdbc.sql("""
        update recordatorios_cobro r
           set saldo = v.saldo, dias_pendiente = %s, actualizado_en = now()
          from v_ventas v
         where v.id = r.venta_id and r.atendido_en is null
        """.formatted(diasDesdeVenta()))
        .param("zona", zona).update();

    // 3. Crear recordatorios para ventas con saldo que no tienen uno abierto ni gestionado hace poco
    record Nuevo(UUID empresaId, BigDecimal saldo) {}
    List<Nuevo> nuevos = jdbc.sql("""
        insert into recordatorios_cobro (empresa_id, venta_id, vendedor_id, saldo, dias_pendiente)
        select v.empresa_id, v.id, v.vendedor_id, v.saldo, %s
          from v_ventas v
         where v.estado = 'CONFIRMADA'
           and v.saldo > 0.009
           and %s >= :minimos
           and not exists (
                 select 1 from recordatorios_cobro r
                  where r.venta_id = v.id
                    and (r.atendido_en is null or r.atendido_en > now() - make_interval(days => :repetir)))
        returning empresa_id, saldo
        """.formatted(diasDesdeVenta(), diasDesdeVenta()))
        .param("zona", zona)
        .param("minimos", props.saldos().diasMinimos())
        .param("repetir", props.saldos().repetirCadaDias())
        .query((rs, i) -> new Nuevo(rs.getObject("empresa_id", UUID.class), rs.getBigDecimal("saldo")))
        .list();

    // Auditoría: un registro por empresa con el resumen de lo generado
    Map<UUID, BigDecimal> porEmpresa = new LinkedHashMap<>();
    Map<UUID, Integer> cantidad = new LinkedHashMap<>();
    for (Nuevo n : nuevos) {
      porEmpresa.merge(n.empresaId(), n.saldo(), BigDecimal::add);
      cantidad.merge(n.empresaId(), 1, Integer::sum);
    }
    porEmpresa.forEach((empresa, total) -> auditoria.registrar(empresa, "Recordatorios de cobro generados", "Pagos y saldos",
        cantidad.get(empresa) + " venta(s) con saldo pendiente · S/ " + total.setScale(2) + " (tarea programada)"));

    BigDecimal saldoNuevos = nuevos.stream().map(Nuevo::saldo).reduce(BigDecimal.ZERO, BigDecimal::add);
    return new Resultado(nuevos.size(), actualizados, cerrados, saldoNuevos);
  }
}
