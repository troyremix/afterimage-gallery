'use client';

import {useLayoutEffect,useRef,useState,useCallback} from 'react';
import type {PointerEvent as ReactPointerEvent} from 'react';
import {X,ChevronLeft,ChevronRight,Minus,Plus,Info,Eye,Download} from 'lucide-react';
import type {Work} from '@/lib/model';
import {mediumLabel} from '@/lib/site-copy';
import {useSiteText} from './copy-context';
import {SiteLamp} from './site-lighting';

export function Lightbox({works,index,onIndex,onClose,visitorPreview=false,source,motion=true}: {
  works:Work[]; index:number; visitorPreview?:boolean; source?:HTMLElement; motion?:boolean;
  onIndex:(index:number)=>void; onClose:()=>void;
}) {
  const text=useSiteText();
  const ref=useRef<HTMLDialogElement>(null);
  const rail=useRef<HTMLDivElement>(null);
  const focusToggle=useRef<HTMLButtonElement>(null);
  const exitFocus=useRef<HTMLButtonElement>(null);
  const wasMinimal=useRef(false);
  const [info,setInfo]=useState(false), [zoom,setZoom]=useState(1), [minimal,setMinimal]=useState(false);
  const stage=useRef<HTMLDivElement>(null);
  const photo=useRef<HTMLImageElement>(null);
  const gesture=useRef<{id:number;x:number;y:number;width:number;locked:boolean;animate:boolean}|null>(null);
  const dragFrame=useRef<number|null>(null);
  const settleTimer=useRef<number|null>(null);
  const dragValue=useRef({offset:0,reveal:0,direction:'next'});
  const suppressDoubleClick=useRef(0);
  const w=works[index];

  const resetPaper=useCallback((settle=false)=>{
    if(dragFrame.current!==null) cancelAnimationFrame(dragFrame.current);
    if(settleTimer.current!==null) window.clearTimeout(settleTimer.current);
    dragFrame.current=null;
    settleTimer.current=null;
    const surface=stage.current;
    if(!surface) return;
    if(settle) surface.dataset.printState='settling';
    else delete surface.dataset.printState;
    surface.style.setProperty('--print-offset','0px');
    surface.style.setProperty('--print-reveal','0');
    if(settle) settleTimer.current=window.setTimeout(()=>{
      delete surface.dataset.printState;
      settleTimer.current=null;
    },230);
  },[]);

  const cancelGesture=useCallback((settle=false)=>{
    const active=gesture.current;
    gesture.current=null;
    resetPaper(settle);
    if(active&&stage.current?.hasPointerCapture(active.id)) stage.current.releasePointerCapture(active.id);
  },[resetPaper]);

  const measurePrint=useCallback(()=>{
    if(!stage.current||!photo.current) return;
    stage.current.style.setProperty('--print-width',photo.current.offsetWidth+'px');
    stage.current.style.setProperty('--print-height',photo.current.offsetHeight+'px');
  },[]);

  useLayoutEffect(()=>{
    measurePrint();
    const observer=new ResizeObserver(measurePrint);
    if(stage.current) observer.observe(stage.current);
    if(photo.current) observer.observe(photo.current);
    return ()=>observer.disconnect();
  },[measurePrint]);

  useLayoutEffect(()=>{
    cancelGesture();
    if(zoom===1) stage.current?.scrollTo({left:0,top:0,behavior:'instant'});
    return ()=>cancelGesture();
  },[index,zoom,motion,cancelGesture]);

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

  useLayoutEffect(()=>{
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

  const move=(direction:number)=>{
    cancelGesture();
    onIndex((index+direction+works.length)%works.length);
  };
  const beginDrag=(event:ReactPointerEvent<HTMLDivElement>)=>{
    // A second finger belongs to the browser's pinch/scroll gesture.
    if(!event.isPrimary){cancelGesture();return;}
    if(zoom!==1||works.length<2||(event.pointerType==='mouse'&&event.button!==0)) return;
    if(gesture.current||settleTimer.current!==null) cancelGesture();
    gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY,
      width:event.currentTarget.clientWidth,locked:false,
      animate:motion&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches};
  };
  const dragPrint=(event:ReactPointerEvent<HTMLDivElement>)=>{
    const active=gesture.current;
    if(!active||active.id!==event.pointerId) return;
    const dx=event.clientX-active.x, dy=event.clientY-active.y;
    if(!active.locked){
      if(Math.max(Math.abs(dx),Math.abs(dy))<10) return;
      if(Math.abs(dy)>Math.abs(dx)*1.15){cancelGesture();return;}
      if(Math.abs(dx)<Math.abs(dy)*1.25) return;
      active.locked=true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    if(!active.animate) return;
    const limit=Math.min(78,active.width*.2);
    dragValue.current={offset:limit*dx/(Math.abs(dx)+limit*1.5),
      reveal:Math.min(1,Math.abs(dx)/48),direction:dx<0?'next':'previous'};
    if(dragFrame.current!==null) return;
    // Only the local paper moves; pointer frames never update the gallery state.
    dragFrame.current=requestAnimationFrame(()=>{
      dragFrame.current=null;
      const surface=stage.current, value=dragValue.current;
      if(!surface) return;
      surface.dataset.printState='dragging';
      surface.dataset.printDirection=value.direction;
      surface.style.setProperty('--print-offset',value.offset+'px');
      surface.style.setProperty('--print-reveal',String(value.reveal));
    });
  };
  const finishDrag=(event:ReactPointerEvent<HTMLDivElement>)=>{
    const active=gesture.current;
    if(!active||active.id!==event.pointerId) return;
    const dx=event.clientX-active.x, dy=event.clientY-active.y;
    const threshold=Math.max(56,Math.min(108,active.width*.18));
    if(active.locked) suppressDoubleClick.current=performance.now()+350;
    if(active.locked&&Math.abs(dx)>threshold&&Math.abs(dx)>Math.abs(dy)*1.25) move(dx<0?1:-1);
    else if(active.locked) cancelGesture(active.animate);
    else gesture.current=null;
  };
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
      <div ref={stage} className="lightbox-image print-stage" data-print-motion={motion?'full':'reduced'} data-print-zoomed={zoom!==1?'true':undefined}
        onPointerDown={beginDrag} onPointerMove={dragPrint} onPointerUp={finishDrag}
        onPointerCancel={()=>cancelGesture()} onLostPointerCapture={event=>{
          // Touch begins with implicit capture on the image. Its normal transfer
          // to this stage bubbles a lost-capture event without ending the drag.
          if(event.target===event.currentTarget&&gesture.current?.id===event.pointerId) cancelGesture();
        }}>
        {works.length>1&&<>
          <img className="print-neighbor print-neighbor-previous" src={works[(index-1+works.length)%works.length].image} alt="" aria-hidden="true" draggable={false} decoding="async"/>
          <img className="print-neighbor print-neighbor-next" src={works[(index+1)%works.length].image} alt="" aria-hidden="true" draggable={false} decoding="async"/>
        </>}
        <img ref={photo} className="print-photo" src={w.image} alt={w.alt||w.title} draggable={false} onLoad={measurePrint}
          style={{transform:`translate3d(var(--print-offset, 0px),0,0) scale(${zoom})`,viewTransitionName:'active-art'}}
          onDoubleClick={()=>{if(performance.now()>=suppressDoubleClick.current) setZoom(zoom===1?2:1)}}/>
      </div>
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
