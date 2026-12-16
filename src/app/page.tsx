"use client";
import { useEffect, useMemo, useState } from "react";

type Team = { id:number; name:string; abbrev?:string; logo?:string; wins:number; losses:number; ties:number; pointsFor:number; pointsAgainst:number; playoffSeed?:number; finalRank?:number };
type Matchup = { id:number; week:number; homeTeamId:number; awayTeamId:number; homeScore:number; awayScore:number; winner:"HOME"|"AWAY"|"TIE"|"PENDING" };
type League = { name?:string; season:number; status:string; warnings:string[]; teams:Team[]; matchups:Matchup[]; rankings:any[]; fetchedAt?:string };
type Snapshot = { team:Team; wins:number; losses:number; ties:number; pf:number; pa:number; score:number; rank:number; movement:number|null; explanation:string };
const nav=["HOME","POWER RANKINGS","TEAMS","HISTORY","RECORD BOOK","AWARDS","STATISTICS"];
const years=Array.from({length:8},(_,i)=>2019+i);
const fmt=(n:number)=>n.toFixed(1);
function buildWeeklyRankings(teams:Team[], matchups:Matchup[], throughWeek:number):Snapshot[]{
  const stats=new Map<number,{wins:number;losses:number;ties:number;pf:number;pa:number}>();
  teams.forEach(t=>stats.set(t.id,{wins:0,losses:0,ties:0,pf:0,pa:0}));
  matchups.filter(m=>m.week>0&&m.week<=throughWeek&&m.winner!=="PENDING"&&stats.has(m.homeTeamId)&&stats.has(m.awayTeamId)).forEach(m=>{
    const h=stats.get(m.homeTeamId)!;const a=stats.get(m.awayTeamId)!;
    h.pf+=m.homeScore;h.pa+=m.awayScore;a.pf+=m.awayScore;a.pa+=m.homeScore;
    if(m.winner==="TIE"){h.ties++;a.ties++;}else if(m.winner==="HOME"){h.wins++;a.losses++;}else{a.wins++;h.losses++;}
  });
  const rows=teams.map(team=>({team,...stats.get(team.id)!}));
  const range=(values:number[])=>{const lo=Math.min(...values),hi=Math.max(...values);return values.map(v=>hi===lo?50:(v-lo)/(hi-lo)*100);};
  const wp=range(rows.map(r=>r.wins+r.losses+r.ties?(r.wins+r.ties*.5)/(r.wins+r.losses+r.ties):0));
  const pf=range(rows.map(r=>r.pf));const pa=range(rows.map(r=>-r.pa));
  return rows.map((r,i)=>({...r,score:wp[i]*.45+pf[i]*.4+pa[i]*.15,rank:0,movement:null,explanation:`Through week ${throughWeek}: ${r.wins}-${r.losses}-${r.ties}, ${fmt(r.pf)} points scored, ${fmt(r.pa)} allowed.`})).sort((a,b)=>b.score-a.score).map((r,i)=>({...r,rank:i+1,score:Math.round(r.score*10)/10}));
}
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
  const [selectedWeek,setSelectedWeek]=useState(1);
  const [selectedTeamId,setSelectedTeamId]=useState<number|null>(null);
  useEffect(()=>{let live=true;setLoading(true);setError("");setData(null);
    fetch(`/api/leagues/${encodeURIComponent(leagueId)}/${season}`)
      .then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.warnings?.join(" ")||d.error||"ESPN data unavailable");return d})
      .then(d=>{if(live){setData(d);setSelectedWeek(1);setSelectedTeamId(null);}})
      .catch(e=>{if(live)setError(e.message)})
      .finally(()=>{if(live)setLoading(false)});
    return()=>{live=false};
  },[leagueId,season]);
  useEffect(()=>{if(tab!=="HISTORY")return;let live=true;setHistoryLoading(true);setHistoryError("");setHistory(null);
    (async()=>{const seasons:any[]=[];for(let start=2019;start<=2026;start+=2){const batch=await Promise.all([start,start+1].filter(y=>y<=2026).map(async year=>{try{const r=await fetch(`/api/leagues/${encodeURIComponent(leagueId)}/${year}`);const d=await r.json();return {...d,year,status:d.status||(r.ok?"ok":"upstream_error"),teamCount:d.teams?.length||0,matchupCount:d.matchups?.length||0};}catch(e){return {year,status:"upstream_error",teamCount:0,matchupCount:0,warnings:[e instanceof Error?e.message:"Request failed"]};}}));seasons.push(...batch);if(!live)return;}if(live)setHistory({availableSeasons:seasons.filter(s=>s.status==="ok").length,totalSeasons:8,seasons});})().catch(e=>{if(live)setHistoryError(e instanceof Error?e.message:"Historical archive unavailable")}).finally(()=>{if(live)setHistoryLoading(false)});
    return()=>{live=false};
  },[tab,leagueId]);
  const teams=data?.teams||[], rankings=data?.rankings||[], matchups=data?.matchups||[];
  const weeks=useMemo(()=>Array.from(new Set(matchups.map(m=>m.week).filter(w=>Number.isInteger(w)&&w>0))).sort((a,b)=>a-b),[matchups]);
  const currentWeek=weeks.length?Math.min(selectedWeek,weeks[weeks.length-1]):1;
  const weeklyRankings=useMemo(()=>buildWeeklyRankings(teams,matchups,currentWeek),[teams,matchups,currentWeek]);
  const previousRankings=useMemo(()=>currentWeek>1?buildWeeklyRankings(teams,matchups,currentWeek-1):[],[teams,matchups,currentWeek]);
  const weeklyCompleted=matchups.filter(m=>m.week>0&&m.week<=currentWeek&&m.winner!=="PENDING").length;
  const rankedWithMovement=weeklyRankings.map(r=>({...r,movement:currentWeek>1?(previousRankings.find(p=>p.team.id===r.team.id)?.rank??r.rank)-r.rank:null}));
  const selectedTeam=teams.find(t=>t.id===selectedTeamId)||null;
  const teamGames=selectedTeam?matchups.filter(m=>m.homeTeamId===selectedTeam.id||m.awayTeamId===selectedTeam.id).sort((a,b)=>a.week-b.week):[];
  const displayName=data?.name||(leagueId==="91558362"?"KFC North":"Fantasy League");
  const nameParts=displayName.split(" ");const nameLead=nameParts.slice(0,-1).join(" ")||displayName;const nameAccent=nameParts.length>1?nameParts[nameParts.length-1]:"";
  const pages:Record<string,string>={"HOME":"League dashboard","POWER RANKINGS":"Power rankings","TEAMS":"League teams","HISTORY":"Season archive","RECORD BOOK":"All-time record book","AWARDS":"Awards & Hall of Fame","STATISTICS":"League statistics"};
  return <main className="shell">
    <header className="top"><div><div className="brand">{nameLead} <span>{nameAccent}</span></div><div className="tag">FANTASY FOOTBALL LEAGUE</div></div><div className="tag">LEAGUE ID {leagueId}</div></header>
    <nav className="nav">{nav.map(n=><a href="#" key={n} className={tab===n?"active":""} onClick={e=>{e.preventDefault();setTab(n);setSelectedTeamId(null)}}>{n}</a>)}</nav>
    <section className="hero"><div className="eyebrow">THE OFFICIAL HOME OF</div><h1>{nameLead} <span>{nameAccent}</span></h1><div className="tag">LEAGUE HISTORY · POWER RANKINGS · RECORDS · BRAGGING RIGHTS</div></section>
    <div className="panel"><h2>{pages[tab]}</h2><div className="pad controls">
      <label>ESPN league ID <input value={leagueId} onChange={e=>setLeagueId(e.target.value.replace(/\D/g,""))} inputMode="numeric" placeholder="Enter ESPN league ID" /></label>
      <label>Season <select value={season} onChange={e=>setSeason(Number(e.target.value))}>{years.map(y=><option key={y}>{y}</option>)}</select></label>
    </div></div>
    {loading&&<div className="panel"><div className="pad">Connecting to ESPN and loading {season} league data…</div></div>}
    {error&&!loading&&<div className="error"><b>ESPN data could not be verified.</b><p>{error}</p><small>No sample statistics are substituted. Some historical or private leagues may require server-side ESPN authentication.</small></div>}
    {data?.status==="ok"&&!loading&&tab==="HOME"&&<>
      <div className="cards"><div className="card"><b>{teams.length}</b><span className="muted">LEAGUE TEAMS</span></div><div className="card"><b>{matchups.length}</b><span className="muted">SCHEDULE ENTRIES</span></div><div className="card"><b>{season}</b><span className="muted">SEASON LOADED</span></div></div>
      <div className="grid" style={{marginTop:16}}><section className="panel"><h2>Standings</h2><table><thead><tr><th>TEAM</th><th>W-L-T</th><th>PF</th><th>PA</th></tr></thead><tbody>{teams.map(t=><tr key={t.id}><td><b>{t.name}</b></td><td>{t.wins}-{t.losses}-{t.ties}</td><td>{fmt(t.pointsFor)}</td><td>{fmt(t.pointsAgainst)}</td></tr>)}</tbody></table></section><section className="panel"><h2>Power index</h2><table><thead><tr><th>#</th><th>TEAM</th><th>SCORE</th></tr></thead><tbody>{rankings.map(t=><tr key={t.id}><td>{t.rank}</td><td>{t.name}</td><td><b>{t.score}</b></td></tr>)}</tbody></table></section></div>
      <section className="panel"><h2>Matchup schedule</h2><div className="pad muted">Imported {matchups.length} matchup records. Select Power Rankings to explore weekly performance.</div></section>
    </>}
    {data?.status==="ok"&&!loading&&tab==="POWER RANKINGS"&&<section className="panel">
      <h2>Weekly power rankings · {season}</h2>
      <div className="pad controls"><label>Rankings through week <select value={currentWeek} onChange={e=>setSelectedWeek(Number(e.target.value))}>{weeks.map(w=><option key={w} value={w}>Week {w}</option>)}</select></label><div className="muted">Based on completed matchups through the selected week.</div></div>
      <div className="cards"><article className="card"><b>{currentWeek}</b><span className="muted">WEEK SELECTED</span></article><article className="card"><b>{weeklyCompleted}</b><span className="muted">COMPLETED MATCHUPS THROUGH WEEK</span></article><article className="card"><b>{weeklyRankings.length}</b><span className="muted">TEAMS RANKED</span></article></div>
      {weeklyCompleted===0?<div className="pad muted">No completed matchup scores were returned for this week yet. Rankings will appear once ESPN supplies completed results.</div>:<><table><thead><tr><th>RANK</th><th>TEAM</th><th>W-L-T</th><th>PF</th><th>PA</th><th>INDEX</th><th>MOVE</th></tr></thead><tbody>{rankedWithMovement.map(r=><tr key={r.team.id}><td><b>{r.rank}</b></td><td>{r.team.name}</td><td>{r.wins}-{r.losses}-{r.ties}</td><td>{fmt(r.pf)}</td><td>{fmt(r.pa)}</td><td><b>{r.score.toFixed(1)}</b></td><td>{r.movement===null?"—":r.movement>0?`↑ ${r.movement}`:r.movement<0?`↓ ${Math.abs(r.movement)}`:"—"}</td></tr>)}</tbody></table><div className="pad muted">Ranking model: 45% win percentage, 40% points scored, 15% points allowed. Movement compares this cumulative ranking with the prior week.</div><div className="pad"><h3>Ranking notes</h3>{rankedWithMovement.map(r=><p key={r.team.id} className="muted"><b>{r.rank}. {r.team.name}:</b> {r.explanation}</p>)}</div></>}
    </section>}
    {data?.status==="ok"&&!loading&&tab==="TEAMS"&&<section className="panel"><h2>{selectedTeam?selectedTeam.name:`League teams · ${season}`}</h2>
      {selectedTeam?<><div className="pad"><button className="secondary" onClick={()=>setSelectedTeamId(null)}>← Back to all teams</button></div><div className="cards"><article className="card"><b>{selectedTeam.wins}-{selectedTeam.losses}-{selectedTeam.ties}</b><span className="muted">SEASON RECORD</span></article><article className="card"><b>{fmt(selectedTeam.pointsFor)}</b><span className="muted">POINTS FOR</span></article><article className="card"><b>{fmt(selectedTeam.pointsAgainst)}</b><span className="muted">POINTS AGAINST</span></article><article className="card"><b>{fmt(selectedTeam.pointsFor-selectedTeam.pointsAgainst)}</b><span className="muted">POINT DIFFERENTIAL</span></article></div><h2>Head-to-head & weekly results</h2>{teamGames.length===0?<div className="pad muted">No schedule results were returned for this team.</div>:<table><thead><tr><th>WEEK</th><th>OPPONENT</th><th>RESULT</th><th>SCORE</th></tr></thead><tbody>{teamGames.map(m=>{const home=m.homeTeamId===selectedTeam.id;const opponent=teams.find(t=>t.id===(home?m.awayTeamId:m.homeTeamId));const own=home?m.homeScore:m.awayScore;const against=home?m.awayScore:m.homeScore;const won=m.winner===(home?"HOME":"AWAY");const result=m.winner==="PENDING"?"Pending":m.winner==="TIE"?"Tie":won?"Win":"Loss";return <tr key={m.id}><td>{m.week}</td><td>{opponent?.name||"Unknown opponent"}</td><td>{result}</td><td>{fmt(own)} – {fmt(against)}</td></tr>})}</tbody></table>}</>:<><div className="pad muted">Select a team to open its season profile, scoring totals, and head-to-head results.</div><div className="cards team-cards">{teams.map(t=><button className="card team-card" key={t.id} onClick={()=>setSelectedTeamId(t.id)}><b>{t.name}</b><span className="muted">{t.wins}-{t.losses}-{t.ties}</span><span className="muted">PF {fmt(t.pointsFor)} · PA {fmt(t.pointsAgainst)}</span><span className="team-link">VIEW TEAM PROFILE →</span></button>)}</div></>}
    </section>}
    {data?.status==="ok"&&!loading&&tab==="STATISTICS"&&<section className="panel"><h2>Season statistics · {season}</h2><div className="cards"><article className="card"><b>{fmt(teams.reduce((v,t)=>v+t.pointsFor,0))}</b><span className="muted">COMBINED POINTS FOR</span></article><article className="card"><b>{teams.length?fmt(Math.max(...teams.map(t=>t.pointsFor))):"—"}</b><span className="muted">TOP TEAM POINTS FOR</span></article><article className="card"><b>{teams.length?fmt(teams.reduce((v,t)=>v+t.pointsFor,0)/teams.length):"—"}</b><span className="muted">AVERAGE TEAM POINTS</span></article><article className="card"><b>{matchups.length}</b><span className="muted">MATCHUP RECORDS</span></article></div><table><thead><tr><th>TEAM</th><th>POINTS FOR</th><th>POINTS AGAINST</th><th>DIFFERENTIAL</th></tr></thead><tbody>{[...teams].sort((a,b)=>(b.pointsFor-b.pointsAgainst)-(a.pointsFor-a.pointsAgainst)).map(t=><tr key={t.id}><td>{t.name}</td><td>{fmt(t.pointsFor)}</td><td>{fmt(t.pointsAgainst)}</td><td>{fmt(t.pointsFor-t.pointsAgainst)}</td></tr>)}</tbody></table></section>}
    {data?.status==="ok"&&!loading&&tab==="RECORD BOOK"&&<section className="panel"><h2>Season record book · {season}</h2><div className="pad muted">These are season-to-date team records, not all-time league records. Historical career records will populate after the archive is imported and saved.</div><table><thead><tr><th>RECORD</th><th>TEAM</th><th>VALUE</th></tr></thead><tbody>{teams.length>0&&<><tr><td>Most points for</td><td>{[...teams].sort((a,b)=>b.pointsFor-a.pointsFor)[0].name}</td><td>{fmt(Math.max(...teams.map(t=>t.pointsFor)))}</td></tr><tr><td>Fewest points against</td><td>{[...teams].sort((a,b)=>a.pointsAgainst-b.pointsAgainst)[0].name}</td><td>{fmt(Math.min(...teams.map(t=>t.pointsAgainst)))}</td></tr><tr><td>Best win-loss record</td><td>{[...teams].sort((a,b)=>b.wins-a.wins||a.losses-b.losses)[0].name}</td><td>{[...teams].sort((a,b)=>b.wins-a.wins||a.losses-b.losses)[0].wins}-{[...teams].sort((a,b)=>b.wins-a.wins||a.losses-b.losses)[0].losses}</td></tr></>}</tbody></table></section>}
    {data?.status==="ok"&&!loading&&tab==="AWARDS"&&<section className="panel"><h2>Awards & Hall of Fame</h2><div className="pad muted">The awards archive will be built from verified season and playoff history. No champions or award winners are being guessed or filled with sample data.</div><div className="cards"><article className="card"><b>League MVP</b><span className="muted">Awaiting verified season history</span></article><article className="card"><b>Champion</b><span className="muted">Awaiting verified playoff results</span></article><article className="card"><b>Hall of Fame</b><span className="muted">Career records pending archive import</span></article></div></section>}
    {tab==="HISTORY"&&<section className="panel"><h2>Historical season archive · 2019–2026</h2><div className="pad muted">Checking ESPN availability for each season. Only verified responses are counted; this first pass reads from ESPN and does not yet permanently save the records.</div>{historyLoading&&<div className="pad">Checking eight seasons against ESPN… this can take a little while.</div>}{historyError&&<div className="error">{historyError}</div>}{history&&<><div className="cards"><div className="card"><b>{history.availableSeasons}/{history.totalSeasons}</b><span className="muted">SEASONS AVAILABLE</span></div><div className="card"><b>{history.seasons.reduce((n:number,s:any)=>n+s.teamCount,0)}</b><span className="muted">SEASON-TEAM RECORDS</span></div><div className="card"><b>{history.seasons.reduce((n:number,s:any)=>n+s.matchupCount,0)}</b><span className="muted">SCHEDULE ENTRIES</span></div></div><table><thead><tr><th>SEASON</th><th>STATUS</th><th>TEAMS</th><th>MATCHUPS</th><th>DETAIL</th></tr></thead><tbody>{history.seasons.map((s:any)=><tr key={s.year}><td><b>{s.year}</b></td><td>{s.status==="ok"?"Available":s.status==="auth_required"?"Authentication required":s.status==="not_found"?"Not found":"Unavailable"}</td><td>{s.teamCount}</td><td>{s.matchupCount}</td><td>{s.warnings?.join(" ")||"ESPN response received"}</td></tr>)}</tbody></table></>}</section>}
    <section className="panel"><h2>Archive coverage</h2><div className="pad muted">Target archive: 2019–2026. Open HISTORY to check each season independently. Historical access can vary by season.</div></section>
    <footer className="muted" style={{textAlign:"center",padding:20,fontSize:11}}>LEAGUE DATA IS SHOWN ONLY WHEN RETURNED AND VALIDATED BY ESPN</footer>
  </main>;
}
