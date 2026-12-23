"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type PublicProfile={username:string;display_name:string;bio:string;avatar_url:string|null;manager_id:string|null;manager_name:string|null;league_id:number|null;league_name:string|null};
type TeamSeason={season_year:number;team_name:string;wins:number;losses:number;ties:number;points_for:number;points_against:number;final_rank:number|null};

export default function PublicManagerProfilePage(){
 const params=useParams<{username:string}>();
 const username=decodeURIComponent(params.username||"").toLowerCase();
 const [profile,setProfile]=useState<PublicProfile|null>(null);
 const [seasons,setSeasons]=useState<TeamSeason[]>([]);
 const [message,setMessage]=useState("Loading manager profile…");
 useEffect(()=>{let live=true;(async()=>{try{
  const supabase=createClient();
  const {data,error}=await supabase.from("public_manager_profiles").select("*").eq("username",username).maybeSingle();
  if(error)throw error;
  if(!data){if(live)setMessage("This manager profile could not be found.");return;}
  if(!live)return;
  setProfile(data as PublicProfile);
  if(data.league_id&&data.manager_id){
   const {data:rows,error:teamError}=await supabase.from("teams").select("season_year,team_name,wins,losses,ties,points_for,points_against,final_rank").eq("league_id",data.league_id).eq("manager_id",data.manager_id).order("season_year",{ascending:true});
   if(teamError)throw teamError;
   if(live)setSeasons((rows||[]) as TeamSeason[]);
  }
  if(live)setMessage("");
 }catch(error){if(live)setMessage(error instanceof Error?error.message:"Unable to load this profile.");}})();return()=>{live=false};},[username]);

 const totals=useMemo(()=>{
  const verified=seasons.filter(s=>s.season_year!==2024);
  const wins=verified.reduce((n,s)=>n+Number(s.wins||0),0);
  const losses=verified.reduce((n,s)=>n+Number(s.losses||0),0);
  const ties=verified.reduce((n,s)=>n+Number(s.ties||0),0);
  const games=wins+losses+ties;
  const pointsFor=verified.reduce((n,s)=>n+Number(s.points_for||0),0);
  const pointsAgainst=verified.reduce((n,s)=>n+Number(s.points_against||0),0);
  const championships=verified.filter(s=>Number(s.final_rank)===1).length;
  const bestFinish=verified.reduce<number|null>((best,s)=>s.final_rank&&(!best||s.final_rank<best)?s.final_rank:best,null);
  const bestScoringSeason=verified.reduce<TeamSeason|null>((best,s)=>!best||Number(s.points_for)>Number(best.points_for)?s:best,null);
  const pointDifferential=pointsFor-pointsAgainst;
  return {wins,losses,ties,games,winRate:games?((wins+ties*.5)/games*100).toFixed(1):"—",pointsFor,pointsAgainst,championships,bestFinish,verifiedSeasons:verified.length,averagePoints:games?pointsFor/games:0,pointDifferential,bestScoringSeason};
 },[seasons]);

 if(!profile)return <main className="auth-shell"><section className="auth-card"><Link className="auth-back" href="/">← KFC NORTH</Link><p className="auth-message">{message}</p></section></main>;
 const championshipSeasons=seasons.filter(s=>s.season_year!==2024&&Number(s.final_rank)===1);
 return <main className="auth-shell manager-profile-shell">
  <section className="auth-card public-profile-card manager-profile-card">
   <div className="profile-topline"><Link className="auth-back" href="/">← KFC NORTH</Link><span className="profile-league-chip">OFFICIAL MANAGER PROFILE</span></div>
   <div className="profile-hero">
    {profile.avatar_url?<img src={profile.avatar_url} alt="" className="public-avatar profile-avatar"/>:<div className="public-avatar profile-avatar avatar-placeholder">{profile.display_name.slice(0,1).toUpperCase()}</div>}
    <div className="profile-identity-copy"><p className="auth-kicker">@{profile.username}</p><h1>{profile.display_name}</h1><p className={profile.manager_name?"profile-linked":"profile-unlinked"}>{profile.manager_name?"✓ VERIFIED LEAGUE MANAGER · "+(profile.league_name||"KFC NORTH"):"COMMUNITY PROFILE · NOT YET LINKED"}</p>{profile.bio&&<p className="public-bio">{profile.bio}</p>}</div>
   </div>
   {profile.manager_id?<>
    <div className="profile-section-heading"><div><span>CAREER OVERVIEW</span><h2>The résumé.</h2></div><small>{totals.verifiedSeasons} verified seasons · 2024 excluded</small></div>
    <div className="profile-stat-grid profile-stat-grid-premium">
     <div className="profile-stat-primary"><b>{totals.wins}-{totals.losses}-{totals.ties}</b><span>CAREER RECORD</span><small>{totals.games} games recorded</small></div>
     <div><b>{totals.winRate}{totals.games?"%":""}</b><span>WIN RATE</span><small>Including half-credit ties</small></div>
     <div className="profile-stat-gold"><b>{totals.championships}</b><span>LEAGUE TITLES</span><small>Verified first-place finishes</small></div>
     <div><b>{totals.verifiedSeasons}</b><span>VERIFIED SEASONS</span><small>2024 excluded from official totals</small></div>
    </div>
    <div className="profile-secondary-stats"><div><span>POINTS FOR</span><b>{totals.pointsFor.toLocaleString("en-US",{minimumFractionDigits:1,maximumFractionDigits:1})}</b></div><div><span>POINTS AGAINST</span><b>{totals.pointsAgainst.toLocaleString("en-US",{minimumFractionDigits:1,maximumFractionDigits:1})}</b></div><div><span>BEST FINISH</span><b>{totals.bestFinish?"#"+totals.bestFinish:"—"}</b></div><div><span>POINT DIFFERENTIAL</span><b>{totals.pointDifferential>0?"+":""}{totals.pointDifferential.toFixed(1)}</b></div><div><span>POINTS / GAME</span><b>{totals.averagePoints.toFixed(1)}</b></div><div><span>BEST SCORING SEASON</span><b>{totals.bestScoringSeason?totals.bestScoringSeason.season_year+" · "+Number(totals.bestScoringSeason.points_for).toFixed(0)+" pts":"—"}</b></div></div>
    <section className="profile-performance-board">
     <div className="profile-section-heading"><div><span>CAREER PERFORMANCE</span><h2>By the numbers.</h2></div><small>VERIFIED SEASON DATA</small></div>
     <div className="profile-performance-grid">
      <article className="profile-winrate-card"><div className="profile-winrate-ring" style={{"--win-rate":(totals.games?Number(totals.winRate):0)+"%"} as any}><div><b>{totals.winRate}{totals.games?"%":""}</b><span>WIN RATE</span></div></div><div className="profile-winrate-copy"><b>Career winning percentage</b><p>{totals.games?totals.wins+" wins across "+totals.games+" recorded matchups.": "Verified matchup results will appear here."}</p><small>Wins plus half-credit ties, divided by recorded games.</small></div></article>
      <article className="profile-scoring-card"><div className="profile-scoring-head"><span>SEASON SCORING</span><b>POINTS FOR</b></div>{seasons.filter(s=>s.season_year!==2024).map(s=>{const peak=Math.max(1,...seasons.filter(x=>x.season_year!==2024).map(x=>Number(x.points_for||0)));return <div className="profile-scoring-row" key={s.season_year}><span>{s.season_year}</span><div><i style={{width:(Number(s.points_for||0)/peak*100)+"%"}}/></div><b>{Number(s.points_for||0).toFixed(0)}</b></div>})}{seasons.filter(s=>s.season_year!==2024).length===0&&<p className="profile-empty">No verified season scoring available.</p>}</article>
     </div>
    </section>
    <section className="profile-trophy-section"><div className="profile-section-heading"><div><span>HARDWARE</span><h2>Championship cabinet.</h2></div><strong>{totals.championships}× CHAMPION</strong></div>
     {championshipSeasons.length?<div className="profile-trophy-grid">{championshipSeasons.map(s=><article className="profile-trophy" key={s.season_year}><div className="profile-trophy-icon">🏆</div><div><b>{s.season_year} CHAMPION</b><span>{s.team_name}</span></div></article>)}</div>:<p className="profile-empty">No verified championships are currently recorded.</p>}
    </section>
    <section className="profile-history-section"><div className="profile-section-heading"><div><span>YEAR BY YEAR</span><h2>Season history.</h2></div><small>{totals.verifiedSeasons} verified seasons · incomplete year retained separately</small></div>
     <div className="profile-season-list profile-season-list-premium">{seasons.map(s=>{
      const incomplete=s.season_year===2024;
      const hasFinish=Number(s.final_rank)>0;
      return <article className={"profile-season-card "+(incomplete?"profile-season-incomplete":"")} key={s.season_year}>
       <div className="profile-season-year"><b>{s.season_year}</b><span>{incomplete?"ARCHIVE INCOMPLETE":hasFinish?(s.final_rank===1?"LEAGUE CHAMPION":"FINAL FINISH #"+s.final_rank):"FINISH NOT VERIFIED"}</span></div>
       <div className="profile-season-team"><b>{s.team_name||"Team name unavailable"}</b><span>SEASON TEAM</span></div>
       <div className="profile-season-record"><b>{s.wins}-{s.losses}-{s.ties}</b><span>RECORD</span></div>
       <div className="profile-season-points"><b>{Number(s.points_for||0).toFixed(1)}</b><span>POINTS FOR</span></div>
       <div className="profile-season-points"><b>{Number(s.points_against||0).toFixed(1)}</b><span>POINTS AGAINST</span></div>
      </article>;
     })}</div>
     <p className="profile-footnote">2024 remains visible as an archive gap but is excluded from all official career totals and performance comparisons. 2026 placement remains unverified until final standings are confirmed.</p>
    </section>
   </>:<p className="auth-message">This account has not yet been connected to an official KFC North manager identity. Career statistics will appear after commissioner verification.</p>}
   <p className="auth-foot"><Link href="/">← Back to KFC North</Link></p>
  </section>
 </main>;
}
