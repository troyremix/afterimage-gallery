'use client';

import { useState } from 'react';
import { Lock } from 'lucide-react';
import { AlbumContents } from './album-view';
import { Field } from './ui';
import { useSiteText } from './copy-context';
import { previewAlbum, previewGate, type AlbumDraft, type Visitor, type Perspective } from '@/lib/visitor-preview';
import type { Work } from '@/lib/model';

type Props={draft:AlbumDraft; chosen:Work[]; users:Visitor[]; hasShare:boolean; hasPassword:boolean;
  onOpen:(works:Work[],index:number,source?:HTMLElement,visitorPreview?:boolean)=>void};
export function VisitorPreview({draft,chosen,users,hasShare,hasPassword,onOpen}:Props) {
  const text=useSiteText();
  const [viewer,setViewer]=useState<Perspective>('anonymous');
  const [afterPublish,setAfterPublish]=useState(!draft.published);
  const gate=previewGate(draft,viewer,users,afterPublish);
  const album=gate==='album'?previewAlbum(draft,chosen):null;
  return <section className="visitor-preview">
    <div className="visitor-controls">
      <Field label="模拟访客身份"><select value={viewer} onChange={e=>setViewer(e.target.value as Perspective)}>
        <option value="anonymous">普通访客 · 仅知道相册网址</option>
        {['link','password'].includes(draft.mode)&&<option value="linked">持有效分享链接的访客</option>}
        {draft.mode==='password'&&<option value="unlocked">持有效链接并已输入正确口令</option>}
        {draft.mode==='users'&&users.filter(u=>u.role==='visitor').map(u=><option key={u.id} value={'account:'+u.id}>{u.username}{!u.active?'（已停用）':''}</option>)}
      </select></Field>
      {!draft.published&&<label className="check-label"><input type="checkbox" checked={afterPublish} onChange={e=>setAfterPublish(e.target.checked)}/>模拟发布后</label>}
      <p className="muted">按当前编辑内容预览。{!draft.published&&afterPublish?'当前仍是草稿。':''}
        {['link','password'].includes(draft.mode)&&!hasShare?'实际分享还需生成有效链接。':''}
        {draft.mode==='password'&&!hasPassword?'保存时还需设置相册口令。':''}</p>
    </div>
    {album?<div className="visitor-surface">
      {album.cover&&<figure className="visitor-cover"><img src={album.cover.thumb} alt={album.cover.alt||album.cover.title}
        style={{objectPosition:album.cover.focus_x+'% '+album.cover.focus_y+'%'}}/><figcaption>相册封面 · {album.cover.title}</figcaption></figure>}
      <AlbumContents album={album} onOpen={(works,i,el)=>onOpen(works,i,el,true)}/>
    </div>:<div className="visitor-gate"><Lock size={26}/>
      <h3>{gate==='locked'?text('lockedTitle'):text('deniedTitle')}</h3>
      <p>{gate==='locked'?text('lockedBody'):text('deniedBody')}</p>
      <small>{gate==='draft'?'当前草稿仅管理员可见。':gate==='expired'?'此相册已到期。':gate==='locked'?'切换到已输入正确口令的身份，可查看解锁后的页面。':'这个身份没有访问权限。'}</small>
    </div>}
  </section>;
}

