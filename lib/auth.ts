import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
export const randomToken = () => randomBytes(32).toString('hex');
export const digest = (s: string | Uint8Array) => createHash('sha256').update(s).digest('hex');
export function validSetupCode(input: unknown, expectedHash?: string) {
  if (typeof input !== 'string' || input.length > 128 || !expectedHash || !/^[a-f0-9]{64}$/.test(expectedHash)) return false;
  const actual = Buffer.from(digest(input.trim()), 'hex');
  return timingSafeEqual(actual, Buffer.from(expectedHash, 'hex'));
}
export function passwordHash(password:string) {
  const salt=randomBytes(16).toString('hex');
  const hash=scryptSync(password,salt,32,{N:16384,r:8,p:5,maxmem:48*1024*1024}).toString('hex');
  return `scrypt$16384$8$5$${salt}$${hash}`;
}
export function verifyPassword(password:string,stored:string) {
  try { const [algorithm,n,r,p,salt,hex]=stored.split('$'); if(algorithm!=='scrypt'||+n!==16384||+r!==8||+p!==5||!salt||!hex)return false;
    const actual=scryptSync(password,salt,32,{N:+n,r:+r,p:+p,maxmem:48*1024*1024}); const expected=Buffer.from(hex,'hex'); return actual.length===expected.length&&timingSafeEqual(actual,expected);
  }catch{return false;}
}
export function cookies(request:Request) { const pairs=(request.headers.get('cookie')||'').split(';').map(x=>x.trim().split('=')); return Object.fromEntries(pairs.filter(x=>x.length===2)); }
export function sessionCookie(request:Request,name:string,value:string,age=604800) { return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(request.url).protocol==='https:'?'; Secure':''}`; }
export class HttpError extends Error { constructor(public status:number,message:string){super(message);} }
export function requireString(v:unknown,name:string,max=200,min=0) { if(typeof v!=='string'||v.length>max||v.length<min)throw new HttpError(400,`${name}需要 ${min}–${max} 个字符`); return v; }
export function validPassword(v:unknown) { return requireString(v,'密码',128,10); }
export function validUsername(v:unknown) { const s=requireString(v,'账号',32,3).toLowerCase().trim();if(!/^[a-z0-9_.-]{3,32}$/.test(s))throw new HttpError(400,'账号使用 3–32 位字母、数字、点、短横线或下划线');return s; }
export function checkOrigin(request:Request) { if(['GET','HEAD','OPTIONS'].includes(request.method))return; const origin=request.headers.get('origin'); if(!origin||origin!==new URL(request.url).origin)throw new HttpError(403,'请求来源无效，请刷新页面后重试'); if(request.headers.get('sec-fetch-site')==='cross-site')throw new HttpError(403,'不允许跨站操作'); }
