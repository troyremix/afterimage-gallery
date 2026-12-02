'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, Columns2 } from 'lucide-react';
import type { Exhibition, Work } from '@/lib/model';
import { recordTextRef } from '@/lib/demo';
import { useSiteText } from './copy-context';
import { Empty, Modal } from './ui';

type ExhibitionProps = {exhibition?:Exhibition; navigate:(path:string)=>void;
  onOpen:(works:Work[],index:number,element?:HTMLElement)=>void};
type Pair = { works:[Work,Work]; text:string };

function ExhibitionLamp({ exhibitionId }: { exhibitionId: string }) {
  const text = useSiteText();
  const storageKey = 'afterimage:exhibition:lights:' + exhibitionId;
  const [lightsOn, setLightsOn] = useState(() => {
    if (typeof window === 'undefined') return true;
    try { return window.sessionStorage.getItem(storageKey) !== 'off'; }
    catch { return true; }
  });
  const action = lightsOn ? 'showLampOff' : 'showLampOn';

  function toggleLights() {
    const nextOn = !lightsOn;
    setLightsOn(nextOn);
    try {
      if (nextOn) window.sessionStorage.removeItem(storageKey);
      else window.sessionStorage.setItem(storageKey, 'off');
    } catch { /* The switch still works when browser storage is unavailable. */ }
  }

  return <button type="button" className="exhibition-lamp" role="switch"
    aria-checked={lightsOn} aria-label={text('showLamp')} onClick={toggleLights}>
    <span className="lamp-caption">
      <span data-edit="copy:showLamp">{text('showLamp')}</span>
      <small data-edit={'copy:' + action}>{text(action)}</small>
    </span>
    <span className="lamp-plate" aria-hidden="true">
      <span className="lamp-slot"><span className="lamp-lever"/></span>
    </span>
  </button>;
}

export function ExhibitionView({exhibition,onOpen,navigate}:ExhibitionProps) {
  const text=useSiteText();
  const [pair,setPair]=useState<Pair>();
  if (!exhibition) return <main className="page-content"><Empty title={text('showMissing')} description={text('showMissingBody')}>
    <button className="btn" data-edit="copy:backHome" onClick={()=>navigate('/')}>{text('backHome')}</button></Empty></main>;
  const e=exhibition, works=e.works??[];
  const byId=new Map(works.map(work=>[work.id,work]));
  return <main className={'exhibition theme-'+e.theme}>
    <button className="text-link back" data-edit="copy:showBack" onClick={()=>navigate('/')}><ArrowLeft size={16}/>{text('showBack')}</button>
    <ExhibitionLamp key={e.id} exhibitionId={e.id}/>
    <div className="exhibition-heading"><span className="eyebrow" data-edit="copy:showKicker">{text('showKicker')}</span>
      <h1 data-edit={recordTextRef('exhibitions',e.id,'title')}>{e.title}</h1>
      {e.subtitle && <h2 data-edit={recordTextRef('exhibitions',e.id,'subtitle')}>{e.subtitle}</h2>}
      {e.description && <p data-edit={recordTextRef('exhibitions',e.id,'description')}>{e.description}</p>}<span className="exhibition-line"/></div>
    {e.blocks.map(block=>{
      if (block.layout==='text') return <section key={block.id} className="exhibition-block block-text"><blockquote>{block.text}</blockquote></section>;
      const images=Array.from(new Set(block.workIds)).map(id=>byId.get(id)).filter((w):w is Work=>!!w);
      if (!images.length) return null;
      const isPair=block.layout==='pair' && images.length===2;
      const openPair=()=>setPair({works:[images[0],images[1]],text:block.text});
      return <section key={block.id} className={'exhibition-block block-'+(block.layout==='pair'&&!isPair?'single':block.layout)}>
        {images.map(w=><figure key={w.id}><button type="button" aria-label={isPair?text('pairOpen')+' · '+w.title:(w.alt||w.title)}
          onClick={ev=>isPair?openPair():onOpen(works,works.indexOf(w),ev.currentTarget)}>
          <img src={w.image} alt={w.alt||w.title} loading="lazy"/></button>
          <figcaption><b data-edit={recordTextRef('works',w.id,'title')}>{w.title}</b> <span>{w.demo?text('demoLabel'):w.date}</span></figcaption>
        </figure>)}
        {block.text&&<p>{block.text}</p>}
        {isPair&&<button type="button" className="text-link pair-launch" data-edit="copy:pairOpen" onClick={openPair}><Columns2 size={16}/>{text('pairOpen')}</button>}
      </section>;
    })}
    <div className="exhibition-end"><span className="eyebrow" data-edit="copy:showEnd">{text('showEnd')}</span>
      <button className="text-link" data-edit="copy:showNext" onClick={()=>navigate('/albums')}>{text('showNext')} <ArrowUpRight size={18}/></button></div>
    {pair&&<Modal wide title={text('pairOpen')} onClose={()=>setPair(undefined)}>
      <div className="paired-prints">{pair.works.map((w,i)=><figure key={w.id}>
        <button type="button" aria-label={text('homeZoom',{title:w.title})} onClick={()=>onOpen(pair.works,i)}>
          <img src={w.image} alt={w.alt||w.title}/></button><figcaption>{w.title}</figcaption>
      </figure>)}</div>{pair.text&&<p className="pair-relation">{pair.text}</p>}
    </Modal>}
  </main>;
}

