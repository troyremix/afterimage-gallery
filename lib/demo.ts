import sources from '../public/demo/attribution.json';
import type { Work, Album, Exhibition } from './model';
import type { CopyKey, CopyReader } from './site-copy';

const workFields: Record<string, readonly [CopyKey, CopyKey, CopyKey]> = {
  'coastal-pier': ['demoCoastalPierTitle', 'demoCoastalPierAlt', 'demoCoastalPierTag'],
  'misty-trees': ['demoMistyTreesTitle', 'demoMistyTreesAlt', 'demoMistyTreesTag'],
  'misty-forest': ['demoMistyForestTitle', 'demoMistyForestAlt', 'demoMistyForestTag'],
  'coast': ['demoCoastTitle', 'demoCoastAlt', 'demoCoastTag'],
  'old-building': ['demoOldBuildingTitle', 'demoOldBuildingAlt', 'demoOldBuildingTag'],
  'night-window': ['demoNightWindowTitle', 'demoNightWindowAlt', 'demoNightWindowTag'],
  'window-light': ['demoWindowLightTitle', 'demoWindowLightAlt', 'demoWindowLightTag'],
  'summer-fan': ['demoSummerFanTitle', 'demoSummerFanAlt', 'demoSummerFanTag'],
};
const albumLayouts = [
  { fields: ['demoAlbum1Title', 'demoAlbum1Subtitle', 'demoAlbum1Body', 'demoAlbum1Category'], works: [0, 1, 2, 3] },
  { fields: ['demoAlbum2Title', 'demoAlbum2Subtitle', 'demoAlbum2Body', 'demoAlbum2Category'], works: [6, 7] },
  { fields: ['demoAlbum3Title', 'demoAlbum3Subtitle', 'demoAlbum3Body', 'demoAlbum3Category'], works: [4, 5] },
] as const;

export function demoCatalog(text: CopyReader) {
  const works: Work[] = sources.assets.map((asset, i) => {
    const [title, alt, tag] = workFields[asset.id];
    return {
      id: 'demo-' + asset.id, title: text(title), description: text('demoWorkBody'), alt: text(alt),
      tags: [text(tag)].filter(Boolean), date: '', location: '', medium: 'photography', privacy: 'inherit',
      width: asset.width, height: asset.height, bytes: asset.bytes, focus_x: 50, focus_y: 50,
      archived: 0, created_at: i, deleted_at: null, thumb: asset.publicPath, image: asset.publicPath,
      demo: true, credit: asset.credit, source: asset.sourceUrl,
    };
  });
  const albums: Album[] = albumLayouts.map((layout, i) => {
    const [title, subtitle, body, category] = layout.fields;
    const photos = layout.works.map(index => works[index]);
    return {
      id: 'demo-album-' + i, title: text(title), subtitle: text(subtitle), description: text(body),
      category: text(category), year: text('demoAlbumYear'), mode: 'public', expires_at: null,
      download: 'none', published: 1, sort: i, count: photos.length, cover_id: photos[0].id,
      cover: photos[0], works: photos,
    };
  });
  const afternoon = [works[6], works[7], works[4]];
  const exhibitions: Exhibition[] = [{
    id: 'demo-exhibition', title: text('demoShowTitle'), subtitle: text('demoShowSubtitle'),
    description: text('demoShowBody'), theme: 'light', published: 1, featured: 1, sort: 0,
    cover: afternoon[0], works: afternoon, blocks: afternoon.map((work, i) => ({
      id: 'd' + (i + 1), layout: i === 0 ? 'full' : 'single', workIds: [work.id], text: '',
    })),
  }];
  return { works, albums, exhibitions };
}
