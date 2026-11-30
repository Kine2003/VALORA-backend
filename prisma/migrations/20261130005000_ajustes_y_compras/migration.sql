BEGIN;
ALTER TABLE operacion_cocina DROP CONSTRAINT operacion_cocina_tipo_check;
ALTER TABLE operacion_cocina ADD CONSTRAINT operacion_cocina_tipo_check CHECK(tipo IN ('COMPRA','PRODUCCION','RECETA','PLATO','AJUSTE'));
ALTER TABLE detalle_compra DROP CONSTRAINT uq_detalle_compra_1;
CREATE INDEX ix_detalle_compra_insumo ON detalle_compra(id_insumo);
UPDATE insumo i SET costo_unitario=costos.promedio FROM (
 SELECT d.id_insumo,SUM(d.cantidad_base*d.precio_unitario_base)/SUM(d.cantidad_base) AS promedio
 FROM detalle_compra d JOIN compra c USING(id_compra) WHERE c.estado='RECIBIDA' GROUP BY d.id_insumo
) costos WHERE i.id_insumo=costos.id_insumo;
COMMIT;
