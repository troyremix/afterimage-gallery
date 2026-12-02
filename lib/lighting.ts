export type LightingArea = 'gallery' | 'studio';
export const lightStoragePrefix = 'afterimage:lights:';
export const albumReturnPath = /^\/albums\/[a-zA-Z0-9_-]+(?:\?[^#]*)?(?:#.*)?$/;
const studioPath = /^\/(?:admin(?:\/|$)|setup\/?$|login\/?$)/;

export function lightingArea(path: string, albumReturn: unknown): LightingArea {
  const albumLogin = path === '/login' && typeof albumReturn === 'string' && albumReturnPath.test(albumReturn);
  return studioPath.test(path) && !albumLogin ? 'studio' : 'gallery';
}

// Restore the wall before the first paint, including on direct links and full reloads.
// Only constant application keys and route patterns are embedded in this script.
export const restoreLighting = `(() => {
  const data = document.documentElement.dataset;
  let gallery = 'on', studio = 'on';
  try {
    const store = window.sessionStorage;
    const saved = store.getItem('${lightStoragePrefix}gallery');
    const legacyOff = saved === null && Object.keys(store).some(key =>
      key.startsWith('afterimage:exhibition:lights:') && store.getItem(key) === 'off');
    if (saved === 'off' || legacyOff) gallery = 'off';
    if (store.getItem('${lightStoragePrefix}studio') === 'off') studio = 'off';
    if (legacyOff) store.setItem('${lightStoragePrefix}gallery', 'off');
  } catch {}
  data.galleryLights = gallery;
  data.studioLights = studio;
  const path = location.pathname;
  const album = history.state?.afterimageAlbum;
  const albumLogin = path === '/login' && typeof album === 'string' && ${albumReturnPath}.test(album);
  data.lights = ${studioPath}.test(path) && !albumLogin ? studio : gallery;
})();`;
