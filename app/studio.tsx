'use client';
import { SiteLamp } from './site-lighting';
import { VisitorPreview } from './visitor-preview';
import { UploadModal } from './upload-modal';
import { reorderAlbumWorks } from '@/lib/album-order';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowUpRight,Plus,Upload,Images,FolderOpen,GalleryVerticalEnd,Trash2,Settings,Users,LogOut,Search,Check,Lock,Globe,Link as LinkIcon,KeyRound,MoreHorizontal,X,Download,RotateCcw,Archive,Copy,ChevronUp,ChevronDown,GripVertical,ImagePlus,ShieldCheck,HardDrive,Eye,SlidersHorizontal,UserRound,Type} from 'lucide-react';
import {type Work,type Album,type Exhibition,type SiteSettings,type GalleryUser,modes,mediaTypes} from '@/lib/model';
import {useSiteText} from './copy-context';
import {TextEditor, ProfileEditor, changedSettings} from './public-text-editor';
import {api,send,errorMessage,Modal,Field,Empty,GalleryLink,Loading,formatBytes,type Navigate,type OpenWork} from './ui';
const sections=[['works','作品库',Images],['albums','相册',FolderOpen],['exhibitions','展览',GalleryVerticalEnd],['profile','个人介绍',UserRound],['copy','网站文案',Type],['trash','回收站',Trash2],['users','访问账户',Users],['settings','网站设置',Settings]] as const;
type StudioProps = {
 section?: string;
 user: GalleryUser | null;
 needsSetup: boolean;
 canSetup: boolean;
 settings: SiteSettings;
 navigate: Navigate;
 notify: (message: string) => void;
 onRefresh: () => Promise<void>;
 onOpen: OpenWork;
};

type EditorActions = {
 onClose: () => void;
 onSave: () => Promise<void>;
 notify: (message: string) => void;
};

export default function Studio({section,user,needsSetup,canSetup,settings,navigate,notify,onRefresh,onOpen}: StudioProps){
 const tab = sections.find(([key])=>key===section)?.[0] ?? 'works';
 const openSection = (key: string) => { navigate(key==='works'?'/admin':'/admin/'+key); };
 const [works,setWorks]=useState<Work[]>([]),[albums,setAlbums]=useState<Album[]>([]),[exhibitions,setExhibitions]=useState<Exhibition[]>([]),[users,setUsers]=useState<GalleryUser[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [search,setSearch]=useState(''),[filter,setFilter]=useState('all'),[sort,setSort]=useState('newest'),[albumFilter,setAlbumFilter]=useState(''),[selected,setSelected]=useState<string[]>([]),[editWork,setEditWork]=useState<Work|null>(null),[editAlbum,setEditAlbum]=useState<Partial<Album>|null>(null),[editExhibition,setEditExhibition]=useState<Partial<Exhibition>|null>(null),[upload,setUpload]=useState(false),[confirm,setConfirm]=useState<{title:string;text:string;action:()=>Promise<void>}|null>(null),[bulkModal,setBulkModal]=useState(''),[bulkValue,setBulkValue]=useState(''),[listMode,setListMode]=useState(false);
 const load = useCallback((signal?: AbortSignal) => {
   if (user?.role !== 'admin') return Promise.resolve();
   const options = { signal };
   return Promise.all([
     api<Work[]>('admin/works', options),
     api<Album[]>('admin/albums', options),
     api<Exhibition[]>('admin/exhibitions', options),
     api<GalleryUser[]>('admin/users', options),
   ]).then(([works, albums, exhibitions, users]) => {
     if (signal?.aborted) return;
     setWorks(works);
     setAlbums(albums);
     setExhibitions(exhibitions);
     setUsers(users);
     setError('');
   }, error => {
     if (!signal?.aborted) setError(errorMessage(error));
   }).finally(() => {
     if (!signal?.aborted) setLoading(false);
   });
 }, [user]);
 useEffect(() => {
   const controller = new AbortController();
   void load(controller.signal);
   return () => controller.abort();
 }, [load]);
 const refresh=async()=>{await load();await onRefresh()};const act=async(fn:()=>Promise<unknown>,message='已保存')=>{try{await fn();await refresh();notify(message)}catch(e){notify(errorMessage(e))}};
 const text=useSiteText();
 const [previousTab, setPreviousTab] = useState(tab);
 if (previousTab !== tab) {
   setPreviousTab(tab);
   setSelected([]);
   setSearch('');
   setFilter('all');
   setAlbumFilter('');
 }
 const firstSetup = needsSetup && canSetup;
 const loginPath=(firstSetup?'/setup':'/login')+((tab==='profile'||tab==='copy')?'?studio='+tab:'');
 if(!user||user.role!=='admin')return <main className="studio-gate"><SiteLamp/><button className="text-link" onClick={()=>navigate('/')}><ArrowLeft size={16}/>{text('backGallery')}</button><div><span className="eyebrow">{text('studioGateKicker')}</span><h1 className="author-headline">{text('studioGateTitle').split('\n').map((line,i)=>i===0?<span key={i}>{line}</span>:<em key={i}>{line}</em>)}</h1><p>{user?text('studioGateVisitor'):text('studioGateBody')}</p><a className="btn primary" href={loginPath}>{firstSetup?text('studioGateSetup'):text('studioGateLogin')}<ArrowUpRight size={18}/></a>{user&&<button className="text-link" onClick={()=>act(async()=>{await send('auth/logout','POST',{});navigate('/login')},text('logoutDone'))}>{text('studioGateLogout')}</button>}</div><div className="gate-note"><ShieldCheck size={16}/>{text('studioGateNote')}</div></main>;
 const filtered=works.filter(w=>(tab==='trash'?!!w.deleted_at:!w.deleted_at)&&(filter==='all'||filter==='private'&&w.privacy==='private'||filter==='inherit'&&w.privacy==='inherit'||filter==='unfiled'&&!w.albumIds?.length||filter==='archived'&&!!w.archived)&&(!albumFilter||w.albumIds?.includes(albumFilter))&&[w.title,w.description,...w.tags].join(' ').toLowerCase().includes(search.toLowerCase())).sort((a,b)=>sort==='oldest'?a.created_at-b.created_at:sort==='title'?a.title.localeCompare(b.title):b.created_at-a.created_at);
 const batch=(action:string,value:string|string[]|boolean|null)=>act(async()=>{await send('admin/works/batch','PATCH',{ids:selected,action,value});setSelected([]);setBulkModal('')});
 const toggle=(id:string)=>setSelected(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id]);
 return <div className="studio"><aside className="studio-sidebar"><GalleryLink href="/" navigate={navigate} className="studio-brand"><span>{settings.name}</span><div>{settings.englishName}<small>PRIVATE STUDIO</small></div></GalleryLink><div className="studio-owner"><div>{user.username.slice(0,1).toUpperCase()}</div><span>{user.username}<small>管理员</small></span><span className="online-dot"/></div><nav>{sections.map(([key,label,Icon])=><button key={key} className={tab===key?'active':''} onClick={()=>{openSection(key)}}><Icon size={18}/><span>{label}</span>{['works','albums','trash'].includes(key)&&<small>{key==='works'?works.filter(w=>!w.deleted_at).length:key==='albums'?albums.length:works.filter(w=>w.deleted_at).length}</small>}</button>)}</nav><div className="sidebar-foot"><div className="storage-note"><HardDrive size={15}/><span>{formatBytes(works.reduce((n,w)=>n+w.bytes,0))} 已使用</span></div><a className="text-link" style={{color:'#efd3bc',display:'flex',alignItems:'center',gap:10,padding:'10px 0',fontSize:10}} href="/guide" target="_blank" rel="noreferrer"><Eye size={16}/>使用导览</a><button onClick={()=>navigate('/')}><ArrowUpRight size={16}/>查看网站</button><button onClick={()=>act(async()=>{await send('auth/logout','POST',{});navigate('/login')},text('logoutDone'))}><LogOut size={16}/>退出登录</button></div></aside><main className="studio-main"><header className="studio-header"><div><span className="eyebrow">WORKSPACE / {tab.toUpperCase()}</span><h1>{sections.find(s=>s[0]===tab)?.[1]}</h1></div><div className="studio-header-actions">{['works','trash'].includes(tab)&&<span className="muted">{filtered.length} 张作品</span>}{tab==='works'&&<button className="btn primary" onClick={()=>setUpload(true)}><Plus size={17}/>上传作品</button>}{tab==='albums'&&<button className="btn primary" onClick={()=>setEditAlbum({})}><Plus size={17}/>创建相册</button>}{tab==='exhibitions'&&<button className="btn primary" onClick={()=>setEditExhibition({})}><Plus size={17}/>策划展览</button>}<SiteLamp/></div></header>{error&&<div className="error-banner">{error}<button onClick={() => { void load(); }}>重试</button></div>}{loading?<Loading/>:<>
 {['works','trash'].includes(tab)&&<><div className="studio-toolbar"><label className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="搜索标题、描述、标签…"/></label><select aria-label="作品状态筛选" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">所有状态</option><option value="private">仅自己</option><option value="inherit">跟随相册</option><option value="unfiled">未归类</option><option value="archived">已归档</option></select><select aria-label="相册筛选" value={albumFilter} onChange={e=>setAlbumFilter(e.target.value)}><option value="">所有相册</option>{albums.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select><select aria-label="作品排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">最新上传</option><option value="oldest">最早上传</option><option value="title">标题排序</option></select><button className="icon-btn" onClick={()=>setListMode(!listMode)} aria-label="切换密度"><SlidersHorizontal size={18}/></button><label className="check-label"><input type="checkbox" checked={!!filtered.length&&filtered.every(w=>selected.includes(w.id))} onChange={e=>setSelected(e.target.checked?filtered.map(w=>w.id):[])}/>全选</label></div>
 {selected.length>0&&<div className="selection-bar"><strong>已选 {selected.length} 张</strong>{tab==='trash'?<><button onClick={()=>batch('restore',null)}><RotateCcw size={15}/>恢复为私密</button><button className="danger-text" onClick={()=>setConfirm({title:'彻底删除这些作品？',text:'原图和展示副本将从存储中永久移除，此操作无法撤销。',action:async()=>{for(const wid of selected)await send('admin/works/'+wid,'DELETE',{confirm:'DELETE'});setSelected([]);await refresh();notify('作品已彻底删除')}})}><Trash2 size={15}/>彻底删除</button></>:<><button onClick={()=>{setBulkModal('addAlbum');setBulkValue('')}}><FolderOpen size={15}/>加入相册</button>{albumFilter&&<button onClick={()=>batch('removeAlbum',albumFilter)}>移出当前相册</button>}<button onClick={()=>{setBulkModal('privacy');setBulkValue('private')}}><Lock size={15}/>权限</button><button onClick={()=>{setBulkModal('tags');setBulkValue('')}}>标签</button><button onClick={()=>batch('archive',filter!=='archived')}><Archive size={15}/>{filter==='archived'?'取消归档':'归档'}</button><button className="danger-text" onClick={()=>setConfirm({title:'移入回收站？',text:'作品将从展示页面隐藏，你可以在回收站恢复。',action:async()=>{await send('admin/works/batch','PATCH',{ids:selected,action:'trash'});setSelected([]);await refresh();notify('已移入回收站')}})}><Trash2 size={15}/></button></>}<button onClick={()=>setSelected([])} aria-label="取消选择"><X size={16}/></button></div>}
 {filtered.length?<div className={`studio-work-grid ${listMode?'dense':''}`}>{filtered.map(w=><article className={'studio-work '+(selected.includes(w.id)?'selected':'')} key={w.id}><div className="studio-thumb"><button className="thumb-open" onClick={()=>tab==='trash'?onOpen(filtered,filtered.indexOf(w)):setEditWork(w)}><img src={w.thumb} alt={w.alt||w.title} loading="lazy" style={{objectPosition:`${w.focus_x}% ${w.focus_y}%`}}/></button><label className="thumb-check"><input type="checkbox" checked={selected.includes(w.id)} onChange={()=>toggle(w.id)} aria-label={'选择 '+w.title}/></label><span className="privacy-badge">{w.privacy==='private'?<Lock size={11}/>:<Images size={11}/>} {w.privacy==='private'?'仅自己':'跟随相册'}</span>{w.archived>0&&<span className="archived-badge">已归档</span>}</div><button className="studio-work-title" onClick={()=>setEditWork(w)}><span>{w.title}</span><small>{w.width} × {w.height} · {formatBytes(w.bytes)}</small></button></article>)}</div>:<Empty title={tab==='trash'?'回收站是空的':works.length?'没有符合条件的作品':'从第一张影像开始'} description={tab==='trash'?'删除的作品会暂存在这里，可以随时恢复。':'上传、整理，再决定哪些画面与世界见面。'}>{tab!=='trash'&&<button className="btn primary" onClick={()=>setUpload(true)}><Upload size={17}/>上传作品</button>}</Empty>}
 {tab==='works'&&<p className="studio-hint"><Lock size={13}/>新上传的作品默认仅自己可见。加入相册后，你可以明确允许它跟随相册展示。</p>}</>}
 {tab==='albums'&&<>{albums.length?<div className="studio-album-grid">{albums.map(a=><article className="studio-album" key={a.id}><button className="studio-album-cover" onClick={()=>setEditAlbum(a)}>{a.cover?<img src={a.cover.thumb} alt={a.title} style={{objectPosition:`${a.cover.focus_x}% ${a.cover.focus_y}%`}}/>:<FolderOpen size={38}/>}<span className="status-pill">{a.published?'已发布':'草稿'}</span></button><div><h3>{a.title}</h3><p>{a.count} 张作品 · {modes[a.mode]}</p><div className="album-actions"><button className="text-link" onClick={()=>setEditAlbum(a)}>整理相册 <ArrowUpRight size={15}/></button><button className="icon-btn" aria-label="删除相册" onClick={()=>setConfirm({title:'删除相册？',text:'只移除相册与作品的关联，作品原文件会保留在作品库。',action:async()=>{await send('admin/albums/'+a.id,'DELETE',{});await refresh();notify('相册已删除')}})}><Trash2 size={16}/></button></div></div></article>)}</div>:<Empty title="为作品安排一个章节" description="按旅程、主题或情绪，创建你的第一个相册。"><button className="btn primary" onClick={()=>setEditAlbum({})}><Plus size={17}/>创建相册</button></Empty>}</>}
 {tab==='exhibitions'&&<><div className="notice">展览用于安排公开作品的观看顺序与版式。只有已经在公开相册发布、且允许跟随相册的作品，才会出现在访客视图。</div>{exhibitions.length?<div className="exhibition-admin-list">{exhibitions.map((e,i)=><button key={e.id} onClick={()=>setEditExhibition(e)}><span className="collection-no">{String(i+1).padStart(2,'0')}</span><div><h3>{e.title}</h3><p>{e.subtitle||'未设置副标题'}</p></div><span className="status-pill">{e.featured?'首页精选 · ':''}{e.published?'已发布':'草稿'}</span><ArrowUpRight size={22}/></button>)}</div>:<Empty title="策划一场属于你的展览" description="在单张、并置与留白之间，为影像安排观看的节奏。"><button className="btn primary" onClick={()=>setEditExhibition({})}><Plus size={17}/>策划展览</button></Empty>}</>}
 {tab==='users'&&<UsersPanel users={users} onRefresh={refresh} notify={notify}/>}
 {tab==='profile'&&<ProfileEditor settings={settings} onRefresh={onRefresh} notify={notify}/>}
 {tab==='copy'&&<TextEditor settings={settings} onRefresh={onRefresh} notify={notify}/>}
 {tab==='settings'&&<SettingsPanel openSection={openSection} settings={settings} onRefresh={refresh} notify={notify} works={works}/>}
 </>}</main>
 {upload&&<UploadModal albums={albums} onClose={()=>setUpload(false)} onDone={refresh} notify={notify}/>}
 {editWork&&<WorkEditor work={editWork} albums={albums} onClose={()=>setEditWork(null)} onSave={refresh} notify={notify} onOpen={()=>onOpen([editWork],0)}/>}
 {editAlbum&&<AlbumEditor onOpen={onOpen} album={editAlbum} works={works.filter(w=>!w.deleted_at)} users={users} onClose={()=>setEditAlbum(null)} onSave={refresh} notify={notify}/>}
 {editExhibition&&<ExhibitionEditor exhibition={editExhibition} works={works.filter(w=>!w.deleted_at)} onClose={()=>setEditExhibition(null)} onSave={refresh} notify={notify}/>}
 {confirm&&<Modal title={confirm.title} onClose={()=>setConfirm(null)}><p>{confirm.text}</p><div className="modal-actions"><button className="btn" onClick={()=>setConfirm(null)}>取消</button><button className="btn danger" onClick={async()=>{try{await confirm.action();setConfirm(null)}catch(e){notify(errorMessage(e))}}}>确认操作</button></div></Modal>}
 {bulkModal&&<Modal title={bulkModal==='addAlbum'?'加入相册':bulkModal==='privacy'?'修改照片权限':'批量设置标签'} onClose={()=>setBulkModal('')}><p className="muted">将应用到选中的 {selected.length} 张作品。</p>{bulkModal==='addAlbum'?<Field label="目标相册"><select value={bulkValue} onChange={e=>setBulkValue(e.target.value)}><option value="">选择相册</option>{albums.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></Field>:bulkModal==='privacy'?<><Field label="照片权限"><select value={bulkValue} onChange={e=>setBulkValue(e.target.value)}><option value="private">仅自己</option><option value="inherit">跟随所在相册与展览</option></select></Field><p className="notice">允许跟随相册后，作品可能通过已有的公开相册被访客看到。</p></>:<Field label="标签" hint="以逗号分隔，会替换所选作品原有标签"><input value={bulkValue} onChange={e=>setBulkValue(e.target.value)}/></Field>}<div className="modal-actions"><button className="btn" onClick={()=>setBulkModal('')}>取消</button><button className="btn primary" disabled={bulkModal==='addAlbum'&&!bulkValue} onClick={()=>batch(bulkModal,bulkModal==='tags'?bulkValue.split(/[,，]/).map(s=>s.trim()).filter(Boolean):bulkValue)}>应用</button></div></Modal>}
 </div>
}
function WorkEditor({work,albums,onClose,onSave,notify,onOpen}: EditorActions & {
 work: Work; albums: Album[]; onOpen: () => void;
}) {
 const [form, setForm] = useState({ ...work, tagsText: work.tags.join(', ') });
 const [busy, setBusy] = useState(false);
 const set = <K extends keyof typeof form,>(key: K, value: (typeof form)[K]) =>
   setForm(current => ({ ...current, [key]: value }));
 const save=async(e:FormEvent)=>{e.preventDefault();setBusy(true);try{await send('admin/works/'+work.id,'PATCH',{...form,tags:form.tagsText.split(/[,，]/).map((s:string)=>s.trim()).filter(Boolean)});await onSave();notify('作品资料已保存');onClose()}catch(e){notify(errorMessage(e))}finally{setBusy(false)}};return <Modal title="作品资料" onClose={onClose} wide><div className="work-editor"><div className="work-editor-preview"><button onClick={onOpen}><img src={work.image} alt={work.alt||work.title}/></button><div className="crop-preview"><img src={work.thumb} alt="封面裁切预览" style={{objectPosition:`${form.focus_x}% ${form.focus_y}%`}}/><span>封面裁切预览<br/>调整右侧焦点滑块</span></div><span>{work.width} × {work.height} · {formatBytes(work.bytes)}</span><a className="text-link" href={work.original+'?download=1'}><Download size={15}/>下载原图</a><div className="notice">所在相册：{albums.filter((a:Album)=>work.albumIds?.includes(a.id)).map((a:Album)=>a.title).join('、')||'尚未加入相册'}</div></div><form onSubmit={save}><Field label="标题"><input required value={form.title} onChange={e=>set('title',e.target.value)} maxLength={160}/></Field><Field label="描述"><textarea value={form.description} onChange={e=>set('description',e.target.value)} rows={3}/></Field><div className="form-grid"><Field label="日期"><input type="date" value={form.date} onChange={e=>set('date',e.target.value)}/></Field><Field label="创作类型"><select value={form.medium} onChange={e=>set('medium',e.target.value)}>{Object.entries(mediaTypes).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field></div><Field label="标签" hint="逗号分隔"><input value={form.tagsText} onChange={e=>set('tagsText',e.target.value)}/></Field><Field label="地点" hint="仅填写你愿意向观看者展示的位置"><input value={form.location} onChange={e=>set('location',e.target.value)}/></Field><Field label="替代文字" hint="帮助无法看到图片的访客理解画面"><input value={form.alt} onChange={e=>set('alt',e.target.value)}/></Field><Field label="照片权限"><select value={form.privacy} onChange={e=>set('privacy',e.target.value)}><option value="private">仅自己</option><option value="inherit">跟随所在相册与展览</option></select></Field>{form.privacy==='inherit'&&<p className="notice">会通过允许访问的相册展示；公开相册中的这张作品将对访客可见。</p>}<div className="form-grid"><Field label={`封面焦点 横向 ${form.focus_x}%`}><input type="range" min="0" max="100" value={form.focus_x} onChange={e=>set('focus_x',+e.target.value)}/></Field><Field label={`封面焦点 纵向 ${form.focus_y}%`}><input type="range" min="0" max="100" value={form.focus_y} onChange={e=>set('focus_y',+e.target.value)}/></Field></div><div className="modal-actions"><button type="button" className="btn" onClick={onClose}>取消</button><button className="btn primary" disabled={busy}>{busy?'保存中…':'保存资料'}</button></div></form></div></Modal>}
function AlbumEditor({album,works,users,onClose,onSave,notify,onOpen}: EditorActions & {
 album: Partial<Album>; works: Work[]; users: GalleryUser[]; onOpen: OpenWork;
}) {
 const [form, setForm] = useState(() => ({
   title: '', subtitle: '', description: '', category: '', year: '',
   mode: 'private', download: 'none', published: 0, sort: 0, ...album,
   cover_id: album.cover_id ?? '',
   userIds: album.userIds ?? [],
   password: '',
   workIds: album.works?.map(work => work.id) ?? [],
   expiry: album.expires_at
     ? new Date(album.expires_at - new Date(album.expires_at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
     : '',
 }));
 const [section, setSection] = useState('details');
 const [query, setQuery] = useState('');
 const [busy, setBusy] = useState(false);
 const [share, setShare] = useState('');
 const [savedId, setSavedId] = useState(album.id || '');
 const dragId = useRef('');
 const set = <K extends keyof typeof form,>(key: K, value: (typeof form)[K]) =>
   setForm(current => ({ ...current, [key]: value }));
 const setWorkIds = (workIds: string[]) => setForm(current => ({
   ...current, workIds, cover_id: workIds.includes(current.cover_id) ? current.cover_id : '',
 }));
 const chosen = form.workIds.map(id => works.find(work => work.id === id)).filter(work => work !== undefined);
 const movable = (index: number, delta: number) => {
   const order = [...form.workIds];
   const target = index + delta;
   if (target < 0 || target >= order.length) return;
   [order[index], order[target]] = [order[target], order[index]];
   setWorkIds(order);
 };
 const [savedMode, setSavedMode] = useState(album.mode || 'private');
 const [hasShare,setHasShare]=useState(!!album.hasLink);
 const save=async(close=true)=>{setBusy(true);try{const payload={...form,expires_at:form.expiry?new Date(form.expiry).getTime():null};const d=await send<{ id: string }>('admin/albums'+(savedId?'/'+savedId:''),savedId?'PATCH':'POST',payload);setSavedId(d.id);setSavedMode(form.mode);await onSave();notify('相册已保存');if(close)onClose();return d.id;}catch(e){notify(errorMessage(e));return ''}finally{setBusy(false)}};
 const [copyFeedback, setCopyFeedback] = useState('');
 const addressInput = useRef<HTMLInputElement>(null);
 const accountAlbumUrl = savedId && savedMode === 'users'
   ? new URL('/albums/' + encodeURIComponent(savedId), window.location.origin).href : '';

 const copyAccountAlbumUrl = async () => {
   if (!accountAlbumUrl) return;
   try {
     await navigator.clipboard.writeText(accountAlbumUrl);
     setCopyFeedback('相册网址已复制');
   } catch {
     addressInput.current?.focus();
     addressInput.current?.select();
     setCopyFeedback('请手动复制选中的相册网址');
   }
 };
 return <Modal title={album.id?'整理相册':'创建相册'} onClose={onClose} wide><div className="editor-tabs">{[['details','基本资料'],['works',`作品编排 · ${chosen.length}`],['privacy','隐私与分享'],['visitor','以访客身份预览']].map(([key,label])=><button className={section===key?'active':''} onClick={()=>setSection(key)} key={key}>{label}</button>)}</div>
 {section==='visitor'&&<VisitorPreview key={form.mode} draft={form} chosen={chosen} users={users} onOpen={onOpen} hasShare={hasShare} hasPassword={!!(form.password||album.hasPassword)}/>}
 {section==='details'&&<div className="form-grid album-fields"><div><Field label="相册标题"><input value={form.title} onChange={e=>set('title',e.target.value)} required maxLength={100} placeholder="例如：光曾停留"/></Field><Field label="英文副标题"><input value={form.subtitle} onChange={e=>set('subtitle',e.target.value)} placeholder="WHERE LIGHT LINGERS"/></Field><Field label="相册介绍"><textarea value={form.description} onChange={e=>set('description',e.target.value)} rows={4}/></Field></div><div><div className="form-grid"><Field label="系列分类"><input value={form.category} onChange={e=>set('category',e.target.value)} placeholder="光与记忆"/></Field><Field label="年份"><input value={form.year} onChange={e=>set('year',e.target.value)} placeholder="2026"/></Field></div><Field label="封面作品"><select value={form.cover_id||''} onChange={e=>set('cover_id',e.target.value)}><option value="">使用第一张可见作品</option>{chosen.map(w=><option key={w.id} value={w.id}>{w.title}</option>)}</select></Field><Field label="排列序号" hint="较小的数字排在前面"><input type="number" min="0" value={form.sort} onChange={e=>set('sort',+e.target.value)}/></Field><div className="notice">封面裁切位置可在作品资料中调整。相册中的原图始终保留完整比例。</div></div></div>}
 {section==='works'&&<><div className="album-composer"><div><div className="composer-label">相册内的作品 <small>拖动或使用箭头排序</small></div><div className="ordered-works">{chosen.map((w,i)=><div className="ordered-work" key={w.id} draggable onDragStart={()=>{dragId.current=w.id}} onDragEnd={()=>{dragId.current=''}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();setWorkIds(reorderAlbumWorks(form.workIds,dragId.current,w.id));dragId.current=''}}><GripVertical size={14}/><img src={w.thumb} alt=""/><span>{w.title}<small>{w.privacy==='private'?'仅自己':'跟随相册'}{w.archived?' · 已归档':''}</small></span><button className="icon-btn" aria-label="上移" onClick={()=>movable(i,-1)}><ChevronUp size={15}/></button><button className="icon-btn" aria-label="下移" onClick={()=>movable(i,1)}><ChevronDown size={15}/></button><button className="icon-btn" aria-label="移出相册" onClick={()=>setWorkIds(form.workIds.filter((x:string)=>x!==w.id))}><X size={15}/></button></div>)}{!chosen.length&&<div className="small-empty">从右侧选择作品，开始编排。</div>}</div></div><div><label className="search-box"><Search size={15}/><input placeholder="从作品库添加…" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="pick-work-grid">{works.filter((w:Work)=>w.title.toLowerCase().includes(query.toLowerCase())).map((w:Work)=><label key={w.id} className={form.workIds.includes(w.id)?'selected':''}><img src={w.thumb} alt=""/><input type="checkbox" checked={form.workIds.includes(w.id)} onChange={e=>setWorkIds(e.target.checked?[...form.workIds,w.id]:form.workIds.filter((x:string)=>x!==w.id))}/><span>{w.title}</span></label>)}</div></div></div>{chosen.some(w=>w.privacy==='private')&&<div className="notice">{chosen.filter(w=>w.privacy==='private').length} 张作品仍为私密，不会展示给访客。<button className="text-link" onClick={async()=>{try{await send('admin/works/batch','PATCH',{ids:chosen.filter(w=>w.privacy==='private').map(w=>w.id),action:'privacy',value:'inherit'});await onSave();notify('这些作品已允许跟随所在相册')}catch(e){notify(errorMessage(e))}}}>允许这些作品跟随相册展示 ↗</button></div>}</>}
 {section==='privacy'&&<div className="form-grid privacy-form"><div><Field label="谁可以观看"><select value={form.mode} onChange={e=>set('mode',e.target.value)}>{Object.entries(modes).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>{form.mode==='password'&&<Field label={album.hasPassword?'更新相册密码（留空保留）':'相册密码'} hint="至少 10 位，不使用与你账号相同的密码"><input type="password" value={form.password} onChange={e=>set('password',e.target.value)} autoComplete="new-password"/></Field>}{form.mode==='users'&&<div className="field"><span>允许访问的账户</span><div className="user-checkboxes">{users.filter(u=>u.role==='visitor').map(u=><label className="check-label" key={u.id}><input type="checkbox" checked={form.userIds.includes(u.id)} onChange={e=>set('userIds',e.target.checked?[...form.userIds,u.id]:form.userIds.filter((id:string)=>id!==u.id))}/>{u.username}{!u.active?'（已停用）':''}</label>)}{!users.some(u=>u.role==='visitor')&&<small>请先在「访问账户」创建访客账号。</small>}</div>
   <div className="share-box account-album-address">
     {accountAlbumUrl && <input ref={addressInput} type="url" aria-label="相册网址" value={accountAlbumUrl} readOnly onFocus={e=>e.currentTarget.select()}/>}
     {accountAlbumUrl ? (
       <button type="button" className="btn small" onClick={copyAccountAlbumUrl} disabled={busy}>
         <Copy size={15}/>复制相册网址
       </button>
     ) : (
       <button type="button" className="btn small" onClick={()=>save(false)} disabled={busy || !form.title.trim()}>
         <LinkIcon size={15}/>{busy?'保存中…':'保存并显示网址'}
       </button>
     )}
     {accountAlbumUrl && <span className="copy-feedback" role="status">{copyFeedback}</span>}
     <p>{accountAlbumUrl ? '更改名单或发布状态后请保存相册。访客须用获准的账户登录。' : form.title.trim() ? '保存后可在此复制网址。' : '先在「基本资料」填写相册标题。'}</p>
   </div>
 </div>}<Field label="下载权限"><select value={form.download} onChange={e=>set('download',e.target.value)}><option value="none">不提供下载</option><option value="display">允许下载展示版</option><option value="original">允许下载原图</option></select></Field><Field label="访问到期时间（当前设备时区）"><input type="datetime-local" value={form.expiry} onChange={e=>set('expiry',e.target.value)}/></Field></div><div><label className="switch-row"><div><strong>发布相册</strong><small>草稿仅管理员可以查看</small></div><input type="checkbox" checked={!!form.published} onChange={e=>set('published',e.target.checked?1:0)}/></label><div className="publish-preview"><span className="eyebrow">VISIBILITY PREVIEW</span><h3>{form.published?(form.mode==='private'?'仅你可见':`${chosen.filter(w=>w.privacy==='inherit'&&!w.archived).length} 张可供获准访客观看`):'当前为草稿'}</h3><p>{chosen.filter(w=>w.privacy==='private').length} 张私密作品仍然隐藏；归档作品不会公开。</p>{form.mode==='link'&&<p>链接可被转发，需要更严格限制时请使用密码或指定账户。</p>}</div>{['link','password'].includes(form.mode)&&<div className="share-box"><p>生成新链接会撤销旧链接。请先保存相册设置。</p><button className="btn" disabled={busy} onClick={async()=>{const aid=await save(false);if(!aid)return;try{const r=await send<{ url: string }>('admin/albums/'+aid+'/share','POST',{});setShare(location.origin+r.url);setHasShare(true)}catch(e){notify(errorMessage(e))}}}><LinkIcon size={15}/>保存并生成分享链接</button>{share&&<><input readOnly value={share} aria-label="分享链接"/><button className="text-link" onClick={async()=>{try{await navigator.clipboard.writeText(share);notify('链接已复制')}catch{notify('请手动选择并复制链接')}}}><Copy size={14}/>复制链接</button></>}{savedId&&<button className="text-link danger-text" onClick={async()=>{try{await send('admin/albums/'+savedId+'/share','POST',{revoke:true});setShare('');setHasShare(false);notify('分享链接已撤销')}catch(e){notify(errorMessage(e))}}}>撤销全部分享链接</button>}</div>}</div></div>}
 <div className="modal-actions"><button className="btn" onClick={onClose}>取消</button><button className="btn primary" disabled={busy||!form.title.trim()} onClick={()=>save()}>{busy?'保存中…':'保存相册'}</button></div></Modal>
}
function ExhibitionEditor({exhibition,works,onClose,onSave,notify}: EditorActions & {
 exhibition: Partial<Exhibition>; works: Work[];
}) {
 const [form, setForm] = useState({
   title: '', subtitle: '', description: '', theme: 'light', published: 0, featured: 0, sort: 0,
   ...exhibition, blocks: exhibition.blocks ?? [],
 });
 const [busy, setBusy] = useState(false);
 const [preview, setPreview] = useState(false);
 const [previewMobile, setPreviewMobile] = useState(false);
 const set = <K extends keyof typeof form,>(key: K, value: (typeof form)[K]) =>
   setForm(current => ({ ...current, [key]: value }));
 const update = (index: number, change: Partial<Exhibition['blocks'][number]>) =>
   setForm(current => ({
     ...current, blocks: current.blocks.map((block, i) => i === index ? { ...block, ...change } : block),
   }));
 const move = (index: number, delta: number) => {
   const list = [...form.blocks];
   const target = index + delta;
   if (target < 0 || target >= list.length) return;
   [list[index], list[target]] = [list[target], list[index]];
   set('blocks', list);
 };
 return <Modal title={exhibition.id?'编排展览':'策划展览'} onClose={onClose} wide><div className="form-grid"><Field label="展览标题"><input value={form.title} onChange={e=>set('title',e.target.value)} placeholder="未曾抵达的地方"/></Field><Field label="英文副标题"><input value={form.subtitle} onChange={e=>set('subtitle',e.target.value)} placeholder="Somewhere, in between."/></Field></div><Field label="展览介绍"><textarea rows={2} value={form.description} onChange={e=>set('description',e.target.value)}/></Field><div className="exhibition-options"><Field label="展厅背景"><select value={form.theme} onChange={e=>set('theme',e.target.value)}><option value="light">雾白</option><option value="dark">深石墨</option></select></Field><Field label="排序"><input type="number" min="0" value={form.sort} onChange={e=>set('sort',+e.target.value)}/></Field><label className="check-label"><input type="checkbox" checked={!!form.featured} onChange={e=>set('featured',e.target.checked?1:0)}/>首页精选</label><label className="check-label"><input type="checkbox" checked={!!form.published} onChange={e=>set('published',e.target.checked?1:0)}/>发布</label></div><div className="composer-label">展览段落<button className="text-link" onClick={()=>setPreview(!preview)}><Eye size={15}/>{preview?'返回编辑':'预览布局'}</button></div>{preview?<div className={'exhibition-preview theme-'+form.theme+(previewMobile?' device-mobile':'')}><button className="text-link" onClick={()=>setPreviewMobile(!previewMobile)}>{previewMobile?'切换桌面宽度':'切换手机宽度'}</button><h2>{form.title}</h2><p>{form.subtitle}</p>{form.blocks.map(b=><div className={'preview-block block-'+b.layout} key={b.id}>{b.layout==='text'?<blockquote>{b.text}</blockquote>:b.workIds.map((wid:string)=>{const w=works.find((w:Work)=>w.id===wid);return w?<img src={w.thumb} alt={w.title} key={wid}/>:null})}</div>)}</div>:<div className="exhibition-block-editor">{form.blocks.map((b,i)=><div className="block-editor" key={b.id}><div className="block-editor-head"><span>{String(i+1).padStart(2,'0')}</span><select aria-label="段落版式" value={b.layout} onChange={e=>update(i,{layout:e.target.value})}><option value="single">单张留白</option><option value="pair">双图并置</option><option value="full">全幅影像</option><option value="text">文字间奏</option></select><button className="icon-btn" aria-label="段落上移" onClick={()=>move(i,-1)}><ChevronUp size={15}/></button><button className="icon-btn" aria-label="段落下移" onClick={()=>move(i,1)}><ChevronDown size={15}/></button><button className="icon-btn" aria-label="删除段落" onClick={()=>set('blocks',form.blocks.filter((_,j)=>j!==i))}><X size={15}/></button></div>{b.layout!=='text'&&<div className="form-grid">{Array.from({length:b.layout==='pair'?2:1},(_,j)=><Field label={'作品 '+(j+1)} key={j}><select value={b.workIds[j]||''} onChange={e=>{const ids=[...b.workIds];ids[j]=e.target.value;update(i,{workIds:ids})}}><option value="">选择作品</option>{works.map((w:Work)=><option key={w.id} value={w.id} disabled={b.layout==='pair'&&b.workIds[1-j]===w.id}>{w.title}{w.privacy==='private'?'（私密）':''}</option>)}</select></Field>)}</div>}<Field label={b.layout==='text'?'段落文字':b.layout==='pair'?'两张作品的关系（可选）':'附言（可选）'}><textarea value={b.text} onChange={e=>update(i,{text:e.target.value})} rows={2}/></Field></div>)}</div>}<button className="btn" onClick={()=>{setPreview(false);set('blocks',[...form.blocks,{id:crypto.randomUUID(),layout:'single',workIds:[],text:''}])}}><Plus size={16}/>添加段落</button><div className="notice">预览展示所选作品的布局。正式访客视图仅包含已在公开相册发布的作品，私密和归档作品会自动隐藏。</div><div className="modal-actions">{exhibition.id&&<button className="btn danger-text" onClick={async()=>{if(!window.confirm('删除这场展览？作品本身会保留。'))return;try{await send('admin/exhibitions/'+exhibition.id,'DELETE',{});await onSave();onClose();notify('展览已删除')}catch(e){notify(errorMessage(e))}}}>删除展览</button>}<button className="btn" onClick={onClose}>取消</button><button className="btn primary" disabled={busy||!form.title.trim()} onClick={async()=>{setBusy(true);try{await send('admin/exhibitions'+(exhibition.id?'/'+exhibition.id:''),exhibition.id?'PATCH':'POST',{...form,blocks:form.blocks.map((b:Exhibition['blocks'][number])=>({...b,workIds:b.workIds.slice(0,b.layout==='pair'?2:b.layout==='text'?0:1).filter(Boolean)}))});await onSave();notify('展览已保存');onClose()}catch(e){notify(errorMessage(e))}finally{setBusy(false)}}}>{busy?'保存中…':'保存展览'}</button></div></Modal>
}
function UsersPanel({users,onRefresh,notify}: Pick<StudioProps, 'onRefresh' | 'notify'> & { users: GalleryUser[] }){const [create,setCreate]=useState(false),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[reset,setReset]=useState<GalleryUser | null>(null);return <><div className="section-intro"><p>为特定的人开放某些相册。账户由你创建，访客不能进入管理后台。</p><button className="btn primary" onClick={()=>{setCreate(true);setUsername('');setPassword('')}}><Plus size={16}/>创建访客账户</button></div><div className="account-list">{users.map(u=><div className="account-row" key={u.id}><span className="account-avatar">{u.username[0].toUpperCase()}</span><div><h3>{u.username}</h3><span>{u.role==='admin'?'管理员':'访客'} · {u.active?'启用中':'已停用'}</span></div>{u.role==='visitor'&&<><button className="btn small" onClick={()=>{setReset(u);setPassword('')}}>重置密码</button><button className="btn small" onClick={async()=>{try{await send('admin/users/'+u.id,'PATCH',{active:!u.active});await onRefresh();notify(u.active?'账号已停用，会话已撤销':'账号已启用')}catch(e){notify(errorMessage(e))}}}>{u.active?'停用':'启用'}</button></>}</div>)}</div>{(create||reset)&&<Modal title={reset?'重置访客密码':'创建访客账户'} onClose={()=>{setCreate(false);setReset(null)}}><form onSubmit={async e=>{e.preventDefault();setBusy(true);try{await send('admin/users'+(reset?'/'+reset.id:''),reset?'PATCH':'POST',reset?{password}:{username,password});await onRefresh();setCreate(false);setReset(null);notify(reset?'密码已重置，旧会话已撤销':'访客账户已创建')}catch(e){notify(errorMessage(e))}finally{setBusy(false)}}}>{!reset&&<Field label="账号"><input value={username} onChange={e=>setUsername(e.target.value)} required minLength={3} maxLength={32} autoComplete="off"/></Field>}<Field label="密码" hint="至少 10 位。请通过你信任的方式告知对方。"><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={10} maxLength={128} autoComplete="new-password"/></Field><div className="modal-actions"><button type="button" className="btn" onClick={()=>{setCreate(false);setReset(null)}}>取消</button><button className="btn primary" disabled={busy}>{busy?'保存中…':'保存账户'}</button></div></form></Modal>}</>}
function SettingsPanel({settings,onRefresh,notify,works,openSection}: Pick<StudioProps, 'settings' | 'onRefresh' | 'notify'> & {
 works: Work[]; openSection: (section: string) => void;
}) {
 const [form,setForm]=useState<SiteSettings>(settings),[busy,setBusy]=useState(false),[passwordOpen,setPasswordOpen]=useState(false),[current,setCurrent]=useState(''),[password,setPassword]=useState(''),[recovery,setRecovery]=useState('');
 const set = <K extends keyof SiteSettings,>(key: K, value: SiteSettings[K]) =>
   setForm(old => ({ ...old, [key]: value }));
 return <div className="settings-panel"><form onSubmit={async e=>{e.preventDefault();setBusy(true);try{await send('admin/settings','PATCH',changedSettings(settings,form));await onRefresh();notify('网站设置已保存')}catch(e){notify(errorMessage(e))}finally{setBusy(false)}}}><section className="settings-section"><span className="eyebrow">IDENTITY</span><h2>你的影像馆</h2><div className="settings-content-links"><button type="button" className="text-link" onClick={()=>openSection('profile')}>编辑个人介绍 <ArrowUpRight size={15}/></button><button type="button" className="text-link" onClick={()=>openSection('copy')}>编辑网站文案 <ArrowUpRight size={15}/></button></div><div className="form-grid"><Field label="中文名称"><input value={form.name} onChange={e=>set('name',e.target.value)} required maxLength={30}/></Field><Field label="英文名称"><input value={form.englishName} onChange={e=>set('englishName',e.target.value)} required maxLength={50}/></Field></div><Field label="首页短句"><input value={form.tagline} onChange={e=>set('tagline',e.target.value)} maxLength={200}/></Field><Field label="关于你"><textarea value={form.bio} onChange={e=>set('bio',e.target.value)} rows={4}/></Field><div className="form-grid"><Field label="联系邮箱（可选）"><input type="email" value={form.contact} onChange={e=>set('contact',e.target.value)}/></Field><Field label="社交主页（可选）"><input type="url" value={form.instagram} onChange={e=>set('instagram',e.target.value)} placeholder="https://"/></Field></div><Field label="头像图片链接（可选）"><input type="url" value={form.avatar} onChange={e=>set('avatar',e.target.value)} placeholder="https://"/></Field></section><section className="settings-section"><span className="eyebrow">APPEARANCE</span><h2>观看的方式</h2><Field label="默认背景"><select value={form.theme} onChange={e=>set('theme',e.target.value)}><option value="light">雾白</option><option value="dark">深石墨</option></select></Field><label className="switch-row"><div><strong>展示演示影像</strong><small>没有公开作品时显示演示素材，摄影版权归原作者</small></div><input type="checkbox" checked={form.demo} onChange={e=>set('demo',e.target.checked)}/></label><label className="switch-row"><div><strong>画面过渡效果</strong><small>系统启用减少动态效果时会自动关闭</small></div><input type="checkbox" checked={form.motion} onChange={e=>set('motion',e.target.checked)}/></label></section><button className="btn primary" disabled={busy}>{busy?'保存中…':'保存网站设置'}<Check size={16}/></button></form><section className="settings-section"><span className="eyebrow">ACCOUNT & CONTENT</span><h2>账号与数据</h2><div className="settings-action"><div><h3>修改管理员密码</h3><p>修改后其他设备需要重新登录，同时轮换恢复码。</p></div><button className="btn" onClick={()=>{setPasswordOpen(true);setCurrent('');setPassword('')}}><KeyRound size={16}/>修改密码</button></div><div className="settings-action"><div><h3>导出作品目录</h3><p>包含作品资料、相册关系、展览和网站设置。原图通过下面的文件列表单独下载。</p></div><a className="btn" href="/api/admin/export" download><Download size={16}/>导出 JSON</a></div><details className="export-files"><summary>原图下载列表 · {works.length} 个文件</summary>{works.map((w:Work)=><a key={w.id} href={w.original+'?download=1'}><span>{w.title}</span><span>{formatBytes(w.bytes)} <Download size={14}/></span></a>)}</details><p className="studio-hint">请将目录与原图一起备份。目录导出不包含密码、会话和分享口令。</p></section>{passwordOpen&&<Modal title="修改管理员密码" onClose={()=>setPasswordOpen(false)}><form onSubmit={async e=>{e.preventDefault();setBusy(true);try{const r=await send<{ recovery: string }>('admin/password','POST',{current,password});setPasswordOpen(false);setRecovery(r.recovery);await onRefresh()}catch(e){notify(errorMessage(e))}finally{setBusy(false)}}}><Field label="当前密码"><input type="password" value={current} onChange={e=>setCurrent(e.target.value)} autoComplete="current-password" required/></Field><Field label="新密码"><input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={10} maxLength={128} autoComplete="new-password" required/></Field><button className="btn primary" disabled={busy}>保存新密码</button></form></Modal>}{recovery&&<Modal title="保存新的恢复码" onClose={()=>{}} dismissible={false}><p>旧恢复码已经失效。请将新恢复码保存到密码管理器。</p><code className="recovery-code">{recovery}</code><button className="btn" onClick={async()=>{await navigator.clipboard.writeText(recovery);notify('已复制恢复码')}}><Copy size={16}/>复制</button><button className="btn primary" onClick={()=>setRecovery('')}>我已保存</button></Modal>}</div>}
