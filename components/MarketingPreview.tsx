'use client';
import { useEffect,useState } from 'react';
import { ArrowRight, AudioLines, ChevronLeft, Play, RotateCcw } from 'lucide-react';
import SunsetBeam from './SunsetBeam';
const stages=[
 ['Voice capture','A mechanic holds the mic during a repair.'],
 ['Transcript','“Activa ka engine oil change kiya, brake pads replace kiye, chain adjustment ka 150 labour add karo.”'],
 ['Repair identification','Engine oil changed. Brake pads replaced. Chain adjustment labour recorded.'],
 ['Structured job card','Engine oil · price needed. Brake pads · price needed. Chain adjustment labour · ₹150.'],
 ['Owner review','Confirm both part prices with the mechanic before issuing a complete bill.'],
 ['Itemised invoice','Chain adjustment labour · ₹150. The final invoice awaits confirmed part prices.']
] as const;
export default function MarketingPreview({compact=false}:{compact?:boolean}){
 const [step,set]=useState(0),[playing,play]=useState(false);
 useEffect(()=>{
  if(!playing||step===stages.length-1)return;
  const timer=window.setTimeout(()=>set(step+1),2600);return ()=>window.clearTimeout(timer);
 },[step,playing]);
 return <div className={'marketing-preview'+(compact?' compact':'')}>
 <div className="mp-header"><span><AudioLines size={16}/> Voice-to-invoice example</span><small>{step+1} / {stages.length}</small></div>
 <SunsetBeam geometry="pill" className="mp-beam"><span>{stages[step][0]}</span></SunsetBeam>
 <p aria-live={playing?'off':'polite'}>{stages[step][1]}</p>
 <div className="mp-controls"><button type="button" onClick={()=>{if(playing&&step<5){play(false);return;}if(step===5)set(0);play(true);}}>{step===5?<RotateCcw size={14}/>:<Play size={14}/>} {step===5?'Replay':playing?'Pause':'Play example'}</button><span><button type="button" aria-label="Previous example stage" disabled={!step} onClick={()=>{play(false);set(step-1)}}><ChevronLeft size={15}/></button><button type="button" aria-label="Next example stage" disabled={step===5} onClick={()=>{play(false);set(step+1)}}><ArrowRight size={15}/></button></span></div></div>;
}
