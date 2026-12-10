const canalAvisos = "valora_avisos";
const mensajeAviso = "event: aviso\ndata: {}\n\n";

export function crearEmisorAvisos(pool) {
  const suscriptores = new Map();
  let conexion;
  let conexionPendiente;

  function quitarSuscriptor(respuesta) {
    const latido = suscriptores.get(respuesta);
    if (latido) clearInterval(latido);
    suscriptores.delete(respuesta);
  }

  function cerrarConexion(actual, causa) {
    if (conexion?.cliente !== actual) return;
    const estado = conexion;
    conexion = undefined;
    actual.removeListener("notification", estado.notificar);
    actual.removeListener("error", estado.fallar);
    actual.removeListener("end", estado.terminar);
    actual.release(true);

    if (causa) {
      console.error("Se cerró el canal de avisos:", causa.code || causa.name);
    }

    for (const [respuesta, latido] of suscriptores) {
      clearInterval(latido);
      respuesta.end();
    }
    suscriptores.clear();
  }

  async function escuchar() {
    if (conexion) return;
    if (conexionPendiente) return conexionPendiente;

    const intento = (async () => {
      const cliente = await pool.connect();
      const estado = {
        cliente,
        notificar: (aviso) => {
          if (aviso.channel !== canalAvisos) return;
          for (const respuesta of suscriptores.keys()) {
            if (respuesta.destroyed || respuesta.writableEnded) {
              quitarSuscriptor(respuesta);
            } else {
              respuesta.write(mensajeAviso);
            }
          }
        },
        fallar: (causa) => cerrarConexion(cliente, causa),
        terminar: () => cerrarConexion(cliente),
      };
      conexion = estado;
      cliente.on("notification", estado.notificar);
      cliente.on("error", estado.fallar);
      cliente.on("end", estado.terminar);

      try {
        await cliente.query("LISTEN valora_avisos");
        if (conexion?.cliente !== cliente) {
          throw new Error("La conexión al canal de avisos se cerró.");
        }
      } catch (causa) {
        cerrarConexion(cliente, causa);
        throw causa;
      }
    })();

    conexionPendiente = intento;
    try {
      await intento;
    } finally {
      if (conexionPendiente === intento) conexionPendiente = undefined;
    }
  }

  async function suscribir(respuesta) {
    await escuchar();
    if (respuesta.destroyed || respuesta.writableEnded) return;

    respuesta.writeHead(200, {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Accel-Buffering": "no",
    });
    respuesta.flushHeaders();
    respuesta.write("retry: 3000\n: conectado\n\n");

    const latido = setInterval(() => {
      if (respuesta.destroyed || respuesta.writableEnded) {
        quitarSuscriptor(respuesta);
        return;
      }
      respuesta.write(": ping\n\n");
    }, 20000);
    latido.unref();
    suscriptores.set(respuesta, latido);
    respuesta.once("close", () => quitarSuscriptor(respuesta));
  }

  function cerrar() {
    if (conexion) cerrarConexion(conexion.cliente);
  }

  return { suscribir, cerrar };
}
