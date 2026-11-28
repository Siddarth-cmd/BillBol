import { notFound } from 'next/navigation';
import Cloud from '../../components/Cloud';
export default async function Page({params}:{params:Promise<{path:string[]}>}){
 const {path}=await params;
 if(process.env.BILLBOL_TEST_FIXTURES==='1' && process.env.NODE_ENV!=='production' && path[0]!=='login' && path[0]!=='garage'){
   const {default:Workspace}=await import('../../components/Workspace');
   return <Workspace key={path.join('/')} path={path}/>;
 }
 if(!['dashboard','garage','login','jobs','customers','insights','settings','price-list','demo','invite','recover'].includes(path[0]))notFound();
 return <Cloud/>;
}
