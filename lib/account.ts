'use client';
import { cloudClient } from './cloud';

export type TeamMember = {id:string;name:string;role:'owner'|'mechanic'};
export type Invitation = {id:string;email:string;expires_at:string};
export type Team = {members:TeamMember[];invites:Invitation[]};

export async function account<T>(action:string,values:Record<string,string>):Promise<T>{
 const {data,error}=await cloudClient().rpc('billbol_account',{p_action:action,p_data:values});
 if(error)throw Error(error.code==='42501'?'Garage owner permission is required.':error.code==='P0001'?error.message:'Could not update the garage account.');
 return data as T;
}
export async function register(email:string,password:string){
 const {data,error}=await cloudClient().auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/login'}});
 if(error)throw Error(error.message);
 return Boolean(data.session);
}
export async function resetEmail(email:string){
 const {error}=await cloudClient().auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/recover'});
 if(error)throw Error('Unable to request password recovery. Try again.');
}
export async function updatePassword(password:string){
 const {error}=await cloudClient().auth.updateUser({password});if(error)throw Error('Unable to update password. Open a fresh recovery email and try again.');
}
export function inviteFromUrl(){
 const token=new URLSearchParams(location.hash.slice(1)).get('invite');
 if(token&&/^[a-f0-9]{64}$/.test(token)){
  sessionStorage.setItem('billbol.pending-invite',token);
  history.replaceState(null,'',location.pathname+location.search);
 }
 return sessionStorage.getItem('billbol.pending-invite')||'';
}

