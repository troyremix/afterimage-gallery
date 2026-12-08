import { checkOrigin, cookies, digest, HttpError, passwordHash, randomToken, requireString, sessionCookie, validPassword, validSetupCode, validUsername, verifyPassword } from './auth';
import { catalogField } from './editor-fields';
import { imageMime } from './image-format';
import { defaults, type Album, type Exhibition, type GalleryUser, type SiteSettings, type Work } from './model';
import { copyFields, type CopyKey } from './site-copy';
type WorkRow = Pick<Work, 'id' | 'title' | 'description' | 'date' | 'location' | 'medium' | 'alt' | 'privacy'
  | 'width' | 'height' | 'bytes' | 'focus_x' | 'focus_y' | 'archived' | 'created_at' | 'deleted_at'> & {
  tags: string; original_key: string; display_key: string; thumb_key: string; mime: string; filename: string; checksum: string;
};
type AlbumRow = Pick<Album, 'id' | 'title' | 'subtitle' | 'description' | 'category' | 'year'
  | 'cover_id' | 'mode' | 'expires_at' | 'download' | 'published' | 'sort'> & {
  password_hash: string | null; token_hash: string | null; created_at: number;
};
type ExhibitionRow = Omit<Exhibition, 'blocks' | 'works' | 'cover'> & { blocks: string; created_at: number };
type UserRow = GalleryUser & { password_hash: string; recovery_hash: string | null; created_at: number };
type AlbumWorkRow = { album_id: string; work_id: string; sort: number };
const now=()=>Date.now(); const id=()=>crypto.randomUUID();
const json=(v:unknown,status=200,extra:Record<string,string>={})=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin',...extra}});
const rows = async <T>(db: D1Database, sql: string, ...values: unknown[]) =>
  (await db.prepare(sql).bind(...values).all<T>()).results;
const first = <T>(db: D1Database, sql: string, ...values: unknown[]) => db.prepare(sql).bind(...values).first<T>();
const run = (db: D1Database, sql: string, ...values: unknown[]) => db.prepare(sql).bind(...values).run();
function parse<T>(text: string, fallback: T): T {
  try { return JSON.parse(text) as T; }
  catch { return fallback; }
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
async function body(req: Request): Promise<Record<string, unknown>> {
  if (+(req.headers.get('content-length') || 0) > 1_000_000) throw new HttpError(413, '内容太大');
  const text = await req.text();
  if (text.length > 1_000_000) throw new HttpError(413, '内容太大');
  const value = parse<unknown>(text, null);
  if (!isRecord(value)) throw new HttpError(400, '内容格式不正确');
  return value;
}
function choose(value: unknown, allowed: string[], name: string) {
  if (typeof value !== 'string' || !allowed.includes(value)) throw new HttpError(400, name + '无效');
  return value;
}
function integer(v: unknown,min:number,max:number){const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)throw new HttpError(400,'数值超出范围');return Math.round(n);}
function tagList(v: unknown){if(!Array.isArray(v)||v.length>30)throw new HttpError(400,'最多设置 30 个标签');return v.map((tag: unknown)=>requireString(tag,'标签',40)).filter(Boolean);}
function cleanUrl(v: unknown){const s=requireString(v??'','网址',500);if(s&&!/^https:\/\//.test(s))throw new HttpError(400,'链接需要以 https:// 开头');return s;}
async function userFor(req:Request,db:D1Database){const token=cookies(req).ai_session;if(!token)return null;return first<GalleryUser>(db,'SELECT u.id,u.username,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires_at>? AND u.active=1',digest(token),now());}
function admin(user:GalleryUser|null): asserts user is GalleryUser{if(user?.role!=='admin')throw new HttpError(user?403:401,'请使用管理员账号登录');}
async function rateLimit(db:D1Database,key:string,limit=10){const reset=now()+15*60000;await run(db,'INSERT INTO attempts (key,count,reset_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN reset_at<? THEN 1 ELSE count+1 END, reset_at=CASE WHEN reset_at<? THEN ? ELSE reset_at END',digest(key),reset,now(),now(),reset);const a=await first<{ count: number }>(db,'SELECT count FROM attempts WHERE key=?',digest(key));if(a&&a.count>limit)throw new HttpError(429,'尝试次数过多，请 15 分钟后重试');}
async function newSession(req:Request,db:D1Database,userId:string){const token=randomToken();await run(db,'DELETE FROM sessions WHERE expires_at<?',now());await run(db,'INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,?,?)',digest(token),userId,now()+7*86400000);return sessionCookie(req,'ai_session',token);}
function clientKey(req:Request){return req.headers.get('cf-connecting-ip')||'unknown';}
export async function albumAccess(db:D1Database,album:AlbumRow|null,user:GalleryUser|null,req:Request){
  if(!album)return false;if(user?.role==='admin')return true;
  if(!album.published||(album.expires_at&&album.expires_at<=now()))return false;
  if(album.mode==='public')return true;
  if(album.mode==='users')return !!user&&!!await first(db,'SELECT user_id FROM album_users WHERE album_id=? AND user_id=?',album.id,user.id);
  const token=new URL(req.url).searchParams.get('token');
  if(!token||!album.token_hash||digest(token)!==album.token_hash)return false;
  if(album.mode==='link')return true;
  if(album.mode==='password'){const grant=cookies(req)[`ai_album_${album.id.replace(/-/g,'')}`];if(!grant)return false;return !!await first(db,'SELECT hash FROM album_grants WHERE hash=? AND album_id=? AND version=? AND expires_at>?',digest(grant),album.id,String(album.password_hash)+album.token_hash,now());}
  return false;
}
export async function workAccess(db:D1Database,work:WorkRow|null,user:GalleryUser|null,req:Request){
 if(!work)return false;if(user?.role==='admin')return true;
 if(work.deleted_at||work.archived||work.privacy!=='inherit')return false;
 const url=new URL(req.url);const albumId=url.searchParams.get('album');
 if(albumId){const exists=await first(db,'SELECT work_id FROM album_works WHERE album_id=? AND work_id=?',albumId,work.id);return !!exists&&albumAccess(db,await first<AlbumRow>(db,'SELECT * FROM albums WHERE id=?',albumId),user,req);}
 return !!await first(db,"SELECT a.id FROM albums a JOIN album_works aw ON a.id=aw.album_id WHERE aw.work_id=? AND a.mode='public' AND a.published=1 AND (a.expires_at IS NULL OR a.expires_at>?) LIMIT 1",work.id,now());
}
function publicWork(w:WorkRow,context='',isAdmin=false){const q=context?`?${context}`:'';const base=`/api/media/${w.id}`;return {id:w.id,title:w.title,description:w.description,date:w.date,tags:parse<string[]>(w.tags, []),location:w.location,medium:w.medium,alt:w.alt,privacy:w.privacy,width:w.width,height:w.height,focus_x:w.focus_x,focus_y:w.focus_y,thumb:base+'/thumb'+q,image:base+'/display'+q,...(isAdmin?{original:base+'/original',bytes:w.bytes,filename:w.filename,archived:w.archived,created_at:w.created_at,deleted_at:w.deleted_at}:{}),context};}
function cleanAlbum(a:AlbumRow){const {password_hash,token_hash,...safe}=a;return {...safe,hasPassword:!!password_hash,hasLink:!!token_hash};}
async function albumData(db:D1Database,a:AlbumRow,user:GalleryUser|null,req:Request,full=false){const isAdmin=user?.role==='admin';const context=new URLSearchParams({album:a.id});const token=new URL(req.url).searchParams.get('token');if(token)context.set('token',token);const list=await rows<WorkRow>(db,`SELECT w.* FROM works w JOIN album_works aw ON aw.work_id=w.id WHERE aw.album_id=? AND w.deleted_at IS NULL ${isAdmin?'':"AND w.archived=0 AND w.privacy='inherit'"} ORDER BY aw.sort,w.created_at`,a.id);const works=list.map(w=>({...publicWork(w,context.toString(),isAdmin),download:a.download}));const cover=works.find(w=>w.id===a.cover_id)||works[0]||null;return {...cleanAlbum(a),...(!isAdmin?{cover_id:cover?.id||null}:{}),count:works.length,cover,...(full?{works}:{}),...(isAdmin?{userIds:(await rows<{ user_id: string }>(db,'SELECT user_id FROM album_users WHERE album_id=?',a.id)).map(x=>x.user_id)}:{})};}
export async function siteSettings(db: D1Database): Promise<SiteSettings> {
  const row = await first<{ value: string }>(db, "SELECT value FROM settings WHERE key='site'");
  return { ...defaults, ...(row ? parse<Partial<SiteSettings>>(row.value, {}) : {}) };
}

function settingsPatch(input: Record<string, unknown>) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, '设置格式不正确');
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    switch (key) {
      case 'name': patch.name = requireString(value, '名称', 30, 1); break;
      case 'englishName': patch.englishName = requireString(value, '英文名', 50, 1); break;
      case 'tagline': patch.tagline = requireString(value, '简介', 200); break;
      case 'bio': patch.bio = requireString(value, '个人介绍', 3000); break;
      case 'contact': patch.contact = requireString(value ?? '', '联系邮箱', 120); break;
      case 'instagram': case 'avatar': patch[key] = cleanUrl(value); break;
      case 'theme': patch.theme = choose(value, ['light', 'dark'], '主题'); break;
      case 'motion': case 'demo': patch[key] = !!value; break;
      case 'copy': {
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, '文案格式不正确');
        const changes: Record<string, string | null> = {};
        for (const [field, text] of Object.entries(value)) {
          if (!Object.hasOwn(copyFields, field)) throw new HttpError(400, '未找到这个文案字段');
          const spec = copyFields[field as CopyKey];
          if (text === null || text === spec.value) {
            changes[field] = null;
            continue;
          }
          const checked = requireString(text, spec.label, spec.max);
          if (!spec.optional && !checked.trim()) throw new HttpError(400, spec.label + '需要填写');
          changes[field] = checked.trim() ? checked : '';
        }
        patch.copy = changes;
        break;
      }
    }
  }
  return patch;
}
async function publishedWorks(db:D1Database){return rows<WorkRow>(db,"SELECT DISTINCT w.* FROM works w JOIN album_works aw ON aw.work_id=w.id JOIN albums a ON a.id=aw.album_id WHERE w.deleted_at IS NULL AND w.archived=0 AND w.privacy='inherit' AND a.mode='public' AND a.published=1 AND (a.expires_at IS NULL OR a.expires_at>?) ORDER BY w.created_at DESC",now());}
async function exhibitionData(db:D1Database,e:ExhibitionRow,user:GalleryUser|null){
  const isAdmin=user?.role==='admin';
  const allowed=isAdmin?await rows<WorkRow>(db,'SELECT * FROM works WHERE deleted_at IS NULL'):await publishedWorks(db);
  const byId=new Map(allowed.map(work=>[work.id,work]));
  const blocks=parse<Exhibition['blocks']>(e.blocks, []).map(block=>({...block,workIds:block.layout==='text'?[]:
    (block.workIds||[]).filter((wid:string)=>byId.has(wid))}));
  // Homepage selection and lightbox navigation follow the curator's first occurrence.
  const ids=[...new Set<string>(blocks.flatMap(block=>block.workIds))];
  const works=ids.map(wid=>publicWork(byId.get(wid)!,'',isAdmin));
  return {...e,blocks,works,cover:works[0]||null};
}
export async function handleApi(req:Request,env:Cloudflare.Env):Promise<Response>{
 try{
 const db=env.DB;if(!db)throw new HttpError(503,'数据库尚未连接');checkOrigin(req);
 const path=new URL(req.url).pathname.replace(/^\/api\//,'').split('/');const method=req.method;const user=await userFor(req,db);
 if(path[0]==='session'&&method==='GET'){const count=await first(db,"SELECT id FROM users WHERE role='admin' LIMIT 1");return json({user,needsSetup:!count,canSetup:!count&&!!env.GALLERY_SETUP_SHA256});}
 if(path[0]==='auth'){
   if(path[1]==='logout'&&method==='POST'){const token=cookies(req).ai_session;if(token)await run(db,'DELETE FROM sessions WHERE hash=?',digest(token));return json({ok:true},200,{'Set-Cookie':sessionCookie(req,'ai_session','',0)});}
   if(method!=='POST')throw new HttpError(405,'不支持的操作');const b=await body(req);const username=validUsername(b.username);
   await rateLimit(db,'auth-ip:'+clientKey(req),40);await rateLimit(db,'auth-user:'+username);
   if(path[1]==='setup'){
      if(await first(db,"SELECT id FROM users WHERE role='admin'"))throw new HttpError(409,'管理员已创建，请登录');
      if (!validSetupCode(b.setupCode, env.GALLERY_SETUP_SHA256)) throw new HttpError(403, '管理员启用码不正确');
      const password = validPassword(b.password);
      const recovery = randomToken();
      const created = await run(db,
        'INSERT INTO users (id,username,password_hash,role,active,recovery_hash,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
        'owner', username, passwordHash(password), 'admin', 1, digest(recovery), now());
      if (!created.meta.changes) throw new HttpError(409, '管理员已创建，请登录');
      return json({ok:true,recovery},201,{'Set-Cookie':await newSession(req,db,'owner')});
   }
   const u=await first<UserRow>(db,'SELECT * FROM users WHERE username=?',username);
   if(path[1]==='recover'){
      const recovery=requireString(b.recovery,'恢复码',100,32);const pw=validPassword(b.password);
      if(!u||!u.active||!u.recovery_hash||digest(recovery)!==u.recovery_hash)throw new HttpError(401,'账号或恢复码不正确');const next=randomToken();
      await db.batch([db.prepare('UPDATE users SET password_hash=?,recovery_hash=? WHERE id=? AND recovery_hash=?').bind(passwordHash(pw),digest(next),u.id,digest(recovery)),db.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id)]);
      return json({ok:true,recovery:next});
   }
   if(path[1]!=='login')throw new HttpError(404,'没有这个操作');const password=requireString(b.password,'密码',128,1);
   const fallback='scrypt$16384$8$5$00000000000000000000000000000000$'+ '0'.repeat(64);
   if(!verifyPassword(password,u?.password_hash||fallback)||!u?.active)throw new HttpError(401,'账号或密码不正确');
   await run(db,'DELETE FROM attempts WHERE key=?',digest('auth-user:'+username));return json({ok:true,user:{id:u.id,username:u.username,role:u.role}},200,{'Set-Cookie':await newSession(req,db,u.id)});
 }
 if(path[0]==='site'&&method==='GET')return json(await siteSettings(db));
 if(path[0]==='catalog'&&method==='GET'){
   const a=await rows<AlbumRow>(db,"SELECT * FROM albums WHERE mode='public' AND published=1 AND (expires_at IS NULL OR expires_at>?) ORDER BY sort,created_at DESC",now());
   const albums=[];for(const item of a)albums.push(await albumData(db,item,null,req));
   const ex=await rows<ExhibitionRow>(db,'SELECT * FROM exhibitions WHERE published=1 ORDER BY featured DESC,sort,created_at DESC');const exhibitions=[];for(const e of ex)exhibitions.push(await exhibitionData(db,e,null));
   return json({albums,works:(await publishedWorks(db)).map(w=>publicWork(w)),exhibitions});
 }
 if(path[0]==='albums'&&path[1]){
   const a=await first<AlbumRow>(db,'SELECT * FROM albums WHERE id=?',path[1]);
   if(path[2]==='unlock'&&method==='POST'){
     const b=await body(req);await rateLimit(db,'album:'+path[1]+':'+clientKey(req));const token=new URL(req.url).searchParams.get('token');
     if(!a||!a.published||a.mode!=='password'||!token||digest(token)!==a.token_hash||(a.expires_at&&a.expires_at<=now())||!verifyPassword(requireString(b.password,'相册密码',128,1),a.password_hash||''))throw new HttpError(401,'链接已失效或相册密码不正确');
     const grant=randomToken();await run(db,'INSERT INTO album_grants(hash,album_id,version,expires_at) VALUES(?,?,?,?)',digest(grant),a.id,String(a.password_hash)+a.token_hash,now()+86400000);return json({ok:true},200,{'Set-Cookie':sessionCookie(req,`ai_album_${a.id.replace(/-/g,'')}`,grant,86400)});
   }
   if(method==='GET'){
     if(!await albumAccess(db,a,user,req)){
       const token=new URL(req.url).searchParams.get('token');if(a?.mode==='password'&&a.published&&token&&digest(token)===a.token_hash&&(!a.expires_at||a.expires_at>now()))return json({locked:true,mode:'password'},401);
       throw new HttpError(404,'相册不存在、已过期或你没有访问权限');
     }
     return json(await albumData(db,a!,user,req,true));
   }
 }
 if(path[0]==='media'&&method==='GET'){
   const w=await first<WorkRow>(db,'SELECT * FROM works WHERE id=?',path[1]);if(!await workAccess(db,w,user,req))throw new HttpError(404,'作品不可访问');
   const variant=choose(path[2],['thumb','display','original'],'图片版本');const url=new URL(req.url);const download=url.searchParams.get('download')==='1';
   if(user?.role!=='admin'&&(variant==='original'||download)){
      const a=await first<AlbumRow>(db,'SELECT * FROM albums WHERE id=?',url.searchParams.get('album')||'');
      if(!a||!await albumAccess(db,a,user,req)||a.download==='none'||(variant==='original'&&a.download!=='original'))throw new HttpError(403,'此作品未开放该版本下载');
   }
   if(!env.BUCKET)throw new HttpError(503,'文件存储尚未连接');const key=variant==='original'?w!.original_key:variant==='display'?w!.display_key:w!.thumb_key;const obj=await env.BUCKET.get(key);if(!obj)throw new HttpError(404,'文件不存在');
   const headers:Record<string,string>={'Content-Type':variant==='original'?w!.mime:key.endsWith('.jpg')?'image/jpeg':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Length':String(obj.size)};
   if(download)headers['Content-Disposition']=`attachment; filename*=UTF-8''${encodeURIComponent(variant==='original'?w!.filename:w!.title+(key.endsWith('.jpg')?'.jpg':'.webp'))}`;
   return new Response(obj.body,{headers});
 }
 if(path[0]!=='admin')throw new HttpError(404,'未找到');admin(user);
 if (path[1] === 'inline-text' && path.length === 4 && method === 'PATCH') {
   const [, , kind, recordId] = path;
   const changes = await body(req);
   const field = changes?.field;
   const spec = typeof field === 'string' && catalogField(kind, field);
   if (!spec) throw new HttpError(400, '这个字段不能在页面上编辑');
   const value = requireString(changes.value, spec.label, spec.max, field === 'title' ? 1 : 0);
   if (field === 'title' && !value.trim()) throw new HttpError(400, '标题需要填写');
   const previous = requireString(changes.previous, spec.label, spec.max);
   // Both identifiers are selected by the closed catalogField allowlist.
   const live = kind === 'works' ? ' AND deleted_at IS NULL' : '';
   const result = await run(db, 'UPDATE '+kind+' SET '+field+'=? WHERE id=? AND '+field+'=?'+live, value, recordId, previous);
   if (!result.meta.changes) throw new HttpError(409, '这段文字已更改或移除，请刷新后重新编辑');
   return json({ok:true});
 }
 if(path[1]==='check-duplicate'&&method==='GET'){const hash=new URL(req.url).searchParams.get('checksum')||'';if(!/^[a-f0-9]{64}$/.test(hash))throw new HttpError(400,'文件摘要无效');const w=await first(db,'SELECT id,title,deleted_at FROM works WHERE checksum=?',hash);return json({duplicate:!!w,work:w});}
 if(path[1]==='overview'&&method==='GET'){
   return json({works:(await first<{ count: number }>(db,'SELECT count(*) count FROM works WHERE deleted_at IS NULL'))?.count||0,bytes:(await first<{ total: number }>(db,'SELECT coalesce(sum(bytes),0) total FROM works'))?.total||0,albums:(await first<{ count: number }>(db,'SELECT count(*) count FROM albums'))?.count||0});
 }
 if(path[1]==='password'&&method==='POST'){const b=await body(req);const u=await first<UserRow>(db,'SELECT * FROM users WHERE id=?',user!.id);if(!verifyPassword(requireString(b.current,'当前密码',128,1),u!.password_hash))throw new HttpError(401,'当前密码不正确');const recovery=randomToken();await db.batch([db.prepare('UPDATE users SET password_hash=?,recovery_hash=? WHERE id=?').bind(passwordHash(validPassword(b.password)),digest(recovery),user!.id),db.prepare('DELETE FROM sessions WHERE user_id=?').bind(user!.id)]);return json({ok:true,recovery},200,{'Set-Cookie':await newSession(req,db,user!.id)});}
 if(path[1]==='settings'){
   if(method==='GET')return json(await siteSettings(db));
   if (method === 'PATCH') {
     const patch = JSON.stringify(settingsPatch(await body(req)));
     await run(db, "INSERT INTO settings(key,value) VALUES('site', json_patch('{}',?)) ON CONFLICT(key) DO UPDATE SET value=json_patch(settings.value,?)", patch, patch);
     return json(await siteSettings(db));
   }
 }
 if(path[1]==='users'){
   if(method==='GET')return json(await rows(db,'SELECT id,username,role,active,created_at FROM users ORDER BY created_at'));
   if(method==='POST'){const b=await body(req);const uid=id();const username=validUsername(b.username);if(await first(db,'SELECT id FROM users WHERE username=?',username))throw new HttpError(409,'该账号已存在');await run(db,'INSERT INTO users(id,username,password_hash,role,active,created_at) VALUES(?,?,?,?,?,?)',uid,username,passwordHash(validPassword(b.password)),'visitor',1,now());return json({id:uid},201);}
   if(method==='PATCH'&&path[2]){const b=await body(req);if(path[2]===user!.id)throw new HttpError(400,'请在安全设置中修改自己的账号');const u=await first<UserRow>(db,"SELECT * FROM users WHERE id=? AND role='visitor'",path[2]);if(!u)throw new HttpError(404,'账户不存在');const stmt=[];if(typeof b.active==='boolean')stmt.push(db.prepare('UPDATE users SET active=? WHERE id=?').bind(b.active?1:0,u.id));if(b.password)stmt.push(db.prepare('UPDATE users SET password_hash=? WHERE id=?').bind(passwordHash(validPassword(b.password)),u.id));stmt.push(db.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id));await db.batch(stmt);return json({ok:true});}
 }
 if(path[1]==='works'){
   if(method==='GET'){const list=await rows<WorkRow>(db,'SELECT * FROM works ORDER BY created_at DESC');const relations=await rows<AlbumWorkRow>(db,'SELECT * FROM album_works');return json(list.map(w=>({...publicWork(w,'',true),albumIds:relations.filter(a=>a.work_id===w.id).map(a=>a.album_id)})));}
   if(method==='POST'){
     if(!env.BUCKET)throw new HttpError(503,'文件存储尚未连接');if(+(req.headers.get('content-length')||0)>40*1024*1024)throw new HttpError(413,'单张作品不得超过 30 MB');
     const form=await req.formData();const original=form.get('original'),display=form.get('display'),thumb=form.get('thumb');if(!(original instanceof File)||!(display instanceof File)||!(thumb instanceof File))throw new HttpError(400,'请选择完整的图片文件');
     if(original.size>30*1024*1024||display.size>7*1024*1024||thumb.size>1024*1024)throw new HttpError(413,'图片文件太大');
     const originalBytes=new Uint8Array(await original.arrayBuffer());
     const mime = imageMime(originalBytes);
     if (!mime) throw new HttpError(400,'支持 JPEG、PNG、WebP 或 HEIC / HEIF 照片');
     const ds=new Uint8Array(await display.arrayBuffer()),ts=new Uint8Array(await thumb.arrayBuffer());
     const displayMime=imageMime(ds),thumbMime=imageMime(ts);
     if (!['image/webp','image/jpeg'].includes(displayMime || '') || !['image/webp','image/jpeg'].includes(thumbMime || ''))
       throw new HttpError(400,'展示副本需要采用 WebP 或 JPEG 格式');
     const checksum=digest(originalBytes);const duplicate=await first(db,'SELECT id,title,deleted_at FROM works WHERE checksum=?',checksum);if(duplicate)return json({duplicate:true,work:duplicate},409);
     const wid=id(),base=`works/${wid}/`;const keys=[base+'original',base+(displayMime==='image/jpeg'?'display.jpg':'display.webp'),base+(thumbMime==='image/jpeg'?'thumb.jpg':'thumb.webp')];const title=requireString(String(form.get('title')||original.name).replace(/\.[^.]+$/,''),'标题',160,1);const width=integer(form.get('width'),1,100000),height=integer(form.get('height'),1,100000);
     const albumId=String(form.get('albumId')||'');if(albumId&&!await first(db,'SELECT id FROM albums WHERE id=?',albumId))throw new HttpError(400,'目标相册不存在');
     try{
       await env.BUCKET.put(keys[0],originalBytes,{httpMetadata:{contentType:mime}});await env.BUCKET.put(keys[1],ds,{httpMetadata:{contentType:displayMime!}});await env.BUCKET.put(keys[2],ts,{httpMetadata:{contentType:thumbMime!}});
       const commands=[db.prepare('INSERT INTO works(id,title,original_key,display_key,thumb_key,mime,filename,checksum,width,height,bytes,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(wid,title,...keys,mime,original.name.slice(0,200),checksum,width,height,original.size+display.size+thumb.size,now())];if(albumId)commands.push(db.prepare('INSERT INTO album_works(album_id,work_id,sort) VALUES(?,?,?)').bind(albumId,wid,now()));await db.batch(commands);
     }catch(e){await env.BUCKET.delete(keys);throw e;}return json({id:wid},201);
   }
   if(path[2]==='batch'&&method==='PATCH'){
     const b=await body(req);if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>500)throw new HttpError(400,'请选择 1–500 张作品');const ids=b.ids.map((value: unknown)=>requireString(value,'作品编号',80,1));const commands=[];
      const action = b.action;
      if (typeof action !== 'string') throw new HttpError(400, '未知批量操作');
     if(['privacy','archive','trash','restore','tags'].includes(action))for(const wid of ids){
       if(action==='privacy')commands.push(db.prepare('UPDATE works SET privacy=? WHERE id=?').bind(choose(b.value,['private','inherit'],'权限'),wid));
       if(action==='archive')commands.push(db.prepare('UPDATE works SET archived=? WHERE id=?').bind(b.value?1:0,wid));
       if(action==='trash')commands.push(db.prepare('UPDATE works SET deleted_at=? WHERE id=?').bind(now(),wid));
       if(action==='restore')commands.push(db.prepare('UPDATE works SET deleted_at=NULL,privacy=? WHERE id=?').bind('private',wid));
       if(action==='tags')commands.push(db.prepare('UPDATE works SET tags=? WHERE id=?').bind(JSON.stringify(tagList(b.value)),wid));
     }
     else if(['addAlbum','removeAlbum'].includes(action)){
       if(!await first(db,'SELECT id FROM albums WHERE id=?',b.value))throw new HttpError(404,'相册不存在');for(let i=0;i<ids.length;i++)commands.push(action==='addAlbum'?db.prepare('INSERT OR IGNORE INTO album_works(album_id,work_id,sort) VALUES(?,?,?)').bind(b.value,ids[i],now()+i):db.prepare('DELETE FROM album_works WHERE album_id=? AND work_id=?').bind(b.value,ids[i]));
     }else throw new HttpError(400,'未知批量操作');for(let i=0;i<commands.length;i+=80)await db.batch(commands.slice(i,i+80));return json({ok:true});
   }
   if(path[2]&&method==='PATCH'){
     const b=await body(req);if(!await first(db,'SELECT id FROM works WHERE id=?',path[2]))throw new HttpError(404,'作品不存在');await run(db,'UPDATE works SET title=?,description=?,date=?,tags=?,location=?,medium=?,alt=?,privacy=?,focus_x=?,focus_y=? WHERE id=?',requireString(b.title,'标题',160,1),requireString(b.description||'','描述',5000),requireString(b.date||'','日期',30),JSON.stringify(tagList(b.tags||[])),requireString(b.location||'','地点',120),choose(b.medium,['photography','art','mixed'],'类型'),requireString(b.alt||'','替代文字',300),choose(b.privacy,['private','inherit'],'权限'),integer(b.focus_x??50,0,100),integer(b.focus_y??50,0,100),path[2]);return json({ok:true});
   }
   if(path[2]&&method==='DELETE'){const b=await body(req);if(b.confirm!=='DELETE')throw new HttpError(400,'请确认彻底删除');const w=await first<WorkRow>(db,'SELECT * FROM works WHERE id=?',path[2]);if(!w||!w.deleted_at)throw new HttpError(400,'作品需要先移入回收站');if(!env.BUCKET)throw new HttpError(503,'存储不可用');await env.BUCKET.delete([w.original_key,w.display_key,w.thumb_key]);await run(db,'DELETE FROM works WHERE id=?',w.id);return json({ok:true});}
 }
 if(path[1]==='albums'){
   if(method==='GET'){const list=await rows<AlbumRow>(db,'SELECT * FROM albums ORDER BY sort,created_at DESC');const out=[];for(const a of list)out.push(await albumData(db,a,user,req,true));return json(out);}
   if(path[2]&&path[3]==='share'&&method==='POST'){const b=await body(req);const a=await first<AlbumRow>(db,'SELECT * FROM albums WHERE id=?',path[2]);if(!a)throw new HttpError(404,'相册不存在');if(!['link','password'].includes(a.mode))throw new HttpError(400,'仅链接与密码相册可生成分享链接');const token=b.revoke?null:randomToken();await db.batch([db.prepare('UPDATE albums SET token_hash=? WHERE id=?').bind(token?digest(token):null,a.id),db.prepare('DELETE FROM album_grants WHERE album_id=?').bind(a.id)]);return json({url:token?`/albums/${a.id}?token=${token}`:null});}
   if(method==='POST'||(method==='PATCH'&&path[2])){
     const b=await body(req);const existing=method==='PATCH'?await first<AlbumRow>(db,'SELECT * FROM albums WHERE id=?',path[2]):null;if(method==='PATCH'&&!existing)throw new HttpError(404,'相册不存在');const aid=existing?.id||id();const mode=choose(b.mode||'private',['public','private','link','password','users'],'访问方式');
     const password=b.password?passwordHash(validPassword(b.password)):existing?.password_hash||null;if(mode==='password'&&!password)throw new HttpError(400,'请先设置至少 10 位的相册密码');
     const expires=b.expires_at?integer(b.expires_at,now(),now()+10*365*86400000):null;
     let workIds: string[] | undefined, userIds: string[] | undefined;
     if (b.workIds !== undefined) {
       if (!Array.isArray(b.workIds) || b.workIds.length > 1000) throw new HttpError(400,'相册作品数量无效');
       const selectedIds: string[] = b.workIds.map((wid: unknown) => requireString(wid,'作品编号',80,1));
       if (new Set(selectedIds).size !== selectedIds.length) throw new HttpError(400,'相册作品不能重复');
       const found = await rows(db,'SELECT id FROM works WHERE deleted_at IS NULL AND id IN (SELECT value FROM json_each(?))',JSON.stringify(selectedIds));
       if (found.length !== selectedIds.length) throw new HttpError(400,'所选作品已删除，请刷新后重试');
       workIds = selectedIds;
     }
     if (b.userIds !== undefined) {
       if (!Array.isArray(b.userIds) || b.userIds.length > 100) throw new HttpError(400,'账户数量无效');
       userIds = [...new Set<string>(b.userIds.map((uid: unknown) => requireString(uid,'账户编号',80,1)))];
     }
     const vals=[requireString(b.title,'相册名',100,1),requireString(b.subtitle||'','英文标题',100),requireString(b.description||'','相册介绍',3000),requireString(b.category||'','系列',60),requireString(b.year||'','年份',20),b.cover_id||null,mode,password,expires,choose(b.download||'none',['none','display','original'],'下载方式'),b.published?1:0,integer(b.sort??0,0,9999999999999)];
     // D1 batch is transactional: publishing, cover, membership and order either all save or all roll back.
     // json_each also keeps a thousand-photo album within the per-request query/binding limits.
     const commands = [existing
       ? db.prepare('UPDATE albums SET title=?,subtitle=?,description=?,category=?,year=?,cover_id=?,mode=?,password_hash=?,expires_at=?,download=?,published=?,sort=? WHERE id=?').bind(...vals,aid)
       : db.prepare('INSERT INTO albums(title,subtitle,description,category,year,cover_id,mode,password_hash,expires_at,download,published,sort,id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(...vals,aid,now())];
     if (userIds) commands.push(
       db.prepare('DELETE FROM album_users WHERE album_id=?').bind(aid),
       db.prepare('INSERT INTO album_users(album_id,user_id) SELECT ?,id FROM users WHERE id IN (SELECT value FROM json_each(?))').bind(aid,JSON.stringify(userIds)));
     if (workIds) commands.push(
       db.prepare('DELETE FROM album_works WHERE album_id=?').bind(aid),
       db.prepare('INSERT INTO album_works(album_id,work_id,sort) SELECT ?,value,CAST(key AS INTEGER) FROM json_each(?)').bind(aid,JSON.stringify(workIds)));
     if (b.password || existing?.mode !== mode) commands.push(db.prepare('DELETE FROM album_grants WHERE album_id=?').bind(aid));
     await db.batch(commands);return json({id:aid});
   }
   if(path[2]&&method==='DELETE'){await run(db,'DELETE FROM albums WHERE id=?',path[2]);return json({ok:true});}
 }
 if(path[1]==='exhibitions'){
   if(method==='GET'){const list=await rows<ExhibitionRow>(db,'SELECT * FROM exhibitions ORDER BY sort,created_at DESC');return json(list.map(e=>({...e,blocks:parse<Exhibition['blocks']>(e.blocks, [])})));}
   if(method==='POST'||(path[2]&&method==='PATCH')){const b=await body(req);const eid=path[2]||id();if(!Array.isArray(b.blocks)||b.blocks.length>100)throw new HttpError(400,'展览最多 100 个段落');const blocks = b.blocks.map((block: unknown) => {
        if (!isRecord(block)) throw new HttpError(400, '展览段落格式不正确');
        const workIds: unknown[] = Array.isArray(block.workIds) ? block.workIds : [];
        return {
          id: requireString(block.id || id(), '段落编号', 80),
          layout: choose(block.layout, ['single', 'pair', 'full', 'text'], '版式'),
          text: requireString(block.text || '', '文字', 3000),
          workIds: workIds.slice(0, 2).map(workId => requireString(workId, '作品编号', 80)),
        };
      });
     const vals=[requireString(b.title,'展览名',100,1),requireString(b.subtitle||'','副标题',100),requireString(b.description||'','介绍',3000),choose(b.theme||'light',['light','dark'],'主题'),b.published?1:0,b.featured?1:0,integer(b.sort||0,0,9999999),JSON.stringify(blocks)];if(method==='POST')await run(db,'INSERT INTO exhibitions(title,subtitle,description,theme,published,featured,sort,blocks,id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',...vals,eid,now());else await run(db,'UPDATE exhibitions SET title=?,subtitle=?,description=?,theme=?,published=?,featured=?,sort=?,blocks=? WHERE id=?',...vals,eid);return json({id:eid});}
   if(path[2]&&method==='DELETE'){await run(db,'DELETE FROM exhibitions WHERE id=?',path[2]);return json({ok:true});}
 }
 if(path[1]==='export'&&method==='GET'){
   const works=await rows<WorkRow>(db,'SELECT * FROM works');return json({format:'afterimage-content-v1',exportedAt:new Date().toISOString(),settings:await siteSettings(db),works:works.map(({original_key,display_key,thumb_key,...w})=>({...w,tags:parse<string[]>(w.tags, []),download:`/api/media/${w.id}/original?download=1`})),albums:(await rows<AlbumRow>(db,'SELECT * FROM albums')).map(({password_hash,token_hash,...a})=>a),albumWorks:await rows(db,'SELECT * FROM album_works'),exhibitions:(await rows<ExhibitionRow>(db,'SELECT * FROM exhibitions')).map(e=>({...e,blocks:parse<Exhibition['blocks']>(e.blocks, [])}))},200,{'Content-Disposition':'attachment; filename="afterimage-catalog.json"'});
 }
 throw new HttpError(404,'未找到这个操作');
 }catch(e){if(e instanceof HttpError)return json({error:e.message},e.status);console.error('Gallery API failure',e instanceof Error?e.message:'unknown');return json({error:'操作未完成，请稍后重试'},500);}
}
