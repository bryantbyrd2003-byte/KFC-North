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
  useEffect(()=>{if(tab!=="HISTORY")return;let live=true;setHistoryLoading(true);setHistoryError("");setHistory(null);
    (async()=>{const seasons:any[]=[];for(let start=2019;start<=2026;start+=2){const years=[start,start+1].filter(y=>y<=2026);const batch=await Promise.all(years.map(async year=>{try{const r=await fetch(`/api/leagues/${encodeURIComponent(leagueId)}/${year}`);const d=await r.json();return {...d,year,status:d.status|| (r.ok?"ok":"upstream_error"),teamCount:d.teams?.length||0,matchupCount:d.matchups?.length||0};}catch(e){return {year,status:"upstream_error",teamCount:0,matchupCount:0,warnings:[e instanceof Error?e.message:"Request failed"]};}}));seasons.push(...batch);if(!live)return;}if(live)setHistory({availableSeasons:seasons.filter(s=>s.status==="ok").length,totalSeasons:8,seasons});})().catch(e=>{if(live)setHistoryError(e instanceof Error?e.message:"Historical archive unavailable")}).finally(()=>{if(live)setHistoryLoading(false)});
    return()=>{live=false};
  },[tab,leagueId]);
  const teams=data?.teams||[], rankings=data?.rankings||[];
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
    {data?.status==="ok"&&!loading&&tab==="HOME"&&<>
      <div className="cards"><div className="card"><b>{teams.length}</b><span className="muted">LEAGUE TEAMS</span></div><div className="card"><b>{data.matchups.length}</b><span className="muted">SCHEDULE ENTRIES</span></div><div className="card"><b>{season}</b><span className="muted">SEASON LOADED</span></div></div>
      <div className="grid" style={{marginTop:16}}>
        <section className="panel"><h2>Standings</h2><table><thead><tr><th>TEAM</th><th>W-L-T</th><th>PF</th><th>PA</th></tr></thead><tbody>{teams.map(t=><tr key={t.id}><td><b>{t.name}</b></td><td>{t.wins}-{t.losses}-{t.ties}</td><td>{t.pointsFor.toFixed(1)}</td><td>{t.pointsAgainst.toFixed(1)}</td></tr>)}</tbody></table></section>
        <section className="panel"><h2>Power index</h2><table><thead><tr><th>#</th><th>TEAM</th><th>SCORE</th></tr></thead><tbody>{rankings.map(t=><tr key={t.id}><td>{t.rank}</td><td>{t.name}</td><td><b>{t.score}</b></td></tr>)}</tbody></table></section>
      </div>
      <section className="panel"><h2>Matchup schedule</h2><div className="pad muted">Imported {data.matchups.length} matchup records. Weekly and playoff views will be built from verified schedule data.</div></section>
    </>}
    {data?.status==="ok"&&!loading&&tab==="POWER RANKINGS"&&<section className="panel"><h2>Weekly power rankings · {season}</h2><div className="pad muted">Current-season power index calculated from the ESPN standings data currently loaded.</div><table><thead><tr><th>RANK</th><th>TEAM</th><th>W-L-T</th><th>POINTS FOR</th><th>INDEX</th></tr></thead><tbody>{rankings.map(t=>{const team=teams.find(x=>x.id===t.id);return <tr key={t.id}><td><b>{t.rank}</b></td><td>{t.name}</td><td>{team?\u0060${team.wins}-${team.losses}-${team.ties}\u0060:"—"}</td><td>{team?team.pointsFor.toFixed(1):"—"}</td><td><b>{t.score}</b></td></tr>})}</tbody></table></section>}
    {data?.status==="ok"&&!loading&&tab==="TEAMS"&&<section className="panel"><h2>League teams · {season}</h2><div className="cards">{teams.map(t=><article className="card" key={t.id}><b>{t.name}</b><span className="muted">{t.wins}-{t.losses}-{t.ties}</span><span className="muted">PF {t.pointsFor.toFixed(1)} · PA {t.pointsAgainst.toFixed(1)}</span></article>)}</div></section>}
    {data?.status==="ok"&&!loading&&tab==="STATISTICS"&&<section className="panel"><h2>Season statistics · {season}</h2><div className="cards"><article className="card"><b>{teams.reduce((v,t)=>v+t.pointsFor,0).toFixed(1)}</b><span className="muted">COMBINED POINTS FOR</span></article><article className="card"><b>{teams.length?Math.max(...teams.map(t=>t.pointsFor)).toFixed(1):"—"}</b><span className="muted">TOP TEAM POINTS FOR</span></article><article className="card"><b>{teams.length?(teams.reduce((v,t)=>v+t.pointsFor,0)/teams.length).toFixed(1):"—"}</b><span className="muted">AVERAGE TEAM POINTS</span></article><article className="card"><b>{data.matchups.length}</b><span className="muted">MATCHUP RECORDS</span></article></div><table><thead><tr><th>TEAM</th><th>POINTS FOR</th><th>POINTS AGAINST</th><th>DIFFERENTIAL</th></tr></thead><tbody>{[...teams].sort((a,b)=>(b.pointsFor-b.pointsAgainst)-(a.pointsFor-a.pointsAgainst)).map(t=><tr key={t.id}><td>{t.name}</td><td>{t.pointsFor.toFixed(1)}</td><td>{t.pointsAgainst.toFixed(1)}</td><td>{(t.pointsFor-t.pointsAgainst).toFixed(1)}</td></tr>)}</tbody></table></section>}
    {data?.status==="ok"&&!loading&&tab==="RECORD BOOK"&&<section className="panel"><h2>Season record book · {season}</h2><div className="pad muted">These are season-to-date team records, not all-time league records. Historical career records will populate after the archive is imported and saved.</div><table><thead><tr><th>RECORD</th><th>TEAM</th><th>VALUE</th></tr></thead><tbody>{teams.length>0&&<><tr><td>Most points for</td><td>{[...teams].sort((a,b)=>b.pointsFor-a.pointsFor)[0].name}</td><td>{Math.max(...teams.map(t=>t.pointsFor)).toFixed(1)}</td></tr><tr><td>Fewest points against</td><td>{[...teams].sort((a,b)=>a.pointsAgainst-b.pointsAgainst)[0].name}</td><td>{Math.min(...teams.map(t=>t.pointsAgainst)).toFixed(1)}</td></tr><tr><td>Best win-loss record</td><td>{[...teams].sort((a,b)=>b.wins-a.wins||a.losses-b.losses)[0].name}</td><td>{[...teams].sort((a,b)=>b.wins-a.wins||a.losses-b.losses)[0].wins}-{[...teams].sort((a,b)=>b.wins-a.wins||a.losses-b.losses)[0].losses}</td></tr></>}</tbody></table></section>}
    {data?.status==="ok"&&!loading&&tab==="AWARDS"&&<section className="panel"><h2>Awards & Hall of Fame</h2><div className="pad muted">The awards archive will be built from verified season and playoff history. No champions or award winners are being guessed or filled with sample data.</div><div className="cards"><article className="card"><b>League MVP</b><span className="muted">Awaiting verified season history</span></article><article className="card"><b>Champion</b><span className="muted">Awaiting verified playoff results</span></article><article className="card"><b>Hall of Fame</b><span className="muted">Career records pending archive import</span></article></div></section>}
    {tab==="HISTORY"&&<section className="panel"><h2>Historical season archive · 2019–2026</h2><div className="pad muted">Checking ESPN availability for each season. Only verified responses are counted; this first pass reads from ESPN and does not yet permanently save the records.</div>{historyLoading&&<div className="pad">Checking eight seasons against ESPN… this can take a little while.</div>}{historyError&&<div className="error">{historyError}</div>}{history&&<><div className="cards"><div className="card"><b>{history.availableSeasons}/{history.totalSeasons}</b><span className="muted">SEASONS AVAILABLE</span></div><div className="card"><b>{history.seasons.reduce((n:number,s:any)=>n+s.teamCount,0)}</b><span className="muted">SEASON-TEAM RECORDS</span></div><div className="card"><b>{history.seasons.reduce((n:number,s:any)=>n+s.matchupCount,0)}</b><span className="muted">SCHEDULE ENTRIES</span></div></div><table><thead><tr><th>SEASON</th><th>STATUS</th><th>TEAMS</th><th>MATCHUPS</th><th>DETAIL</th></tr></thead><tbody>{history.seasons.map((s:any)=><tr key={s.year}><td><b>{s.year}</b></td><td>{s.status==="ok"?"Available":s.status==="auth_required"?"Authentication required":s.status==="not_found"?"Not found":"Unavailable"}</td><td>{s.teamCount}</td><td>{s.matchupCount}</td><td>{s.warnings?.join(" ")||"ESPN response received"}</td></tr>)}</tbody></table></>}</section>}
    <section className="panel"><h2>Archive coverage</h2><div className="pad muted">Target archive: 2019–2026. Open HISTORY to check each season independently. Historical access can vary by season.</div></section>
    <footer className="muted" style={{textAlign:"center",padding:20,fontSize:11}}>LEAGUE DATA IS SHOWN ONLY WHEN RETURNED AND VALIDATED BY ESPN</footer>
  </main>;
}
