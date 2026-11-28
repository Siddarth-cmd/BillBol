'use client';
import {useId} from 'react';
type Props={value:string;change:(v:string)=>void;submit:()=>void;busy?:boolean;label:string;action:string;id?:string};
export default function TranscriptField({value,change,submit,busy=false,label,action,id}:Props){
 const generated=useId(),field=id??generated;
 return <form className="transcript-editor" onSubmit={event=>{event.preventDefault();if(!busy&&value.trim())submit()}}>
   <label htmlFor={field}>{label}</label>
   <textarea id={field} name="repairTranscript" rows={3} maxLength={2000} value={value} onChange={event=>change(event.currentTarget.value)} aria-describedby={field+'-hint'} placeholder="Brake pads replace kiye, labour teen sau…" />
   <small id={field+'-hint'}>Type or dictate with Wispr Flow. Review your wording, then submit.</small>
   <button type="submit" disabled={busy||!value.trim()}>{busy?'Processing…':action}</button>
 </form>;
}
