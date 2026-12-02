ALTER TABLE detalle_compra ADD COLUMN importe_compra NUMERIC(24,2) CHECK (importe_compra >= 0);
CREATE FUNCTION desasignar_insumos_proveedor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE proveedor_insumo SET activo=0 WHERE id_proveedor=NEW.id_proveedor;
  RETURN NEW;
END $$;
CREATE TRIGGER baja_proveedor AFTER UPDATE OF activo ON proveedor FOR EACH ROW WHEN (OLD.activo=1 AND NEW.activo=0) EXECUTE FUNCTION desasignar_insumos_proveedor();

-- Inventario de práctica separado del catálogo comercial.
INSERT INTO usuario(nombre,correo,password_hash,activo) VALUES
 ('Carga de inventario de demostración','inventario.demo@valora.invalid','sin-acceso',0)
 ON CONFLICT(correo) DO NOTHING;
INSERT INTO proveedor(identificacion,razon_social) VALUES
 ('DEMO-HUERTA','Huerta de prueba (demo)'),('DEMO-DESPENSA','Despensa de prueba (demo)') ON CONFLICT(identificacion) DO NOTHING;
INSERT INTO insumo(codigo,nombre,unidad_base,stock_minimo,costo_unitario) VALUES
 ('DEMO-TOMATE','Tomate por pieza (demo)','UNIDAD',0,0.20),
 ('DEMO-ARROZ','Arroz a granel (demo)','G',0,0.0015),
 ('DEMO-ACEITE','Aceite vegetal (demo)','ML',0,0.003)
 ON CONFLICT(codigo) DO NOTHING;
WITH muestra(insumo,proveedor) AS (VALUES ('DEMO-TOMATE','DEMO-HUERTA'),('DEMO-ARROZ','DEMO-DESPENSA'),('DEMO-ACEITE','DEMO-DESPENSA'))
INSERT INTO proveedor_insumo(id_proveedor,id_insumo,plazo_entrega_dias,compra_minima_base)
 SELECT p.id_proveedor,i.id_insumo,0,0 FROM muestra m JOIN insumo i ON i.codigo=m.insumo JOIN proveedor p ON p.identificacion=m.proveedor
 ON CONFLICT DO NOTHING;
WITH muestra(insumo,proveedor,cantidad) AS (VALUES ('DEMO-TOMATE','DEMO-HUERTA',48),('DEMO-ARROZ','DEMO-DESPENSA',25000),('DEMO-ACEITE','DEMO-DESPENSA',12000)),
lotes AS (INSERT INTO lote_insumo(id_insumo,id_proveedor,codigo_lote,fecha_ingreso) SELECT i.id_insumo,p.id_proveedor,'APERTURA-DEMO',CURRENT_DATE
 FROM muestra m JOIN insumo i ON i.codigo=m.insumo JOIN proveedor p ON p.identificacion=m.proveedor ON CONFLICT DO NOTHING RETURNING id_lote,id_insumo)
INSERT INTO kardex(id_lote,id_usuario,tipo,cantidad,motivo)
 SELECT l.id_lote,u.id_usuario,'AJUSTE_E',m.cantidad,'Saldo inicial de demostración' FROM lotes l JOIN insumo i USING(id_insumo) JOIN muestra m ON m.insumo=i.codigo CROSS JOIN usuario u WHERE u.correo='inventario.demo@valora.invalid';
