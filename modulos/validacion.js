import { SolicitudInvalida } from '../modelos/solicitud-invalida.js';
import { imagenValida } from '../lib/cart.js';

export const error = (mensaje, estado = 400) => Object.assign(new SolicitudInvalida(mensaje), { estado });
export const objeto = valor => valor !== null && typeof valor === 'object' && !Array.isArray(valor);

export function validarValor(campo,valor) {
  if(valor===null) {if(!campo.nullable)throw error(`${campo.nombre} es obligatorio.`);return null;}
  if(campo.tipo==='smallint' && ['activo','mostrar_inicio','bloqueado','requiere_vencimiento','consume_inventario'].includes(campo.nombre)) {
    if(![0,1,true,false].includes(valor))throw error(`${campo.nombre} debe ser un indicador válido.`);return Number(valor);
  }
  if(['bigint','integer','smallint','numeric'].includes(campo.tipo)) {
    const s=String(valor);
    if(typeof valor!=='number'&&typeof valor!=='string'||!/^\d+(?:\.\d+)?$/.test(s)||s.length>24||!Number.isFinite(Number(s)))throw error(`${campo.nombre} debe ser un número no negativo.`);
    if (campo.tipo !== 'numeric') {
      const maximo = { smallint: 32767n, integer: 2147483647n, bigint: 9223372036854775807n }[campo.tipo];
      if (!/^\d+$/.test(s) || (typeof valor === 'number' && !Number.isSafeInteger(valor)) || BigInt(s) > maximo) {
        throw error(campo.nombre + ' supera el rango de enteros permitido.');
      }
    }
    if(campo.tipo==='numeric'&&s.includes('.')&&s.split('.')[1].length>(campo.escala??6))throw error(`${campo.nombre} tiene demasiados decimales.`);
    return s;
  }
  if(typeof valor!=='string'||valor.length>(campo.longitud??5000)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(valor))throw error(`${campo.nombre} contiene un texto no válido.`);
  const texto=valor.trim().normalize('NFC');
  if(campo.requerido&&!texto)throw error(`${campo.nombre} es obligatorio.`);
  if(campo.opciones?.length&&!campo.opciones.includes(texto))throw error(`${campo.nombre}: selecciona una opción válida.`);
  if(campo.tipo==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(texto)||Number.isNaN(Date.parse(texto))||new Date(texto).toISOString().slice(0,10)!==texto))throw error('Fecha no válida.');
  if(campo.nombre.includes('correo')&&texto&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto)&&!(campo.login&&/^[a-z0-9._-]{3,100}$/.test(texto)))throw error('Correo o usuario no válido.');
  if(campo.nombre==='imagen'&&!imagenValida(texto))throw error('Usa una imagen local de assets o una URL HTTPS sin credenciales.');
  if(campo.nombre==='unidad_base'&&!['G','ML','UNIDAD'].includes(texto))throw error('La unidad base debe ser G, ML o UNIDAD.');
  return campo.nombre==='correo'?texto.toLowerCase():texto;
}
