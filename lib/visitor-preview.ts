import type { Album, Work } from './model';

export type Visitor = { id:string; username:string; active:number|boolean; role:string };
export type AlbumDraft = Pick<Album,'title'|'subtitle'|'description'|'category'|'year'|'mode'|'download'|'published'|'cover_id'> & {
  expiry:string; userIds:string[];
};
export type Perspective = 'anonymous'|'linked'|'unlocked'|`account:${string}`;
export type PreviewGate = 'album'|'draft'|'expired'|'denied'|'locked';

export function previewGate(draft:AlbumDraft, viewer:Perspective, users:Visitor[], afterPublish:boolean, at=Date.now()):PreviewGate {
  if (!draft.published && !afterPublish) return 'draft';
  if (draft.expiry && new Date(draft.expiry).getTime() <= at) return 'expired';
  switch (draft.mode) {
    case 'public': return 'album';
    case 'link': return viewer==='linked'?'album':'denied';
    case 'password': return viewer==='unlocked'?'album':viewer==='linked'?'locked':'denied';
    case 'users': return users.some(u=>u.role==='visitor'&&u.active&&viewer==='account:'+u.id&&draft.userIds.includes(u.id))?'album':'denied';
    default: return 'denied';
  }
}

export function previewAlbum(draft:AlbumDraft, chosen:Work[]):Album {
  const works=chosen.filter(w=>w.privacy==='inherit' && !w.archived && !w.deleted_at).map(w=>({...w,original:undefined,download:draft.download}));
  const cover=works.find(w=>w.id===draft.cover_id)??works[0]??null;
  return {id:'preview',title:draft.title,subtitle:draft.subtitle,description:draft.description,category:draft.category,year:draft.year,
    mode:draft.mode,download:draft.download,published:draft.published,sort:0,expires_at:null,cover_id:cover?.id??null,cover,works,count:works.length};
}

