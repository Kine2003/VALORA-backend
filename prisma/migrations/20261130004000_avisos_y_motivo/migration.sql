BEGIN;
ALTER TABLE solicitud ADD COLUMN motivo varchar(120) CHECK (btrim(motivo) <> '');
ALTER TABLE aviso_pedido ADD COLUMN alta boolean NOT NULL DEFAULT false, ADD COLUMN resumen jsonb;
CREATE UNIQUE INDEX ux_aviso_alta ON aviso_pedido(id_solicitud) WHERE alta;

CREATE TABLE lectura_aviso (
  id_usuario bigint NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
  aviso varchar(22) NOT NULL,
  PRIMARY KEY (id_usuario, aviso)
);

CREATE FUNCTION resumen_para_aviso(p_id bigint) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('motivo',s.motivo,'fecha',s.fecha_evento,'hora',s.hora_evento,
    'personas',COALESCE(s.personas, d.personas),'totalCentavos',
    CASE WHEN s.tipo='PEDIDO' THEN COALESCE(d.total,0)+s.costo_entrega_centavos END,
    'entrega',s.entrega,'estado',s.estado,'estadoPago',s.estado_pago)
  FROM solicitud s
  LEFT JOIN LATERAL (
    SELECT sum(l.personas) AS personas, sum(l.personas*(l.precio_base_centavos+l.precio_menu_centavos+
      COALESCE((SELECT sum(e.precio_centavos) FROM extra_solicitud e WHERE e.id_detalle=l.id_detalle),0))) AS total
    FROM detalle_solicitud l WHERE l.id_solicitud=s.id_solicitud
  ) d ON true WHERE s.id_solicitud=p_id
$$;

CREATE FUNCTION guardar_resumen_aviso() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.resumen := resumen_para_aviso(NEW.id_solicitud);
  RETURN NEW;
END $$;
CREATE TRIGGER tr_resumen_aviso BEFORE INSERT ON aviso_pedido FOR EACH ROW EXECUTE FUNCTION guardar_resumen_aviso();

-- Conserva la fecha original y el identificador de las notificaciones ya registradas.
UPDATE aviso_pedido SET alta=true WHERE id_aviso IN (
  SELECT min(id_aviso) FROM aviso_pedido WHERE mensaje IN ('Pedido recibido.', 'Cotización recibida.') GROUP BY id_solicitud
);
UPDATE aviso_pedido SET resumen=resumen_para_aviso(id_solicitud);
INSERT INTO aviso_pedido(id_solicitud,alta,mensaje,creado_en)
  SELECT s.id_solicitud,true,CASE s.tipo WHEN 'PEDIDO' THEN 'Pedido recibido.' ELSE 'Cotización recibida.' END,s.creado_en
  FROM solicitud s WHERE NOT EXISTS (SELECT 1 FROM aviso_pedido a WHERE a.id_solicitud=s.id_solicitud AND a.alta);

CREATE FUNCTION registrar_alta_solicitud(p_id bigint) RETURNS void LANGUAGE sql AS $$
  INSERT INTO aviso_pedido(id_solicitud,alta,mensaje)
    SELECT id_solicitud,true,CASE tipo WHEN 'PEDIDO' THEN 'Pedido recibido.' ELSE 'Cotización recibida.' END
    FROM solicitud WHERE id_solicitud=p_id
    ON CONFLICT (id_solicitud) WHERE alta DO NOTHING
$$;
-- El alta espera hasta que las líneas, los extras y el costo del envío estén guardados.
DROP TRIGGER tr_aviso_pedido ON solicitud;
CREATE TRIGGER tr_aviso_pedido AFTER UPDATE OF estado,estado_pago ON solicitud FOR EACH ROW EXECUTE FUNCTION avisar_estado_pedido();
CREATE FUNCTION avisar_alta_diferida() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM registrar_alta_solicitud(NEW.id_solicitud);
  RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER tr_alta_solicitud AFTER INSERT ON solicitud DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION avisar_alta_diferida();
COMMIT;
