'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { copyFields, copyGroups, type CopyKey } from '@/lib/site-copy';
import { catalogField } from '@/lib/editor-fields';
import { type SiteSettings } from '@/lib/model';
import { Field, GalleryLink, Modal, send, type Navigate } from './ui';

const identity = {
  name: {label:'中文站名',max:30,scope:'全站标识、个人介绍和页脚共用。'},
  englishName: {label:'英文站名',max:50,scope:'全站标识、页脚及引用站名的文字共用。'},
  tagline: {label:'首页短句',max:200,scope:'首页当前展览旁的简介。留空时使用展览介绍。'},
  bio: {label:'个人介绍正文',max:3000,scope:'个人介绍页的正文。'},
};
type Target = { label:string; value:string; scope:string; max:number; required:boolean; multiline:boolean;
  save: (next:string)=>Promise<unknown> };
function targetFor(node: HTMLElement, settings:SiteSettings): Target | undefined {
  const [type, key, id, field] = (node.dataset.edit || '').split(':');
  if (type === 'identity' && Object.hasOwn(identity,key)) {
    const name = key as keyof typeof identity;
    return { ...identity[name], value:settings[name], multiline:name==='bio', required:name==='name'||name==='englishName',
      save: value => send('admin/settings','PATCH',{[name]:value}) };
  }
  if (type === 'copy' && Object.hasOwn(copyFields,key)) {
    const name = key as CopyKey;
    const spec = copyFields[name];
    const group = copyGroups[spec.group as keyof typeof copyGroups];
    let scope = '用于「'+group+'」中引用此文字的位置。';
    if (name === 'demoShowTitle') scope = '首页当期展览和演示展览详情共用。';
    if (name === 'navAbout') scope = '全站顶部导航与手机菜单中的个人介绍入口。';
    if (/^demoAlbum\dTitle$/.test(name)) scope = '这个演示相册在首页、相册目录与详情页共用。';
    return {label:spec.label, max:spec.max, scope, value:settings.copy?.[name] ?? spec.value,
      required:!spec.optional, multiline:spec.multiline, save:value=>send('admin/settings','PATCH',{copy:{[name]:value===spec.value?null:value}})};
  }
  if (type === 'record' && id && field) {
    const spec = catalogField(key,field);
    if (!spec) return;
    const value = node.dataset.editValue ?? node.textContent ?? '';
    const scope = key==='exhibitions'?'这场展览的资料，首页选映与展览详情会同步更新。':
      key==='albums'?'此相册在首页、相册目录与详情中的同一项资料会同步更新。':'这张作品在相册、展览和看图页的同一项资料会同步更新。';
    return {...spec,scope,value,required:field==='title',multiline:field==='description',
      save:next=>send('admin/inline-text/'+key+'/'+encodeURIComponent(id),'PATCH',{field,value:next,previous:value})};
  }
}

export function PageTextTools({ settings, navigate, reload, notify }: {
  settings: SiteSettings; navigate: Navigate; reload:()=>Promise<void>; notify:(message:string)=>void;
}) {
  const [editing,setEditing]=useState(false);
  const [target,setTarget]=useState<Target>();
  const [draft,setDraft]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    if (!editing) return;
    const shell = document.querySelector<HTMLElement>('.site-shell');
    if (!shell) return;
    shell.dataset.pageEditing = 'true';
    function select(element:EventTarget|null) {
      if (!(element instanceof Element)) return;
      const node = element.closest<HTMLElement>('[data-edit]');
      if (!node || !shell?.contains(node)) return;
      return targetFor(node,settings);
    }
    function edit(event:Event) {
      if (event instanceof KeyboardEvent && !['Enter',' '].includes(event.key)) return;
      const chosen=select(event.target);
      if (!chosen) return;
      event.preventDefault(); event.stopPropagation();
      setDraft(chosen.value); setTarget(chosen); setError('');
    }
    // Static text also needs a keyboard entry point. Restore only values owned here.
    const madeFocusable = new Set<HTMLElement>();
    function mark() {
      shell?.querySelectorAll<HTMLElement>('[data-edit]').forEach(el=>{
        if (el.closest('dialog')) return;
        if (!el.hasAttribute('tabindex') && !el.matches('a,button,input,select,textarea')) {
          el.tabIndex=0; madeFocusable.add(el);
        }
      });
    }
    mark();
    const observer = new MutationObserver(mark);
    observer.observe(shell,{ childList:true, subtree:true });
    shell.addEventListener('click',edit,true); shell.addEventListener('keydown',edit,true);
    return ()=>{ delete shell.dataset.pageEditing; observer.disconnect(); for(const el of madeFocusable) el.removeAttribute('tabindex');
      shell.removeEventListener('click',edit,true);shell.removeEventListener('keydown',edit,true); };
  },[editing,settings]);
  function close() {
    if (!busy && (!target || draft===target.value || window.confirm('放弃这次文字修改？'))) setTarget(undefined);
  }
  async function save(event:FormEvent) {
    event.preventDefault();
    if (!target || busy || (target.required && !draft.trim())) return;
    setBusy(true); setError('');
    try { await target.save(draft); await reload(); setTarget(undefined); notify('文字已保存'); }
    catch (e) {setError((e as Error).message)}
    finally {setBusy(false)}
  }
  const control={value:draft, maxLength:target?.max, required:target?.required, disabled:busy,
    onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>setDraft(e.target.value)};
  return <>
    <button type="button" className="page-edit-toggle" aria-label={editing?'退出编辑':'编辑此页'} title={editing?'退出编辑':'编辑此页'} aria-pressed={editing} onClick={()=>setEditing(!editing)}>
      {editing?<X size={15}/>:<Pencil size={15}/>}<span>{editing?'退出编辑':'编辑此页'}</span>
    </button>
    {editing && !target && <div className="page-edit-hint" role="status">点选虚线文字即可编辑。 <GalleryLink href="/admin/copy" navigate={navigate}>全部文案 ↗</GalleryLink></div>}
    {target && <Modal title={target.label} onClose={close} dismissible={!busy}><form onSubmit={save}>
      <p className="inline-scope">{target.scope}</p>
      <Field label={target.label}>{target.multiline?<textarea autoFocus rows={4} {...control}/>:<input autoFocus {...control}/>}</Field>
      {target.value.match(/\{(?:name|englishName|year|title)\}/) && <small>花括号内的变量会自动替换成站名、年份或标题。</small>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button className="btn" type="button" onClick={close} disabled={busy}>取消</button>
        <button className="btn primary" disabled={busy || draft===target.value || (target.required&&!draft.trim())}><Check size={15}/>{busy?'保存中…':'保存修改'}</button></div>
    </form></Modal>}
  </>;
}

