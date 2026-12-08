'use client';

import {useEffect,useLayoutEffect,useRef,useState,useCallback} from 'react';
import type {PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent} from 'react';
import {X,ChevronLeft,ChevronRight,Minus,Plus,Info,Eye,EyeOff,Download,Play,Pause} from 'lucide-react';
import type {Work} from '@/lib/model';
import {mediumLabel} from '@/lib/site-copy';
import {useSiteText} from './copy-context';
import {SiteLamp} from './site-lighting';
import {preloadImage} from './use-reveal';

function formatAspectRatio(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return '';
  const ratio = width / height;
  const known: [number, string][] = [
    [1, '1:1'],
    [3 / 2, '3:2'],
    [2 / 3, '2:3'],
    [4 / 3, '4:3'],
    [3 / 4, '3:4'],
    [5 / 4, '5:4'],
    [4 / 5, '4:5'],
    [16 / 9, '16:9'],
    [9 / 16, '9:16'],
    [16 / 10, '16:10'],
    [2.39, '2.39:1'],
  ];
  for (const [target, label] of known) {
    if (Math.abs(ratio - target) < 0.045) return label;
  }
  return ratio >= 1 ? `${ratio.toFixed(2)}:1` : `1:${(1 / ratio).toFixed(2)}`;
}

export function Lightbox({works,index,onIndex,onClose,onSelectTag,visitorPreview=false,source,motion=true}: {
  works:Work[]; index:number; visitorPreview?:boolean; source?:HTMLElement; motion?:boolean;
  onIndex:(index:number)=>void; onClose:()=>void; onSelectTag?:(tag:string)=>void;
}) {
  const text=useSiteText();
  const ref=useRef<HTMLDialogElement>(null);
  const rail=useRef<HTMLDivElement>(null);
  const focusToggle=useRef<HTMLButtonElement>(null);
  const exitFocus=useRef<HTMLButtonElement>(null);
  const wasMinimal=useRef(false);
  const [info,setInfo]=useState(false);
  const [zoom,setZoom]=useState(1);
  const [pan,setPan]=useState({x:0,y:0});
  const [minimal,setMinimal]=useState(false);
  const [focusIdle,setFocusIdle]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [prevIndex,setPrevIndex]=useState(index);
  if(index!==prevIndex){
    setPrevIndex(index);
    setZoom(1);
    setPan({x:0,y:0});
  }

  const stage=useRef<HTMLDivElement>(null);
  const photo=useRef<HTMLImageElement>(null);
  const gesture=useRef<{id:number;x:number;y:number;width:number;locked:boolean;animate:boolean}|null>(null);
  const panGesture=useRef<{id:number;startX:number;startY:number;originX:number;originY:number;moved:boolean}|null>(null);
  const dragFrame=useRef<number|null>(null);
  const settleTimer=useRef<number|null>(null);
  const idleTimer=useRef<number|null>(null);
  const dragValue=useRef({offset:0,reveal:0,direction:'next'});
  const suppressDoubleClick=useRef(0);
  const w=works[index];

  const clampPan=useCallback((x:number,y:number,scale:number)=>{
    if(scale<=1||!stage.current||!photo.current) return {x:0,y:0};
    const stageRect=stage.current.getBoundingClientRect();
    const baseW=photo.current.offsetWidth;
    const baseH=photo.current.offsetHeight;
    const maxX=Math.max(0,(baseW*scale-stageRect.width)/2+24);
    const maxY=Math.max(0,(baseH*scale-stageRect.height)/2+24);
    return {
      x:Math.max(-maxX,Math.min(maxX,x)),
      y:Math.max(-maxY,Math.min(maxY,y)),
    };
  },[]);

  const applyZoom=useCallback((nextZoom:number)=>{
    const clamped=Math.round(Math.max(1,Math.min(3,nextZoom))*100)/100;
    setZoom(clamped);
    if(clamped<=1) setPan({x:0,y:0});
    else setPan(prev=>clampPan(prev.x,prev.y,clamped));
    if(clamped>1) setPlaying(false);
  },[clampPan]);

  const resetZoom=useCallback(()=>{
    setZoom(1);
    setPan({x:0,y:0});
  },[]);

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
    const activePan=panGesture.current;
    panGesture.current=null;
    if(stage.current) delete stage.current.dataset.panning;
    resetPaper(settle);
    if(active&&stage.current?.hasPointerCapture(active.id)) stage.current.releasePointerCapture(active.id);
    if(activePan&&stage.current?.hasPointerCapture(activePan.id)) stage.current.releasePointerCapture(activePan.id);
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
    const img=photo.current;
    if(img){
      if(img.complete&&img.naturalWidth>0) delete img.dataset.photoLoading;
      else img.dataset.photoLoading='true';
    }
    const list=rail.current, active=list?.children[index];
    if(!list||!(active instanceof HTMLElement)) return;
    const bounds=list.getBoundingClientRect(), frame=active.getBoundingClientRect();
    if(frame.left<bounds.left) list.scrollLeft+=frame.left-bounds.left;
    else if(frame.right>bounds.right) list.scrollLeft+=frame.right-bounds.right;
  },[index,w.image]);

  useEffect(()=>{
    if(works.length<2) return;
    preloadImage(works[(index+1)%works.length]?.image);
    preloadImage(works[(index-1+works.length)%works.length]?.image);
  },[works,index]);

  useEffect(()=>{
    if(!playing||works.length<2) return;
    const timer=window.setTimeout(()=>{
      onIndex((index+1)%works.length);
    },5200);
    return ()=>window.clearTimeout(timer);
  },[playing,index,works.length,onIndex]);

  useLayoutEffect(()=>{
    if(minimal) exitFocus.current?.focus({preventScroll:true});
    else if(wasMinimal.current) focusToggle.current?.focus({preventScroll:true});
    wasMinimal.current=minimal;
  },[minimal]);

  const bumpFocusActivity=useCallback(()=>{
    if(!minimal) return;
    setFocusIdle(false);
    if(idleTimer.current!==null) window.clearTimeout(idleTimer.current);
    idleTimer.current=window.setTimeout(()=>setFocusIdle(true),2200);
  },[minimal]);

  useEffect(()=>{
    if(!minimal){
      if(idleTimer.current!==null) window.clearTimeout(idleTimer.current);
      return;
    }
    idleTimer.current=window.setTimeout(()=>setFocusIdle(true),2200);
    return ()=>{
      if(idleTimer.current!==null) window.clearTimeout(idleTimer.current);
    };
  },[minimal]);

  const toggleMinimal=useCallback((next?:boolean)=>{
    setFocusIdle(false);
    setMinimal(v=>typeof next==='boolean'?next:!v);
  },[]);

  const move=(direction:number)=>{
    cancelGesture();
    onIndex((index+direction+works.length)%works.length);
  };

  const beginDrag=(event:ReactPointerEvent<HTMLDivElement>)=>{
    if(!event.isPrimary){cancelGesture();return;}
    if(event.pointerType==='mouse'&&event.button!==0) return;
    if(zoom>1){
      cancelGesture();
      panGesture.current={id:event.pointerId,startX:event.clientX,startY:event.clientY,
        originX:pan.x,originY:pan.y,moved:false};
      event.currentTarget.setPointerCapture(event.pointerId);
      if(stage.current) stage.current.dataset.panning='true';
      return;
    }
    if(works.length<2) return;
    if(gesture.current||settleTimer.current!==null) cancelGesture();
    gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY,
      width:event.currentTarget.clientWidth,locked:false,
      animate:motion&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches};
  };

  const dragPrint=(event:ReactPointerEvent<HTMLDivElement>)=>{
    const activePan=panGesture.current;
    if(activePan&&activePan.id===event.pointerId){
      const dx=event.clientX-activePan.startX;
      const dy=event.clientY-activePan.startY;
      if(Math.hypot(dx,dy)>4) activePan.moved=true;
      event.preventDefault();
      setPan(clampPan(activePan.originX+dx,activePan.originY+dy,zoom));
      return;
    }
    const active=gesture.current;
    if(!active||active.id!==event.pointerId) return;
    const dx=event.clientX-active.x, dy=event.clientY-active.y;
    if(!active.locked){
      if(Math.max(Math.abs(dx),Math.abs(dy))<10) return;
      if(Math.abs(dy)>Math.abs(dx)*1.15){cancelGesture();return;}
      if(Math.abs(dx)<Math.abs(dy)*1.25) return;
      active.locked=true;
      setPlaying(false);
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
    const activePan=panGesture.current;
    if(activePan&&activePan.id===event.pointerId){
      if(activePan.moved) suppressDoubleClick.current=performance.now()+320;
      panGesture.current=null;
      if(stage.current){
        delete stage.current.dataset.panning;
        if(stage.current.hasPointerCapture(event.pointerId)) stage.current.releasePointerCapture(event.pointerId);
      }
      return;
    }
    const active=gesture.current;
    if(!active||active.id!==event.pointerId) return;
    const dx=event.clientX-active.x, dy=event.clientY-active.y;
    const threshold=Math.max(56,Math.min(108,active.width*.18));
    if(active.locked) suppressDoubleClick.current=performance.now()+350;
    if(active.locked&&Math.abs(dx)>threshold&&Math.abs(dx)>Math.abs(dy)*1.25) move(dx<0?1:-1);
    else if(active.locked) cancelGesture(active.animate);
    else gesture.current=null;
  };

  const handleWheel=(event:ReactWheelEvent<HTMLDivElement>)=>{
    if(!event.ctrlKey&&Math.abs(event.deltaX)>Math.abs(event.deltaY)) return;
    event.preventDefault();
    const step=event.ctrlKey ? -event.deltaY*0.01 : (event.deltaY<0?0.25:-0.25);
    applyZoom(zoom+step);
  };

  const ratioLabel=formatAspectRatio(w.width,w.height);

  return <dialog ref={ref} className={`lightbox ${minimal?'minimal':''}`} aria-label={text('viewerMark')}
    onPointerMove={bumpFocusActivity}
    onCancel={event=>{
      event.preventDefault();
      if(minimal) toggleMinimal(false);
      else onClose();
    }}
    onKeyDown={event=>{
      bumpFocusActivity();
      if((event.target as HTMLElement).matches('input,textarea,select')) return;
      if(event.key==='ArrowRight'||event.key==='ArrowLeft') {event.preventDefault();setPlaying(false);move(event.key==='ArrowRight'?1:-1)}
      else if(event.key==='i'||event.key==='I') {event.preventDefault();setInfo(v=>!v)}
      else if(event.key==='f'||event.key==='F') {event.preventDefault();toggleMinimal()}
      else if(event.key==='+'||event.key==='=') {event.preventDefault();applyZoom(zoom+.5)}
      else if(event.key==='-'||event.key==='_') {event.preventDefault();applyZoom(zoom-.5)}
      else if(event.key==='0') {event.preventDefault();resetZoom()}
      else if(event.key===' '&&works.length>1&&!(event.target as HTMLElement).matches('button,a')) {
        event.preventDefault();
        setPlaying(v=>!v);
      }
    }}>
    {playing&&works.length>1&&<div className="lightbox-slideshow-bar" aria-hidden="true"><div key={w.id+'-'+index} className="lightbox-slideshow-fill"/></div>}
    <div className="lightbox-top"><span>{String(index+1).padStart(2,'0')}<span className="dim"> / {String(works.length).padStart(2,'0')}</span></span>
      <span className="eyebrow">{w.demo?text('demoMark'):text('viewerMark')}</span>
      <div className="dialog-actions"><SiteLamp/><button className="icon-btn" onClick={onClose} aria-label={text('viewerClose')} title={text('viewerClose')+' (Esc)'}><X size={22}/></button></div>
    </div>
    <div className="lightbox-main">
      {works.length>1&&<button className="lightbox-prev icon-btn" aria-label={text('viewerPrevious')} title={text('viewerPrevious')+' (←)'} onClick={()=>{setPlaying(false);move(-1)}}><ChevronLeft size={24}/></button>}
      <div ref={stage} className="lightbox-image print-stage" data-print-motion={motion?'full':'reduced'} data-print-zoomed={zoom!==1?'true':undefined}
        onWheel={handleWheel}
        onPointerDown={beginDrag} onPointerMove={dragPrint} onPointerUp={finishDrag}
        onPointerCancel={()=>cancelGesture()} onLostPointerCapture={event=>{
          // Touch begins with implicit capture on the image. Its normal transfer
          // to this stage bubbles a lost-capture event without ending the drag.
          if(event.target===event.currentTarget&&(gesture.current?.id===event.pointerId||panGesture.current?.id===event.pointerId)) cancelGesture();
        }}>
        {works.length>1&&<>
          <img className="print-neighbor print-neighbor-previous" src={works[(index-1+works.length)%works.length].image} alt="" aria-hidden="true" draggable={false} decoding="async"/>
          <img className="print-neighbor print-neighbor-next" src={works[(index+1)%works.length].image} alt="" aria-hidden="true" draggable={false} decoding="async"/>
        </>}
        <img ref={photo} className="print-photo" src={w.image} alt={w.alt||w.title} draggable={false}
          onLoad={e=>{delete e.currentTarget.dataset.photoLoading;measurePrint()}}
          style={{
            transform:zoom>1
              ? `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`
              : `translate3d(var(--print-offset, 0px), 0, 0) scale(1)`,
            viewTransitionName:'active-art'
          }}
          onDoubleClick={()=>{
            if(performance.now()<suppressDoubleClick.current) return;
            if(zoom===1) applyZoom(2);
            else resetZoom();
          }}/>
      </div>
      {works.length>1&&<button className="lightbox-next icon-btn" aria-label={text('viewerNext')} title={text('viewerNext')+' (→)'} onClick={()=>{setPlaying(false);move(1)}}><ChevronRight size={24}/></button>}
      {info&&<aside className="lightbox-info"><span data-edit="copy:viewerNotes" className="eyebrow">{text('viewerNotes')}</span><h2>{w.title}</h2>{w.description&&<p>{w.description}</p>}<dl>
        {w.date&&<><dt data-edit="copy:viewerDate">{text('viewerDate')}</dt><dd>{w.date}</dd></>}
        {w.location&&<><dt data-edit="copy:viewerLocation">{text('viewerLocation')}</dt><dd>{w.location}</dd></>}
        <dt data-edit="copy:viewerMedium">{text('viewerMedium')}</dt><dd>{mediumLabel(text,w.medium)}</dd>
        <dt data-edit="copy:viewerSize">{text('viewerSize')}</dt><dd>{w.width} × {w.height}{ratioLabel?` (${ratioLabel})`:''}</dd></dl>
        {w.tags.length>0&&<div className="tags">{w.tags.map(tag=>onSelectTag
          ?<button type="button" key={tag} onClick={()=>{onClose();onSelectTag(tag)}}>#{tag}</button>
          :<span key={tag}>#{tag}</span>)}</div>}
        {w.demo&&<p data-edit="copy:demoLabel" className="demo-credit">{text('demoLabel')}<br/><a href={w.source} target="_blank" rel="noreferrer">{w.credit} ↗</a></p>}
        <div className="lightbox-shortcuts" aria-hidden="true">
          <span><kbd>←</kbd><kbd>→</kbd>切图</span>
          <span><kbd>F</kbd>专注</span>
          <span><kbd>I</kbd>笔记</span>
          <span><kbd>0</kbd>原大</span>
        </div>
      </aside>}
    </div>
    <div className="lightbox-bottom"><div><h3>{w.title}</h3><span>{w.demo?text('demoFooter'):`${mediumLabel(text,w.medium)}${w.date?' · '+w.date:''}`}</span></div>
      <div className="lightbox-tools">
        <button className="icon-btn" aria-label={text('viewerZoomOut')} title={text('viewerZoomOut')+' (-)'} disabled={zoom<=1} onClick={()=>applyZoom(zoom-.5)}><Minus size={18}/></button>
        <button type="button" className={`lightbox-zoom-reset ${zoom>1?'is-zoomed':''}`} title="重置缩放 (0)" onClick={resetZoom}>{Math.round(zoom*100)}%</button>
        <button className="icon-btn" aria-label={text('viewerZoomIn')} title={text('viewerZoomIn')+' (+)'} disabled={zoom>=3} onClick={()=>applyZoom(zoom+.5)}><Plus size={18}/></button>
        {works.length>1&&<button className="icon-btn" aria-label={playing?'暂停放映':'幻灯片放映'} title={(playing?'暂停放映':'幻灯片放映')+' (Space)'} aria-pressed={playing} onClick={()=>{if(!playing&&zoom>1) resetZoom(); setPlaying(v=>!v)}}>{playing?<Pause size={17}/>:<Play size={17}/>}</button>}
        <button className="icon-btn" aria-label={text('viewerInfo')} title={text('viewerInfo')+' (I)'} aria-pressed={info} onClick={()=>setInfo(!info)}><Info size={19}/></button>
        <button ref={focusToggle} className="icon-btn" aria-label={text('viewerFocus')} title={text('viewerFocus')+' (F)'} aria-pressed={minimal} onClick={()=>toggleMinimal()}><Eye size={19}/></button>
        {!w.demo&&w.download&&w.download!=='none'&&(visitorPreview?<button type="button" className="icon-btn" disabled aria-label={text('viewerDownload')+'（预览）'} title="访客可下载 · 预览不传输文件"><Download size={18}/></button>:<a className="icon-btn" aria-label={text('viewerDownload')} href={`/api/media/${w.id}/${w.download==='original'?'original':'display'}?${w.context||''}&download=1`}><Download size={18}/></a>)}
      </div>
    </div>
    {works.length>1&&<div className="filmstrip" ref={rail} aria-label="作品缩略图">{works.map((image,i)=><button key={image.id} className={i===index?'active':''} aria-current={i===index?'true':undefined} aria-label={text('viewerFilm',{title:image.title})} onClick={()=>{setPlaying(false);onIndex(i)}}><img src={image.thumb} alt="" loading="lazy"/></button>)}</div>}
    {minimal&&<button ref={exitFocus} className={`exit-focus ${focusIdle?'is-idle':''}`} onClick={()=>toggleMinimal(false)}><EyeOff size={14}/>{text('viewerExitFocus')}</button>}
  </dialog>;
}
