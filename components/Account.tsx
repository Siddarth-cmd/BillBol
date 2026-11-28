'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { account, inviteFromUrl, register, resetEmail, updatePassword, type Team } from '../lib/account';
import { cloudConfigured, cloudLogin, cloudSignedIn } from '../lib/cloud';

type AfterSignIn = () => Promise<void>;
function useRequest(){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const locked=useRef(false);
 async function run(fn:()=>Promise<string|void>){
  if(locked.current)return;
  locked.current=true;setBusy(true);setMessage('');
  try{const note=await fn();if(note)setMessage(note);}catch(e){setMessage(e instanceof Error?e.message:'Request failed. Please retry.');}
  finally{locked.current=false;setBusy(false);}
 }
 return {message,busy,run};
}
const input=(f:FormData,name:string)=>String(f.get(name)||'').trim();
export function LoginForm({onLogin}:{onLogin:AfterSignIn}){
 const [mode,change]=useState<'login'|'register'|'recover'>('login');
 const [role,setRole]=useState<'owner'|'mechanic'>('owner'),[visible,show]=useState(false);
 const configured=cloudConfigured();
 const {busy,message,run}=useRequest();
 useEffect(()=>{inviteFromUrl();if(new URLSearchParams(location.search).get('mode')==='register')change('register');},[]);
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const f=new FormData(event.currentTarget),email=input(f,'email'),password=String(f.get('password')||'');
  void run(async()=>{
   if(mode==='recover'){await resetEmail(email);return 'If this account exists, check your email for the recovery link.';}
   if(mode==='register'){
    const signedIn=await register(email,password);
    if(!signedIn)return 'Check your email to confirm your account. Then sign in here. Invited mechanics can reopen their invitation link.';
   }else await cloudLogin(email,password);
   await onLogin();
  });
 }
 return <section className="panel"><h1>{mode==='login'?'Garage sign-in':mode==='register'?'Create an account':'Reset password'}</h1>
 {mode==='login'&&<div className="tools" aria-label="Sign-in preference">{(['owner','mechanic'] as const).map(value=><button type="button" className={role===value?'':'secondary'} key={value} aria-pressed={role===value} onClick={()=>setRole(value)}>{value==='owner'?'Garage owner':'Mechanic'}</button>)}</div>}
 {/* If Supabase is not configured we still allow the UI to attempt sign‑in; the cloud client will throw a clear error. This removes the hard gating that disabled the Register button. */}

 <form className="formgrid" onSubmit={submit}><label>Email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
 {mode!=='recover'&&<label>Password<input name="password" type={visible?"text":"password"} autoComplete={mode==='register'?'new-password':'current-password'} minLength={mode==='register'?10:1} maxLength={128} required/></label>}
 {mode!=='recover'&&<button type="button" className="secondary" onClick={()=>show(!visible)}>{visible?'Hide password':'Show password'}</button>}
 <button disabled={busy||!configured}>{mode==='login'?'Sign in':mode==='register'?'Register':'Send recovery email'}</button></form>
 <div className="tools">{mode!=='login'&&<button className="secondary" onClick={()=>change('login')}>Sign in instead</button>}{mode!=='register'&&<button className="secondary" onClick={()=>change('register')}>Create account</button>}{mode!=='recover'&&<button className="secondary" onClick={()=>change('recover')}>Forgot password?</button>}</div>
 {message&&<p role="status">{message}</p>}</section>;
}
export function Recover(){
 const {message,busy,run}=useRequest();
 return <div><section className="panel"><h1>Choose a new password</h1><form className="formgrid" onSubmit={e=>{e.preventDefault();const pw=String(new FormData(e.currentTarget).get('password')||'');void run(async()=>{if(!await cloudSignedIn())throw Error('Open the password recovery link from your email first.');await updatePassword(pw);return 'Password updated. You can open your garage.';});}}><label>New password<input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password"/></label><button disabled={busy}>Save new password</button></form>{message&&<p role="status">{message}</p>}<Link href="/login">Open garage</Link></section></div>;
}
export function Onboard({onComplete}:{onComplete:(id:string)=>Promise<void>}){
 const [token,setToken]=useState('');useEffect(()=>{queueMicrotask(()=>setToken(inviteFromUrl()));},[]);
 const {run,busy,message}=useRequest();
 function submit(e:FormEvent<HTMLFormElement>,join:boolean){
  e.preventDefault();const f=new FormData(e.currentTarget);
  void run(async()=>{
   const values:Record<string,string>={displayName:input(f,'displayName')};
   if(join)values.token=input(f,'token');else values.name=input(f,'name');
   const result=await account<{garageId:string}>(join?'join':'create_garage',values);
   if(join)sessionStorage.removeItem('billbol.pending-invite');
   await onComplete(result.garageId);
  });
 }
 return <section className="panel"><h2>{token?'Join your garage':'Set up your garage'}</h2>{!token&&<form className="formgrid" onSubmit={e=>submit(e,false)}><label>Your name<input name="displayName" required maxLength={80}/></label><label>Garage name<input name="name" required maxLength={100}/></label><button disabled={busy}>Create garage</button></form>}
 <details open={Boolean(token)}><summary>Join with a mechanic invitation</summary><form className="formgrid" onSubmit={e=>submit(e,true)}><label>Your name<input name="displayName" required maxLength={80}/></label><label>Invitation code<input name="token" key={token} defaultValue={token} required minLength={64} maxLength={64} autoComplete="off"/></label><button disabled={busy}>Accept invitation</button></form></details>
 {message&&<p role="status">{message}</p>}</section>;
}
export function Assignment({garageId,defaultId}:{garageId:string;defaultId?:string}){
 const [members,set]=useState<Team['members']>([]),[error,fail]=useState('');
 useEffect(()=>{let active=true;account<Team>('roster',{garageId}).then(t=>{if(active)set(t.members);},()=>{if(active)fail('Could not load garage members. Refresh to retry.');});return()=>{active=false;};},[garageId]);
 return <label>Assigned mechanic<select name="assignedTo" required defaultValue={defaultId||''}><option value="">Choose a garage member</option>{members.map(m=><option key={m.id} value={m.id}>{m.name} · {m.role}</option>)}</select>{error&&<small role="alert">{error}</small>}</label>;
}
export function TeamSettings({garageId,reload}:{garageId:string;reload:()=>Promise<void>}){
 const [team,setTeam]=useState<Team|null>(null),[link,setLink]=useState('');
 const {run,busy,message}=useRequest();
 async function refresh(){setTeam(await account<Team>('roster',{garageId}));}
 async function remove(action:string,id:string){await run(async()=>{await account(action,{garageId,id});await refresh();await reload();return 'Garage team updated.';});}
 return <details className="panel" onToggle={e=>{if(e.currentTarget.open&&!team)void run(refresh);}}><summary>Garage team and invitations</summary>
 <form className="formgrid" onSubmit={e=>{e.preventDefault();const email=input(new FormData(e.currentTarget),'email');void run(async()=>{const result=await account<{token:string}>('invite',{email,garageId});setLink(location.origin+'/invite#invite='+result.token);await refresh();return 'Share this link privately with the invited mechanic. It expires in 48 hours.';});}}><label>Mechanic email<input name="email" type="email" required maxLength={254}/></label><button disabled={busy}>Create invitation link</button></form>
 {link&&<label>Private invitation link<input value={link} readOnly onFocus={e=>e.currentTarget.select()}/></label>}
 {team?.invites.map(i=><p key={i.id}>{i.email} <button className="secondary" disabled={busy} onClick={()=>void remove('revoke_invite',i.id)}>Revoke invitation</button></p>)}
 {team?.members.map(m=><div key={m.id}><p>{m.name} · {m.role}</p>{m.role==='mechanic'&&<details><summary>Remove mechanic</summary><p>Removing access will unassign this mechanic’s open jobs.</p><button disabled={busy} onClick={()=>void remove('remove_mechanic',m.id)}>Confirm removal</button></details>}</div>)}
 {message&&<p role="status">{message}</p>}</details>;
}


