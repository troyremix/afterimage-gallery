'use client';
import sections from '@/lib/guide-content.json';
import { GalleryLink, type Navigate } from './ui';

export function PdfGuide({ navigate }: { navigate: Navigate }) {
  return <main className="page-content usage-guide" style={{maxWidth:900,marginInline:'auto'}}>
    <div className="page-heading">
      <span className="section-script" lang="en">Page by page</span>
      <h1>使用导览 PDF</h1>
      <p>六页导览，按页预览。需要放大文字或使用朗读时，可切换文字版。</p>
      <div style={{display:'flex',flexWrap:'wrap',gap:12}}>
        <a className="btn" href="/guide.pdf" download="afterimage-guide.pdf">下载原 PDF ↓</a>
        <GalleryLink className="btn" href="/guide" navigate={navigate}>打开文字版导览 ↗</GalleryLink>
      </div>
    </div>
    <nav aria-label="PDF 页目录" style={{display:'flex',flexWrap:'wrap',gap:'4px 22px',marginBottom:28}}>
      {sections.map((section,i)=><a key={section.title} href={'#pdf-page-'+(i+1)} style={{display:'inline-flex',alignItems:'center',minHeight:44,textDecoration:'underline'}}>{i+1}. {section.title}</a>)}
    </nav>
    {sections.map((section,i)=><section key={section.title} id={'pdf-page-'+(i+1)} aria-labelledby={'pdf-title-'+(i+1)} style={{scrollMarginTop:120,marginBottom:36}}>
      <h2 id={'pdf-title-'+(i+1)} style={{fontSize:16,fontWeight:400,lineHeight:1.6,marginBottom:12}}>第 {i+1} / {sections.length} 页 · {section.title}</h2>
      <figure style={{margin:0,maxWidth:800,marginInline:'auto',border:'1px solid var(--line)',background:'#f5eddf'}}>
        <img src={'/guide-pages/page-'+(i+1)+'.webp'} width={800} height={1424} alt={'使用导览第 '+(i+1)+' 页：'+section.title+'。完整文字可从本页顶部的文字版导览阅读。'} loading={i===0?'eager':'lazy'} decoding="async" style={{width:'100%',height:'auto',maxWidth:'100%',display:'block'}}/>
      </figure>
    </section>)}
    <p className="muted"><GalleryLink href="/guide" navigate={navigate} style={{textDecoration:'underline'}}>文字版导览</GalleryLink> · <GalleryLink href="/about" navigate={navigate} style={{textDecoration:'underline'}}>返回关于</GalleryLink></p>
  </main>;
}
