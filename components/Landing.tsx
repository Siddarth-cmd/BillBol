'use client';
import Link from 'next/link';
import Image from 'next/image';
import {useEffect,useRef} from 'react';
import {ArrowRight, ArrowUpRight, AudioLines, Bike, CheckCheck, ClipboardCheck, FileText, Mic, Plus, ShieldCheck, Wrench} from 'lucide-react';
import Brand from './Brand';
import MarketingPreview from './MarketingPreview';
import {ThemeToggle} from './Theme';
import { cloudConfigured } from '../lib/cloud';
import '../app/landing.css';
const people=[
 [Wrench,'Mechanics','Capture the repair','Hold to speak in Hindi, English or Hinglish. Correct the transcript and confirm the work while the bike is still on the stand.'],
 [ClipboardCheck,'Garage owners','Review every charge','See completed work, missing prices and pending approvals together before issuing the invoice.'],
 [FileText,'Customers','See what’s on the bill','Open a private link to check repairs, approve extra work and download the itemised receipt.']
] as const;
const faqs=[
 ['Which vehicles can I service?','BillBol supports motorcycles, scooters and electric two-wheelers. Each job belongs to one customer and one vehicle.'],
 ['Where do prices come from?','Prices come from the mechanic, an authorised owner or the garage-approved price list. Missing prices need confirmation. Pending repairs stay outside the invoice.'],
 ['When does the microphone listen?','In a repair job, hold the microphone to capture a short update. Release to stop. You can use text at any time. Browser recognition may send speech to its provider.'],
 ['How are customer bills shared?','The owner can prepare a WhatsApp message with an expiring private link. Customers can open their invoice and download the PDF.'],
] as const;
export default function Landing(){
 const root=useRef<HTMLDivElement>(null);
 const configured=cloudConfigured();
 useEffect(()=>{if(!window.IntersectionObserver||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const observer=new IntersectionObserver(items=>items.forEach(x=>{if(x.isIntersecting){x.target.classList.add('arrived');observer.unobserve(x.target);}}),{threshold:.12});root.current?.querySelectorAll('.land-reveal').forEach(el=>observer.observe(el));return()=>observer.disconnect();},[]);
 return <div ref={root} className="launch"><a className="launch-skip" href="#main-content">Skip to content</a><header className="launch-nav"><div className="launch-wrap"><Brand/><nav aria-label="Main navigation"><a className="wide-nav" href="#workflow">How it works</a><a className="wide-nav" href="#for-workshops">For workshops</a><a className="wide-nav" href="#questions">FAQ</a><ThemeToggle/><Link className="nav-sign" href={configured?'/login':'/demo'}>{configured?'Sign in':'Try prototype'} <ArrowUpRight size={15}/></Link></nav></div></header>
 <main id="main-content"><section className="launch-hero"><div className="hero-art"><Image src="/brand/workshop-roadster.webp" alt="An orange roadster on a workshop floor in the evening light" fill sizes="(max-width: 700px) 100vw, 68vw" priority/></div><div className="hero-shade"/><div className="launch-wrap"><div className="hero-words"><div className="land-label"><span/> Voice-first garage software</div><h1>Your voice.<br/><em>Your garage.</em></h1><p>Turn every repair into a record.<br/>Every record into revenue.</p><div className="land-actions">{configured?<Link className="launch-primary" href="/login?mode=register">Create your garage <ArrowRight size={17}/></Link>:<Link className="launch-primary" href="/demo">Try prototype <ArrowRight size={17}/></Link>}<Link className="hero-secondary" href="/login">Access your garage <ArrowUpRight size={16}/></Link></div></div><div className="hero-meta"><span><Bike size={17}/> Built for India’s two-wheeler workshops</span><span>Speak. Service. Bill.</span></div></div></section>
 <section id="workflow" className="land-section launch-wrap workflow land-reveal"><div><div className="land-label"><span/> The repair workflow</div><h2>Less paperwork.<br/><em>More wrench time.</em></h2><p>A ₹150 chain adjustment is easy to forget at closing time. BillBol captures it when the work happens, then asks for any missing details before billing.</p><ul className="flow-list">{([[Mic,'Speak during the repair'],[CheckCheck,'Confirm each entry'],[ShieldCheck,'Review and share the bill']] as const).map(([I,t])=><li key={t}><I size={18}/>{t}</li>)}</ul></div><MarketingPreview/></section>
 <section className="people-band" id="for-workshops"><div className="launch-wrap land-section land-reveal"><div className="land-label"><span/> In the workshop</div><h2>One repair. Three perspectives.</h2><div className="people-grid">{people.map(([I,role,title,body])=><article key={role}><I/><small>{role}</small><h3>{title}</h3><p>{body}</p></article>)}</div></div></section>
 <section id="questions" className="land-section launch-wrap qa-layout land-reveal"><div><div className="land-label"><span/> Using BillBol</div><h2>Garage questions.</h2></div><div>{faqs.map(([q,a])=><details key={q}><summary>{q}<Plus size={17}/></summary><p>{a}</p></details>)}</div></section>
 </main><footer className="launch-footer"><div className="launch-wrap"><Brand/><span><AudioLines size={16}/> Speak. Service. Bill.</span><Link href="/login">Sign in <ArrowUpRight size={16}/></Link></div></footer></div>;
}
