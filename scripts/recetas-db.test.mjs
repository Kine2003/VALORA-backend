import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { completarRecetario } from '../datos/recetario.js';
import { productos } from '../modelos/catalogo.js';
import { guardarReceta } from '../servicios/cocina.js';
import { crearLinea } from '../lib/cart.js';
import { guardarPedido } from '../servicios/solicitudes.js';
import { modificarTabla } from '../servicios/gestion.js';

process.loadEnvFile(new URL('../.env',import.meta.url));

test('precarga completa, personalización y precios históricos en PostgreSQL', async () => {
  const pool = new pg.Pool({ host:'127.0.0.1',database:'valora_operacion_pruebas',user:process.env.DB_USER,password:process.env.DB_PASSWORD });
  const db = await pool.connect();
  let secuencia = 0;
  const contexto = { query:(...args)=>db.query(...args), async connect() {
    const punto = 'receta_'+ ++secuencia;
    const orden = {BEGIN:'SAVEPOINT '+punto,COMMIT:'RELEASE SAVEPOINT '+punto,ROLLBACK:'ROLLBACK TO SAVEPOINT '+punto};
    return {query:(sql,args)=>db.query(orden[sql]??sql,args),release(){}};
  }};
  try {
    assert.equal((await db.query('SELECT current_database() AS db')).rows[0].db,'valora_operacion_pruebas');
    await db.query('BEGIN');
    await db.query('SAVEPOINT recetario_vacio');
    // Las tablas temporales aíslan el catálogo nuevo de las altas manuales de pruebas anteriores.
    await db.query(`CREATE TEMP TABLE opcion_paquete(id_opcion text PRIMARY KEY,nombre text,activo int DEFAULT 1,
      receta_origen text,composicion_lista int DEFAULT 0,modo_precio text);
      CREATE TEMP TABLE insumo(id_insumo bigint GENERATED ALWAYS AS IDENTITY,codigo text UNIQUE,nombre text,unidad_base text,costo_unitario numeric,stock_minimo numeric);
      CREATE TEMP TABLE composicion_opcion(id_opcion text,id_insumo bigint,cantidad_por_persona numeric,PRIMARY KEY(id_opcion,id_insumo));
      CREATE TEMP TABLE operacion_cocina(tipo text,datos jsonb)`);
    const catalogo = JSON.parse(await readFile(new URL('../data/productos.json',import.meta.url),'utf8'));
    const opciones = catalogo.productos.flatMap(p=>p.ofertas.flatMap(o=>[...o.menus,...o.extras]));
    await db.query('INSERT INTO opcion_paquete(id_opcion,nombre) SELECT id,nombre FROM jsonb_to_recordset($1::jsonb) AS x(id text,nombre text)',[JSON.stringify(opciones)]);
    await completarRecetario(contexto);
    assert.equal((await db.query("SELECT COUNT(DISTINCT id_opcion)::int AS n FROM composicion_opcion JOIN opcion_paquete USING(id_opcion) JOIN insumo USING(id_insumo) WHERE modo_precio='RECETA' AND costo_unitario>0")).rows[0].n,opciones.length);
    await db.query('DELETE FROM composicion_opcion WHERE id_opcion=$1',[opciones[0].id]);
    await completarRecetario(contexto);
    assert.equal((await db.query('SELECT * FROM composicion_opcion WHERE id_opcion=$1',[opciones[0].id])).rowCount,0);
    await db.query('ROLLBACK TO SAVEPOINT recetario_vacio');

    const correo = randomUUID()+'@example.invalid';
    const {rows:[usuario]} = await db.query("INSERT INTO usuario(nombre,correo,password_hash) VALUES('Prueba receta',$1,'sin-acceso') RETURNING id_usuario AS id",[correo]);
    const admin = {...usuario,roles:['ADMINISTRADOR']};
    const producto = (await productos(db)).productos.find(p=>p.id==='pastas');
    const oferta = producto.ofertas.find(o=>o.tipoComida==='ALMUERZO');
    const menu = oferta.menus.find(m=>m.codigo==='pomodoro');
    const linea = crearLinea(producto,{tipoComida:oferta.tipoComida,menuId:menu.id,personas:oferta.minPersonas});
    const {id} = await guardarPedido(contexto,{nombre:'Prueba receta',correo,telefono:'0999999999',fecha:'2038-09-30',hora:'12:00',entrega:'retiro',direccion:'',notas:''},[linea],usuario.id);
    const historico = async ()=>(await db.query('SELECT precio_base_centavos + precio_menu_centavos AS precio FROM detalle_solicitud WHERE id_solicitud=$1',[id])).rows[0].precio;
    const antes = await historico();
    const clave = {id_opcion:menu.id};
    await modificarTabla(contexto,'opcion_paquete','PATCH',{clave,valores:{modo_precio:'MANUAL',precio_manual_centavos:1879}},admin);
    async function leerMenu() {
      const o = (await productos(db)).productos.find(p=>p.id===producto.id).ofertas.find(o=>o.tipoComida===oferta.tipoComida);
      const m = o.menus.find(m=>m.id===menu.id);
      return m && {precio:o.precioCentavos+m.extraCentavos,receta:m.receta};
    }
    assert.equal((await leerMenu()).precio,1879);
    const {rows:[insumo]} = await db.query("INSERT INTO insumo(codigo,nombre,unidad_base,stock_minimo,costo_unitario) VALUES($1,'Prueba de costo','G',0,0.010) RETURNING id_insumo",[randomUUID()]);
    await guardarReceta(contexto,{idOpcion:menu.id,ingredientes:[{idInsumo:insumo.id_insumo,cantidad:'100'}]},admin);
    await modificarTabla(contexto,'opcion_paquete','PATCH',{clave,valores:{modo_precio:'RECETA',factor_venta:'2'}},admin);
    assert.equal((await leerMenu()).precio,200);
    await modificarTabla(contexto,'insumo','PATCH',{clave:insumo,valores:{costo_unitario:'0.0155'}},admin);
    assert.equal((await leerMenu()).precio,310);
    assert.equal(await historico(),antes);
    await guardarReceta(contexto,{idOpcion:menu.id,ingredientes:[]},admin);
    await completarRecetario(contexto);
    assert.equal(await leerMenu(),undefined);
  } finally {
    await db.query('ROLLBACK'); db.release(); await pool.end();
  }
});
