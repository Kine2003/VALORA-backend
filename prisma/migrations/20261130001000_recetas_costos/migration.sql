ALTER TABLE insumo ADD COLUMN costo_unitario numeric(14,6) CHECK (costo_unitario >= 0);
ALTER TABLE opcion_paquete
  ADD COLUMN receta_origen varchar(12) CHECK (receta_origen IN ('REFERENCIA','COCINA')),
  ADD COLUMN modo_precio varchar(8) NOT NULL DEFAULT 'MANUAL' CHECK (modo_precio IN ('MANUAL','RECETA')),
  ADD COLUMN factor_venta numeric(8,4) NOT NULL DEFAULT 2.5 CHECK (factor_venta > 0),
  ADD COLUMN precio_manual_centavos integer CHECK (precio_manual_centavos BETWEEN 0 AND 10000000);
