"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Profile = { username:string; display_name:string; bio:string; avatar_url:string|null };

export default function AccountPage() {
  const [profile,setProfile]=useState<Profile>({username:"",display_name:"",bio:"",avatar_url:null});
  const [email,setEmail]=useState("");
  const [message,setMessage]=useState("Loading your account…");
  const [busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false);

  useEffect(()=>{let active=true;(async()=>{
    try {
      const supabase=createClient();
      const {data:{user},error:userError}=await supabase.auth.getUser();
      if(userError||!user){window.location.href="/login";return;}
      if(!active)return;
      setEmail(user.email||"");
      const {data:existing,error:readError}=await supabase.from("profiles").select("username,display_name,bio,avatar_url").eq("user_id",user.id).maybeSingle();
      if(readError)throw readError;
      if(existing) setProfile(existing as Profile);
      else {
        const meta=user.user_metadata||{};
        const candidate=String(meta.username||"").toLowerCase().replace(/[^a-z0-9_]/g,"").slice(0,24);
        const fallback=("manager_"+user.id.replace(/-/g,"").slice(0,10)).slice(0,24);
        const initial:Profile={username:candidate.length>=3?candidate:fallback,display_name:String(meta.display_name||user.email?.split("@")[0]||"KFC North Manager").slice(0,60),bio:"",avatar_url:null};
        const {error:insertError}=await supabase.from("profiles").insert({user_id:user.id,...initial});
        if(insertError)throw insertError;
        setProfile(initial);
      }
      setMessage("Your public profile is ready to edit.");
      setReady(true);
    } catch(error) {
      if(active)setMessage(error instanceof Error?error.message:"Could not load your profile. Confirm the database setup has been completed.");
    }
  })();return()=>{active=false};},[]);

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");
    try{
      const supabase=createClient();
      const {data:{user}}=await supabase.auth.getUser();
      if(!user)throw new Error("Your session expired. Please sign in again.");
      const {error}=await supabase.from("profiles").update({username:profile.username.trim().toLowerCase(),display_name:profile.display_name.trim(),bio:profile.bio.trim(),avatar_url:profile.avatar_url?.trim()||null,updated_at:new Date().toISOString()}).eq("user_id",user.id);
      if(error)throw error;
      setMessage("Profile saved.");
    }catch(error){setMessage(error instanceof Error?error.message:"Unable to save profile.");}
    finally{setBusy(false);}
  }

  async function signOut(){
    const supabase=createClient();await supabase.auth.signOut();window.location.href="/";
  }

  return <main className="auth-shell"><section className="auth-card account-card">
    <div className="account-head"><Link className="auth-back" href="/">← KFC NORTH</Link><button className="account-signout" type="button" onClick={signOut}>Sign out</button></div>
    <p className="auth-kicker">MANAGER ACCOUNT</p><h1>Your profile.</h1>
    <p className="auth-subtitle">Signed in as {email}. Your profile is public. Official league statistics and manager identity links are controlled separately by the commissioner.</p>
    {!ready?<p className="auth-message" role="status">{message}</p>:<form className="auth-form" onSubmit={save}>
      <label>Username<input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" value={profile.username} onChange={e=>setProfile({...profile,username:e.target.value})}/><small>3–24 letters, numbers, or underscores.</small></label>
      <label>Display name<input required maxLength={60} value={profile.display_name} onChange={e=>setProfile({...profile,display_name:e.target.value})}/></label>
      <label>Profile picture URL<input type="url" placeholder="https://…" value={profile.avatar_url||""} onChange={e=>setProfile({...profile,avatar_url:e.target.value})}/><small>Paste a publicly accessible image URL.</small></label>
      <label>Bio<textarea rows={4} maxLength={500} value={profile.bio} onChange={e=>setProfile({...profile,bio:e.target.value})}/><small>{profile.bio.length}/500 characters.</small></label>
      <button type="submit" disabled={busy}>{busy?"Saving…":"Save profile"}</button>
    </form>}
    {ready&&message&&<p className="auth-message" role="status">{message}</p>}
    <p className="auth-foot"><Link href={"/managers/"+encodeURIComponent(profile.username)}>View public profile</Link> · <Link href="/">Return to the league</Link></p>
  </section></main>;
}
