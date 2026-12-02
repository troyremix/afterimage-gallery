import sources from '../public/demo/attribution.json';
import type {Work,Album,Exhibition} from './model';
export const demoWorks:Work[]=sources.assets.map((a,i)=>({id:`demo-${a.id}`,title:a.title,description:'一段关于光与时间的视觉练习。此影像用于演示网站的编排与观看体验，摄影版权归原作者。',date:'',tags:[a.suggestedCollection],location:'',medium:'photography',alt:a.alt,privacy:'inherit',width:a.width,height:a.height,bytes:a.bytes,focus_x:50,focus_y:50,archived:0,created_at:i,deleted_at:null,thumb:a.publicPath,image:a.publicPath,demo:true,credit:a.credit,source:a.sourceUrl}));
const groups=[{title:'静谧的边界',subtitle:'THE QUIET EDGE',description:'海岸、雾气，与缓慢消失的地平线。',category:'自然与留白',ids:[0,1,2,3]},{title:'光曾停留',subtitle:'WHERE LIGHT LINGERS',description:'一扇窗，一阵风，一个还未远去的午后。',category:'光与记忆',ids:[6,7]},{title:'夜的切片',subtitle:'FRAGMENTS OF NIGHT',description:'城市睡去之后，仍然亮着的房间。',category:'城市与日常',ids:[4,5]}];
export const demoAlbums:Album[]=groups.map((g,i)=>({id:`demo-album-${i}`,title:g.title,subtitle:g.subtitle,description:g.description,category:g.category,year:'VISUAL STUDY',cover_id:demoWorks[g.ids[0]].id,mode:'public',expires_at:null,download:'none',published:1,sort:i,count:g.ids.length,cover:demoWorks[g.ids[0]],works:g.ids.map(j=>demoWorks[j])}));
const afternoon = [demoWorks[6], demoWorks[7], demoWorks[4]];
export const demoExhibitions: Exhibition[] = [{
  id: 'demo-exhibition', title: '光曾停留', subtitle: 'Afternoon Light',
  description: '从榻榻米上的窗影，到入夜后亮起的木格窗。',
  theme: 'light', published: 1, featured: 1, sort: 0, cover: afternoon[0], works: afternoon,
  blocks: afternoon.map((work, i) => ({
    id: 'd' + (i + 1), layout: i === 0 ? 'full' : 'single', workIds: [work.id], text: ''
  }))
}];
