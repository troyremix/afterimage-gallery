'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Maximize2 } from 'lucide-react';
import { recordTextRef } from '@/lib/demo';
import { mediumLabel } from '@/lib/site-copy';
import { useSiteText } from './copy-context';
import { preloadImage } from './use-reveal';
import type { Album, Exhibition, SiteSettings, Work } from '@/lib/model';

type Props = {
  works: Work[];
  exhibitions: Exhibition[];
  settings: SiteSettings;
  navigate: (path: string) => void;
  onOpen: (works: Work[], index: number, source?: HTMLElement) => void;
};

export function ViewingRoom({ works, exhibitions, settings, navigate, onOpen }: Props) {
  const text = useSiteText();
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
  const title = show?.title || text('homeFallbackTitle');
  const kicker = text(show ? 'homeCurrent' : 'homeFeatured');
  const description = settings.tagline || show?.description;
  const total = frames.length;
  const counter = (n: number) => String(n).padStart(2, '0');
  const isPortrait = work && Number.isFinite(work.width) && Number.isFinite(work.height) && work.height > work.width * 1.04;

  useEffect(() => {
    if (total < 2) return;
    preloadImage(frames[(index + 1) % total]?.image);
    preloadImage(frames[(index - 1 + total) % total]?.image);
  }, [frames, index, total]);

  return (
    <section className="viewing-room" aria-label={text('homeRegion')}>
      <div className="room-stage">
        <div className="room-print" id="featured-print">
          {work ? (
            <button className="print-mat" data-orientation={isPortrait ? 'portrait' : 'landscape'}
              aria-label={text('homeZoom', {title:work.title})}
              onClick={event => onOpen(frames, index, event.currentTarget)}>
              <span className="print-window" style={work.width > 0 && work.height > 0 ? { aspectRatio: `${work.width} / ${work.height}` } : undefined}>
                <img key={work.id} className="mounted-print" src={work.image} alt={work.alt || work.title}
                  width={work.width > 0 ? work.width : undefined} height={work.height > 0 ? work.height : undefined}
                  fetchPriority="high" style={{ objectPosition: work.focus_x + '% ' + work.focus_y + '%' }} />
              </span>
              <span className="print-magnify" aria-hidden="true"><Maximize2 size={14}/><span>观画</span></span>
            </button>
          ) : <div className="print-mat vacant-print"><span data-edit="copy:homeEmpty">{text('homeEmpty')}</span></div>}
          {work && (
            <div className="print-label" aria-live="polite">
              <span data-edit={recordTextRef('works',work.id,'title')}>{work.title}</span>
              <span className="print-label-meta">
                <span className="print-label-medium">{mediumLabel(text, work.medium)}{work.date ? ' · ' + work.date.slice(0, 4) : ''}</span>
                <span>{counter(index + 1)} / {counter(total)}</span>
              </span>
            </div>
          )}
        </div>
        <div className="room-bill">
          {kicker && <span className="room-kicker" data-edit={'copy:'+(show?'homeCurrent':'homeFeatured')}><i aria-hidden="true"/>{kicker}</span>}
          <h1 data-edit={show?recordTextRef('exhibitions',show.id,'title'):'copy:homeFallbackTitle'}>{title}</h1>
          {show?.subtitle && <p className="room-subtitle" data-edit={recordTextRef('exhibitions',show.id,'subtitle')} lang="en">{show.subtitle}</p>}
          {description && <p className="room-description" data-edit={settings.tagline || !show?'identity:tagline':recordTextRef('exhibitions',show.id,'description')}>{description}</p>}
          <button data-edit={'copy:'+(show?'homeEnter':'homeBrowse')} className="room-admit"  onClick={() => navigate(show ? '/exhibitions/' + show.id : '/index')}>
            {show ? text('homeEnter') : text('homeBrowse')}<ArrowUpRight size={17}/>
          </button>
        </div>
      </div>
      {total > 0 && <ContactSheet frames={frames} index={index} select={setSelected}/>}
    </section>
  );
}

// Scroll within the selector only, so changing a work never moves the exhibition page.
function useSelectionRail(selection: number | string | undefined, count: number) {
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = rail.current;
    if (!list || list.scrollWidth <= list.clientWidth) return;
    const selected = list.querySelector<HTMLButtonElement>('button[aria-pressed=true]');
    if (!selected) return;
    const frame = selected.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    if (frame.left < bounds.left) list.scrollLeft += frame.left - bounds.left;
    else if (frame.right > bounds.right) list.scrollLeft += frame.right - bounds.right;
  }, [selection, count]);
  return rail;
}

function moveSelection(event: KeyboardEvent<HTMLDivElement>, index: number, total: number,
  select: (index: number) => void, vertical = false) {
  let key = event.key;
  if (vertical && key === 'ArrowDown') key = 'ArrowRight';
  if (vertical && key === 'ArrowUp') key = 'ArrowLeft';
  let target: number;
  switch (key) {
    case 'ArrowLeft': target = (index - 1 + total) % total; break;
    case 'ArrowRight': target = (index + 1) % total; break;
    case 'Home': target = 0; break;
    case 'End': target = total - 1; break;
    default: return;
  }
  event.preventDefault();
  select(target);
  event.currentTarget.querySelectorAll('button')[target]?.focus({ preventScroll: true });
}

function ContactSheet({ frames, index, select }: {
  frames: Work[];
  index: number;
  select: (index: number) => void;
}) {
  const text = useSiteText();
  const total = frames.length;
  const strip = useSelectionRail(index, total);

  return (
    <div className="contact-sheet" role="group" aria-label={text('homeSelection')}>
      <div className="contact-inner">
        <div className="contact-legend">
          <span data-edit="copy:homeSelection">{text('homeSelection')}</span>
          <span className="contact-position" aria-hidden="true">
            <b>{String(index + 1).padStart(2, '0')}</b> / {String(total).padStart(2, '0')}
          </span>
        </div>
        <div className="contact-rail" ref={strip} onKeyDown={event => moveSelection(event, index, total, select)}>
          {frames.map((frame, i) => (
            <button key={frame.id} type="button" className="contact-frame"
              aria-controls="featured-print" aria-pressed={i === index} aria-label={text('homePick', {title:frame.title})}
              title={frame.title} tabIndex={i === index ? 0 : -1} onClick={() => select(i)}>
              <span className="contact-window"><img src={frame.thumb} alt="" loading="lazy" decoding="async"
                style={{objectPosition: frame.focus_x + '% ' + frame.focus_y + '%'}}/></span>
              <span className="contact-number" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
            </button>
          ))}
        </div>
        {total > 1 && <div className="contact-arrows">
          <button type="button" aria-label={text('homePrev')} onClick={() => select((index - 1 + total) % total)}><ArrowLeft size={16}/></button>
          <button type="button" aria-label={text('homeNext')} onClick={() => select((index + 1) % total)}><ArrowRight size={16}/></button>
          <span className="contact-kbd-hint" aria-hidden="true">← →</span>
        </div>}
      </div>
    </div>
  );
}

type DirectoryProps = { albums: Album[]; navigate: (path: string) => void };

export function AlbumDirectory({ albums, navigate }: DirectoryProps) {
  const text = useSiteText();
  const entries = albums.slice(0, 4);
  const [selectedId, setSelectedId] = useState<string>();
  const active = entries.find(album => album.id === selectedId) ?? entries[0];
  const directory = useSelectionRail(active?.id, entries.length);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  function cancelHover() {
    if (hoverTimer.current !== null) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  }
  useEffect(() => cancelHover, []);

  function previewOnHover(event: PointerEvent<HTMLButtonElement>, id: string) {
    cancelHover();
    if (event.pointerType === 'mouse' && id !== active.id) {
      hoverTimer.current = setTimeout(() => setSelectedId(id), 160);
    }
  }

  function tiltPrint(event: PointerEvent<HTMLSpanElement>) {
    if (event.pointerType !== 'mouse') return;
    const paper = event.currentTarget;
    const bounds = paper.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    paper.style.setProperty('--turn-x', (-y * 5).toFixed(2) + 'deg');
    paper.style.setProperty('--turn-y', (x * 6).toFixed(2) + 'deg');
    paper.style.setProperty('--shadow-x', (-x * 12).toFixed(1) + 'px');
  }
  function levelPrint(event: PointerEvent<HTMLSpanElement>) {
    const paper = event.currentTarget;
    paper.style.removeProperty('--turn-x');
    paper.style.removeProperty('--turn-y');
    paper.style.removeProperty('--shadow-x');
  }
  function finishSwipe(event: PointerEvent<HTMLAnchorElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || entries.length < 2) return;
    const distance = event.clientX - start.x;
    if (Math.abs(distance) < 42 || Math.abs(distance) < 1.4 * Math.abs(event.clientY - start.y)) return;
    swiped.current = true;
    const next = (entries.indexOf(active) + (distance < 0 ? 1 : -1) + entries.length) % entries.length;
    setSelectedId(entries[next].id);
  }

  return (
    <section className="shelf-section" aria-labelledby="albums-heading">
      <div className="shelf-heading">
        <div><span data-edit="copy:albumsEnglish" className="section-script" lang="en">{text('albumsEnglish')}</span><h2 data-edit="copy:albumsTitle" id="albums-heading">{text('albumsTitle')}</h2></div>
        <button className="text-link" data-edit="copy:albumsAll" onClick={() => navigate('/albums')}>{text('albumsAll')} <ArrowUpRight size={16}/></button>
      </div>
      {active ? <div className="album-directory">
        <div className="directory-list" ref={directory} role="group" aria-label={text('albumPicker')}
          onKeyDown={event => {
            cancelHover();
            moveSelection(event, entries.indexOf(active), entries.length, i => setSelectedId(entries[i].id), true);
          }}>
          {entries.map(album => (
            <button key={album.id} type="button" className="directory-entry"
              aria-pressed={album.id === active.id} tabIndex={album.id === active.id ? 0 : -1} aria-controls="album-preview"
              onPointerEnter={event => previewOnHover(event, album.id)} onPointerLeave={cancelHover}
              onFocus={() => setSelectedId(album.id)} onClick={() => setSelectedId(album.id)}>
              <span className="directory-titles">
                <span className="directory-name" data-edit={recordTextRef('albums',album.id,'title')}>{album.title}</span>
                {album.subtitle && <span className="directory-subtitle" data-edit={recordTextRef('albums',album.id,'subtitle')}>{album.subtitle}</span>}
              </span>
              <span className="directory-count">{album.count ?? 0} <span data-edit="copy:homeCountUnit">{text('homeCountUnit')}</span></span>
            </button>
          ))}
        </div>
        <a className="folio-link" id="album-preview" onPointerEnter={cancelHover} href={'/albums/' + active.id} aria-label={text('albumOpen', {title:active.title})}
          onPointerDown={event => {
            swiped.current = false;
            touchStart.current = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : null;
          }}
          onPointerUp={finishSwipe} onPointerCancel={() => { touchStart.current = null; }}
          onClick={event => {
            if (swiped.current && event.detail !== 0) { event.preventDefault(); swiped.current = false; return; }
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigate('/albums/' + active.id);
          }}>
          <span className="folio-stage" onPointerMove={tiltPrint} onPointerLeave={levelPrint}>
            <span className="folio-print">
              {entries.map(album => (
                <span key={album.id} className="folio-image" data-visible={album.id === active.id}
                  aria-hidden={album.id !== active.id}>
                  {album.cover
                    ? <img src={album.cover.image} alt={album.cover.alt || album.title}
                        loading="lazy" decoding="async" draggable={false}
                        style={{objectPosition: album.cover.focus_x + '% ' + album.cover.focus_y + '%'}}/>
                    : <span data-edit="copy:albumsNoCover" className="folio-empty">{text('albumsNoCover')}</span>}
                </span>
              ))}
            </span>
          </span>
          <span className="folio-caption">
            <span className="folio-note-wrap">
              {(active.category || active.year) && (
                <span className="folio-meta-row">
                  {active.category && <span data-edit={recordTextRef('albums',active.id,'category')}>{active.category}</span>}
                  {active.category && active.year && <span aria-hidden="true">·</span>}
                  {active.year && <span data-edit={recordTextRef('albums',active.id,'year')}>{active.year}</span>}
                </span>
              )}
              <span className="folio-note" data-edit={recordTextRef('albums',active.id,'description')}>{active.description}</span>
            </span>
            <span data-edit="copy:albumsEnter" className="folio-open">{text('albumsEnter')} <ArrowUpRight size={16}/></span>
          </span>
        </a>
      </div> : <p data-edit="copy:homeEmptyAlbums" className="muted">{text('homeEmptyAlbums')}</p>}
    </section>
  );
}
