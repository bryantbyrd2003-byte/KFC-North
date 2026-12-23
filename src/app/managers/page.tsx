"use client";
import Link from "next/link";
import { useEffect,useState } from "react";
import { createClient } from "@/lib/supabase/client";
type Profile={username:string;display_name:string;bio:string;avatar_url:string|null;manager_name:string|null;league_name:string|null};
export default function ManagersDirectory(){
 const [profiles,setProfiles]=useState<Profile[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 useEffect(()=>{let live=true;(async()=>{try{const supabase=createClient();const {data,error}=await supabase.from("public_manager_profiles").select("username,display_name,bio,avatar_url,manager_name,league_name").order("display_name",{ascending:true});if(error)throw error;if(live)setProfiles((data||[]) as Profile[]);}catch(e){if(live)setError(e instanceof Error?e.message:"Unable to load manager profiles.");}finally{if(live)setLoading(false);}})();return()=>{live=false};},[]);
 return <main className="auth-shell"><section className="auth-card managers-directory"><Link className="auth-back" href="/">← KFC NORTH</Link><p className="auth-kicker">THE PEOPLE BEHIND THE LEAGUE</p><h1>Manager directory.</h1><p className="auth-subtitle">Public profiles for the KFC North community. Verified league histories appear after commissioner account linking.</p>
 {loading?<p className="auth-message">Loading manager profiles…</p>:error?<p className="auth-message">{error}</p>:profiles.length===0?<p className="auth-message">No public profiles yet. Be the first to create an account.</p>:<div className="manager-directory-grid">{profiles.map(p=><Link className="manager-directory-card" key={p.username} href={"/managers/"+encodeURIComponent(p.username)}>{p.avatar_url?<img src={p.avatar_url} alt="" className="directory-avatar"/>:<div className="directory-avatar directory-placeholder">{p.display_name.slice(0,1).toUpperCase()}</div>}<div><b>{p.display_name}</b><span>@{p.username}</span><small>{p.manager_name?"VERIFIED · "+(p.league_name||"KFC NORTH"):"COMMUNITY PROFILE"}</small>{p.bio&&<p>{p.bio}</p>}</div><span className="directory-arrow">↗</span></Link>)}</div>}
 <p className="auth-foot"><Link href="/signup">Create your profile</Link> · <Link href="/">Back to league</Link></p></section></main>;
}
