'use client';

import { ArrowLeft, Plus } from 'lucide-react';
import { mediumLabel } from '@/lib/site-copy';
import { recordTextRef } from '@/lib/demo';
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
  return <div className="page-content album-contents">
    {back&&<button className="text-link back" type="button" data-edit="copy:albumsAll" onClick={back}><ArrowLeft size={16}/>{text('albumsAll')}</button>}
    <div className="page-heading">
      <span className="eyebrow" data-edit={album.subtitle?recordTextRef('albums',album.id,'subtitle'):'copy:albumKicker'}>{album.subtitle||text('albumKicker')}</span>
      <h1 data-edit={recordTextRef('albums',album.id,'title')}>{album.title}</h1>
      {album.description&&<p data-edit={recordTextRef('albums',album.id,'description')}>{album.description}</p>}
      <span className="eyebrow">{album.works?.length||0} <span data-edit="copy:frames">{text('frames')}</span> / <span data-edit={album.year?recordTextRef('albums',album.id,'year'):'copy:albumYear'}>{album.year||text('albumYear')}</span></span>
    </div>
    <WorkGrid works={album.works||[]} onOpen={onOpen}/>
    {!album.works?.length&&<Empty title={text('albumEmptyTitle')} description={text('albumEmptyBody')}/>}
  </div>;
}

