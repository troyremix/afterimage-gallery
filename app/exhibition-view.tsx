'use client';

import { useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, ArrowUpRight, Columns2 } from 'lucide-react';
import type { Exhibition, Work } from '@/lib/model';
import { recordTextRef } from '@/lib/demo';
import { mediumLabel } from '@/lib/site-copy';
import { useSiteText } from './copy-context';
import { usePlateReveal, useScrollProgress } from './use-reveal';
import { Empty, Modal } from './ui';

type ExhibitionProps = {exhibition?:Exhibition; navigate:(path:string)=>void;
  onOpen:(works:Work[],index:number,element?:HTMLElement)=>void};
type Pair = { works:[Work,Work]; text:string };

export function ExhibitionView({exhibition,onOpen,navigate}:ExhibitionProps) {
  const text=useSiteText();
  const [pair,setPair]=useState<Pair>();
  const opening=useRef<HTMLDivElement>(null);
  const { progress } = useScrollProgress();
  const revealRef = usePlateReveal<HTMLElement>(exhibition ? `${exhibition.id}:${exhibition.blocks.length}` : '');

  if (!exhibition) return <main className="page-content"><Empty title={text('showMissing')} description={text('showMissingBody')}>
    <button className="btn" data-edit="copy:backHome" onClick={()=>navigate('/')}>{text('backHome')}</button></Empty></main>;
  const e=exhibition, works=e.works??[];
  const byId=new Map(works.map(work=>[work.id,work]));
  const workIndex=new Map(works.map((work,index)=>[work.id,index]));
  const shownIds=new Set(e.blocks.flatMap(block=>block.layout==='text'?[]:block.workIds).filter(id=>byId.has(id)));
  const returnToStart=()=>{
    opening.current?.focus({preventScroll:true});
    opening.current?.scrollIntoView({block:'start',behavior:'smooth'});
  };
  return <main className={'exhibition book-exhibition theme-'+e.theme} ref={revealRef}>
    {e.blocks.length > 0 && (
      <div className="reading-progress" aria-hidden="true">
        <div className="reading-progress-fill" style={{ transform: `scaleX(${progress})` }} />
      </div>
    )}
    <button className="text-link back" data-edit="copy:showBack" onClick={()=>navigate('/')}><ArrowLeft size={16}/>{text('showBack')}</button>
    <div className="exhibition-heading book-title-page" ref={opening} tabIndex={-1}><span className="eyebrow" data-edit="copy:showKicker">{text('showKicker')}</span>
      <h1 data-edit={recordTextRef('exhibitions',e.id,'title')}>{e.title}</h1>
      {e.subtitle && <h2 data-edit={recordTextRef('exhibitions',e.id,'subtitle')}>{e.subtitle}</h2>}
      {e.description && <p data-edit={recordTextRef('exhibitions',e.id,'description')}>{e.description}</p>}
      <div className="book-edition"><span>{String(shownIds.size).padStart(2,'0')} <span data-edit="copy:frames">{text('frames')}</span></span></div><span className="exhibition-line" aria-hidden="true"/></div>
    {e.blocks.map((block, blockIndex)=>{
      if (block.layout==='text') return <section key={block.id} data-reveal={blockIndex > 0 ? 'pending' : undefined} className="exhibition-block block-text"><blockquote>{block.text}</blockquote></section>;
      const images=Array.from(new Set(block.workIds)).map(id=>byId.get(id)).filter((w):w is Work=>!!w);
      if (!images.length) return null;
      const isPair=block.layout==='pair' && images.length===2;
      const openPair=()=>setPair({works:[images[0],images[1]],text:block.text});
      return <section key={block.id} data-reveal={blockIndex > 0 ? 'pending' : undefined} className={'exhibition-block block-'+(block.layout==='pair'&&!isPair?'single':block.layout)}>
        {images.map(w=><figure key={w.id}><button type="button" className="book-print" aria-label={isPair?text('pairOpen')+' · '+w.title:text('homeZoom',{title:w.title})}
          onClick={ev=>isPair?openPair():onOpen(works,workIndex.get(w.id)??0,ev.currentTarget)}>
          <img src={w.image} alt={w.alt||w.title} loading="lazy" decoding="async" width={Number.isFinite(w.width)&&w.width>0?w.width:undefined} height={Number.isFinite(w.height)&&w.height>0?w.height:undefined}/></button>
          <figcaption className="book-plate-label"><div><b data-edit={recordTextRef('works',w.id,'title')}>{w.title}</b><span>{mediumLabel(text,w.medium)}{w.date?' / '+w.date:''}</span></div>{w.demo&&<span className="book-demo-label" data-edit="copy:demoLabel">{text('demoLabel')}</span>}</figcaption>
        </figure>)}
        {block.text&&<p>{block.text}</p>}
        {isPair&&<button type="button" className="text-link pair-launch" data-edit="copy:pairOpen" onClick={openPair}><Columns2 size={16}/>{text('pairOpen')}</button>}
      </section>;
    })}
    <footer className="exhibition-end book-colophon"><span className="book-end-rule" aria-hidden="true"/>
      <span className="eyebrow" data-edit="copy:showEnd">{text('showEnd')}</span>
      <h2 data-edit={recordTextRef('exhibitions',e.id,'title')}>{e.title}</h2>
      <p>{String(shownIds.size).padStart(2,'0')} <span data-edit="copy:frames">{text('frames')}</span></p>
      <div className="book-end-actions"><button type="button" className="text-link" data-edit="copy:bookBackToStart" onClick={returnToStart}><ArrowUp size={15}/>{text('bookBackToStart')}</button>
        <button type="button" className="text-link" data-edit="copy:showNext" onClick={()=>navigate('/albums')}>{text('showNext')} <ArrowUpRight size={18}/></button></div></footer>
    <button type="button" className={`scroll-top-pill ${progress > 0.22 ? 'visible' : ''}`}
      aria-label={text('bookBackToStart')} title={text('bookBackToStart')} onClick={returnToStart}>
      <ArrowUp size={17} />
    </button>
    {pair&&<Modal wide title={text('pairOpen')} onClose={()=>setPair(undefined)}>
      <div className="paired-prints">{pair.works.map((w,i)=><figure key={w.id}>
        <button type="button" aria-label={text('homeZoom',{title:w.title})} onClick={()=>onOpen(pair.works,i)}>
          <img src={w.image} alt={w.alt||w.title}/></button><figcaption>{w.title}</figcaption>
      </figure>)}</div>{pair.text&&<p className="pair-relation">{pair.text}</p>}
    </Modal>}
  </main>;
}
