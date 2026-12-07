package pe.consorciodiaz.gestorventas.compartido;

import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Control transversal de auditoría: registra en la misma tabla que usa el frontend.
 * Las acciones del backend no tienen usuario (usuario_id = null) y se muestran como "Sistema".
 */
@Component
public class Auditoria {

  private final JdbcClient jdbc;

  public Auditoria(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  public void registrar(UUID empresaId, String accion, String modulo, String detalle) {
    jdbc.sql("""
        insert into auditoria (empresa_id, usuario_id, accion, modulo, detalle)
        values (:empresa, null, :accion, :modulo, :detalle)
        """)
        .param("empresa", empresaId)
        .param("accion", accion)
        .param("modulo", modulo)
        .param("detalle", detalle)
        .update();
  }
}
