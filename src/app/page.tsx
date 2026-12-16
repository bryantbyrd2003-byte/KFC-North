"use client";
import { useEffect, useState } from "react";

type League = { name?:string; season:number; status:string; warnings:string[]; teams:any[]; matchups:any[]; rankings:any[]; fetchedAt?:string };
const nav=["HOME","POWER RANKINGS","TEAMS","HISTORY","RECORD BOOK","AWARDS","STATISTICS"];
const years=Array.from({length:8},(_,i)=>2019+i);
export default function Home(){
  const [leagueId,setLeagueId]=useState("91558362");
  const [season,setSeason]=useState(2026);
  const [data,setData]=useState<League|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [tab,setTab]=useState("HOME");
  const [history,setHistory]=useState<any|null>(null);
  const [historyLoading,setHistoryLoading]=useState(false);
  const [historyError,setHistoryError]=useState("");
  useEffect(()=>{let live=true;setLoading(true);setError("");setData(null);
    fetch(`/api/leagues/${encodeURIComponent(leagueId)}/${season}`)
      .then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.warnings?.join(" ")||d.error||"ESPN data unavailable");return d})
      .then(d=>{if(live)setData(d)}).catch(e=>{if(live)setError(e.message)})
      .finally(()=>{if(live)setLoading(false)});
    return()=>{live=false};
  },[leagueId,season]);
  useEffect(()=>{if(tab!=="HISTORY")return;let live=true;setHistoryLoading(true);setHistoryError("");setHistory(null);\n    fetch(`/api/leagues/${encodeURIComponent(leagueId)}/history`).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Historical archive unavailable");return d;})\n      .then(d=>{if(live)setHistory(d)}).catch(e=>{if(live)setHistoryError(e.message)}).finally(()=>{if(live)setHistoryLoading(false)});\n    return()=>{live=false};\n  },[tab,leagueId]);\n  const teams=data?.teams||[], rankings=data?.rankings||[];
  const displayName=data?.name || (leagueId==="91558362" ? "KFC North" : "Fantasy League");
  const nameParts=displayName.split(" ");
  const nameLead=nameParts.slice(0,-1).join(" ") || displayName;
  const nameAccent=nameParts.length>1 ? nameParts[nameParts.length-1] : "";
  const pages:Record<string,string>={"HOME":"League dashboard","POWER RANKINGS":"Power rankings","TEAMS":"League teams","HISTORY":"Season archive","RECORD BOOK":"All-time record book","AWARDS":"Awards & Hall of Fame","STATISTICS":"League statistics"};
  return <main className="shell">
    <header className="top"><div><div className="brand">{nameLead} <span>{nameAccent}</span></div><div className="tag">FANTASY FOOTBALL LEAGUE</div></div><div className="tag">LEAGUE ID {leagueId}</div></header>
    <nav className="nav">{nav.map(n=><a href="#" key={n} onClick={e=>{e.preventDefault();setTab(n)}}>{n}</a>)}</nav>
    <section className="hero"><div className="eyebrow">THE OFFICIAL HOME OF</div><h1>{nameLead} <span>{nameAccent}</span></h1><div className="tag">LEAGUE HISTORY · POWER RANKINGS · RECORDS · BRAGGING RIGHTS</div></section>
    <div className="panel"><h2>{pages[tab]}</h2><div className="pad controls">
      <label>ESPN league ID <input value={leagueId} onChange={e=>setLeagueId(e.target.value.replace(/\D/g,""))} inputMode="numeric" placeholder="Enter ESPN league ID" /></label>
      <label>Season <select value={season} onChange={e=>setSeason(Number(e.target.value))}>{years.map(y=><option key={y}>{y}</option>)}</select></label>
    </div></div>
    {loading&&<div className="panel"><div className="pad">Connecting to ESPN and loading {season} league data…</div></div>}
    {error&&!loading&&<div className="error"><b>ESPN data could not be verified.</b><p>{error}</p><small>No sample statistics are substituted. Some historical or private leagues may require server-side ESPN authentication.</small></div>}
    {data?.status==="ok"&&!loading&&<>
      <div className="cards"><div className="card"><b>{teams.length}</b><span className="muted">LEAGUE TEAMS</span></div><div className="card"><b>{data.matchups.length}</b><span className="muted">SCHEDULE ENTRIES</span></div><div className="card"><b>{season}</b><span className="muted">SEASON LOADED</span></div></div>
      <div className="grid" style={{marginTop:16}}>
        <section className="panel"><h2>Standings</h2><table><thead><tr><th>TEAM</th><th>W-L-T</th><th>PF</th><th>PA</th></tr></thead><tbody>{teams.map(t=><tr key={t.id}><td><b>{t.name}</b></td><td>{t.wins}-{t.losses}-{t.ties}</td><td>{t.pointsFor.toFixed(1)}</td><td>{t.pointsAgainst.toFixed(1)}</td></tr>)}</tbody></table></section>
        <section className="panel"><h2>Power index</h2><table><thead><tr><th>#</th><th>TEAM</th><th>SCORE</th></tr></thead><tbody>{rankings.map(t=><tr key={t.id}><td>{t.rank}</td><td>{t.name}</td><td><b>{t.score}</b></td></tr>)}</tbody></table></section>
      </div>
      <section className="panel"><h2>Matchup schedule</h2><div className="pad muted">Imported {data.matchups.length} matchup records. Weekly and playoff views will be built from verified schedule data.</div></section>
    </>}
    {tab==="HISTORY"&&<section className="panel"><h2>Historical season archive · 2019–2026</h2><div className="pad muted">Checking ESPN availability for each season. Only verified responses are counted; this first pass reads from ESPN and does not yet permanently save the records.</div>{historyLoading&&<div className="pad">Checking eight seasons against ESPN… this can take a little while.</div>}{historyError&&<div className="error">{historyError}</div>}{history&&<><div className="cards"><div className="card"><b>{history.availableSeasons}/{history.totalSeasons}</b><span className="muted">SEASONS AVAILABLE</span></div><div className="card"><b>{history.seasons.reduce((n:number,s:any)=>n+s.teamCount,0)}</b><span className="muted">SEASON-TEAM RECORDS</span></div><div className="card"><b>{history.seasons.reduce((n:number,s:any)=>n+s.matchupCount,0)}</b><span className="muted">SCHEDULE ENTRIES</span></div></div><table><thead><tr><th>SEASON</th><th>STATUS</th><th>TEAMS</th><th>MATCHUPS</th><th>DETAIL</th></tr></thead><tbody>{history.seasons.map((s:any)=><tr key={s.year}><td><b>{s.year}</b></td><td>{s.status==="ok"?"Available":s.status==="auth_required"?"Authentication required":s.status==="not_found"?"Not found":"Unavailable"}</td><td>{s.teamCount}</td><td>{s.matchupCount}</td><td>{s.warnings?.join(" ")||"ESPN response received"}</td></tr>)}</tbody></table></>}</section>}
    <section className="panel"><h2>Archive coverage</h2><div className="pad muted">Target archive: 2019–2026. Open HISTORY to check each season independently. Historical access can vary by season.</div></section>
    <footer className="muted" style={{textAlign:"center",padding:20,fontSize:11}}>LEAGUE DATA IS SHOWN ONLY WHEN RETURNED AND VALIDATED BY ESPN</footer>
  </main>;
}
