import {readFileSync} from 'node:fs';
import {cp, mkdtemp, mkdir, rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const raiz=fileURLToPath(new URL('../',import.meta.url));
const referencia=readFileSync(new URL('../frontend-revision.txt',import.meta.url),'utf8').trim();
if(!/^[0-9a-f]{40}$/.test(referencia))throw Error('frontend-revision.txt debe contener un commit completo.');
const origen='https://github.com/Kine2003/VALORA-frontend.git';
const trabajo=await mkdtemp(resolve(tmpdir(),'valora-frontend-'));
const fuente=resolve(trabajo,'source');
const salida=resolve(raiz,'public','dist');
try {
  execFileSync('git',['clone','--no-checkout','--depth','1',origen,fuente],{stdio:'inherit'});
  const remoto=execFileSync('git',['-C',fuente,'remote','get-url','origin'],{encoding:'utf8'}).trim();
  if(remoto!==origen)throw Error('El directorio temporal no corresponde al repositorio autorizado.');
  execFileSync('git',['-C',fuente,'fetch','--depth','1','origin',referencia],{stdio:'inherit'});
  execFileSync('git',['-C',fuente,'checkout','--detach','FETCH_HEAD'],{stdio:'inherit'});
  execFileSync(process.execPath,[process.env.npm_execpath,'ci','--include=dev'],{cwd:fuente,stdio:'inherit'});
  execFileSync(process.execPath,[process.env.npm_execpath,'run','build'],{cwd:fuente,stdio:'inherit'});
  await rm(salida,{recursive:true,force:true});
  await mkdir(resolve(raiz,'public'),{recursive:true});
  await cp(resolve(fuente,'dist'),salida,{recursive:true});
} finally {
  await rm(trabajo,{recursive:true,force:true});
}
console.log('Frontend preparado; el servidor entrega la aplicación y la API bajo el mismo origen.');
