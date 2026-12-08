'use client';
import sections from '@/lib/guide-content.json';
import { GalleryLink, type Navigate } from './ui';

export function Guide({ navigate }: { navigate: Navigate }) {
  return <main className="page-content usage-guide" style={{maxWidth:860, marginInline:'auto'}}>
    <div className="page-heading"><span className="section-script" lang="en">A small companion</span><h1>余像使用导览</h1><p>看展、整理作品与维护内容。手机可在此直接阅读，也可以保存 PDF。</p><a className="btn" href="/guide/pdf" target="_blank" rel="noopener">打开使用导览 PDF ↗</a></div>
    <nav aria-label="导览目录" style={{display:'flex',gap:'12px 22px',flexWrap:'wrap',marginBottom:36}}>{sections.map((section,i)=><a key={section.title} href={'#guide-'+i} style={{textDecoration:'underline',paddingBlock:10}}>{section.title}</a>)}</nav>
    {sections.map((section,i)=><section id={'guide-'+i} key={section.title} style={{scrollMarginTop:24,borderTop:'1px solid var(--line)',paddingBlock:28}}><h2 style={{fontSize:24,fontWeight:400}}>{String(i+1).padStart(2,'0')} / {section.title}</h2><p>{section.intro}</p><ol style={{paddingLeft:24,lineHeight:1.95,fontSize:16}}>{section.steps.map(step=><li key={step} style={{paddingLeft:6,marginBottom:16}}>{step}</li>)}</ol></section>)}
    <p className="muted">更新于 2026 年 11 月 15 日 · <GalleryLink href="/about" navigate={navigate} style={{textDecoration:'underline'}}>返回关于</GalleryLink></p>
  </main>;
}
