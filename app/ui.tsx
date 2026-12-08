'use client';
import {useEffect,useRef,type AnchorHTMLAttributes,type ReactNode} from 'react';
import Link from 'next/link';
import type { Work } from '@/lib/model';
import {useSiteText} from './copy-context';
import {SiteLamp} from './site-lighting';
import {X,Loader2} from 'lucide-react';
export function Modal({title,children,onClose,wide=false,dismissible=true}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean;dismissible?:boolean}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close();},[]);return <dialog ref={ref} className={`modal ${wide?'wide':''}`} onCancel={e=>{e.preventDefault();if(dismissible)onClose()}} onClick={e=>{if(dismissible&&e.target===ref.current)onClose();}}><div className="modal-inner"><div className="modal-head"><h2>{title}</h2><div className="dialog-actions"><SiteLamp/>{dismissible&&<button className="icon-btn" aria-label="关闭" onClick={onClose}><X size={20}/></button>}</div></div>{children}</div></dialog>}
export function Field({label,children,hint}:{label:string;children:ReactNode;hint?:string}){return <label className="field"><span>{label}</span>{children}{hint&&<small>{hint}</small>}</label>}
export function Empty({title,description,children}:{title:string;description:string;children?:ReactNode}){return <div className="empty"><span className="empty-mark">＋</span><h3>{title}</h3><p>{description}</p>{children}</div>}
export function Loading(){const text=useSiteText();return <div className="loading"><Loader2 className="spin" size={22}/><span>{text('genericLoading')}</span></div>}
export class ApiError extends Error {
  constructor(public status: number, public data: Record<string, unknown>) {
    super(typeof data.error === 'string' && data.error ? data.error : '暂时无法完成操作');
  }
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '暂时无法完成操作';
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch('/api/' + path, {
    ...options,
    headers: { ...(typeof options.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    credentials: 'same-origin',
  });
  const data: unknown = await res.json();
  if (!res.ok) {
    const details = data !== null && typeof data === 'object' ? data as Record<string, unknown> : {};
    throw new ApiError(res.status, details);
  }
  return data as T;
}

export const send = <T = unknown>(path: string, method: string, data: unknown) =>
  api<T>(path, { method, body: JSON.stringify(data) });

export type Navigate = (path: string) => void;
export type OpenWork = (works: Work[], index: number, source?: HTMLElement, visitorPreview?: boolean) => void;

export function GalleryLink({ href, navigate, ...props }: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> & {
  href: string; navigate: Navigate;
}) {
  return <Link {...props} href={href} prefetch={false} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (props.download || (props.target && props.target !== '_self')) return;
    event.preventDefault();
    navigate(href);
  }}/>;
}
export const formatBytes=(n:number)=>n>1024*1024*1024?(n/1024/1024/1024).toFixed(2)+' GB':n>1024*1024?(n/1024/1024).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
