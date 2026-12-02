'use client';

import { useRef } from 'react';
import { ArrowLeft, ArrowUp, Plus } from 'lucide-react';
import { mediumLabel } from '@/lib/site-copy';
import { recordTextRef } from '@/lib/demo';
import { composePhotobook } from '@/lib/photobook';
import type { Work, Album } from '@/lib/model';
import { useSiteText } from './copy-context';
import { Empty } from './ui';

export function WorkGrid({works,onOpen,compact=false}:{works:Work[];onOpen:(works:Work[],index:number,source:HTMLElement)=>void;compact?:boolean}) {
  const text=useSiteText();
  return <div className={'work-grid'+(compact?' compact':'')}>{works.map((w,i)=>
    <button type="button" className="work-card" key={w.id} onClick={e=>onOpen(works,i,e.currentTarget)}>
      <div className="work-image"><img src={w.thumb} alt={w.alt||w.title} loading="lazy"
        style={{aspectRatio:w.width+'/'+w.height,objectPosition:w.focus_x+'% '+w.focus_y+'%'}}/>
        <span className="work-hover"><Plus size={24}/></span></div>
      <div className="work-caption"><div><h3 data-edit={recordTextRef('works',w.id,'title')}>{w.title}</h3>
        <span>{mediumLabel(text,w.medium)}{w.date?' / '+w.date:''}</span></div><span className="work-number">{String(i+1).padStart(2,'0')}</span></div>
    </button>)}</div>;
}

export function AlbumContents({album,onOpen,back}:{album:Album;onOpen:(works:Work[],i:number,el:HTMLElement)=>void;back?:()=>void}) {
  const text=useSiteText();
  const opening=useRef<HTMLDivElement>(null);
  const works=album.works||[];
  const spreads=composePhotobook(works);
  const returnToStart=()=>{
    opening.current?.focus({preventScroll:true});
    opening.current?.scrollIntoView({block:'start',behavior:'instant'});
  };
  return <div className="page-content album-contents photobook">
    {back&&<button className="text-link back" type="button" data-edit="copy:albumsAll" onClick={back}><ArrowLeft size={16}/>{text('albumsAll')}</button>}
    <div className="page-heading book-title-page" ref={opening} tabIndex={-1}>
      <span className="eyebrow" data-edit={album.subtitle?recordTextRef('albums',album.id,'subtitle'):'copy:albumKicker'}>{album.subtitle||text('albumKicker')}</span>
      <h1 data-edit={recordTextRef('albums',album.id,'title')}>{album.title}</h1>
      {album.description&&<p data-edit={recordTextRef('albums',album.id,'description')}>{album.description}</p>}
      <div className="book-edition"><span>{String(works.length).padStart(2,'0')} <span data-edit="copy:frames">{text('frames')}</span></span><span data-edit={album.year?recordTextRef('albums',album.id,'year'):'copy:albumYear'}>{album.year||text('albumYear')}</span></div>
    </div>
    {works.length>0?<>
      <div className="book-sequence">{spreads.map(spread=><div className={'book-leaf'+(spread.pause?' book-leaf--pause':'')} key={spread.entries[0].work.id}>
        {spread.pause&&<div className="book-pause" aria-hidden="true"><span/></div>}
        <section className={'book-spread book-spread--'+spread.layout+' book-spread--'+spread.alignment}>
          {spread.entries.map(({work:w,index})=><figure className="book-plate" key={w.id}>
            <button type="button" className="book-print" aria-label={text('homeZoom',{title:w.title})} onClick={event=>onOpen(works,index,event.currentTarget)}>
              <img src={w.image||w.thumb} alt={w.alt||w.title} loading={index===0?'eager':'lazy'} decoding="async"
                width={Number.isFinite(w.width)&&w.width>0?w.width:undefined} height={Number.isFinite(w.height)&&w.height>0?w.height:undefined}/>
            </button>
            <figcaption className="book-plate-label"><span className="book-plate-number">{String(index+1).padStart(2,'0')}</span>
              <div><h2 data-edit={recordTextRef('works',w.id,'title')}>{w.title}</h2><span>{mediumLabel(text,w.medium)}{w.date?' / '+w.date:''}</span></div>
            </figcaption>
          </figure>)}
        </section>
      </div>)}</div>
      <footer className="book-colophon">
        <span className="book-end-rule" aria-hidden="true"/>
        <h2 data-edit={recordTextRef('albums',album.id,'title')}>{album.title}</h2>
        <p>{album.year&&<><span data-edit={recordTextRef('albums',album.id,'year')}>{album.year}</span><span aria-hidden="true"> · </span></>}{String(works.length).padStart(2,'0')} <span data-edit="copy:frames">{text('frames')}</span></p>
        <div className="book-end-actions"><button type="button" className="text-link" data-edit="copy:bookBackToStart" onClick={returnToStart}><ArrowUp size={15}/>{text('bookBackToStart')}</button>
          {back&&<button type="button" className="text-link" data-edit="copy:albumsAll" onClick={back}>{text('albumsAll')}<ArrowLeft size={15}/></button>}</div>
      </footer>
    </>:<Empty title={text('albumEmptyTitle')} description={text('albumEmptyBody')}/>}
  </div>;
}

