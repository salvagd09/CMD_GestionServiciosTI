package pe.consorciodiaz.gestorventas.tareas;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pe.consorciodiaz.gestorventas.compartido.BitacoraTareas;
import pe.consorciodiaz.gestorventas.compartido.ResultadoTarea;
import pe.consorciodiaz.gestorventas.compartido.TareasProperties;

/**
 * Ejecución manual de las tareas y consulta de la bitácora (para pruebas, demostraciones o un
 * cron externo). Protegido con la cabecera {@code X-Api-Key}; sin clave configurada responde 404.
 */
@RestController
@RequestMapping("/api/tareas")
public class TareasController {

  private final PlanificadorTareas planificador;
  private final BitacoraTareas bitacora;
  private final byte[] apiKey;

  public TareasController(PlanificadorTareas planificador, BitacoraTareas bitacora, TareasProperties props) {
    this.planificador = planificador;
    this.bitacora = bitacora;
    this.apiKey = props.apiKey().getBytes(StandardCharsets.UTF_8);
  }

  /** Lanzada cuando falta la clave o es incorrecta. */
  static class NoAutorizado extends RuntimeException {}

  /** Lanzada cuando no hay clave configurada: los endpoints no existen. */
  static class Deshabilitado extends RuntimeException {}

  private void autorizar(String clave) {
    if (apiKey.length == 0) throw new Deshabilitado();
    if (clave == null || !MessageDigest.isEqual(apiKey, clave.getBytes(StandardCharsets.UTF_8))) throw new NoAutorizado();
  }

  @PostMapping("/{tarea}")
  public Map<String, Object> ejecutar(@PathVariable String tarea, @RequestHeader(value = "X-Api-Key", required = false) String clave) {
    autorizar(clave);
    ResultadoTarea r = planificador.ejecutar(tarea, "MANUAL");
    return Map.of("tarea", tarea, "filas", r.filas(), "detalle", r.detalle());
  }

  @GetMapping("/ejecuciones")
  public List<BitacoraTareas.Ejecucion> ejecuciones(@RequestHeader(value = "X-Api-Key", required = false) String clave) {
    autorizar(clave);
    return bitacora.ultimas(30);
  }

  @ExceptionHandler(Deshabilitado.class)
  ResponseEntity<Void> deshabilitado() {
    return ResponseEntity.notFound().build();
  }

  @ExceptionHandler(NoAutorizado.class)
  ResponseEntity<Map<String, String>> noAutorizado() {
    return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Clave X-Api-Key inválida."));
  }

  @ExceptionHandler(IllegalArgumentException.class)
  ResponseEntity<Map<String, String>> desconocida(IllegalArgumentException e) {
    return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
  }

  @ExceptionHandler(BitacoraTareas.TareaEnCurso.class)
  ResponseEntity<Map<String, String>> enCurso(BitacoraTareas.TareaEnCurso e) {
    return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
  }

  @ExceptionHandler(DataAccessException.class)
  ResponseEntity<Map<String, String>> baseDeDatos(DataAccessException e) {
    return ResponseEntity.internalServerError().body(Map.of("error", "Error de base de datos: " + e.getMostSpecificCause().getMessage()));
  }
}
