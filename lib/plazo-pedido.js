import { error } from '../modulos/validacion.js';

// Ecuador continental permanece en UTC-5. El día del evento menos quince días es inclusivo.
export function limiteDePago(fecha, ahora = new Date(), exigirPlazo = true) {
  const medianoche = Date.parse(fecha + 'T00:00:00-05:00');
  const limite = new Date(medianoche - 14 * 86400000);
  if (!Number.isFinite(medianoche) || (exigirPlazo && limite <= ahora)) {
    throw error('Elige una fecha con al menos 15 días de anticipación.');
  }
  return limite;
}
