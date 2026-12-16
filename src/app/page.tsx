"use client";
import { useEffect, useState } from "react";

type League = {
  season:number; status:string; warnings:string[]; teams:any[]; matchups:any[];
  rankings:any[]; fetchedAt?:string;
};
const nav=["HOME","POWER RANKINGS","TEAMS","HISTORY","RECORD BOOK","AWARDS","STATISTICS"];
const years=Array.from({length:8},(_,i)=>2019+i);
export default function Home(){
  const [season,setSeason]=useState(2026);
  const [data,setData]=useState<League|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [tab,setTab]=useState("HOME");
  useEffect(()=>{let live=true;setLoading(true);setError("");fetch(`/api/league/${season}`).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.warnings?.join(" ")||d.error||"ESPN data unavailable");return d}).then(d=>{if(live)setData(d)}).catch(e=>{if(live){setData(null);setError(e.message)}}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[season]);
  const teams=data?.teams||[];
  const rankings=data?.rankings||[];
  const pages:Record<string,string>={"HOME":"League dashboard","POWER RANKINGS":"Power rankings","TEAMS":"League teams","HISTORY":"Season archive","RECORD BOOK":"All-time record book","AWARDS":"Awards & Hall of Fame","STATISTICS":"League statistics"};
  return <main className="shell">
    <header className="top"><div><div className="brand">KFC <span>NORTH</span></div><div className="tag">FANTASY FOOTBALL LEAGUE · EST. 2019</div></div><div className="tag">LEAGUE ID 91558362</div></header>
    <nav className="nav">{nav.map(n=><a href="#" key={n} onClick={e=>{e.preventDefault();setTab(n)}}>{n}</a>)}</nav>
    <section className="hero"><div className="eyebrow">THE OFFICIAL HOME OF</div><h1>KFC <span>NORTH</span></h1><div className="tag">LEAGUE HISTORY · POWER RANKINGS · RECORDS · BRAGGING RIGHTS</div></section>
    <div className="panel"><h2>{pages[tab]}</h2><div className="pad" style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><div><b>Season data</b><div className="muted">ESPN Fantasy Football · live server-side request</div></div><select value={season} onChange={e=>setSeason(Number(e.target.value))} style={{background:"#10141b",color:"white",border:"1px solid #4b515c",padding:10,borderRadius:5}}>{years.map(y=><option key={y}>{y}</option>)}</select></div></div>
    {loading&&<div className="panel"><div className="pad">Connecting to ESPN and loading {season} league data…</div></div>}
    {error&&!loading&&<div className="error"><b>ESPN data could not be verified.</b><p>{error}</p><small>We have not substituted sample statistics. Check whether ESPN requires league authentication for this season.</small></div>}
    {data?.status==="ok"&&!loading&&<>
      <div className="cards">
        <div className="card"><b>{teams.length}</b><span className="muted">LEAGUE TEAMS</span></div>
        <div className="card"><b>{data.matchups.length}</b><span className="muted">SCHEDULE ENTRIES</span></div>
        <div className="card"><b>{season}</b><span className="muted">SEASON LOADED</span></div>
      </div>
      <div className="grid" style={{marginTop:16}}>
        <section className="panel"><h2>Standings</h2><table><thead><tr><th>TEAM</th><th>W-L-T</th><th>PF</th><th>PA</th></tr></thead><tbody>{teams.map(t=><tr key={t.id}><td><b>{t.name}</b></td><td>{t.wins}-{t.losses}-{t.ties}</td><td>{t.pointsFor.toFixed(1)}</td><td>{t.pointsAgainst.toFixed(1)}</td></tr>)}</tbody></table></section>
        <section className="panel"><h2>Power index</h2><table><thead><tr><th>#</th><th>TEAM</th><th>SCORE</th></tr></thead><tbody>{rankings.map(t=><tr key={t.id}><td>{t.rank}</td><td>{t.name}</td><td><b>{t.score}</b></td></tr>)}</tbody></table></section>
      </div>
      <section className="panel"><h2>Matchup schedule</h2><div className="pad muted">Imported {data.matchups.length} matchup records. Weekly and playoff views will be built from this verified schedule data.</div></section>
    </>}
    <section className="panel"><h2>Archive coverage</h2><div className="pad muted">Target archive: 2019–2026. Select each year above to test access independently. ESPN historical data may require authentication; player-level box scores and draft data can vary by season.</div></section>
    <footer className="muted" style={{textAlign:"center",padding:20,fontSize:11}}>KFC NORTH · DATA IS SHOWN ONLY WHEN RETURNED AND VALIDATED BY ESPN</footer>
  </main>;
}
