'use client';

import { useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import type { Album, Exhibition, SiteSettings, Work } from '@/lib/model';

type Props = {
  works: Work[];
  albums: Album[];
  exhibitions: Exhibition[];
  settings: SiteSettings;
  navigate: (path: string) => void;
  onOpen: (works: Work[], index: number, source?: HTMLElement) => void;
};

export function ViewingRoom({ works, albums, exhibitions, settings, navigate, onOpen }: Props) {
  const show = exhibitions.find(exhibition => exhibition.featured && exhibition.works?.length)
    ?? exhibitions.find(exhibition => exhibition.works?.length);
  const frames = show?.works?.length ? show.works : works;
  const [selected, setSelected] = useState(0);
  const [previousShow, setPreviousShow] = useState(show?.id);
  if (show?.id !== previousShow) {
    setPreviousShow(show?.id);
    setSelected(0);
  }
  const index = Math.min(selected, Math.max(frames.length - 1, 0));
  const work = frames[index];
  const title = show?.title || '作品选映';
  const total = frames.length;
  const next = (step: number) => setSelected((index + step + total) % total);
  const counter = (n: number) => String(n).padStart(2, '0');

  return (
    <section className="viewing-room" aria-label="精选影像">
      <div className="room-stage">
        <div className="room-print">
          {work ? (
            <button className="print-mat" aria-label={'放大作品：' + work.title}
              onClick={event => onOpen(frames, index, event.currentTarget)}>
              <img key={work.id} className="mounted-print" src={work.image} alt={work.alt || work.title}
                fetchPriority="high" style={{ objectPosition: work.focus_x + '% ' + work.focus_y + '%' }} />
              <span className="print-magnify" aria-hidden="true"><Maximize2 size={16}/></span>
            </button>
          ) : <div className="print-mat vacant-print"><span>暂未展出</span></div>}
          {work && (
            <div className="print-label" aria-live="polite">
              <span>{work.title}</span><span>{counter(index + 1)} / {counter(total)}</span>
            </div>
          )}
        </div>
        <div className="room-bill">
          <span className="room-kicker"><i aria-hidden="true"/>{show ? '当期展览' : '精选作品'}</span>
          <h1>{title}</h1>
          {show?.subtitle && <p className="room-subtitle" lang="en">{show.subtitle}</p>}
          <p className="room-description">{settings.tagline || show?.description}</p>
          <button className="room-admit" onClick={() => navigate(show ? '/exhibitions/' + show.id : '/index')}>
            {show ? '进入展览' : '浏览作品'}<ArrowUpRight size={17}/>
          </button>
        </div>
      </div>
      <div className="room-console">
        <div className="console-inner">
          <span className="console-caption">影像选片</span>
          {total > 1 ? <div className="console-tuner">
            <button aria-label="上张选片" onClick={() => next(-1)}><ChevronLeft size={17}/></button>
            <label className="tuning-scale">
              <span className="scale-ticks" aria-hidden="true"/>
              <input type="range" aria-label="切换展出作品" min="1" max={total} value={index + 1}
                aria-valuetext={work.title} onChange={e => setSelected(Number(e.target.value) - 1)}/>
            </label>
            <button aria-label="下张选片" onClick={() => next(1)}><ChevronRight size={17}/></button>
          </div> : <span className="console-rule" aria-hidden="true"/>}
          <span className="console-count">{total} 张<span aria-hidden="true">　/　</span>{albums.length} 本相册</span>
        </div>
      </div>
    </section>
  );
}

export function AlbumShelf({ albums, navigate }: Pick<Props, 'albums' | 'navigate'>) {
  return (
    <section className="shelf-section">
      <div className="shelf-heading">
        <div><span className="section-script" lang="en">Albums</span><h2>相册</h2></div>
        <button className="text-link" onClick={() => navigate('/albums')}>全部相册 <ArrowUpRight size={16}/></button>
      </div>
      {albums.length ? <div className="album-shelf">{albums.slice(0,4).map(album => (
        <button className="sleeve" key={album.id} onClick={() => navigate('/albums/' + album.id)}>
          <div className="sleeve-cover">
            {album.cover && <img src={album.cover.thumb} alt={album.cover.alt || album.title} loading="lazy"
              style={{objectPosition:album.cover.focus_x + '% ' + album.cover.focus_y + '%'}}/>}
          </div>
          <div className="sleeve-label"><h3>{album.title}</h3><span>{album.count ?? 0} 张</span></div>
        </button>
      ))}</div> : <p className="muted">公开的相册将在这里展出。</p>}
    </section>
  );
}
