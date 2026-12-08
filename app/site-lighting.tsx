'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { lightStoragePrefix, type LightingArea } from '@/lib/lighting';
import { useSiteText } from './copy-context';

const LightContext = createContext<{ on: boolean; toggle: () => void } | null>(null);
const lightsChanged = 'afterimage:lightschange';

function subscribeToLights(onChange: () => void) {
  window.addEventListener(lightsChanged, onChange);
  return () => window.removeEventListener(lightsChanged, onChange);
}

const serverLights = () => true;

export function SiteLighting({ area, page, ready, children }: {
  area: LightingArea; page: string; ready: boolean; children: ReactNode;
}) {
  const timer = useRef<number | undefined>(undefined);
  const areaKey = area === 'studio' ? 'studioLights' : 'galleryLights';
  const on = useSyncExternalStore(subscribeToLights, () => document.documentElement.dataset[areaKey] !== 'off', serverLights);

  useLayoutEffect(() => {
    const data = document.documentElement.dataset;
    if (ready) data.lights = data[areaKey] ?? 'on';
    return () => {
      window.clearTimeout(timer.current);
      delete data.lampFading;
    };
  }, [page, ready, areaKey]);

  const toggle = useCallback(() => {
    const data = document.documentElement.dataset;
    const next = data.lights === 'off' ? 'on' : 'off';
    data.lampFading = 'true';
    data.lights = data[areaKey] = next;
    window.dispatchEvent(new Event(lightsChanged));
    try { window.sessionStorage.setItem(lightStoragePrefix + area, next); }
    catch { /* The in-page choice survives navigation when storage is unavailable. */ }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { delete data.lampFading; }, 460);
  }, [area, areaKey]);

  useEffect(() => {
    if (!ready) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'l' && event.key !== 'L') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.matches('input,textarea,select') || target.isContentEditable)) return;
      if (document.querySelector('.site-shell[data-page-editing="true"]')) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ready, toggle]);

  return <LightContext.Provider value={{ on, toggle }}>{children}</LightContext.Provider>;
}

export function SiteLamp() {
  const light = useContext(LightContext);
  const text = useSiteText();
  if (!light) return null;
  const action = light.on ? 'showLampOff' : 'showLampOn';
  return <button type="button" className="site-lamp" role="switch" aria-checked={light.on}
    aria-label={text('showLamp')} title={text('showLamp') + ' · ' + text(action) + ' (L)'} onClick={light.toggle}>
    <span className="lamp-caption">
      <span data-edit="copy:showLamp">{text('showLamp')}</span>
      <small data-edit={'copy:' + action}>{text(action)}</small>
    </span>
    <span className="lamp-plate" aria-hidden="true"><span className="lamp-slot"><span className="lamp-lever"/></span></span>
  </button>;
}
