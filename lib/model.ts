import type { CopyOverrides } from './site-copy';
export type Work = {id:string;title:string;description:string;date:string;tags:string[];location:string;medium:string;alt:string;privacy:string;width:number;height:number;bytes:number;focus_x:number;focus_y:number;archived:number;created_at:number;deleted_at:number|null;thumb:string;image:string;original?:string;albumIds?:string[];context?:string;download?:string;demo?:boolean;credit?:string;source?:string;filename?:string};
export type Album = {id:string;title:string;subtitle:string;description:string;category:string;year:string;cover_id:string|null;mode:string;expires_at:number|null;download:string;published:number;sort:number;count?:number;cover?:Work|null;works?:Work[];userIds?:string[];hasPassword?:boolean;hasLink?:boolean};
export type Exhibition={id:string;title:string;subtitle:string;description:string;theme:string;published:number;featured:number;sort:number;blocks:{id:string;layout:string;workIds:string[];text:string}[];works?:Work[];cover?:Work|null};
export type SiteSettings={name:string;englishName:string;tagline:string;bio:string;contact:string;instagram:string;avatar:string;demo:boolean;theme:string;motion:boolean;copy:CopyOverrides};
export type GalleryUser = { id: string; username: string; role: string; active: number };
export type GallerySession = { user: GalleryUser | null; needsSetup: boolean; canSetup: boolean };
export type Catalog = { works: Work[]; albums: Album[]; exhibitions: Exhibition[] };
export type DuplicateCheck = { duplicate: true; work: Pick<Work, 'id' | 'title' | 'deleted_at'> }
  | { duplicate: false; work: null };
export const defaults:SiteSettings={name:'余像',englishName:'AFTERIMAGE',tagline:'在现实与想象之间，留住一些瞬间。',bio:'摄影与视觉实验。关于光、时间，以及那些没有说完的故事。',contact:'',instagram:'',avatar:'',demo:true,theme:'light',motion:true,copy:{}};
export const modes:Record<string,string>={public:'公开',link:'仅链接',password:'密码访问',users:'指定账户',private:'仅自己'};
export const mediaTypes:Record<string,string>={photography:'摄影',art:'艺术影像',mixed:'混合媒介'};
