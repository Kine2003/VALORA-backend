import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { asignarProveedor, guardarReceta, ajustarStock, consultarCocina, consultarFacturaCompra, registrarCompra } from '../servicios/cocina.js';
import { leerAvisos } from '../modulos/aviso_pedido/modelo.js';

process.loadEnvFile(new URL('../.env',import.meta.url));

test('compras por lote, promedio ponderado, comprobante y ajuste de existencias', async () => {
  const pool=new pg.Pool({host:'127.0.0.1',database:'valora_operacion_pruebas',user:process.env.DB_USER,password:process.env.DB_PASSWORD});
  const db=await pool.connect();
  const contexto={query:(...args)=>db.query(...args),connect:async()=>({
    query:(sql,args)=>db.query(({BEGIN:'SAVEPOINT operacion',COMMIT:'RELEASE SAVEPOINT operacion',ROLLBACK:'ROLLBACK TO SAVEPOINT operacion'})[sql]??sql,args), release(){}
  })};
  try {
    assert.equal((await db.query('SELECT current_database() AS db')).rows[0].db,'valora_operacion_pruebas');
    await db.query('BEGIN');
    const usuario=(await db.query("INSERT INTO usuario(nombre,correo,password_hash) VALUES('Inventario',$1,'sin-acceso') RETURNING id_usuario AS id",[randomUUID()+'@example.invalid'])).rows[0];
    const proveedor=(await db.query("INSERT INTO proveedor(identificacion,razon_social) VALUES($1,'Proveedor compra') RETURNING id_proveedor",[randomUUID().slice(0,24)])).rows[0].id_proveedor;
    const crearInsumo=async()=>(await db.query("INSERT INTO insumo(codigo,nombre,unidad_base,stock_minimo) VALUES($1,'Insumo prueba','G',0) RETURNING id_insumo",[randomUUID()])).rows[0].id_insumo;
    const primero=await crearInsumo(), segundo=await crearInsumo();
    const linea=(idInsumo,cantidad,precioUnitario)=>({idInsumo,cantidad,precioUnitario,codigoLote:randomUUID()});
    const datos={referencia:randomUUID(),idProveedor:proveedor,lineas:[linea(primero,'2','1'),linea(segundo,'5','0.1'),linea(primero,'6','3')]};
    await assert.rejects(registrarCompra(contexto,datos,usuario));
    for(const insumo of [primero,segundo])await db.query("INSERT INTO proveedor_insumo(id_proveedor,id_insumo,plazo_entrega_dias,compra_minima_base) VALUES($1,$2,0,0)",[proveedor,insumo]);
    const compra=await registrarCompra(contexto,datos,usuario);
    assert.equal(compra.factura.total,'20.50');
    assert.equal((await db.query('SELECT precio_referencia_base FROM proveedor_insumo WHERE id_proveedor=$1 AND id_insumo=$2',[proveedor,primero])).rows[0].precio_referencia_base,'3.0000');
    assert.deepEqual(await registrarCompra(contexto,datos,usuario),compra);
    await assert.rejects(registrarCompra(contexto,{...datos,referencia:randomUUID(),lineas:[linea(primero,'100','1'),datos.lineas[0]]},usuario));
    await db.query("UPDATE proveedor SET razon_social='Otro nombre' WHERE id_proveedor=$1",[proveedor]);
    assert.deepEqual((await consultarFacturaCompra(contexto,compra.idCompra)).factura,compra.factura);
    const aviso=(await leerAvisos(contexto,usuario.id,true)).avisos.find(a=>a.compraId===compra.idCompra);
    assert.ok(aviso);
    const cocina=await consultarCocina(contexto);
    const insumo=cocina.ingredientes.find(i=>i.id===primero);
    assert.equal(Number(insumo.costoUnitario),2.5);
    assert.equal(Number(insumo.stock),8);
    const ajuste={referencia:randomUUID(),tipo:'AJUSTE_S',idLote:compra.idLote,cantidad:'1',motivo:'Conteo del lote'};
    await ajustarStock(contexto,ajuste,usuario);
    await ajustarStock(contexto,ajuste,usuario);
    await assert.rejects(ajustarStock(contexto,{...ajuste,referencia:randomUUID(),cantidad:'2'},usuario));
    assert.equal(Number((await consultarCocina(contexto)).ingredientes.find(i=>i.id===primero).stock),7);
    const menu=cocina.recetas.find(r=>r.tipo==='MENU');
    await db.query('DELETE FROM composicion_opcion WHERE id_opcion=$1',[menu.idOpcion]);
    await db.query('INSERT INTO composicion_opcion(id_opcion,id_insumo,cantidad_por_persona) VALUES($1,$2,2)',[menu.idOpcion,primero]);
    await db.query('UPDATE opcion_paquete SET composicion_lista=1 WHERE id_opcion=$1',[menu.idOpcion]);
    const cantidadBase=async(idInsumo,unidad,cantidad,precioUnitario,contenido)=>{
      const datos={idProveedor:proveedor,referencia:randomUUID(),lineas:[{idInsumo,unidad,cantidad,precioUnitario,...(contenido?{contenido}:{})}]};
      return (await registrarCompra(contexto,datos,usuario)).factura;
    };
    const gramos=await crearInsumo();
    await asignarProveedor(contexto,{idProveedor:proveedor,idInsumo:gramos});
    const compraGramos=await cantidadBase(gramos,'G','50','1.00');
    assert.equal(compraGramos.total,'50.00');
    assert.equal(compraGramos.lineas[0].subtotal,'50.00');
    assert.equal(compraGramos.lineas[0].precioUnitario,'1.0000');
    const compraFraccionaria=await cantidadBase(gramos,'G','1','0.1234');
    assert.equal(compraFraccionaria.total,'0.12');
    assert.equal(compraFraccionaria.lineas[0].precioUnitario,'0.1234');
    await assert.rejects(cantidadBase(gramos,'G','1','0.12345'));
    const arroz=await crearInsumo();
    await asignarProveedor(contexto,{idProveedor:proveedor,idInsumo:arroz});
    const kg=await cantidadBase(arroz,'KG','2','3.45');
    assert.equal(kg.total,'6.90');assert.equal(kg.lineas[0].cantidad,'2000.000000');
    const libra=await cantidadBase(arroz,'LB','1','2.49');
    assert.equal(libra.total,'2.49');assert.equal(libra.lineas[0].cantidad,'453.592370');
    const tomate=await crearInsumo();
    await db.query("UPDATE insumo SET unidad_base='UNIDAD' WHERE id_insumo=$1",[tomate]);
    await asignarProveedor(contexto,{idProveedor:proveedor,idInsumo:tomate});
    const cajas=await cantidadBase(tomate,'PACA','2','4.99','12');
    assert.equal(cajas.total,'9.98');assert.equal(cajas.lineas[0].cantidad,'24.000000');
    await assert.rejects(cantidadBase(tomate,'KG','1','1'));
    const otroMenu=cocina.recetas.find(r=>r.idOpcion!==menu.idOpcion);
    await guardarReceta(contexto,{idOpcion:otroMenu.idOpcion,ingredientes:[{idInsumo:tomate,cantidad:'1/4',unidad:'UNIDAD'}]},usuario);
    assert.equal((await consultarCocina(contexto)).recetas.find(r=>r.idOpcion===otroMenu.idOpcion).capacidad,'96');
    await db.query('UPDATE proveedor SET activo=0 WHERE id_proveedor=$1',[proveedor]);
    assert.equal((await db.query('SELECT activo FROM proveedor_insumo WHERE id_proveedor=$1 AND id_insumo=$2',[proveedor,tomate])).rows[0].activo,0);
    const otro=(await db.query("INSERT INTO proveedor(identificacion,razon_social) VALUES($1,'Otro proveedor') RETURNING id_proveedor",[randomUUID().slice(0,25)])).rows[0].id_proveedor;
    await asignarProveedor(contexto,{idInsumo:tomate,idProveedor:otro});
    assert((await consultarCocina(contexto)).proveedores.find(p=>p.id===otro).insumos.includes(tomate));
    // Las ventas temporales aíslan el promedio de los pedidos previos de la base compartida.
    await db.query("CREATE TEMP TABLE solicitud(id_solicitud bigint,tipo text,estado_pago text,estado text); CREATE TEMP TABLE detalle_solicitud(id_detalle bigint,id_solicitud bigint,id_menu text,personas bigint,precio_base_centavos numeric,precio_menu_centavos numeric); CREATE TEMP TABLE extra_solicitud(id_detalle bigint,id_extra text,precio_centavos numeric)");
    await db.query("INSERT INTO solicitud VALUES(1,'PEDIDO','PAGADO','ENTREGADA'),(2,'PEDIDO','SIMULADO','CONFIRMADA'),(3,'PEDIDO','PENDIENTE_PAGO','NUEVA')");
    await db.query("INSERT INTO detalle_solicitud VALUES(1,1,$1,1,900,100),(2,2,$1,3,1200,200),(3,3,$1,100,1,0)",[menu.idOpcion]);
    const resultado=(await consultarCocina(contexto)).estadisticas.find(r=>r.idOpcion===menu.idOpcion);
    assert.deepEqual([resultado.costoPromedio,resultado.precioVentaPromedio,resultado.ganancia],['5.00','13.00','8.00']);
  } finally {
    await db.query('ROLLBACK'); db.release(); await pool.end();
  }
});
