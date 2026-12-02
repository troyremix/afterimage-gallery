'use client';
import {useEffect,useRef,type ReactNode} from 'react';
import {useSiteText} from './copy-context';
import {SiteLamp} from './site-lighting';
import {X,Loader2} from 'lucide-react';
export function Modal({title,children,onClose,wide=false,dismissible=true}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean;dismissible?:boolean}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close();},[]);return <dialog ref={ref} className={`modal ${wide?'wide':''}`} onCancel={e=>{e.preventDefault();if(dismissible)onClose()}} onClick={e=>{if(dismissible&&e.target===ref.current)onClose();}}><div className="modal-inner"><div className="modal-head"><h2>{title}</h2><div className="dialog-actions"><SiteLamp/>{dismissible&&<button className="icon-btn" aria-label="关闭" onClick={onClose}><X size={20}/></button>}</div></div>{children}</div></dialog>}
export function Field({label,children,hint}:{label:string;children:ReactNode;hint?:string}){return <label className="field"><span>{label}</span>{children}{hint&&<small>{hint}</small>}</label>}
export function Empty({title,description,children}:{title:string;description:string;children?:ReactNode}){return <div className="empty"><span className="empty-mark">＋</span><h3>{title}</h3><p>{description}</p>{children}</div>}
export function Loading(){const text=useSiteText();return <div className="loading"><Loader2 className="spin" size={22}/><span>{text('genericLoading')}</span></div>}
export async function api(path:string,options:RequestInit={}){const res=await fetch('/api/'+path,{...options,headers:{...(options.body&&typeof options.body==='string'?{'Content-Type':'application/json'}:{}),...options.headers},credentials:'same-origin'});const data:any=await res.json();if(!res.ok){const e=new Error(data.error||'暂时无法完成操作') as Error&{data:any;status:number};e.data=data;e.status=res.status;throw e;}return data;}
export const send=(path:string,method:string,data:any)=>api(path,{method,body:JSON.stringify(data)});
export const formatBytes=(n:number)=>n>1024*1024*1024?(n/1024/1024/1024).toFixed(2)+' GB':n>1024*1024?(n/1024/1024).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
