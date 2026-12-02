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
// Exercise the album's set-based validation/ordering against native D1, not only the SQLite adapter.
await db.prepare("WITH RECURSIVE n(i) AS (VALUES(0) UNION ALL SELECT i+1 FROM n WHERE i<599) INSERT INTO works(id,title,original_key,display_key,thumb_key,mime,filename,checksum,width,height,bytes,created_at,privacy,archived) SELECT 'bulk-'||i,'Test '||i,'o-'||i,'d-'||i,'t-'||i,'image/jpeg','test.jpg','hash-'||i,128,96,100,i,CASE WHEN i=599 THEN 'private' ELSE 'inherit' END,CASE WHEN i=598 THEN 1 ELSE 0 END FROM n").run();
const order=Array.from({length:600},(_,i)=>'bulk-'+(599-i));
const albumResponse=await mf.dispatchFetch(origin+'/api/admin/albums',{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify({title:'Runtime album',mode:'public',published:true,cover_id:'bulk-599',workIds:order})});
const album=await albumResponse.json();assert.equal(albumResponse.status,200,JSON.stringify(album));
const publicAlbum=await (await mf.dispatchFetch(origin+'/api/albums/'+album.id)).json();
assert.equal(publicAlbum.count,598);assert.equal(publicAlbum.cover_id,'bulk-597');assert.deepEqual(publicAlbum.works.map(w=>w.id),order.slice(2));
const failedSave=await mf.dispatchFetch(origin+'/api/admin/albums/'+album.id,{method:'PATCH',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify({title:'Invalid change',mode:'private',workIds:order,userIds:Array(101).fill('owner')})});
assert.equal(failedSave.status,400);assert.equal((await db.prepare('SELECT title FROM albums WHERE id=?').bind(album.id).first()).title,'Runtime album');
console.log('PASS: native Workers scrypt, D1 schema/session, multipart/R2 roundtrip, 600-photo album ordering and privacy.');
}finally{await mf.dispose()}
