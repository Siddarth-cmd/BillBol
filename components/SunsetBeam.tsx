'use client';
import { useSyncExternalStore, type ReactNode } from 'react';
import { VoiceBeam } from 'voice-glow';
import './sunset-beam.css';

function subscribe(query:string,notify:()=>void){
  const media=window.matchMedia(query);
  media.addEventListener('change',notify);
  return ()=>media.removeEventListener('change',notify);
}
const reduced='(prefers-reduced-motion: reduce)';
const mobile='(max-width: 640px)';
const onMotion=(notify:()=>void)=>subscribe(reduced,notify);
const onViewport=(notify:()=>void)=>subscribe(mobile,notify);
const readMotion=()=>window.matchMedia(reduced).matches;
const readViewport=()=>window.matchMedia(mobile).matches;
type SunsetProps = {
  children:ReactNode;
  geometry?:'default'|'mobile'|'pill';
  className?:string;
  stream?:MediaStream|null;
  processing?:boolean;
};

export default function SunsetBeam({children,geometry,className='',stream=null,processing=false}:SunsetProps){
  const quiet=useSyncExternalStore(onMotion,readMotion,()=>true);
  const narrow=useSyncExternalStore(onViewport,readViewport,()=>false);
  const shape=geometry??(narrow?'mobile':'default');
  const live=Boolean(stream&&!quiet&&!processing);
  // voice-glow 0.5.0 provides the visualiser. Its Pro processing extension
  // is separate, so processing has a static edge and its own accessible text.
  return <div className={'bb-sunset '+className}
    data-sunset-state={processing?'processing':stream?'listening':'idle'}
    data-sunset-motion={quiet?'reduced':'full'}>
    {live&&<div className="bb-sunset-audio" aria-hidden="true"><VoiceBeam type={shape} colorVariant="sunset" theme="auto"
      stream={stream} active sensitivity={2.8} threshold={0.025} attack={0.12} release={0.34}
      idle={0} reach={shape==='mobile'?1.25:0.9} spread={0.75} flow={24} bend={0.32} strength={0.85} staticColors>
      <span/>
    </VoiceBeam></div>}
    <div className="bb-sunset-content">{children}</div>
  </div>;
}
