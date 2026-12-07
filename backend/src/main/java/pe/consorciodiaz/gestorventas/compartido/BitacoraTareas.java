package pe.consorciodiaz.gestorventas.compartido;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Bitácora de ejecuciones (tabla {@code ejecuciones_tarea}): registra inicio, fin, resultado y
 * errores de cada tarea, e impide que una misma tarea se ejecute dos veces a la vez.
 */
@Component
public class BitacoraTareas {

  private static final Logger log = LoggerFactory.getLogger(BitacoraTareas.class);

  public record Ejecucion(long id, String tarea, String origen, OffsetDateTime inicio, OffsetDateTime fin,
                          Boolean exito, int filas, String detalle) {}

  /** La tarea ya se está ejecutando (p. ej. la programada coincidió con una manual). */
  public static class TareaEnCurso extends RuntimeException {
    public TareaEnCurso(String tarea) {
      super("La tarea " + tarea + " ya se está ejecutando.");
    }
  }

  private final JdbcClient jdbc;
  private final Map<String, ReentrantLock> candados = new ConcurrentHashMap<>();

  public BitacoraTareas(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  public ResultadoTarea ejecutar(String tarea, String origen, Supplier<ResultadoTarea> accion) {
    ReentrantLock candado = candados.computeIfAbsent(tarea, t -> new ReentrantLock());
    if (!candado.tryLock()) throw new TareaEnCurso(tarea);
    try {
      long id = jdbc.sql("insert into ejecuciones_tarea (tarea, origen) values (:tarea, :origen) returning id")
          .param("tarea", tarea).param("origen", origen)
          .query(Long.class).single();
      try {
        ResultadoTarea r = accion.get();
        cerrar(id, true, r.filas(), r.detalle());
        log.info("Tarea {} ({}) completada: {}", tarea, origen, r.detalle());
        return r;
      } catch (RuntimeException e) {
        cerrar(id, false, 0, String.valueOf(e.getMessage()));
        log.error("Tarea {} ({}) falló", tarea, origen, e);
        throw e;
      }
    } finally {
      candado.unlock();
    }
  }

  private void cerrar(long id, boolean exito, int filas, String detalle) {
    jdbc.sql("update ejecuciones_tarea set fin = now(), exito = :exito, filas = :filas, detalle = :detalle where id = :id")
        .param("exito", exito).param("filas", filas).param("detalle", detalle).param("id", id)
        .update();
  }

  /** ¿Hubo una ejecución exitosa de la tarea dentro del intervalo indicado? */
  public boolean exitosaDentroDe(String tarea, Duration intervalo) {
    return jdbc.sql("""
        select exists (select 1 from ejecuciones_tarea
                       where tarea = :tarea and exito and inicio > now() - make_interval(secs => :segundos))
        """)
        .param("tarea", tarea).param("segundos", intervalo.toSeconds())
        .query(Boolean.class).single();
  }

  public List<Ejecucion> ultimas(int cantidad) {
    return jdbc.sql("select * from ejecuciones_tarea order by inicio desc limit :n")
        .param("n", cantidad)
        .query((rs, i) -> new Ejecucion(rs.getLong("id"), rs.getString("tarea"), rs.getString("origen"),
            rs.getObject("inicio", OffsetDateTime.class), rs.getObject("fin", OffsetDateTime.class),
            (Boolean) rs.getObject("exito"), rs.getInt("filas"), rs.getString("detalle")))
        .list();
  }
}
