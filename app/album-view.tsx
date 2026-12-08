'use client';

import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowUp, Maximize2 } from 'lucide-react';
import { mediumLabel } from '@/lib/site-copy';
import { recordTextRef } from '@/lib/demo';
import { composePhotobook } from '@/lib/photobook';
import type { Work, Album } from '@/lib/model';
import { useSiteText } from './copy-context';
import { usePlateReveal, useScrollProgress } from './use-reveal';
import { Empty } from './ui';

const mobileQuery = '(max-width: 760px)';
function subscribeColumnCount(onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia(mobileQuery);
  mq.addEventListener('change', onStoreChange);
  return () => mq.removeEventListener('change', onStoreChange);
}
function getColumnSnapshot() {
  return typeof window !== 'undefined' && window.matchMedia(mobileQuery).matches ? 2 : 3;
}
function useColumnCount() {
  return useSyncExternalStore(subscribeColumnCount, getColumnSnapshot, () => 3);
}

function WorkCard({ work: w, index, works, onOpen }: {
  work: Work; index: number; works: Work[];
  onOpen: (works: Work[], index: number, source: HTMLElement) => void;
}) {
  const text = useSiteText();
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    if (img.complete && img.naturalWidth > 0) img.dataset.loaded = 'true';
    else img.dataset.loaded = 'false';
  }, [w.thumb]);

  return (
    <button type="button" className="work-card" onClick={e => onOpen(works, index, e.currentTarget)}>
      <div className="work-image">
        <img ref={imgRef} src={w.thumb} alt={w.alt || w.title} loading="lazy" decoding="async"
          onLoad={e => { e.currentTarget.dataset.loaded = 'true'; }}
          style={{ aspectRatio: w.width + '/' + w.height, objectPosition: w.focus_x + '% ' + w.focus_y + '%' }} />
        <span className="work-hover" aria-hidden="true">
          <span className="work-hover-pill"><Maximize2 size={14} /></span>
        </span>
      </div>
      <div className="work-caption">
        <div>
          <h3 data-edit={recordTextRef('works', w.id, 'title')}>{w.title}</h3>
          <span>{mediumLabel(text, w.medium)}{w.date ? ' / ' + w.date : ''}</span>
        </div>
        <span className="work-number">{String(index + 1).padStart(2, '0')}</span>
      </div>
    </button>
  );
}

export function WorkGrid({ works, onOpen, compact = false }: {
  works: Work[]; onOpen: (works: Work[], index: number, source: HTMLElement) => void; compact?: boolean;
}) {
  const colCount = useColumnCount();

  const columns = useMemo(() => {
    if (compact) return [];
    const buckets: { work: Work; index: number }[][] = Array.from({ length: colCount }, () => []);
    const heights = new Array<number>(colCount).fill(0);
    works.forEach((work, index) => {
      let shortest = 0;
      for (let c = 1; c < colCount; c++) {
        if (heights[c] < heights[shortest]) shortest = c;
      }
      buckets[shortest].push({ work, index });
      const ratio = Number.isFinite(work.width) && Number.isFinite(work.height) && work.width > 0 && work.height > 0
        ? Math.min(2.2, Math.max(0.45, work.height / work.width))
        : 0.75;
      heights[shortest] += ratio + 0.24;
    });
    return buckets;
  }, [works, colCount, compact]);

  if (compact) {
    return (
      <div className="work-grid compact">
        {works.map((w, i) => <WorkCard key={w.id} work={w} index={i} works={works} onOpen={onOpen} />)}
      </div>
    );
  }

  return (
    <div className="work-masonry">
      {columns.map((col, colIndex) => (
        <div className="work-masonry-col" key={colIndex}>
          {col.map(({ work, index }) => <WorkCard key={work.id} work={work} index={index} works={works} onOpen={onOpen} />)}
        </div>
      ))}
    </div>
  );
}

export function AlbumContents({ album, onOpen, back }: {
  album: Album; onOpen: (works: Work[], i: number, el: HTMLElement) => void; back?: () => void;
}) {
  const text = useSiteText();
  const opening = useRef<HTMLDivElement>(null);
  const works = album.works || [];
  const spreads = composePhotobook(works);
  const fullPage = Boolean(back);
  const { progress } = useScrollProgress();
  const revealRef = usePlateReveal<HTMLDivElement>(fullPage ? `${album.id}:${works.length}` : '');

  const returnToStart = () => {
    opening.current?.focus({ preventScroll: true });
    opening.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  return (
    <div className="page-content album-contents photobook">
      {fullPage && works.length > 1 && (
        <div className="reading-progress" aria-hidden="true">
          <div className="reading-progress-fill" style={{ transform: `scaleX(${progress})` }} />
        </div>
      )}
      {back && <button className="text-link back" type="button" data-edit="copy:albumsAll" onClick={back}><ArrowLeft size={16} />{text('albumsAll')}</button>}
      <div className="page-heading book-title-page" ref={opening} tabIndex={-1}>
        <span className="eyebrow" data-edit={album.subtitle ? recordTextRef('albums', album.id, 'subtitle') : 'copy:albumKicker'}>{album.subtitle || text('albumKicker')}</span>
        <h1 data-edit={recordTextRef('albums', album.id, 'title')}>{album.title}</h1>
        {album.description && <p data-edit={recordTextRef('albums', album.id, 'description')}>{album.description}</p>}
        <div className="book-edition">
          <span>{String(works.length).padStart(2, '0')} <span data-edit="copy:frames">{text('frames')}</span></span>
          <span data-edit={album.year ? recordTextRef('albums', album.id, 'year') : 'copy:albumYear'}>{album.year || text('albumYear')}</span>
        </div>
      </div>
      {works.length > 0 ? <>
        <div className="book-sequence" ref={fullPage ? revealRef : undefined}>
          {spreads.map((spread, spreadIndex) => (
            <div className={'book-leaf' + (spread.pause ? ' book-leaf--pause' : '')}
              data-reveal={fullPage && spreadIndex > 0 ? 'pending' : undefined}
              key={spread.entries[0].work.id}>
              {spread.pause && <div className="book-pause" aria-hidden="true"><span /></div>}
              <section className={'book-spread book-spread--' + spread.layout + ' book-spread--' + spread.alignment}>
                {spread.entries.map(({ work: w, index }) => (
                  <figure className="book-plate" key={w.id}>
                    <button type="button" className="book-print" aria-label={text('homeZoom', { title: w.title })} onClick={event => onOpen(works, index, event.currentTarget)}>
                      <img src={w.image || w.thumb} alt={w.alt || w.title} loading={index === 0 ? 'eager' : 'lazy'} decoding="async"
                        width={Number.isFinite(w.width) && w.width > 0 ? w.width : undefined} height={Number.isFinite(w.height) && w.height > 0 ? w.height : undefined} />
                    </button>
                    <figcaption className="book-plate-label">
                      <span className="book-plate-number">{String(index + 1).padStart(2, '0')}</span>
                      <div>
                        <h2 data-edit={recordTextRef('works', w.id, 'title')}>{w.title}</h2>
                        <span>{mediumLabel(text, w.medium)}{w.date ? ' / ' + w.date : ''}</span>
                      </div>
                    </figcaption>
                  </figure>
                ))}
              </section>
            </div>
          ))}
        </div>
        <footer className="book-colophon">
          <span className="book-end-rule" aria-hidden="true" />
          <h2 data-edit={recordTextRef('albums', album.id, 'title')}>{album.title}</h2>
          <p>{album.year && <><span data-edit={recordTextRef('albums', album.id, 'year')}>{album.year}</span><span aria-hidden="true"> · </span></>}{String(works.length).padStart(2, '0')} <span data-edit="copy:frames">{text('frames')}</span></p>
          <div className="book-end-actions">
            <button type="button" className="text-link" data-edit="copy:bookBackToStart" onClick={returnToStart}><ArrowUp size={15} />{text('bookBackToStart')}</button>
            {back && <button type="button" className="text-link" data-edit="copy:albumsAll" onClick={back}>{text('albumsAll')}<ArrowLeft size={15} /></button>}
          </div>
        </footer>
        {fullPage && (
          <button type="button" className={`scroll-top-pill ${progress > 0.22 ? 'visible' : ''}`}
            aria-label={text('bookBackToStart')} title={text('bookBackToStart')} onClick={returnToStart}>
            <ArrowUp size={17} />
          </button>
        )}
      </> : <Empty title={text('albumEmptyTitle')} description={text('albumEmptyBody')} />}
    </div>
  );
}
