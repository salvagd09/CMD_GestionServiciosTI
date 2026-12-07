package pe.consorciodiaz.gestorventas.cobranza;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import pe.consorciodiaz.gestorventas.compartido.TareasProperties;

/**
 * Envía por correo, a cada vendedor, sus recordatorios de cobro aún no notificados.
 * Solo funciona si se configuró SMTP (MAIL_HOST); si no, los recordatorios se ven
 * únicamente dentro de la aplicación.
 */
@Component
public class NotificadorCorreo {

  private static final Logger log = LoggerFactory.getLogger(NotificadorCorreo.class);

  private final JdbcClient jdbc;
  private final ObjectProvider<JavaMailSender> correo;
  private final TareasProperties props;
  private final boolean configurado;

  public NotificadorCorreo(JdbcClient jdbc, ObjectProvider<JavaMailSender> correo, TareasProperties props,
                           @Value("${spring.mail.host:}") String host) {
    this.jdbc = jdbc;
    this.correo = correo;
    this.props = props;
    this.configurado = !host.isBlank();
  }

  public boolean habilitado() {
    return configurado && correo.getIfAvailable() != null;
  }

  /** Devuelve la cantidad de correos enviados. */
  public int enviarPendientes() {
    if (!habilitado()) return 0;
    JavaMailSender sender = correo.getObject();

    List<RecordatorioPendiente> pendientes = jdbc.sql("""
        select r.id, r.vendedor_id, u.nombre as vendedor_nombre, u.email as vendedor_email,
               e.nombre_comercial as empresa, v.numero, c.nombre as cliente, c.telefono,
               r.saldo, r.dias_pendiente, (v.canal = 'WEB' and v.destino = 'LIMA') as contra_entrega
          from recordatorios_cobro r
          join ventas v   on v.id = r.venta_id
          join clientes c on c.id = v.cliente_id
          join perfiles u on u.id = r.vendedor_id
          join empresas e on e.id = r.empresa_id
         where r.atendido_en is null and r.notificado_en is null and u.activo
        """)
        .query((rs, i) -> new RecordatorioPendiente(rs.getObject("id", UUID.class), rs.getObject("vendedor_id", UUID.class),
            rs.getString("vendedor_nombre"), rs.getString("vendedor_email"), rs.getString("empresa"), rs.getString("numero"),
            rs.getString("cliente"), rs.getString("telefono"), rs.getBigDecimal("saldo"), rs.getInt("dias_pendiente"),
            rs.getBoolean("contra_entrega")))
        .list();

    Map<UUID, List<RecordatorioPendiente>> porVendedor = new LinkedHashMap<>();
    pendientes.forEach(r -> porVendedor.computeIfAbsent(r.vendedorId(), k -> new java.util.ArrayList<>()).add(r));

    int enviados = 0;
    for (List<RecordatorioPendiente> lista : porVendedor.values()) {
      MensajeRecordatorio.Mensaje m = MensajeRecordatorio.para(lista);
      SimpleMailMessage correoVendedor = new SimpleMailMessage();
      correoVendedor.setFrom(props.saldos().correoRemitente());
      correoVendedor.setTo(lista.getFirst().vendedorEmail());
      correoVendedor.setSubject(m.asunto());
      correoVendedor.setText(m.cuerpo());
      try {
        sender.send(correoVendedor);
        jdbc.sql("update recordatorios_cobro set notificado_en = now() where id in (:ids)")
            .param("ids", lista.stream().map(RecordatorioPendiente::id).toList())
            .update();
        enviados++;
      } catch (MailException e) {
        // Se reintentará en la próxima ejecución (notificado_en sigue vacío)
        log.warn("No se pudo enviar el recordatorio a {}: {}", lista.getFirst().vendedorEmail(), e.getMessage());
      }
    }
    return enviados;
  }
}
