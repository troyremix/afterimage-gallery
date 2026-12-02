import type { Metadata } from 'next';
import './globals.css';
import './velvet.css';
export const metadata:Metadata={title:'余像 AFTERIMAGE — 个人影像馆',description:'在现实与想象之间。摄影、艺术影像与私人的视觉收藏。',icons:{icon:'/favicon.svg'},robots:{index:false,follow:false}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="zh-CN"><body>{children}</body></html>;}
