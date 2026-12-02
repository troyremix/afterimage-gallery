import {createHash} from 'node:crypto';
import {Miniflare} from 'miniflare';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const mf=new Miniflare({modules:true,scriptPath:'.sites-runtime/runtime-worker.mjs',compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],bindings:{GALLERY_SETUP_SHA256:createHash('sha256').update('runtime-test-code').digest('hex')},d1Databases:{DB:'test-db'},r2Buckets:{BUCKET:'test-bucket'},cf:false});
try{const db=await mf.getD1Database('DB');for(const f of readdirSync('drizzle').filter(x=>x.endsWith('.sql'))){for(const s of readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint'))if(s.trim())await db.prepare(s).run();}
const origin='https://gallery.test';
const setup=await mf.dispatchFetch(origin+'/api/auth/setup',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({username:'runtime_qa',setupCode:'runtime-test-code',password:'Disposable-runtime-test-4829'})});
const data=await setup.json();assert.equal(setup.status,201,JSON.stringify(data));assert.ok(data.recovery);const cookie=setup.headers.get('set-cookie').split(';')[0];
const session=await mf.dispatchFetch(origin+'/api/session',{headers:{cookie}});assert.equal((await session.json()).user.role,'admin');
const upload=new FormData();upload.append('original',new Blob([readFileSync('public/demo/window-light.jpg')],{type:'image/jpeg'}),'window.jpg');const bytes=Buffer.from('RIFF0000WEBPtest');upload.append('display',new Blob([bytes],{type:'image/webp'}),'display.webp');upload.append('thumb',new Blob([bytes],{type:'image/webp'}),'thumb.webp');upload.append('width','1600');upload.append('height','1067');
const encoded=new Request(origin+'/api/admin/works',{method:'POST',body:upload});const encodedBytes=new Uint8Array(await encoded.arrayBuffer());const result=await mf.dispatchFetch(origin+'/api/admin/works',{method:'POST',headers:{origin,cookie,'Content-Type':encoded.headers.get('content-type')},body:encodedBytes});const saved=await result.json();assert.equal(result.status,201,JSON.stringify(saved));
const file=await mf.dispatchFetch(origin+'/api/media/'+saved.id+'/original',{headers:{cookie}});assert.equal(file.status,200);assert.ok((await file.arrayBuffer()).byteLength>10000);
console.log('PASS: native Workers scrypt, D1 schema, session, multipart upload, R2 media roundtrip.');
}finally{await mf.dispose()}
