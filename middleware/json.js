import { SolicitudInvalida } from "../modelos/solicitud-invalida.js";

export function json(respuesta, estado, cuerpo) {
  respuesta.writeHead(estado, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  respuesta.end(JSON.stringify(cuerpo));
}

export async function leerJson(peticion) {
  if (peticion.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw Object.assign(new SolicitudInvalida("Envía los datos en formato JSON."), { estado: 415 });
  }
  const limite = 64_000;
  const demasiadoGrande = () => Object.assign(new SolicitudInvalida("La solicitud supera el tamaño permitido."), { estado: 413 });
  if (Number(peticion.headers["content-length"]) > limite) throw demasiadoGrande();
  const partes = [];
  let bytes = 0;
  for await (const parte of peticion) {
    bytes += Buffer.byteLength(parte);
    if (bytes > limite) throw demasiadoGrande();
    partes.push(Buffer.isBuffer(parte) ? parte : Buffer.from(parte));
  }
  let datos;
  try {
    datos = JSON.parse(Buffer.concat(partes).toString("utf8"));
  } catch {
    throw new SolicitudInvalida("Los datos de la solicitud no son válidos.");
  }
  if (datos === null || Array.isArray(datos) || typeof datos !== "object") {
    throw new SolicitudInvalida("El cuerpo debe ser un objeto JSON.");
  }
  return datos;
}
