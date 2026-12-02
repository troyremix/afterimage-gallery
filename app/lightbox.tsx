'use client';

import {useLayoutEffect,useEffect,useRef,useState} from 'react';
import {X,ChevronLeft,ChevronRight,Minus,Plus,Info,Eye,Download} from 'lucide-react';
import type {Work} from '@/lib/model';
import {mediumLabel} from '@/lib/site-copy';
import {useSiteText} from './copy-context';
import {SiteLamp} from './site-lighting';

export function Lightbox({works,index,onIndex,onClose,visitorPreview=false,source}: {
  works:Work[]; index:number; visitorPreview?:boolean; source?:HTMLElement;
  onIndex:(index:number)=>void; onClose:()=>void;
}) {
  const text=useSiteText();
  const ref=useRef<HTMLDialogElement>(null);
  const rail=useRef<HTMLDivElement>(null);
  const focusToggle=useRef<HTMLButtonElement>(null);
  const exitFocus=useRef<HTMLButtonElement>(null);
  const wasMinimal=useRef(false);
  const [info,setInfo]=useState(false), [zoom,setZoom]=useState(1), [minimal,setMinimal]=useState(false);
  const touch=useRef<{x:number;y:number}|null>(null);
  const w=works[index];

  useLayoutEffect(()=>{
    const dialog=ref.current;
    const opener=source??document.activeElement;
    const body=document.body;
    const position={x:window.scrollX,y:window.scrollY};
    const previous={position:body.style.position,top:body.style.top,left:body.style.left,
      width:body.style.width,overflow:body.style.overflow,paddingRight:body.style.paddingRight};
    const scrollbar=Math.max(0,window.innerWidth-document.documentElement.clientWidth);
    const padding=parseFloat(getComputedStyle(body).paddingRight)||0;
    // A native modal does not lock the page on iPhone. Keep the exhibition in place.
    Object.assign(body.style,{position:'fixed',top:-position.y+'px',left:-position.x+'px',
      width:'100%',overflow:'hidden',paddingRight:padding+scrollbar+'px'});
    dialog?.showModal();
    return ()=>{
      dialog?.close();
      Object.assign(body.style,previous);
      window.scrollTo({left:position.x,top:position.y,behavior:'instant'});
      if(opener instanceof HTMLElement && opener.isConnected) opener.focus({preventScroll:true});
    };
  },[]);

  useEffect(()=>{
    setZoom(1);
    const list=rail.current, active=list?.children[index];
    if(!list||!(active instanceof HTMLElement)) return;
    const bounds=list.getBoundingClientRect(), frame=active.getBoundingClientRect();
    if(frame.left<bounds.left) list.scrollLeft+=frame.left-bounds.left;
    else if(frame.right>bounds.right) list.scrollLeft+=frame.right-bounds.right;
  },[index]);

  useLayoutEffect(()=>{
    if(minimal) exitFocus.current?.focus({preventScroll:true});
    else if(wasMinimal.current) focusToggle.current?.focus({preventScroll:true});
    wasMinimal.current=minimal;
  },[minimal]);

  const move=(direction:number)=>onIndex((index+direction+works.length)%works.length);
  return <dialog ref={ref} className={`lightbox ${minimal?'minimal':''}`} aria-label={text('viewerMark')}
    onCancel={event=>{event.preventDefault();onClose()}}
    onKeyDown={event=>{
      if((event.target as HTMLElement).matches('input,textarea,select')) return;
      if(event.key==='ArrowRight'||event.key==='ArrowLeft') {event.preventDefault();move(event.key==='ArrowRight'?1:-1)}
      if(event.key==='i') setInfo(!info);
    }}>
    <div className="lightbox-top"><span>{String(index+1).padStart(2,'0')}<span className="dim"> / {String(works.length).padStart(2,'0')}</span></span>
      <span className="eyebrow">{w.demo?text('demoMark'):text('viewerMark')}</span>
      <div className="dialog-actions"><SiteLamp/><button className="icon-btn" onClick={onClose} aria-label={text('viewerClose')}><X size={22}/></button></div>
    </div>
    <div className="lightbox-main">
      <button className="lightbox-prev icon-btn" aria-label={text('viewerPrevious')} onClick={()=>move(-1)}><ChevronLeft size={26}/></button>
      <div className="lightbox-image" onTouchStart={event=>{
        touch.current=event.touches.length===1?{x:event.touches[0].clientX,y:event.touches[0].clientY}:null;
      }} onTouchCancel={()=>{touch.current=null}} onTouchEnd={event=>{
        const start=touch.current; touch.current=null;
        if(!start||zoom!==1) return;
        const end=event.changedTouches[0], dx=end.clientX-start.x, dy=end.clientY-start.y;
        if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)) move(dx<0?1:-1);
      }}><img src={w.image} alt={w.alt||w.title} style={{transform:`scale(${zoom})`,viewTransitionName:'active-art'}} onDoubleClick={()=>setZoom(zoom===1?2:1)}/></div>
      <button className="lightbox-next icon-btn" aria-label={text('viewerNext')} onClick={()=>move(1)}><ChevronRight size={26}/></button>
      {info&&<aside className="lightbox-info"><span data-edit="copy:viewerNotes" className="eyebrow">{text('viewerNotes')}</span><h2>{w.title}</h2><p>{w.description}</p><dl>
        {w.date&&<><dt data-edit="copy:viewerDate">{text('viewerDate')}</dt><dd>{w.date}</dd></>}
        {w.location&&<><dt data-edit="copy:viewerLocation">{text('viewerLocation')}</dt><dd>{w.location}</dd></>}
        <dt data-edit="copy:viewerMedium">{text('viewerMedium')}</dt><dd>{mediumLabel(text,w.medium)}</dd>
        <dt data-edit="copy:viewerSize">{text('viewerSize')}</dt><dd>{w.width} × {w.height}</dd></dl>
        <div className="tags">{w.tags.map(tag=><span key={tag}>#{tag}</span>)}</div>
        {w.demo&&<p data-edit="copy:demoLabel" className="demo-credit">{text('demoLabel')}<br/><a href={w.source} target="_blank" rel="noreferrer">{w.credit} ↗</a></p>}
      </aside>}
    </div>
    <div className="lightbox-bottom"><div><h3>{w.title}</h3><span>{w.demo?text('demoFooter'):mediumLabel(text,w.medium)}</span></div>
      <div className="lightbox-tools">
        <button className="icon-btn" aria-label={text('viewerZoomOut')} onClick={()=>setZoom(Math.max(1,zoom-.5))}><Minus size={18}/></button>
        <span>{Math.round(zoom*100)}%</span>
        <button className="icon-btn" aria-label={text('viewerZoomIn')} onClick={()=>setZoom(Math.min(3,zoom+.5))}><Plus size={18}/></button>
        <button className="icon-btn" aria-label={text('viewerInfo')} aria-pressed={info} onClick={()=>setInfo(!info)}><Info size={19}/></button>
        <button ref={focusToggle} className="icon-btn" aria-label={text('viewerFocus')} aria-pressed={minimal} onClick={()=>setMinimal(!minimal)}><Eye size={19}/></button>
        {!w.demo&&w.download&&w.download!=='none'&&(visitorPreview?<button type="button" className="icon-btn" disabled aria-label={text('viewerDownload')+'（预览）'} title="访客可下载 · 预览不传输文件"><Download size={18}/></button>:<a className="icon-btn" aria-label={text('viewerDownload')} href={`/api/media/${w.id}/${w.download==='original'?'original':'display'}?${w.context||''}&download=1`}><Download size={18}/></a>)}
      </div>
    </div>
    <div className="filmstrip" ref={rail} aria-label="作品缩略图">{works.map((image,i)=><button key={image.id} className={i===index?'active':''} aria-current={i===index?'true':undefined} aria-label={text('viewerFilm',{title:image.title})} onClick={()=>onIndex(i)}><img src={image.thumb} alt="" loading="lazy"/></button>)}</div>
    {minimal&&<button ref={exitFocus} className="exit-focus" onClick={()=>setMinimal(false)}>{text('viewerExitFocus')}</button>}
  </dialog>;
}
