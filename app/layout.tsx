import type { Metadata } from 'next';
import { env } from 'cloudflare:workers';
import { siteSettings } from '@/lib/api';
import { defaults } from '@/lib/model';
import { makeCopyReader } from '@/lib/site-copy';
import { restoreLighting } from '@/lib/lighting';
import './globals.css';
import './velvet.css';
import './photobook.css';
import './gallery-type.css';
import './gallery-light.css';
import './print-motion.css';
import './gallery-polish.css';
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const db = (env as {DB?: D1Database}).DB;
  const settings = db ? await siteSettings(db).catch(() => defaults) : defaults;
  const text = makeCopyReader(settings.copy, settings);
  return {
    title: text('browserTitle'), description: text('browserDescription'),
    icons: {icon:'/favicon.svg'}, robots: {index:false, follow:false},
  };
}
export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="zh-CN" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: restoreLighting }}/></head>
    <body>{children}</body>
  </html>;
}
