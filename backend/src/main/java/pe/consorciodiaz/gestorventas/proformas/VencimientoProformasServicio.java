package pe.consorciodiaz.gestorventas.proformas;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.consorciodiaz.gestorventas.compartido.Auditoria;
import pe.consorciodiaz.gestorventas.compartido.ResultadoTarea;
import pe.consorciodiaz.gestorventas.compartido.TareasProperties;

/**
 * Módulo Proformas: marca como VENCIDA cada proforma VIGENTE cuyo plazo de validez ya pasó.
 * Las proformas no mueven inventario, así que vencerlas no afecta el stock.
 */
@Service
public class VencimientoProformasServicio {

  private static final DateTimeFormatter FECHA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

  record ProformaVencida(UUID id, UUID empresaId, String numero, OffsetDateTime vencio) {}

  private final JdbcClient jdbc;
  private final Auditoria auditoria;
  private final ZoneId zona;

  public VencimientoProformasServicio(JdbcClient jdbc, Auditoria auditoria, TareasProperties props) {
    this.jdbc = jdbc;
    this.auditoria = auditoria;
    this.zona = ZoneId.of(props.zonaHoraria());
  }

  @Transactional
  public ResultadoTarea vencerProformas() {
    List<ProformaVencida> vencidas = jdbc.sql("""
        update proformas
           set estado = 'VENCIDA'
         where estado = 'VIGENTE'
           and fecha + make_interval(days => validez_dias) < now()
        returning id, empresa_id, numero, fecha + make_interval(days => validez_dias) as vencio
        """)
        .query((rs, i) -> new ProformaVencida(rs.getObject("id", UUID.class), rs.getObject("empresa_id", UUID.class),
            rs.getString("numero"), rs.getObject("vencio", OffsetDateTime.class)))
        .list();

    for (ProformaVencida p : vencidas) {
      auditoria.registrar(p.empresaId(), "Vencimiento automático de proforma", "Proformas",
          p.numero() + " · venció el " + p.vencio().atZoneSameInstant(zona).format(FECHA) + " (tarea programada)");
    }
    long empresas = vencidas.stream().map(ProformaVencida::empresaId).distinct().count();
    return new ResultadoTarea(vencidas.size(), vencidas.isEmpty()
        ? "No había proformas por vencer."
        : vencidas.size() + " proforma(s) marcadas como vencidas en " + empresas + " empresa(s).");
  }
}
