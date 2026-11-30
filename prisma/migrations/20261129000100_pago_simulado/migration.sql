BEGIN;

ALTER TABLE solicitud DROP CONSTRAINT IF EXISTS ck_solicitud_9;
ALTER TABLE solicitud DROP CONSTRAINT IF EXISTS ck_solicitud_estado_pago;
ALTER TABLE solicitud ADD CONSTRAINT ck_solicitud_estado_pago
  CHECK (estado_pago IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'PAGADO', 'SIMULADO'));

COMMIT;
