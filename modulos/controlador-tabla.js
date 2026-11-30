import { error, objeto } from './validacion.js';

export function crearControladorTabla(modelo) {
  function claveDeRuta(segmentos) {
    try {
      return Object.fromEntries(modelo.claves.map((campo, i) => [campo, decodeURIComponent(segmentos[i])]));
    } catch {
      throw error('La URL contiene un identificador inválido.');
    }
  }

  return {
    listar(api, _datos, peticion, usuario) {
      const parametros = new URL(peticion.url, 'http://localhost').searchParams;
      return api.listarTabla(modelo.nombre, Object.fromEntries(parametros), usuario);
    },
    obtener(api, _datos, _peticion, usuario, segmentos) {
      return api.obtenerFilaTabla(modelo.nombre, claveDeRuta(segmentos), usuario);
    },
    async crear(api, datos, _peticion, usuario, _segmentos, respuesta) {
      const resultado = await api.modificarTabla(modelo.nombre, 'POST', datos, usuario);
      const clave = modelo.claves.map(campo => encodeURIComponent(resultado.fila[campo])).join('/');
      respuesta.setHeader('Location', '/api/v1/admin/tablas/' + modelo.nombre + '/' + clave);
      return resultado;
    },
    editar(api, datos, _peticion, usuario, segmentos) {
      if (segmentos.length) {
        if (!objeto(datos) || Object.hasOwn(datos, 'clave')) throw error('La clave del registro se indica en la URL.');
        datos = { clave: claveDeRuta(segmentos), valores: datos.valores };
      }
      return api.modificarTabla(modelo.nombre, 'PATCH', datos, usuario);
    },
    eliminar(api, datos, _peticion, usuario, segmentos) {
      if (segmentos.length) {
        if (datos !== undefined && (!objeto(datos) || Object.keys(datos).length)) throw error('La clave del registro se indica en la URL.');
        datos = { clave: claveDeRuta(segmentos) };
      }
      return api.modificarTabla(modelo.nombre, 'DELETE', datos, usuario);
    },
  };
}
