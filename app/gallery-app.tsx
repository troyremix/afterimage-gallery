'use client';
import {useState,useEffect,useCallback,useMemo,useSyncExternalStore,type FormEvent} from 'react';
import {flushSync} from 'react-dom';
import {ArrowUpRight,ArrowRight,ArrowLeft,Grid2X2,Rows3,Menu,X,Lock,Search,Check,Copy,ShieldCheck,Download,RotateCcw} from 'lucide-react';
import {defaults,type Work,type Album,type SiteSettings,type Catalog,type GallerySession} from '@/lib/model';
import { demoCatalog, recordTextRef } from '@/lib/demo';
import { makeCopyReader } from '@/lib/site-copy';
import { CopyContext, useSiteText } from './copy-context';
import { useScrollProgress } from './use-reveal';
import {api,send,ApiError,errorMessage,Field,GalleryLink,Loading,Empty,Modal,type Navigate,type OpenWork} from './ui';
import Admin from './studio';
import { SiteLamp, SiteLighting } from './site-lighting';
import { albumReturnPath, lightingArea } from '@/lib/lighting';
import { ExhibitionView } from './exhibition-view';
import { AlbumContents, WorkGrid } from './album-view';
import { PageTextTools } from './page-text-tools';
import { ViewingRoom, AlbumDirectory } from './viewing-room';
import {Lightbox} from './lightbox';
import {Guide} from './guide';
import {PdfGuide} from './pdf-guide';
const navigationEvent = 'afterimage:navigate';

function subscribeToPath(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(navigationEvent, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(navigationEvent, onChange);
  };
}

const readPath = () => location.pathname + location.search;
const serverPath = () => '/';
export default function GalleryApp(){
 const path = useSyncExternalStore(subscribeToPath, readPath, serverPath);
 const [settings,setSettings]=useState<SiteSettings>(defaults);const [catalog,setCatalog]=useState<Catalog>({works:[],albums:[],exhibitions:[]});const [session,setSession]=useState<GallerySession>({user:null,needsSetup:false,canSetup:false});const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [toast,setToast]=useState('');const [lightbox,setLightbox]=useState<{works:Work[];index:number;visitorPreview?:boolean;source?:HTMLElement}|null>(null);const [menu,setMenu]=useState(false);
 const text = useMemo(() => makeCopyReader(settings.copy, settings), [settings]);
 const notify=useCallback((s:string)=>{setToast(s);},[]);useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),4500);return()=>clearTimeout(timer);},[toast]);
 const load = useCallback((signal?: AbortSignal) => {
   const options = { signal };
   return Promise.all([
     api<SiteSettings>('site', options),
     api<Catalog>('catalog', options),
     api<GallerySession>('session', options),
   ]).then(([site, catalog, session]) => {
     if (signal?.aborted) return;
     setSettings(site);
     setCatalog(catalog);
     setSession(session);
     setError('');
   }, error => {
     if (!signal?.aborted) setError(errorMessage(error));
   }).finally(() => {
     if (!signal?.aborted) setLoading(false);
   });
 }, []);
 const reload = useCallback(() => load(), [load]);
 useEffect(() => {
   const controller = new AbortController();
   void load(controller.signal);
   const closeMenu = () => setMenu(false);
   window.addEventListener('popstate', closeMenu);
   return () => {
     controller.abort();
     window.removeEventListener('popstate', closeMenu);
   };
 }, [load]);
 useEffect(() => {
   if (loading) return;
   document.documentElement.dataset.theme = settings.theme;
   document.documentElement.dataset.motion = settings.motion ? 'full' : 'reduced';
   document.title = text('browserTitle');
   document.querySelector('meta[name="description"]')?.setAttribute('content', text('browserDescription'));
 }, [settings, text, loading]);
 const navigate = (to: string, options: { replace?: boolean; afterimageAlbum?: string } = {}) => {
   if (to === path) return;
   if (document.querySelector('form[data-unsaved="true"]') && !window.confirm('有未保存的文字，确定离开？')) return;
   const state = options.afterimageAlbum ? {afterimageAlbum: options.afterimageAlbum} : {};
   if (options.replace) history.replaceState(state, '', to);
   else history.pushState(state, '', to);
   window.dispatchEvent(new Event(navigationEvent));
   setMenu(false);
   window.scrollTo({top: 0, behavior: 'instant'});
 };
 const loginForAlbum = () => {
   if (!location.pathname.startsWith('/albums/')) return;
   const source = location.pathname + location.search + location.hash;
   navigate('/login', {afterimageAlbum: source});
 };
 const open: OpenWork = (works, index, source, visitorPreview = false) => {
   const next = { works, index, visitorPreview, source };
   const img = source?.querySelector('img');
   if (typeof document.startViewTransition === 'function' && source && !source.closest('dialog')
       && settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
     if (img) img.style.viewTransitionName = 'active-art';
     document.startViewTransition(() => {
       if (img) img.style.viewTransitionName = '';
       flushSync(() => setLightbox(next));
     });
   } else {
     setLightbox(next);
   }
 };
 const isDemo=settings.demo&&catalog.works.length===0;
 const sample=useMemo(()=>isDemo?demoCatalog(text):null,[isDemo,text]);
 const {works,albums,exhibitions}=sample??catalog;
 const page=path.split('?')[0];const isAdmin=page.startsWith('/admin');const isLogin=page==='/login'||page==='/setup';
 const savedAlbum: unknown = isLogin ? window.history.state?.afterimageAlbum : null;
 const studioTarget = isLogin ? new URLSearchParams(path.split('?')[1]).get('studio') : null;
 const albumReturn = typeof savedAlbum === 'string' && albumReturnPath.test(savedAlbum)
   ? savedAlbum : null;
 const finishLogin = async () => {
   await reload();
   navigate(albumReturn ?? (studioTarget === 'profile' || studioTarget === 'copy' ? '/admin/' + studioTarget : '/admin'), {replace: true});
 };
 const { scrolled } = useScrollProgress();
 const isNavActive = (to: string) => {
   if (to === '/') return page === '/' || page.startsWith('/exhibitions/');
   if (to === '/albums') return page === '/albums' || page.startsWith('/albums/');
   if (to === '/about') return page === '/about' || page.startsWith('/guide');
   return page === to;
 };
 const nav=(to:string,key:'navHome'|'navAlbums'|'navIndex'|'navAbout')=><GalleryLink data-edit={'copy:'+key} href={to} navigate={navigate} className={isNavActive(to)?'active':''}>{text(key)}</GalleryLink>;
 return <CopyContext.Provider value={text}><SiteLighting area={lightingArea(page, savedAlbum)} page={path} ready={!loading}>
 <div className="site-shell">{!isAdmin&&!isLogin&&<header className={`site-header${scrolled?' is-scrolled':''}`}><GalleryLink className="wordmark" aria-label={settings.name+' · '+settings.englishName} href="/" navigate={navigate}><span data-edit="identity:name" className="mark-chinese">{settings.name}</span><span data-edit="identity:englishName" className="brand-script">{settings.englishName}</span></GalleryLink><nav className={menu?'main-nav open':'main-nav'}>{nav('/','navHome')}{nav('/albums','navAlbums')}{nav('/index','navIndex')}{nav('/about','navAbout')}<span className="menu-signature" data-edit="identity:englishName" lang="en">{settings.englishName}</span></nav><div className="header-actions">{!loading&&<SiteLamp/>}{session.user?.role==='admin'&&<PageTextTools key={page} navigate={navigate} settings={settings} reload={reload} notify={notify}/>}<GalleryLink data-edit="copy:navStudio" className="studio-link" href="/admin" navigate={navigate}>{text('navStudio')} <ArrowUpRight size={14}/></GalleryLink><button className="icon-btn mobile-menu" aria-label={text('navMenu')} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X size={21}/>:<Menu size={21}/>}</button></div></header>}
 {error&&<div className="error-banner">{error}<button data-edit="copy:genericRetry" onClick={reload}>{text('genericRetry')}</button></div>}
 {loading?<Loading/>:isAdmin?<Admin section={page.split('/')[2]} user={session.user} needsSetup={session.needsSetup} canSetup={session.canSetup} settings={settings} navigate={navigate} notify={notify} onRefresh={reload} onOpen={open}/>:isLogin?<Login key={page} setupPage={page==='/setup'} needsSetup={session.needsSetup} canSetup={session.canSetup} albumLogin={!!albumReturn} onDone={finishLogin} navigate={navigate} notify={notify}/>:page==='/guide/pdf'?<PdfGuide navigate={navigate}/>:page==='/guide'?<Guide navigate={navigate}/>:page==='/about'?<About settings={settings} demoWorks={sample?.works} navigate={navigate}/>:page==='/index'?<Index works={works} query={path.split('?')[1]||''} onOpen={open}/>:page==='/albums'?<Albums albums={albums} navigate={navigate} isDemo={isDemo}/>:page.startsWith('/albums/')?<AlbumPage key={path} id={page.split('/')[2]} query={location.search} demoAlbums={sample?.albums} onOpen={open} navigate={navigate} onLogin={loginForAlbum}/>:page.startsWith('/exhibitions/')?<ExhibitionView key={page} exhibition={exhibitions.find(e=>e.id===page.split('/')[2])} onOpen={open} navigate={navigate}/>:<Home works={works} albums={albums} exhibitions={exhibitions} settings={settings} navigate={navigate} onOpen={open}/>}
 {!isAdmin&&!isLogin&&<footer className="site-footer"><div className="footer-imprint"><span data-edit="identity:name">{settings.name}</span><em data-edit="identity:englishName">{settings.englishName}</em></div><div className="footer-bottom"><span data-edit="copy:footerCopyright">{text('footerCopyright')}</span>{isDemo?<span data-edit="copy:demoFooter">{text('demoFooter')}</span>:<span data-edit="copy:footerCaption">{text('footerCaption')}</span>}<GalleryLink data-edit="copy:footerStudio" href="/admin" navigate={navigate}>{text('footerStudio')} ↗</GalleryLink></div></footer>}
 {lightbox&&<Lightbox {...lightbox} motion={settings.motion} onClose={()=>setLightbox(null)} onIndex={i=>setLightbox({...lightbox,index:i})} onSelectTag={!isAdmin&&!lightbox.visitorPreview?(selectedTag=>navigate('/index?tag='+encodeURIComponent(selectedTag))):undefined}/>}</div><div role="status" className={`toast ${toast?'visible':''}`}><Check size={17}/>{toast}</div></SiteLighting></CopyContext.Provider>;
}
function Home({works,albums,exhibitions,settings,navigate,onOpen}: Catalog & {
 settings: SiteSettings; navigate: Navigate; onOpen: OpenWork;
}) {
 const text = useSiteText();
 return <main>
   <ViewingRoom works={works} exhibitions={exhibitions} settings={settings} navigate={navigate} onOpen={onOpen}/>
   <AlbumDirectory albums={albums} navigate={navigate}/>
   <section className="selected-section">
     <div className="shelf-heading"><div><span data-edit="copy:homeWorksEnglish" className="section-script" lang="en">{text('homeWorksEnglish')}</span><h2 data-edit="copy:homeWorksTitle">{text('homeWorksTitle')}</h2></div>
       <button className="text-link" data-edit="copy:homeIndexLink" onClick={()=>navigate('/index')}>{text('homeIndexLink')} <ArrowUpRight size={16}/></button>
     </div>
     <WorkGrid works={works.slice(0,6)} onOpen={onOpen}/>
   </section>
 </main>;
}
function Albums({albums,navigate,isDemo}: { albums: Album[]; navigate: Navigate; isDemo: boolean }){const text=useSiteText();return <main className="page-content"><div className="page-heading"><span data-edit="copy:albumsEnglish" className="section-script" lang="en">{text('albumsEnglish')}</span><h1 data-edit="copy:albumsTitle">{text('albumsTitle')}</h1></div><div className="album-grid">{albums.map((a,i)=><button className="album-card" key={a.id} onClick={()=>navigate('/albums/'+a.id)}><div className="album-cover">{a.cover?<img src={a.cover.image} alt={a.cover.alt||a.title} loading="lazy" style={{objectPosition:`${a.cover.focus_x}% ${a.cover.focus_y}%`}}/>:<span data-edit="copy:albumsEmptyCover">{text('albumsEmptyCover')}</span>}<span className="album-arrow"><ArrowUpRight size={25}/></span></div><div className="album-meta"><span>{String(i+1).padStart(2,'0')} / <span data-edit={a.category?recordTextRef('albums',a.id,'category'):'copy:albumsCategory'}>{a.category||text('albumsCategory')}</span></span><span>{a.count} <span data-edit="copy:albumsCount">{text('albumsCount')}</span></span></div><h2 data-edit={recordTextRef('albums',a.id,'title')}>{a.title}</h2><p data-edit={recordTextRef('albums',a.id,'description')}>{a.description}</p></button>)}</div>{!albums.length&&<Empty title={text('albumsEmptyTitle')} description={text('albumsEmptyBody')}/>}{isDemo&&<p data-edit="copy:demoAlbumNote" className="demo-note">{text('demoAlbumNote')}</p>}</main>}
function AlbumPage({id,query,demoAlbums,onOpen,navigate,onLogin}: {
 id: string; query: string; demoAlbums?: Album[]; onOpen: OpenWork; navigate: Navigate; onLogin: () => void;
}) {
 const text = useSiteText();
 const [album, setAlbum] = useState<Album | null>(null);
 const [locked, setLocked] = useState(false);
 const [error, setError] = useState('');
 const [loading, setLoading] = useState(true);
 const [password, setPassword] = useState('');

 const load = useCallback((signal?: AbortSignal) => {
   const album = demoAlbums && id.startsWith('demo-')
     ? Promise.resolve(demoAlbums.find(album => album.id === id) ?? null)
     : api<Album>('albums/' + id + query, { signal });
   return album.then(next => {
     if (signal?.aborted) return;
     setAlbum(next);
     setLocked(false);
     setError('');
   }, error => {
     if (signal?.aborted) return;
     if (error instanceof ApiError && error.data.locked === true) setLocked(true);
     else setError(errorMessage(error));
   }).finally(() => {
     if (!signal?.aborted) setLoading(false);
   });
 }, [id, query, demoAlbums]);

 useEffect(() => {
   const controller = new AbortController();
   void load(controller.signal);
   return () => controller.abort();
 }, [load]);

 async function unlock(event: FormEvent) {
   event.preventDefault();
   try {
     await send('albums/' + id + '/unlock' + query, 'POST', { password });
     setLoading(true);
     await load();
   } catch (error) {
     const message = errorMessage(error);
     setError(message === '链接已失效或相册密码不正确' ? text('badAlbumPassword') : message);
   }
 }

 if (loading) return <Loading/>;
 if (locked) return <main className="access-page"><Lock size={28}/><span data-edit="copy:lockedKicker" className="eyebrow">{text('lockedKicker')}</span><h1 data-edit="copy:lockedTitle">{text('lockedTitle')}</h1><p data-edit="copy:lockedBody">{text('lockedBody')}</p><form onSubmit={unlock}><Field label={text('lockedPassword')}><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="off"/></Field>{error&&<p className="form-error">{error}</p>}<button data-edit="copy:albumsEnter" className="btn primary">{text('albumsEnter')} <ArrowRight size={16}/></button></form></main>;
 if(error||!album)return <main className="access-page"><Lock size={28}/><h1 data-edit="copy:deniedTitle">{text('deniedTitle')}</h1><p>{error==='相册不存在、已过期或你没有访问权限'?text('deniedBody'):(error||text('albumMissing'))}</p><button data-edit="copy:lockedAccount" className="btn" onClick={onLogin}>{text('lockedAccount')}</button><button className="text-link" onClick={()=>navigate('/albums')}>{text('lockedBack')}</button></main>;
 return <main><AlbumContents album={album} back={()=>navigate('/albums')} onOpen={onOpen}/></main>;}
function Index({works,query,onOpen}: { works: Work[]; query: string; onOpen: OpenWork }){
 const text=useSiteText();
 const initialTag=useMemo(()=>new URLSearchParams(query).get('tag')||'',[query]);
 const [search,setSearch]=useState(''),[medium,setMedium]=useState('all'),[layout,setLayout]=useState('grid'),[tag,setTag]=useState(initialTag),[year,setYear]=useState('');
 const [prevInitialTag,setPrevInitialTag]=useState(initialTag);
 if(initialTag!==prevInitialTag){
   setPrevInitialTag(initialTag);
   if(initialTag) setTag(initialTag);
 }
 const years=[...new Set<string>(works.map((w:Work)=>w.date.slice(0,4)).filter(Boolean))].sort().reverse();
 const tags=[...new Set<string>(works.flatMap((w:Work)=>w.tags))];
 const filtered=works.filter((w:Work)=>(medium==='all'||w.medium===medium)&&(!tag||w.tags.includes(tag))&&(!year||w.date.startsWith(year))&&[w.title,w.description,...w.tags].join(' ').toLowerCase().includes(search.toLowerCase()));
 const hasFilters=medium!=='all'||Boolean(tag)||Boolean(year)||Boolean(search.trim());
 const clearFilters=()=>{setSearch('');setMedium('all');setTag('');setYear('');if (window.location.search) {
   history.replaceState({}, '', '/index');
   window.dispatchEvent(new Event(navigationEvent));
 }};
 return <main className="page-content">
   <div className="page-heading index-heading">
     <div><span data-edit="copy:indexEnglish" className="section-script" lang="en">{text('indexEnglish')}</span><h1 data-edit="copy:indexTitle">{text('indexTitle')}</h1></div>
     <span className="archive-count" aria-live="polite">
       {String(filtered.length).padStart(2,'0')}
       {hasFilters&&<span className="archive-count-filtered">/{String(works.length).padStart(2,'0')}</span>}
       <small data-edit="copy:frames">{text('frames')}</small>
     </span>
   </div>
   <div className="index-toolbar">
     <div className="filter-pills">{([['all','indexAll'],['photography','mediumPhoto'],['art','mediumArt'],['mixed','mediumMixed']] as const).map(([v,l])=><button data-edit={'copy:'+l} key={v} className={medium===v?'active':''} onClick={()=>setMedium(v)}>{text(l)}</button>)}</div>
     <div className="index-controls">
       {years.length>0&&<select className="year-filter" aria-label={text('indexYearLabel')} value={year} onChange={e=>setYear(e.target.value)}><option value="">{text('indexYears')}</option>{years.map(y=><option key={y} value={y}>{y}</option>)}</select>}
       <label className="search-box">
         <Search size={17}/>
         <input placeholder={text('indexSearch')} value={search} onChange={e=>setSearch(e.target.value)}/>
         {search&&<button type="button" className="search-clear" aria-label="清除搜索" onClick={()=>setSearch('')}><X size={14}/></button>}
       </label>
       <button className="icon-btn" aria-label={text('indexLayout')} title={layout==='grid'?'切换规整网格':'切换瀑布流'} onClick={()=>setLayout(layout==='grid'?'uniform':'grid')}>{layout==='grid'?<Grid2X2 size={18}/>:<Rows3 size={18}/>}</button>
     </div>
   </div>
   {(tags.length>0||hasFilters)&&<div className="tag-filter">
     {tags.length>0&&<><button className={!tag?'active':''} data-edit="copy:indexTopics" onClick={()=>setTag('')}>{text('indexTopics')}</button>{tags.map(t=><button key={t} className={tag===t?'active':''} onClick={()=>setTag(tag===t?'':t)}>#{t}</button>)}</>}
     {hasFilters&&<button type="button" className="filter-reset-btn" onClick={clearFilters}><RotateCcw size={12}/>重置筛选</button>}
   </div>}
   <WorkGrid works={filtered} onOpen={onOpen} compact={layout==='uniform'}/>
   {!filtered.length&&<Empty title={text('indexEmpty')} description={text('indexEmptyBody')}>{hasFilters&&<button type="button" className="btn" onClick={clearFilters}><RotateCcw size={14}/>清除筛选条件</button>}</Empty>}
 </main>;
}
function About({settings,demoWorks,navigate}: { settings: SiteSettings; demoWorks?: Work[]; navigate: Navigate }){const text=useSiteText();return <main className="about-page"><span data-edit="copy:aboutEyebrow" className="eyebrow">{text('aboutEyebrow')}</span>{text('aboutHeadline')&&<h1 className="author-headline" data-edit="copy:aboutHeadline">{text('aboutHeadline').split('\n').map((line,i)=>i===0?<span key={i}>{line}</span>:<em key={i}>{line}</em>)}</h1>}<div className="about-body"><span className="about-monogram" data-edit={settings.avatar?undefined:'identity:name'}>{settings.avatar?<img src={settings.avatar} alt={settings.name} style={{width:120,height:120,objectFit:"cover",borderRadius:"50%"}}/>:settings.name}</span><div><p className="about-bio" data-edit="identity:bio">{settings.bio}</p>{settings.contact&&<a data-edit="copy:aboutEmail" className="text-link" href={'mailto:'+settings.contact}>{text('aboutEmail')} <ArrowUpRight size={17}/></a>}{settings.instagram&&<a data-edit="copy:aboutSocial" className="text-link" href={settings.instagram} target="_blank" rel="noreferrer">{text('aboutSocial')} <ArrowUpRight size={17}/></a>}<button className="text-link" data-edit="copy:aboutBrowse" onClick={()=>navigate('/index')}>{text('aboutBrowse')} <ArrowUpRight size={17}/></button><div className="about-maintenance"><GalleryLink className="text-link" href="/guide" navigate={navigate}>使用导览 <ArrowUpRight size={17}/></GalleryLink><a className="text-link" href="/guide/pdf" target="_blank" rel="noopener">使用导览 PDF <Download size={16}/></a><GalleryLink className="text-link" href="/admin/profile" navigate={navigate}>编辑个人介绍 <ArrowUpRight size={17}/></GalleryLink></div></div></div>{demoWorks&&<div className="credits"><span data-edit="copy:demoCreditsTitle" className="eyebrow">{text('demoCreditsTitle')}</span><p data-edit="copy:demoCreditsBody">{text('demoCreditsBody')}</p>{demoWorks.map((w:Work)=><a href={w.source} target="_blank" rel="noreferrer" key={w.id}><span data-edit={recordTextRef('works',w.id,'title')}>{w.title}</span> — {w.credit}<ArrowUpRight size={12}/></a>)}</div>}</main>}
function Login({setupPage,needsSetup,canSetup,albumLogin,onDone,navigate,notify}: {
 setupPage: boolean; needsSetup: boolean; canSetup: boolean; albumLogin: boolean;
 onDone: () => Promise<void>; navigate: Navigate; notify: (message: string) => void;
}){const text=useSiteText();const showFirstSetup = needsSetup && (setupPage || canSetup);
 const [mode,setMode]=useState(showFirstSetup?'setup':'login');const [username,setUsername]=useState(''),[password,setPassword]=useState(''),[recoveryInput,setRecoveryInput]=useState(''),[recovery,setRecovery]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);const [setupCode,setSetupCode]=useState('');async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const d=await send<{recovery?: string}>('auth/'+mode,'POST',{username,password,recovery:recoveryInput,...(mode==='setup'?{setupCode}: {})});if(d.recovery){setSetupCode('');setPassword('');setRecovery(d.recovery)}else await onDone();}catch(e){const message=errorMessage(e);setError(message==='账号或密码不正确'?text('loginBad'):message)}finally{setBusy(false)}}return <main className="login-page"><SiteLamp/><button className="text-link login-back" onClick={()=>navigate('/')}><ArrowLeft size={16}/>{text('backGallery')}</button><div className="login-art"><div className="studio-plaque"><span lang="en">{albumLogin?text('loginAlbumEn'):text('loginStudioEn')}</span><h1>{albumLogin?text('loginAlbumTitle'):text('loginStudioTitle')}</h1></div></div><div className="login-form"><span className="eyebrow">{albumLogin?text('loginAlbumKicker'):text('loginStudioKicker')}</span><h2>{mode==='setup'?text('setupTitle'):mode==='recover'?text('recoveryTitle'):text('loginWelcome')}</h2><p>{mode==='setup'?text('setupText'):mode==='recover'?text('recoveryText'):albumLogin?text('loginAlbumText'):text('loginStudioText')}</p>{mode==='setup'&&!canSetup?<div className="notice">{text('setupMissing')}</div>:<form onSubmit={submit}>{mode==='setup'&&<Field label={text('setupCode')} hint={text('setupHint')}><input type="password" autoComplete="off" value={setupCode} onChange={e=>setSetupCode(e.target.value)} required maxLength={128}/></Field>}<Field label={text('loginName')} hint={mode==='setup'?text('nameRule'):undefined}><input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" required minLength={3} maxLength={32} placeholder={text('loginNameHint')}/></Field>{mode==='recover'&&<Field label={text('recoveryCode')}><input value={recoveryInput} onChange={e=>setRecoveryInput(e.target.value)} required autoComplete="off"/></Field>}<Field label={mode==='recover'?text('newPassword'):text('loginPassword')} hint={mode!=='login'?text('passwordRule'):undefined}><input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='login'?'current-password':'new-password'} required minLength={mode==='login'?1:10} maxLength={128} placeholder={text('loginPasswordHint')}/></Field>{error&&<p className="form-error" role="alert">{error}</p>}<button className="btn primary full" disabled={busy}>{busy?text('loginBusy'):mode==='setup'?text('setupAction'):mode==='recover'?text('resetPassword'):albumLogin?text('loginAlbumAction'):text('loginStudioAction')}<ArrowRight size={17}/></button></form>}{!needsSetup&&<button className="quiet-button" onClick={()=>{setMode(mode==='recover'?'login':'recover');setError('')}}>{mode==='recover'?text('returnLogin'):text('forgotPassword')}</button>}<div className="login-foot"><ShieldCheck size={14}/>{text('loginFoot')}</div></div>{recovery&&<Modal title={text('recoverySaveTitle')} onClose={()=>{}} dismissible={false}><p data-edit="copy:recoverySaveText">{text('recoverySaveText')}</p><code className="recovery-code">{recovery}</code><button className="btn" onClick={async()=>{await navigator.clipboard.writeText(recovery);notify(text('recoveryCopied'))}}><Copy size={16}/>{text('recoveryCopy')}</button><button className="btn primary" onClick={async()=>{setRecovery('');if(mode==='recover'){setMode('login');setPassword('');notify(text('passwordReset'))}else await onDone()}}>{text('recoveryDone')}</button></Modal>}</main>}
