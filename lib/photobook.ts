export type PrintDimensions = { width: number; height: number };
export type PhotobookEntry<T> = { work: T; index: number };
export type PhotobookSpread<T> = {
  layout: 'opening' | 'wide' | 'inset' | 'portrait' | 'pair';
  alignment: 'left' | 'right';
  pause: boolean;
  entries: PhotobookEntry<T>[];
};

function isPortrait(work: PrintDimensions) {
  return Number.isFinite(work.width) && Number.isFinite(work.height)
    && work.width > 0 && work.height > 0 && work.width / work.height < .94;
}

/** Compose adjacent pages without changing the owner's saved sequence. */
export function composePhotobook<T extends PrintDimensions>(works: readonly T[]): PhotobookSpread<T>[] {
  const spreads: PhotobookSpread<T>[] = [];
  for (let index = 0; index < works.length;) {
    const work = works[index];
    const portrait = isPortrait(work);
    const pair = portrait && index + 1 < works.length && isPortrait(works[index + 1]);
    const entries = [{ work, index }];
    if (pair) entries.push({ work: works[index + 1], index: index + 1 });
    const position = spreads.length;
    spreads.push({
      layout: pair ? 'pair' : portrait ? 'portrait' : index === 0 ? 'opening' : position % 3 === 1 ? 'inset' : 'wide',
      alignment: position % 2 === 0 ? 'left' : 'right',
      pause: position > 0 && position % 4 === 0,
      entries,
    });
    index += entries.length;
  }
  return spreads;
}
