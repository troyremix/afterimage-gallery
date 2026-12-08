'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Images, Loader2, RotateCcw, Upload, X } from 'lucide-react';
import type { Album, DuplicateCheck } from '@/lib/model';
import { api, Field, formatBytes, Modal } from './ui';
import { derivatives } from './upload-images';
import { uploadWork } from './upload-request';

type UploadItem = { id: string; file: File; status: string; progress: number; error?: string };
type Props = { albums: Album[]; onClose: () => void; onDone: () => Promise<void>; notify: (message: string) => void };

export function UploadModal({ albums, onClose, onDone, notify }: Props) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [albumId, setAlbumId] = useState('');
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef(false);
  const active = useRef(false);
  const request = useRef<AbortController | null>(null);
  const update = (id: string, values: Partial<UploadItem>) => setItems(old => old.map(item => item.id === id ? { ...item, ...values } : item));
  const add = (files: FileList | null) => {
    if (files) setItems(old => [...old, ...Array.from(files).map(file => ({ id: crypto.randomUUID(), file, status: 'waiting', progress: 0 }))]);
  };
  const stop = () => { cancel.current = true; request.current?.abort(); };
  useEffect(() => () => { cancel.current = true; request.current?.abort(); }, []);

  async function start(onlyId?: string) {
    if (active.current) return;
    active.current = true;
    setRunning(true);
    cancel.current = false;
    const queue = items.filter(item => ['waiting', 'failed', 'cancelled'].includes(item.status) && (!onlyId || item.id === onlyId));
    try {
      for (const item of queue) {
        if (cancel.current) break;
        try {
          update(item.id, { status: 'processing', progress: 0, error: '' });
          if (item.file.size > 30 * 1024 * 1024) throw new Error('单张图片不能超过 30 MB');
          const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await item.file.arrayBuffer()))).map(byte => byte.toString(16).padStart(2, '0')).join('');
          if (cancel.current) { update(item.id, { status: 'cancelled' }); break; }
          const duplicateRequest = new AbortController();
          request.current = duplicateRequest;
          const timer = setTimeout(() => duplicateRequest.abort(), 20_000);
          let duplicate: DuplicateCheck;
          try { duplicate = await api<DuplicateCheck>('admin/check-duplicate?checksum=' + hash, { signal: duplicateRequest.signal }); }
          catch (error) {
            if (duplicateRequest.signal.aborted && !cancel.current) throw new Error('检查重复文件超时，可以单独重试');
            throw error;
          } finally { clearTimeout(timer); request.current = null; }
          if (cancel.current) { update(item.id, { status: 'cancelled' }); break; }
          if (duplicate.duplicate) throw new Error('已存在：' + duplicate.work.title + (duplicate.work.deleted_at ? '（回收站）' : ''));
          const derived = await derivatives(item.file);
          if (cancel.current) { update(item.id, { status: 'cancelled' }); break; }
          const form = new FormData();
          form.append('original', item.file);
          form.append('display', derived.display, derived.display.type === 'image/jpeg' ? 'display.jpg' : 'display.webp');
          form.append('thumb', derived.thumb, derived.thumb.type === 'image/jpeg' ? 'thumb.jpg' : 'thumb.webp');
          form.append('width', String(derived.width));
          form.append('height', String(derived.height));
          form.append('albumId', albumId);
          update(item.id, { status: 'uploading' });
          const uploadRequest = new AbortController();
          request.current = uploadRequest;
          await uploadWork(form, progress => update(item.id, { progress }), uploadRequest.signal);
          request.current = null;
          update(item.id, { status: 'done', progress: 100 });
        } catch (error) {
          request.current = null;
          update(item.id, { status: cancel.current ? 'cancelled' : 'failed', error: cancel.current ? '已取消' : (error as Error).message });
        }
      }
      if (cancel.current) {
        const queuedIds = new Set(queue.map(item => item.id));
        setItems(old => old.map(item => queuedIds.has(item.id) && item.status === 'waiting' ? { ...item, status: 'cancelled' } : item));
      }
    } finally {
      active.current = false;
      setRunning(false);
      request.current = null;
      await onDone();
    }
  }

  function close() {
    if (active.current) { stop(); notify('上传已停止，已完成的作品已保存'); }
    onClose();
  }

  return <Modal title="上传影像" onClose={close} wide>
    <p className="muted">可直接选择 iPhone 的 HEIC 照片，展示时取静态画面。原图私密保存，每张最多 30 MB。 <a className="text-link" href="/licenses/heic-to.txt" target="_blank" rel="noreferrer">解码器许可</a></p>
    <div className={'dropzone ' + (dragging ? 'dragging' : '')} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (!running) add(event.dataTransfer.files); }}>
      <Upload size={30}/><h3>把影像放在这里</h3><p>HEIC / HEIF · JPEG · PNG · WebP · 可多选</p>
      <button className="btn" disabled={running} onClick={() => input.current?.click()}>选择文件</button>
      <input ref={input} type="file" multiple accept=".heic,.heif,.hif,image/heic,image/heif,image/heic-sequence,image/heif-sequence,image/jpeg,image/png,image/webp" hidden onChange={event => { add(event.target.files); event.target.value = ''; }}/>
    </div>
    <Field label="同时加入相册（可选）"><select value={albumId} onChange={event => setAlbumId(event.target.value)} disabled={running}><option value="">仅上传到作品库</option>{albums.map(album => <option key={album.id} value={album.id}>{album.title}</option>)}</select></Field>
    {items.length > 0 && <div className="upload-list">{items.map(item => <div className="upload-item" key={item.id}>
      {item.status === 'done' ? <CheckCircle2 size={18}/> : item.status === 'failed' ? <AlertCircle size={18}/> : ['processing', 'uploading'].includes(item.status) ? <Loader2 className="spin" size={18}/> : <Images size={18}/>}
      <div><strong>{item.file.name}</strong><small>{item.error || ({ waiting: '等待上传', processing: '生成展示副本…', uploading: `上传中 ${item.progress}%`, done: '已保存 · 仅自己可见', cancelled: '已取消' } as Record<string, string>)[item.status]}</small>{item.status === 'uploading' && <progress value={item.progress} max={100}/>}</div>
      <span>{formatBytes(item.file.size)}</span>
      {!running && ['failed', 'cancelled'].includes(item.status) && <button className="btn small" onClick={() => start(item.id)} aria-label={'重试 ' + item.file.name}><RotateCcw size={14}/>重试</button>}
      {!running && item.status !== 'done' && <button className="icon-btn" onClick={() => setItems(old => old.filter(other => other.id !== item.id))} aria-label={'移除 ' + item.file.name}><X size={15}/></button>}
    </div>)}</div>}
    <div className="modal-actions"><span className="muted">{items.filter(item => item.status === 'done').length} / {items.length} 已完成</span>{running ? <button className="btn" onClick={stop}>停止上传</button> : <><button className="btn" onClick={close}>完成</button><button className="btn primary" disabled={!items.some(item => item.status !== 'done')} onClick={() => start()}><Upload size={16}/>开始上传 / 重试</button></>}</div>
  </Modal>;
}
