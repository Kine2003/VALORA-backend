import { decimal, formato } from './cocina.js';

// USD × 10^6 (cantidad) × 10^6 (costo) × 10^4 (factor) => USD × 10^16.
// El redondeo acumulado reparte los centavos entre filas y conserva el total exacto.
export function desglosarReceta(opcion, ingredientes) {
  const factor = decimal(opcion.factor_venta, 4, false, 4);
  const divisor = 10n ** 14n;
  const centavos = valor => (valor + divisor / 2n) / divisor;
  let acumulado = 0n;
  let completa = opcion.composicion_lista === 1 && ingredientes.length > 0;
  const filas = ingredientes.map(i => {
    const fila = { nombre: i.nombre, unidad: i.unidad, cantidad: i.cantidad, precioUnitario: null, importe: null };
    if (!i.activo || i.costoUnitario == null) { completa = false; return fila; }
    const precio = decimal(i.costoUnitario, 6, true) * factor;
    const anterior = centavos(acumulado);
    acumulado += decimal(i.cantidad) * precio;
    return { ...fila, precioUnitario: formato(precio, 10), importe: formato(centavos(acumulado) - anterior, 2) };
  });
  const total = centavos(acumulado);
  if (total > 10000000n) completa = false;
  return {
    demostracion: opcion.receta_origen === 'REFERENCIA',
    alergenos: opcion.alergenos_declarados || null,
    modoPrecio: opcion.modo_precio,
    ingredientes: filas,
    importePorPorcion: completa ? formato(total, 2) : null,
  };
}
