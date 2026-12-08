import { createHash } from 'node:crypto';
import { DatabaseSync, type SQLInputValue, type SQLOutputValue } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleApi } from '../lib/api';
import { digest } from '../lib/auth';
import type { Album, Catalog, GallerySession, SiteSettings, Work } from '../lib/model';
import { runInNewContext } from 'node:vm';
import { lightStoragePrefix, lightingArea, restoreLighting } from '../lib/lighting';

test('the first painted lamp matches navigation, even on an album login or after the exhibition upgrade', () => {
  const galleryKey = lightStoragePrefix + 'gallery';
  const studioKey = lightStoragePrefix + 'studio';
  function paint(path: string, albumReturn: string | null, values: Record<string, string>, blocked = false) {
    const dataset: Record<string, string> = {};
    const storage = Object.assign(Object.create({
      getItem: (key: string) => {
        if (blocked) throw new Error('Storage disabled');
        return values[key] ?? null;
      },
      setItem: (key: string, value: string) => { values[key] = value; },
    }), values);
    runInNewContext(restoreLighting, {document: {documentElement: {dataset}}, window: {sessionStorage: storage},
      location: {pathname: path}, history: {state: {afterimageAlbum: albumReturn}}});
    return dataset;
  }
  const values = {[galleryKey]: 'off', [studioKey]: 'on'};
  for (const [path, album, area] of [
    ['/albums', null, 'gallery'], ['/about', null, 'gallery'], ['/exhibitions/sample', null, 'gallery'],
    ['/admin/settings', null, 'studio'], ['/setup', null, 'studio'], ['/login', null, 'studio'],
    ['/login', '/albums/sample?key=sample', 'gallery'], ['/login', '/invalid', 'studio'],
  ] as const) {
    assert.equal(lightingArea(path, album), area);
    assert.equal(paint(path, album, values).lights, values[lightStoragePrefix + area]);
  }
  const legacy = {'afterimage:exhibition:lights:show': 'off'} as Record<string, string>;
  assert.equal(paint('/albums', null, legacy).lights, 'off');
  assert.equal(legacy[galleryKey], 'off');
  legacy[galleryKey] = 'on';
  assert.equal(paint('/exhibitions/show', null, legacy).lights, 'on');
  assert.equal(paint('/login', null, values, true).lights, 'on');
});
type SqliteRow = Record<string, SQLOutputValue>;
type TestStatement = {
  bind: (...values: SQLInputValue[]) => TestStatement;
  first: () => Promise<SqliteRow | null>;
  all: () => Promise<{ results: SqliteRow[] }>;
  run: () => Promise<{ meta: { changes: number | bigint }; success: boolean }>;
};

class DB {
  db = new DatabaseSync(':memory:');

  constructor() {
    this.db.exec('PRAGMA foreign_keys=ON');
    for (const file of readdirSync('drizzle').filter(name => name.endsWith('.sql'))) {
      this.db.exec(readFileSync('drizzle/' + file, 'utf8'));
    }
  }

  prepare(sql: string): TestStatement {
    const prepare = (values: SQLInputValue[] = []): TestStatement => ({
      bind: (...args) => prepare(args),
      first: async () => this.db.prepare(sql).get(...values) ?? null,
      all: async () => ({ results: this.db.prepare(sql).all(...values) }),
      run: async () => ({ meta: { changes: this.db.prepare(sql).run(...values).changes }, success: true }),
    });
    return prepare();
  }

  async batch(statements: TestStatement[]) {
    this.db.exec('BEGIN');
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      this.db.exec('COMMIT');
      return results;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}

class Bucket {
  data = new Map<string, Uint8Array>();

  async put(key: string, value: Uint8Array) {
    this.data.set(key, new Uint8Array(value));
  }

  async get(key: string) {
    const body = this.data.get(key);
    return body ? { body, size: body.length } : null;
  }

  async delete(keys: string | string[]) {
    for (const key of Array.isArray(keys) ? keys : [keys]) this.data.delete(key);
  }
}

function bindings(db: DB, bucket = new Bucket()): Cloudflare.Env {
  // The in-memory fixtures implement the D1 and R2 operations exercised here.
  return { DB: db as unknown as D1Database, BUCKET: bucket as unknown as R2Bucket };
}

type AlbumDetail = Album & { works: (Work & { original_key?: unknown })[] };
type IdReply = { id: string };
type RecoveryReply = { recovery: string };
type ShareReply = { url: string };
type ExportReply = { works: { download: string }[]; albumWorks: unknown[] };

const db = new DB();
const bucket = new Bucket();
const env = {
  ...bindings(db, bucket),
  GALLERY_SETUP_SHA256: createHash('sha256').update('test-owner-activation').digest('hex'),
};
let cookie = '', aid = '', wid = '', recovery = '', visitorCookie = '', visitorId = '';

async function request<T = unknown>(
  path: string, method = 'GET', data?: unknown, cookieArg = cookie, extra: Record<string, string> = {},
) {
  const origin = extra.origin || 'https://gallery.test';
  const req = new Request('https://gallery.test/api/' + path, {
    method,
    headers: {
      ...(method === 'GET' ? {} : { origin, ...(data instanceof FormData ? {} : { 'content-type': 'application/json' }) }),
      ...(cookieArg ? { cookie: cookieArg } : {}),
      ...extra,
    },
    ...(data === undefined ? {} : { body: data instanceof FormData ? data : JSON.stringify(data) }),
  });
  const res = await handleApi(req, env);
  const content: unknown = res.headers.get('content-type')?.includes('application/json') ? await res.clone().json() : null;
  return { res, data: content as T };
}

const session = ({res}: {res: Response}) => res.headers.get('set-cookie')!.split(';')[0];
test('authorization rejects anonymous administration and cross-site writes',async()=>{assert.equal((await request<Work[]>('admin/works')).res.status,401);assert.equal((await request('auth/login','POST',{username:'owner',password:'wrong'},'',{origin:'https://evil.test'})).res.status,403);assert.equal((await request('auth/setup','POST',{username:'owner',password:'safe-test-password-123'})).res.status,403)});
test('public gallery allows anonymous reading before setup', async () => {
  assert.equal((await request<Catalog>('catalog', 'GET', undefined, '')).res.status, 200);
  const session = await request<GallerySession>('session', 'GET', undefined, '');
  assert.equal(session.data.needsSetup, true);
  assert.equal(session.data.user, null);
  assert.equal((await request('auth/setup', 'POST', {username:'owner',password:'safe-test-password-123',setupCode:'incorrect'}, '', {'oai-authenticated-user-id':'irrelevant'})).res.status, 403);
});
test('owner-only initialization stores hash and generates a recovery code',async()=>{const r=await request<RecoveryReply>('auth/setup','POST',{username:'owner',password:'safe-test-password-123',setupCode:'test-owner-activation'},'');assert.equal(r.res.status,201);cookie=session(r);recovery=r.data.recovery;assert.ok(recovery.length===64);assert.match(r.res.headers.get('set-cookie')!,/HttpOnly; SameSite=Lax; Max-Age=604800; Secure/);const u=db.db.prepare('SELECT * FROM users WHERE id=?').get('owner');assert.ok(typeof u?.password_hash === 'string' && u.password_hash.startsWith('scrypt$16384$8$5$'));assert.notEqual(u.password_hash,'safe-test-password-123');assert.equal((await request('auth/setup','POST',{username:'second',password:'different-password-123',setupCode:'test-owner-activation'},'')).res.status,409)});
test('login and session validation work independently of platform identity',async()=>{assert.equal((await request('auth/login','POST',{username:'owner',password:'wrong'},'')).res.status,401);const r=await request('auth/login','POST',{username:'owner',password:'safe-test-password-123'},'');assert.equal(r.res.status,200);cookie=session(r);assert.equal((await request<GallerySession>('session')).data.user?.role,'admin');assert.equal((await request<GallerySession>('session','GET',undefined,'')).data.user,null)});
test('upload persists original and derivatives privately with duplicate detection',async()=>{function form(){const f=new FormData();f.append('original',new Blob([readFileSync('public/demo/coastal-pier.jpg')],{type:'image/jpeg'}),'test.jpg');const webp=Buffer.from('RIFF0000WEBPtest');f.append('display',new Blob([webp],{type:'image/webp'}),'display.webp');f.append('thumb',new Blob([webp],{type:'image/webp'}),'thumb.webp');f.append('width','1600');f.append('height','1067');return f}const r=await request<IdReply>('admin/works','POST',form());assert.equal(r.res.status,201);wid=r.data.id;assert.equal(bucket.data.size,3);assert.equal((await request<IdReply>('admin/works','POST',form())).res.status,409);assert.equal((await request('media/'+wid+'/original','GET',undefined,'')).res.status,404);assert.equal((await request('media/'+wid+'/original')).res.status,200)});
test('publishing an album never publishes a private photo',async()=>{const a=await request<IdReply>('admin/albums','POST',{title:'Public album',mode:'public',published:true,workIds:[wid],download:'none'});assert.equal(a.res.status,200);aid=a.data.id;const r=await request<AlbumDetail>('albums/'+aid,'GET',undefined,'');assert.equal(r.res.status,200);assert.equal(r.data.count,0);assert.equal(r.data.cover,null);assert.equal((await request<Catalog>('catalog','GET',undefined,'')).data.works.length,0);assert.equal((await request(`media/${wid}/thumb?album=${aid}`,'GET',undefined,'')).res.status,404)});
test('explicit photo permission enables public viewing while originals remain protected',async()=>{await request('admin/works/batch','PATCH',{ids:[wid],action:'privacy',value:'inherit'});const r=await request<AlbumDetail>('albums/'+aid,'GET',undefined,'');assert.equal(r.data.count,1);assert.equal(r.data.works[0].original,undefined);assert.equal(r.data.works[0].original_key,undefined);assert.equal((await request(`media/${wid}/display?album=${aid}`,'GET',undefined,'')).res.status,200);assert.equal((await request(`media/${wid}/original?album=${aid}`,'GET',undefined,'')).res.status,403);assert.equal((await request(`media/${wid}/display?album=${aid}&download=1`,'GET',undefined,'')).res.status,403)});
test('unlisted links are required for both album data and files and can be revoked',async()=>{await request('admin/albums/'+aid,'PATCH',{title:'Link album',mode:'link',published:true,workIds:[wid],download:'display'});const r=await request<ShareReply>('admin/albums/'+aid+'/share','POST',{});const token=new URL('https://gallery.test'+r.data.url).searchParams.get('token');assert.equal((await request<AlbumDetail>('albums/'+aid,'GET',undefined,'')).res.status,404);assert.equal((await request<AlbumDetail>(`albums/${aid}?token=${token}`,'GET',undefined,'')).data.count,1);assert.equal((await request(`media/${wid}/display`,'GET',undefined,'')).res.status,404);assert.equal((await request(`media/${wid}/display?album=${aid}&token=${token}&download=1`,'GET',undefined,'')).res.status,200);assert.equal((await request(`media/${wid}/original?album=${aid}&token=${token}`,'GET',undefined,'')).res.status,403);await request('admin/albums/'+aid+'/share','POST',{revoke:true});assert.equal((await request(`media/${wid}/display?album=${aid}&token=${token}`,'GET',undefined,'')).res.status,404)});
test('password albums hide identity and require an expiring versioned grant',async()=>{await request('admin/albums/'+aid,'PATCH',{title:'Secret title',mode:'password',password:'album-password-123',published:true,workIds:[wid]});const r=await request<ShareReply>('admin/albums/'+aid+'/share','POST',{});const token=new URL('https://gallery.test'+r.data.url).searchParams.get('token');const locked=await request<AlbumDetail>(`albums/${aid}?token=${token}`,'GET',undefined,'');assert.equal(locked.res.status,401);assert.equal(locked.data.title,undefined);assert.equal((await request(`albums/${aid}/unlock?token=${token}`,'POST',{password:'wrong'},'')).res.status,401);const unlock=await request(`albums/${aid}/unlock?token=${token}`,'POST',{password:'album-password-123'},'');assert.equal(unlock.res.status,200);const grant=session(unlock);assert.equal((await request<AlbumDetail>(`albums/${aid}?token=${token}`,'GET',undefined,grant)).data.count,1);await request('admin/albums/'+aid,'PATCH',{title:'Secret title',mode:'password',password:'changed-password-456',published:true,workIds:[wid]});assert.equal((await request(`media/${wid}/display?album=${aid}&token=${token}`,'GET',undefined,grant)).res.status,404)});
test('visitor roles and named-account grants remain separate',async()=>{const u=await request<IdReply>('admin/users','POST',{username:'visitor',password:'visitor-password-123'});visitorId=u.data.id;const login=await request('auth/login','POST',{username:'visitor',password:'visitor-password-123'},'');visitorCookie=session(login);assert.equal((await request('admin/works','GET',undefined,visitorCookie)).res.status,403);await request('admin/albums/'+aid,'PATCH',{title:'Invited only',mode:'users',published:true,workIds:[wid],userIds:[]});assert.equal((await request<AlbumDetail>('albums/'+aid,'GET',undefined,visitorCookie)).res.status,404);await request('admin/albums/'+aid,'PATCH',{title:'Invited only',mode:'users',published:true,workIds:[wid],userIds:[visitorId]});assert.equal((await request<AlbumDetail>('albums/'+aid,'GET',undefined,visitorCookie)).data.count,1);assert.equal((await request(`media/${wid}/display?album=${aid}`,'GET',undefined,visitorCookie)).res.status,200);await request('admin/users/'+visitorId,'PATCH',{active:false});assert.equal((await request<GallerySession>('session','GET',undefined,visitorCookie)).data.user,null);assert.equal((await request<AlbumDetail>('albums/'+aid,'GET',undefined,visitorCookie)).res.status,404)});
test('same file can be in multiple albums and removing one relation preserves it',async()=>{const a=await request<IdReply>('admin/albums','POST',{title:'Second album',mode:'private',workIds:[wid]});assert.equal((await request<Work[]>('admin/works')).data.length,1);await request('admin/albums/'+a.data.id,'DELETE',{});assert.equal((await request<Work[]>('admin/works')).data.length,1);assert.equal(bucket.data.size,3)});
test('expired sharing and archived photos disappear from catalog',async()=>{await request('admin/albums/'+aid,'PATCH',{title:'Public',mode:'public',published:true,workIds:[wid]});await request('admin/works/batch','PATCH',{ids:[wid],action:'archive',value:true});assert.equal((await request<Catalog>('catalog','GET',undefined,'')).data.works.length,0);await request('admin/works/batch','PATCH',{ids:[wid],action:'archive',value:false});db.db.prepare('UPDATE albums SET expires_at=? WHERE id=?').run(Date.now()-1000,aid);assert.equal((await request<Catalog>('catalog','GET',undefined,'')).data.albums.length,0);assert.equal((await request(`media/${wid}/display?album=${aid}`,'GET',undefined,'')).res.status,404);db.db.prepare('UPDATE albums SET expires_at=NULL WHERE id=?').run(aid)});
test('trash restores privately, and permanent deletion is explicit',async()=>{assert.equal((await request('admin/works/'+wid,'DELETE',{confirm:'DELETE'})).res.status,400);await request('admin/works/batch','PATCH',{ids:[wid],action:'trash'});assert.equal((await request<Catalog>('catalog','GET',undefined,'')).data.works.length,0);await request('admin/works/batch','PATCH',{ids:[wid],action:'restore'});assert.equal((await request<Work[]>('admin/works')).data[0].privacy,'private')});
test('content export excludes account credentials and share secrets',async()=>{const r=await request<ExportReply>('admin/export');assert.equal(r.res.status,200);const text=JSON.stringify(r.data);for(const forbidden of ['password_hash','token_hash','recovery_hash','original_key','sessions'])assert.ok(!text.includes(forbidden));assert.ok(r.data.works[0].download);assert.equal(r.data.albumWorks.length,1)});
test('password recovery rotates recovery codes and invalidates old sessions',async()=>{const oldCookie=cookie;const r=await request<RecoveryReply>('auth/recover','POST',{username:'owner',recovery,password:'recovered-password-456'},'');assert.equal(r.res.status,200);assert.notEqual(r.data.recovery,recovery);assert.equal((await request<GallerySession>('session','GET',undefined,oldCookie)).data.user,null);assert.equal((await request('auth/recover','POST',{username:'owner',recovery,password:'other-password-123'},'')).res.status,401);const login=await request('auth/login','POST',{username:'owner',password:'recovered-password-456'},'');assert.equal(login.res.status,200);cookie=session(login)});
test('permanent deletion removes objects and associations',async()=>{await request('admin/works/batch','PATCH',{ids:[wid],action:'trash'});assert.equal((await request('admin/works/'+wid,'DELETE',{})).res.status,400);assert.equal((await request('admin/works/'+wid,'DELETE',{confirm:'DELETE'})).res.status,200);assert.equal(bucket.data.size,0);assert.equal(db.db.prepare('SELECT count(*) n FROM album_works').get()!.n,0)});
test('rate limits prevent repeated account guessing',async()=>{let last=0;for(let i=0;i<11;i++)last=(await request('auth/login','POST',{username:'nobody',password:'invalid'},'',{'cf-connecting-ip':'qa-limit'})).res.status;assert.equal(last,429)});

test('owners can edit public copy and profiles without discarding unrelated settings', async () => {
  const site = () => request<SiteSettings>('site', 'GET', undefined, '').then(reply => reply.data);
  const write = (patch: object) => request('admin/settings', 'PATCH', patch);
  const legacy = {name:'草木', bio:'旧站介绍', theme:'dark'};
  db.db.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('site',?)").run(JSON.stringify(legacy));
  assert.deepEqual((await site()).copy, {});

  const [a, b] = await Promise.all([
    write({copy: {navAbout:'作者手记', demoShowTitle:'暮色', aboutEyebrow:''}}),
    write({bio:'第一段。\n第二段。', copy: {aboutHeadline:'黄昏以后\n还有光'}}),
  ]);
  assert.equal(a.res.status, 200);
  assert.equal(b.res.status, 200);
  const both = await site();
  assert.equal(both.name, '草木');
  assert.equal(both.theme, 'dark');
  assert.equal(both.bio, '第一段。\n第二段。');
  assert.deepEqual(both.copy,{navAbout:'作者手记',demoShowTitle:'暮色',aboutEyebrow:'',aboutHeadline:'黄昏以后\n还有光'});
  assert.equal((await request('admin/settings','PATCH',{copy:{navAbout:'访客写入'}},'')).res.status,401);
  assert.equal((await write({copy:{navAbout:'  '}})).res.status,400);
  assert.equal((await write({copy:{demoShowTitle:'云'.repeat(101)}})).res.status,400);
  assert.equal((await write({copy:{inventedField:'坏字段'}})).res.status,400);
  assert.equal((await write({bio:'更新介绍',copy:{aboutHeadline:null}})).res.status,200);
  const reset = await site();
  assert.ok(!('aboutHeadline' in reset.copy));
  assert.equal(reset.copy.aboutEyebrow,'');
  assert.equal(reset.copy.navAbout,'作者手记');
  assert.equal((await write({copy:{navAbout:'关于'}})).res.status,200);
  assert.equal((await site()).copy.navAbout,undefined);
});

test('the demo headings, photo captions and album pages share the saved wording', async () => {
  const {defaults} = await import('../lib/model');
  const {makeCopyReader, mediumLabel} = await import('../lib/site-copy');
  const {demoCatalog} = await import('../lib/demo');
  const custom = makeCopyReader({
    demoShowTitle:'傍晚', demoAlbum2Title:'一扇窗', demoWindowLightTitle:'晚风',
    aboutEyebrow:'', mediumPhoto:'静帧', viewerFilm:'打开 {title}',
  }, {...defaults, englishName:'QIAN'});
  const catalog = demoCatalog(custom);
  assert.equal(catalog.exhibitions[0].title,'傍晚');
  assert.equal(catalog.albums[1].title,'一扇窗');
  assert.equal(catalog.albums[1].cover?.title,'晚风');
  assert.equal(catalog.exhibitions[0].works?.[0].title,'晚风');
  assert.equal(catalog.works[6].title,'晚风');
  assert.ok(catalog.works[6].credit && catalog.works[6].source);
  assert.equal(custom('aboutEyebrow'),'');
  assert.equal(custom('viewerFilm',{title:'晚风'}),'打开 晚风');
  assert.equal(custom('showKicker'),'AN QIAN EXHIBITION');
  assert.equal(mediumLabel(custom,'photography'),'静帧');
});

test('HEIC keeps the uploaded bytes, preview MIME and album privacy', async () => {
  const {imageMime}=await import('../lib/image-format');
  const bytes=readFileSync('tests/fixtures/color-swatches.heic');
  const jpeg=readFileSync('public/demo/coast.jpg');
  assert.equal(imageMime(bytes),'image/heic');
  const fake=Buffer.from(bytes);
  fake.write('avif',8);
  assert.equal(imageMime(fake),null);
  assert.equal(imageMime(bytes.subarray(0,14)),null);
  function multipart(data:Uint8Array, type:string) {
    const f=new FormData();
    f.append('original',new Blob([new Uint8Array(data)],{type}),'mobile.heic');
    for(const variant of ['display','thumb']) f.append(variant,new Blob([jpeg],{type:'image/jpeg'}),variant+'.jpg');
    f.append('width','128'); f.append('height','96'); f.append('albumId',aid); return f;
  }
  assert.equal((await request<IdReply>('admin/works','POST',multipart(fake,'image/heic'))).res.status,400);
  const inserted=await request<IdReply>('admin/works','POST',multipart(bytes,'application/octet-stream'));
  assert.equal(inserted.res.status,201);
  const wid=inserted.data.id;
  const original=await request('media/'+wid+'/original?download=1');
  assert.equal(original.res.headers.get('content-type'),'image/heic');
  assert.deepEqual(Buffer.from(await original.res.arrayBuffer()),bytes);
  assert.match(original.res.headers.get('content-disposition')!,/mobile.heic/);
  const image=await request('media/'+wid+'/display?download=1');
  assert.equal(image.res.headers.get('content-type'),'image/jpeg');
  assert.match(image.res.headers.get('content-disposition')!,/\.jpg$/);
  assert.deepEqual(Buffer.from(await image.res.arrayBuffer()),jpeg);
  assert.equal((await request('media/'+wid+'/thumb?album='+aid,'GET',undefined,'')).res.status,404);
  assert.equal((await request<IdReply>('admin/works','POST',multipart(bytes,'image/heic'))).res.status,409);
  assert.equal(db.db.prepare('SELECT COUNT(*) AS n FROM album_works WHERE album_id=? AND work_id=?').get(aid,wid)!.n,1);
});

test('on-page text edits update only the chosen field and detect stale edits', async () => {
  const work=(await request<Work[]>('admin/works')).data[0];
  const edit=(kind:string,id:string,field:string,previous:string,value:string,auth=cookie)=>
    request('admin/inline-text/'+kind+'/'+id,'PATCH',{field,previous,value},auth);
  assert.equal((await edit('works',work.id,'title',work.title,'午后','')).res.status,401);
  assert.equal((await edit('works',work.id,'title',work.title,'午后')).res.status,200);
  assert.equal((await edit('works',work.id,'title',work.title,'另一个标题')).res.status,409);
  assert.equal((await edit('works',work.id,'privacy','private','inherit')).res.status,400);
  assert.equal((await edit('sessions',work.id,'title','','x')).res.status,400);
  const actual=(await request<Work[]>('admin/works')).data[0];
  assert.equal(actual.title,'午后'); assert.equal(actual.privacy,'private');
  const album=(await request<AlbumDetail[]>('admin/albums')).data.find(album=>album.id===aid);
  assert.ok(album);
  assert.equal((await edit('albums',aid,'subtitle',album.subtitle,'Late light')).res.status,200);
  const same=(await request<AlbumDetail[]>('admin/albums')).data.find(album=>album.id===aid);
  assert.ok(same);
  assert.equal(same.download,album.download);assert.deepEqual(same.works,album.works);
  const {data:e}=await request<IdReply>('admin/exhibitions','POST',{title:'Clouds',published:true,blocks:[]});
  assert.equal((await edit('exhibitions',e.id,'title','Clouds','云影')).res.status,200);
  assert.equal((await request<Catalog>('catalog','GET',undefined,'')).data.exhibitions.find(show=>show.id===e.id)?.title,'云影');
});

test('visitor rehearsal covers locks, expiry, accounts, cover fallback and download', async () => {
  const {previewGate,previewAlbum}=await import('../lib/visitor-preview');
  const users=[{id:'chosen',username:'one',role:'visitor',active:1},{id:'off',username:'two',role:'visitor',active:0}];
  const model={mode:'public',download:'display',title:'画册',subtitle:'',description:'',category:'',year:'',cover_id:'hide',expiry:'',published:0,userIds:['chosen','off']};
  assert.equal(previewGate(model,'anonymous',users,false),'draft');
  assert.equal(previewGate(model,'anonymous',users,true),'album');
  assert.equal(previewGate({...model,expiry:'2022-01-01'},'anonymous',users,true),'expired');
  for(const mode of ['private','link','password','users']) assert.equal(previewGate({...model,mode},'anonymous',users,true),'denied');
  assert.equal(previewGate({...model,mode:'link'},'linked',users,true),'album');
  assert.equal(previewGate({...model,mode:'password'},'linked',users,true),'locked');
  assert.equal(previewGate({...model,mode:'password'},'unlocked',users,true),'album');
  assert.equal(previewGate({...model,mode:'users'},'account:chosen',users,true),'album');
  assert.equal(previewGate({...model,mode:'users'},'account:off',users,true),'denied');
  const example=(await request<Work[]>('admin/works')).data[0];
  const chosen=[{...example,id:'hide',privacy:'private'},{...example,id:'archive',privacy:'inherit',archived:1},
    {...example,id:'one',privacy:'inherit'},{...example,id:'two',privacy:'inherit'}];
  const preview=previewAlbum(model,chosen);
  assert.equal(preview.cover?.id,'one');
  assert.deepEqual(preview.works?.map(w=>[w.id,w.download,w.original]),[['one','display',undefined],['two','display',undefined]]);
});

test('album validation and storage failures leave publication, cover, accounts and order unchanged', async () => {
  const original = (await request<AlbumDetail[]>('admin/albums')).data.find(album=>album.id===aid);
  assert.ok(original);
  const originalIds = original.works.map(work=>work.id);
  const before = db.db.prepare('SELECT * FROM albums WHERE id=?').get(aid);
  const invalid = {title:'Must not publish',mode:'public',published:true,workIds:originalIds,userIds:Array(101).fill(visitorId)};
  assert.equal((await request('admin/albums/'+aid,'PATCH',invalid)).res.status,400);
  assert.deepEqual(db.db.prepare('SELECT * FROM albums WHERE id=?').get(aid),before);
  const albumCount = db.db.prepare('SELECT count(*) n FROM albums').get()!.n;
  assert.equal((await request<IdReply>('admin/albums','POST',invalid)).res.status,400);
  assert.equal(db.db.prepare('SELECT count(*) n FROM albums').get()!.n,albumCount);
  assert.equal((await request('admin/albums/'+aid,'PATCH',{...invalid,userIds:[],workIds:[{}]})).res.status,400);
  assert.deepEqual(db.db.prepare('SELECT * FROM albums WHERE id=?').get(aid),before);

  db.db.exec("CREATE TRIGGER qa_album_save_failure BEFORE INSERT ON album_works BEGIN SELECT RAISE(ABORT,'simulated storage failure'); END");
  try {
    assert.equal((await request('admin/albums/'+aid,'PATCH',{
      title:'Must roll back',mode:'public',published:true,cover_id:originalIds[0],workIds:originalIds,userIds:[visitorId],
    })).res.status,500);
    assert.deepEqual(db.db.prepare('SELECT * FROM albums WHERE id=?').get(aid),before);
    const after = (await request<AlbumDetail[]>('admin/albums')).data.find(album=>album.id===aid);
    assert.ok(after);
    assert.deepEqual(after.works.map(work=>work.id),originalIds);
    assert.deepEqual(after.userIds,original.userIds);
  } finally { db.db.exec('DROP TRIGGER qa_album_save_failure'); }
});

test('a 600-photo album saves its order in a bounded query count and exposes only allowed photos', async () => {
  const local = new DB();
  local.db.prepare('INSERT INTO users(id,username,password_hash,role,active,created_at) VALUES(?,?,?,?,?,?)').run('owner','bulk_owner','unused','admin',1,Date.now());
  local.db.prepare('INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,?,?)').run(digest('bulk-session'),'owner',Date.now()+60000);
  const insert = local.db.prepare('INSERT INTO works(id,title,original_key,display_key,thumb_key,mime,filename,checksum,width,height,bytes,created_at,privacy,archived) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  for (let i=0;i<600;i++) insert.run('bulk-'+i,'Photo '+i,'original-'+i,'display-'+i,'thumb-'+i,'image/jpeg','photo.jpg','checksum-'+i,128,96,100,i,i===599?'private':'inherit',i===598?1:0);
  let queries=0;
  const prepare=local.prepare.bind(local);
  local.prepare=(sql:string)=>{queries++;return prepare(sql)};
  const call=async<T = unknown>(path:string,method='GET',data?:object,authorized=true)=>{
    const response=await handleApi(new Request('https://gallery.test/api/'+path,{
      method,headers:{origin:'https://gallery.test',...(authorized?{cookie:'ai_session=bulk-session'}:{}),'content-type':'application/json'},
      ...(data?{body:JSON.stringify(data)}:{}),
    }),bindings(local));
    return {response,data:await response.json() as T};
  };
  const order=Array.from({length:600},(_,i)=>'bulk-'+(599-i));
  const saved=await call<IdReply>('admin/albums','POST',{title:'Large album',mode:'public',published:true,cover_id:'bulk-599',workIds:order});
  assert.equal(saved.response.status,200);
  assert.ok(queries<12,'save should not issue one query per photo; got '+queries);
  const publicAlbum=(await call<AlbumDetail>('albums/'+saved.data.id,'GET',undefined,false)).data;
  assert.equal(publicAlbum.count,598);
  assert.equal(publicAlbum.cover_id,'bulk-597');
  assert.equal(publicAlbum.cover?.id,'bulk-597');
  assert.deepEqual(publicAlbum.works.map(work=>work.id),order.slice(2));
  const catalog=(await call<Catalog>('catalog','GET',undefined,false)).data;
  assert.equal(catalog.albums[0].count,598);
  assert.equal(catalog.works.length,598);
  assert.ok(!JSON.stringify(catalog).includes('bulk-599'));
  assert.equal((await call('media/bulk-599/thumb?album='+saved.data.id,'GET',undefined,false)).response.status,404);
  assert.equal((await call('media/bulk-598/display?album='+saved.data.id,'GET',undefined,false)).response.status,404);
  assert.equal(local.db.prepare("SELECT privacy FROM works WHERE id='bulk-599'").get()!.privacy,'private');
  const rearranged=[...order].reverse();
  queries=0;
  assert.equal((await call('admin/albums/'+saved.data.id,'PATCH',{title:'Large album',mode:'public',published:true,workIds:rearranged})).response.status,200);
  assert.ok(queries<12);
  assert.deepEqual((await call<AlbumDetail>('albums/'+saved.data.id,'GET',undefined,false)).data.works.map(work=>work.id),rearranged.slice(0,598));
  local.db.close();
});

test('public exhibitions follow authored blocks for homepage, cover and lightbox without exposing hidden works', async () => {
  const local = new DB();
  try {
    local.db.prepare('INSERT INTO users(id,username,password_hash,role,active,created_at) VALUES(?,?,?,?,?,?)')
      .run('owner','show_owner','unused','admin',1,Date.now());
    local.db.prepare('INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,?,?)')
      .run(digest('show-session'),'owner',Date.now()+60000);
    const insert = local.db.prepare('INSERT INTO works(id,title,original_key,display_key,thumb_key,mime,filename,checksum,width,height,bytes,created_at,privacy,archived,deleted_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
    for (const [id,created,privacy,archived,deleted] of [
      ['a',300,'inherit',0,null], ['b',200,'inherit',0,null], ['c',100,'inherit',0,null],
      ['hidden-private',400,'private',0,null], ['hidden-archived',500,'inherit',1,null],
      ['hidden-deleted',600,'inherit',0,1], ['hidden-unlisted',700,'inherit',0,null],
      ['text-only',800,'inherit',0,null],
    ] as const) insert.run(id,id,'original-'+id,'display-'+id,'thumb-'+id,'image/jpeg',id+'.jpg','checksum-'+id,120,180,100,created,privacy,archived,deleted);
    local.db.prepare('INSERT INTO albums(id,title,mode,published,created_at) VALUES(?,?,?,?,?)')
      .run('public-show-source','Public works','public',1,Date.now());
    const join = local.db.prepare('INSERT INTO album_works(album_id,work_id,sort) VALUES(?,?,?)');
    ['a','b','c','hidden-private','hidden-archived','hidden-deleted','text-only'].forEach((id,index)=>join.run('public-show-source',id,index));
    const call = async<T = unknown>(path:string,method='GET',data?:object,authorized=false) => {
      const response = await handleApi(new Request('https://gallery.test/api/'+path,{
        method, headers:{origin:'https://gallery.test','content-type':'application/json',...(authorized?{cookie:'ai_session=show-session'}:{})},
        ...(data?{body:JSON.stringify(data)}:{}),
      }),bindings(local));
      return {response,data:await response.json() as T};
    };
    const block = (id:string,layout:string,workIds:string[]) => ({id,layout,workIds,text:''});
    const created = await call<IdReply>('admin/exhibitions','POST',{
      title:'Authored order',published:true,featured:true,blocks:[
        block('first','single',['b']), block('private','single',['hidden-private']),
        block('pair','pair',['a','hidden-archived']), block('words','text',['text-only']),
        block('last','full',['c']), block('repeat','single',['b']),
        block('unlisted','single',['hidden-unlisted']), block('deleted','single',['hidden-deleted']),
      ],
    },true);
    assert.equal(created.response.status,200);
    for (const authorized of [false,true]) {
      const result = await call<Catalog>('catalog','GET',undefined,authorized);
      assert.equal(result.response.status,200);
      // The index has library order; the homepage and exhibition share authored order.
      assert.deepEqual(result.data.works.map(work=>work.id),['text-only','a','b','c']);
      const exhibition = result.data.exhibitions.find(show=>show.id===created.data.id);
      assert.ok(exhibition);
      assert.equal(exhibition.featured,1);
      assert.deepEqual(exhibition.works?.map(work=>work.id),['b','a','c']);
      assert.equal(exhibition.cover?.id,'b');
      assert.deepEqual(exhibition.blocks.map(entry=>entry.workIds),[['b'],[],['a'],[],['c'],['b'],[],[]]);
      assert.ok(!JSON.stringify(exhibition).includes('hidden-'));
      assert.ok(!JSON.stringify(exhibition).includes('text-only'));
    }
    for (const id of ['hidden-private','hidden-archived','hidden-deleted','hidden-unlisted']) {
      assert.equal((await call('media/'+id+'/display')).response.status,404);
    }
  } finally { local.db.close(); }
});
