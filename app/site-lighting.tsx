'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { lightStoragePrefix, type LightingArea } from '@/lib/lighting';
import { useSiteText } from './copy-context';

const LightContext = createContext<{ on: boolean; toggle: () => void } | null>(null);

export function SiteLighting({ area, page, ready, children }: {
  area: LightingArea; page: string; ready: boolean; children: ReactNode;
}) {
  const [on, setOn] = useState(true);
  const timer = useRef<number | undefined>(undefined);
  const areaKey = area === 'studio' ? 'studioLights' : 'galleryLights';

  useLayoutEffect(() => {
    const data = document.documentElement.dataset;
    if (ready) data.lights = data[areaKey] ?? 'on';
    setOn(data.lights !== 'off');
    return () => {
      window.clearTimeout(timer.current);
      delete data.lampFading;
    };
  }, [page, ready, areaKey]);

  function toggle() {
    const data = document.documentElement.dataset;
    const next = data.lights === 'off' ? 'on' : 'off';
    data.lampFading = 'true';
    data.lights = data[areaKey] = next;
    setOn(next === 'on');
    try { window.sessionStorage.setItem(lightStoragePrefix + area, next); }
    catch { /* The in-page choice survives navigation when storage is unavailable. */ }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { delete data.lampFading; }, 460);
  }

  return <LightContext.Provider value={{ on, toggle }}>{children}</LightContext.Provider>;
}

export function SiteLamp() {
  const light = useContext(LightContext);
  const text = useSiteText();
  if (!light) return null;
  const action = light.on ? 'showLampOff' : 'showLampOn';
  return <button type="button" className="site-lamp" role="switch" aria-checked={light.on}
    aria-label={text('showLamp')} title={text('showLamp') + ' · ' + text(action)} onClick={light.toggle}>
    <span className="lamp-caption">
      <span data-edit="copy:showLamp">{text('showLamp')}</span>
      <small data-edit={'copy:' + action}>{text(action)}</small>
    </span>
    <span className="lamp-plate" aria-hidden="true"><span className="lamp-slot"><span className="lamp-lever"/></span></span>
  </button>;
}
