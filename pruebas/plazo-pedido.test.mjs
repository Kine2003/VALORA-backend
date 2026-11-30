import assert from 'node:assert/strict';
import test from 'node:test';
import { limiteDePago } from '../lib/plazo-pedido.js';

test('el plazo incluye el día quince hasta medianoche de Ecuador continental',()=>{
  const ultimo = new Date('2030-06-16T04:59:59.999Z');
  assert.equal(limiteDePago('2030-06-30',ultimo).toISOString(),'2030-06-16T05:00:00.000Z');
  assert.throws(()=>limiteDePago('2030-06-30',new Date('2030-06-16T05:00:00Z')),/15 días/);
  assert.throws(()=>limiteDePago('2030-06-29',ultimo),/15 días/);
});
