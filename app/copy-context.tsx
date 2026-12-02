'use client';

import { createContext, useContext } from 'react';
import { defaults } from '@/lib/model';
import { makeCopyReader } from '@/lib/site-copy';

export const CopyContext = createContext(makeCopyReader({}, defaults));
export function useSiteText() {
  return useContext(CopyContext);
}
