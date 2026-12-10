BEGIN;

CREATE FUNCTION notificar_nuevo_aviso() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('valora_avisos', 'nuevo');
  RETURN NEW;
END $$;

CREATE TRIGGER tr_aviso_pedido_en_vivo
AFTER INSERT ON aviso_pedido
FOR EACH ROW EXECUTE FUNCTION notificar_nuevo_aviso();

CREATE TRIGGER tr_operacion_cocina_en_vivo
AFTER INSERT ON operacion_cocina
FOR EACH ROW EXECUTE FUNCTION notificar_nuevo_aviso();

CREATE FUNCTION notificar_cambio_inventario_en_vivo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.recurso IN (
    'faltante_pedido', 'insumo', 'compra', 'detalle_compra',
    'recepcion_compra', 'proveedor', 'proveedor_insumo', 'kardex',
    'lote_insumo'
  ) THEN
    PERFORM pg_notify('valora_avisos', 'nuevo');
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER tr_auditoria_admin_en_vivo
AFTER INSERT ON auditoria_admin
FOR EACH ROW EXECUTE FUNCTION notificar_cambio_inventario_en_vivo();

COMMIT;
