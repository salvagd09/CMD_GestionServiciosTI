package pe.consorciodiaz.gestorventas.cobranza;

import java.math.BigDecimal;
import java.util.UUID;

/** Recordatorio abierto aún no notificado por correo, con los datos para redactar el mensaje. */
public record RecordatorioPendiente(
    UUID id,
    UUID vendedorId,
    String vendedorNombre,
    String vendedorEmail,
    String empresa,
    String numeroVenta,
    String cliente,
    String telefonoCliente,
    BigDecimal saldo,
    int diasPendiente,
    boolean contraEntrega) {}
