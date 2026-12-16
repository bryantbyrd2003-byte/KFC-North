"use client";
import { useEffect, useMemo, useState } from "react";

type Team = { id:number; name:string; abbrev?:string; logo?:string; ownerName?:string; ownerIds:string[]; wins:number; losses:number; ties:number; pointsFor:number; pointsAgainst:number; playoffSeed?:number; finalRank?:number };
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
  const [teamArchive,setTeamArchive]=useState<any[]>([]);
  const [teamArchiveLoading,setTeamArchiveLoading]=useState(false);
  const [career,setCareer]=useState<any|null>(null);
  const [careerLoading,setCareerLoading]=useState(false);
  const [careerError,setCareerError]=useState("");
  const [awardArchive,setAwardArchive]=useState<any|null>(null);
  const [awardLoading,setAwardLoading]=useState(false);
  const [awardError,setAwardError]=useState("");
  const [selectedManagerId,setSelectedManagerId]=useState("");
  const [customAwards,setCustomAwards]=useState<any[]>([]);
  const [customAwardTitle,setCustomAwardTitle]=useState("");
  const [customAwardRecipient,setCustomAwardRecipient]=useState("");
  const [customAwardNote,setCustomAwardNote]=useState("");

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
  useEffect(()=>{if(tab!=="RECORD BOOK")return;let live=true;setCareerLoading(true);setCareerError("");setCareer(null);fetch("/api/leagues/"+encodeURIComponent(leagueId)+"/history").then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Career history unavailable");return d;}).then(d=>{if(live)setCareer(d)}).catch(e=>{if(live)setCareerError(e instanceof Error?e.message:"Career history unavailable")}).finally(()=>{if(live)setCareerLoading(false)});return()=>{live=false};},[tab,leagueId]);
  useEffect(()=>{if(tab!=="TEAMS"||selectedTeamId===null||data?.status!=="ok")return;let live=true;setTeamArchiveLoading(true);setTeamArchive([]);const selected=data.teams.find(t=>t.id===selectedTeamId);if(!selected){setTeamArchiveLoading(false);return;}Promise.all(years.filter(y=>y!==season).map(async year=>{try{const r=await fetch("/api/leagues/"+encodeURIComponent(leagueId)+"/"+year);if(!r.ok)return null;const d=await r.json();if(d.status!=="ok")return null;const selectedOwners=new Set((selected.ownerIds||[]).map(id=>String(id)));const match=d.teams?.find((t:Team)=>(t.ownerIds||[]).some(id=>selectedOwners.has(String(id))))||null;return match?{year,team:match}:null;}catch{return null;}})).then(rows=>{if(live)setTeamArchive(rows.filter(Boolean).sort((a:any,b:any)=>a.year-b.year));}).finally(()=>{if(live)setTeamArchiveLoading(false)});return()=>{live=false};},[tab,selectedTeamId,leagueId,season,data]);

  useEffect(()=>{if(tab!=="AWARDS")return;let live=true;setAwardLoading(true);setAwardError("");setAwardArchive(null);
    fetch("/api/leagues/"+encodeURIComponent(leagueId)+"/awards").then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Awards archive unavailable");return d;}).then(d=>{if(live){setAwardArchive(d);if(!selectedManagerId&&d.trophyCase?.length)setSelectedManagerId(d.trophyCase[0].id);}}).catch(e=>{if(live)setAwardError(e instanceof Error?e.message:"Awards archive unavailable")}).finally(()=>{if(live)setAwardLoading(false)});
    try{const saved=localStorage.getItem("kfc-north-custom-awards-"+leagueId);setCustomAwards(saved?JSON.parse(saved):[]);}catch{setCustomAwards([]);}
    return()=>{live=false};
  },[tab,leagueId]);
  const teams=data?.teams||[], rankings=data?.rankings||[], matchups=data?.matchups||[];
  const weeks=useMemo(()=>Array.from(new Set(matchups.map(m=>m.week).filter(w=>Number.isInteger(w)&&w>0))).sort((a,b)=>a-b),[matchups]);
  const currentWeek=weeks.length?Math.min(selectedWeek,weeks[weeks.length-1]):1;
  const weeklyRankings=useMemo(()=>buildWeeklyRankings(teams,matchups,currentWeek),[teams,matchups,currentWeek]);
  const previousRankings=useMemo(()=>currentWeek>1?buildWeeklyRankings(teams,matchups,currentWeek-1):[],[teams,matchups,currentWeek]);
  const weeklyCompleted=matchups.filter(m=>m.week>0&&m.week<=currentWeek&&m.winner!=="PENDING").length;
  const rankedWithMovement=weeklyRankings.map(r=>({...r,movement:currentWeek>1?(previousRankings.find(p=>p.team.id===r.team.id)?.rank??r.rank)-r.rank:null}));
  const biggestRiser=[...rankedWithMovement].sort((a,b)=>(b.movement??0)-(a.movement??0))[0];
  const biggestSlide=[...rankedWithMovement].sort((a,b)=>(a.movement??0)-(b.movement??0))[0];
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
      {weeklyCompleted===0?<div className="pad muted">No completed matchup scores were returned for this week yet. Rankings will appear once ESPN supplies completed results.</div>:<><table><thead><tr><th>RANK</th><th>TEAM</th><th>W-L-T</th><th>PF</th><th>PA</th><th>INDEX</th><th>MOVE</th></tr></thead><tbody>{rankedWithMovement.map(r=><tr key={r.team.id}><td><b>{r.rank}</b></td><td>{r.team.name}</td><td>{r.wins}-{r.losses}-{r.ties}</td><td>{fmt(r.pf)}</td><td>{fmt(r.pa)}</td><td><b>{r.score.toFixed(1)}</b></td><td>{r.movement===null?"—":r.movement>0?`↑ ${r.movement}`:r.movement<0?`↓ ${Math.abs(r.movement)}`:"—"}</td></tr>)}</tbody></table><div className="pad muted">Ranking model: 45% win percentage, 40% points scored, 15% points allowed. Movement compares this cumulative ranking with the prior week.</div><div className="editorial pad"><div className="editorial-kicker">THE WEEKLY HUDDLE · WEEK {currentWeek}</div><h3>{rankedWithMovement[0]?.team.name||"League"} sits atop the power board</h3><p className="muted">The top spot belongs to the team combining results and scoring most effectively through Week {currentWeek}. The index weighs winning percentage, points scored, and points allowed.</p><div className="cards editorial-cards"><article className="card"><b>{rankedWithMovement[0]?.team.name||"—"}</b><span className="muted">POWER RANKINGS LEADER</span></article><article className="card"><b>{biggestRiser && biggestRiser.movement!==null && biggestRiser.movement>0?biggestRiser.team.name:"—"}</b><span className="muted">BIGGEST RISER</span></article><article className="card"><b>{biggestSlide && biggestSlide.movement!==null && biggestSlide.movement<0?biggestSlide.team.name:"—"}</b><span className="muted">BIGGEST SLIDE</span></article></div><h3>Rank-by-rank breakdown</h3>{rankedWithMovement.map(r=><p key={r.team.id} className="muted"><b>{r.rank}. {r.team.name}</b> — {r.explanation} {r.movement===null?"":r.movement>0?" Up "+r.movement+" place"+(r.movement===1?"":"s")+" from last week.":r.movement<0?" Down "+Math.abs(r.movement)+" place"+(r.movement===-1?"":"s")+" from last week.":" Holds position."}</p>)}</div></>}
    </section>}
    {data?.status==="ok"&&!loading&&tab==="TEAMS"&&<section className="panel"><h2>{selectedTeam?selectedTeam.name:`League teams · ${season}`}</h2>
      {selectedTeam?<><div className="pad"><button className="secondary" onClick={()=>setSelectedTeamId(null)}>← Back to all teams</button></div><div className="pad team-identity"><div className="eyebrow">FRANCHISE PROFILE</div><h3>{selectedTeam.name}</h3><p className="muted">{selectedTeam.ownerName?`Manager: ${selectedTeam.ownerName}`:"Manager information was not supplied by ESPN for this team."}</p></div><div className="cards"><article className="card"><b>{selectedTeam.wins}-{selectedTeam.losses}-{selectedTeam.ties}</b><span className="muted">SEASON RECORD</span></article><article className="card"><b>{fmt(selectedTeam.pointsFor)}</b><span className="muted">POINTS FOR</span></article><article className="card"><b>{fmt(selectedTeam.pointsAgainst)}</b><span className="muted">POINTS AGAINST</span></article><article className="card"><b>{fmt(selectedTeam.pointsFor-selectedTeam.pointsAgainst)}</b><span className="muted">POINT DIFFERENTIAL</span></article></div><section className="archive-block"><h2>Franchise season archive</h2><div className="pad muted">{teamArchiveLoading?"Checking previous seasons for this franchise…":"Verified seasons are matched by ESPN manager identity when available, with team-name matching as a fallback."}</div>{teamArchive.length>0?<table><thead><tr><th>SEASON</th><th>TEAM</th><th>W-L-T</th><th>POINTS FOR</th><th>POINTS AGAINST</th></tr></thead><tbody>{teamArchive.map((row:any)=><tr key={row.year}><td>{row.year}</td><td>{row.team.name}</td><td>{row.team.wins}-{row.team.losses}-{row.team.ties}</td><td>{fmt(row.team.pointsFor)}</td><td>{fmt(row.team.pointsAgainst)}</td></tr>)}</tbody></table>:!teamArchiveLoading?<div className="pad muted">No earlier seasons could be confidently matched to this franchise. Historical records are left blank rather than guessed.</div>:null}</section><h2>Head-to-head & weekly results</h2>{teamGames.length===0?<div className="pad muted">No schedule results were returned for this team.</div>:<table><thead><tr><th>WEEK</th><th>OPPONENT</th><th>RESULT</th><th>SCORE</th></tr></thead><tbody>{teamGames.map(m=>{const home=m.homeTeamId===selectedTeam.id;const opponent=teams.find(t=>t.id===(home?m.awayTeamId:m.homeTeamId));const own=home?m.homeScore:m.awayScore;const against=home?m.awayScore:m.homeScore;const won=m.winner===(home?"HOME":"AWAY");const result=m.winner==="PENDING"?"Pending":m.winner==="TIE"?"Tie":won?"Win":"Loss";return <tr key={m.id}><td>{m.week}</td><td>{opponent?.name||"Unknown opponent"}</td><td>{result}</td><td>{fmt(own)} – {fmt(against)}</td></tr>})}</tbody></table>}</>:<><div className="pad muted">Select a team to open its season profile, scoring totals, and head-to-head results.</div><div className="cards team-cards">{teams.map(t=><button className="card team-card" key={t.id} onClick={()=>setSelectedTeamId(t.id)}><b>{t.name}</b><span className="muted">{t.wins}-{t.losses}-{t.ties}</span><span className="muted">PF {fmt(t.pointsFor)} · PA {fmt(t.pointsAgainst)}</span><span className="team-link">VIEW TEAM PROFILE →</span></button>)}</div></>}
    </section>}
    {data?.status==="ok"&&!loading&&tab==="STATISTICS"&&<section className="panel"><h2>Season statistics · {season}</h2><div className="cards"><article className="card"><b>{fmt(teams.reduce((v,t)=>v+t.pointsFor,0))}</b><span className="muted">COMBINED POINTS FOR</span></article><article className="card"><b>{teams.length?fmt(Math.max(...teams.map(t=>t.pointsFor))):"—"}</b><span className="muted">TOP TEAM POINTS FOR</span></article><article className="card"><b>{teams.length?fmt(teams.reduce((v,t)=>v+t.pointsFor,0)/teams.length):"—"}</b><span className="muted">AVERAGE TEAM POINTS</span></article><article className="card"><b>{matchups.length}</b><span className="muted">MATCHUP RECORDS</span></article></div><table><thead><tr><th>TEAM</th><th>POINTS FOR</th><th>POINTS AGAINST</th><th>DIFFERENTIAL</th></tr></thead><tbody>{[...teams].sort((a,b)=>(b.pointsFor-b.pointsAgainst)-(a.pointsFor-a.pointsAgainst)).map(t=><tr key={t.id}><td>{t.name}</td><td>{fmt(t.pointsFor)}</td><td>{fmt(t.pointsAgainst)}</td><td>{fmt(t.pointsFor-t.pointsAgainst)}</td></tr>)}</tbody></table></section>}
    {data?.status==="ok"&&!loading&&tab==="RECORD BOOK"&&<section className="panel"><h2>All-time record book · 2019–2026</h2><div className="pad muted">Career records are calculated from verified ESPN season data. Manager records are linked by ESPN manager identity across seasons, not by team name alone.</div>{careerLoading&&<div className="pad">Building the all-time record book from eight seasons…</div>}{careerError&&<div className="error">{careerError}</div>}{career&&<><div className="cards"><article className="card"><b>{career.seasonsLoaded}/8</b><span className="muted">SEASONS VERIFIED</span></article><article className="card"><b>{career.managers.length}</b><span className="muted">MANAGERS IDENTIFIED</span></article><article className="card"><b>{career.headToHead.length}</b><span className="muted">HEAD-TO-HEAD RIVALRIES</span></article></div><h2>Career manager leaderboard</h2><table><thead><tr><th>RANK</th><th>MANAGER</th><th>TEAM NAMES USED</th><th>W-L-T</th><th>WIN %</th><th>POINTS FOR</th><th>SEASONS</th></tr></thead><tbody>{career.managers.map((m:any,i:number)=><tr key={m.id}><td>{i+1}</td><td><b>{m.name}</b></td><td>{m.teamNameHistory?.length?m.teamNameHistory.map((entry:any)=><div key={entry.teamName}><b>{entry.teamName}</b> <span className="muted">({entry.seasons.join(", ")})</span></div>):"—"}</td><td>{m.wins}-{m.losses}-{m.ties}</td><td>{(m.winPct*100).toFixed(1)}%</td><td>{fmt(m.pointsFor)}</td><td>{m.seasons}</td></tr>)}</tbody></table><h2>All-time scoring leaders</h2><table><thead><tr><th>MANAGER</th><th>CAREER POINTS FOR</th><th>POINTS AGAINST</th><th>DIFFERENTIAL</th></tr></thead><tbody>{career.scoringLeaders.map((m:any)=><tr key={m.id}><td>{m.name}</td><td>{fmt(m.pointsFor)}</td><td>{fmt(m.pointsAgainst)}</td><td>{fmt(m.pointsFor-m.pointsAgainst)}</td></tr>)}</tbody></table><h2>Head-to-head rivalry records</h2>{career.headToHead.length?<table><thead><tr><th>MANAGER</th><th>W-L-T</th><th>MANAGER</th><th>MATCHUPS</th></tr></thead><tbody>{career.headToHead.map((h:any)=><tr key={h.key}><td>{h.managerA}</td><td>{h.winsA}-{h.winsB}-{h.ties}</td><td>{h.managerB}</td><td>{h.games}</td></tr>)}</tbody></table>:<div className="pad muted">No manager-to-manager matchup history could be linked confidently from ESPN owner IDs.</div>}<div className="pad muted">Coverage: {career.coverage.map((s:any)=>s.year+ (s.status==="ok"?" ✓":" unavailable")).join(" · ")}. Records include only successfully retrieved seasons and matchup scores.</div></>}</section>}
    {data?.status==="ok"&&!loading&&tab==="AWARDS"&&<section className="panel awards-page">
      <h2>Awards & Hall of Fame · Trophy Room</h2>
      <div className="pad muted">Awards are calculated from successfully retrieved ESPN season and matchup data. Missing seasons and playoff placements remain unawarded rather than guessed.</div>
      {awardLoading&&<div className="pad">Building the 2019–2026 awards archive…</div>}
      {awardError&&<div className="error">{awardError}</div>}
      {awardArchive&&<>
        <div className="cards">
          <article className="card"><b>{awardArchive.seasonsLoaded}/8</b><span className="muted">SEASONS VERIFIED</span></article>
          <article className="card"><b>{awardArchive.awards.filter((a:any)=>a.category==="annual").length}</b><span className="muted">ANNUAL AWARDS</span></article>
          <article className="card"><b>{awardArchive.awards.filter((a:any)=>a.category==="weekly").length}</b><span className="muted">WEEKLY AWARDS</span></article>
        </div>
        <div className="archive-block">
          <h2>Season award archive</h2>
          <div className="pad controls"><label>Browse season <select value={season} onChange={e=>setSeason(Number(e.target.value))}>{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label><span className="muted">Season awards are separated from weekly awards.</span></div>
          <h3 className="pad">Annual honors · {season}</h3>
          {awardArchive.awards.filter((a:any)=>a.year===season&&a.category==="annual").length?<div className="cards award-cards">{awardArchive.awards.filter((a:any)=>a.year===season&&a.category==="annual").map((a:any)=><article className="card award-card" key={a.id}><span className="award-season">{a.year} SEASON</span><b>{a.title}</b><strong>{a.recipient}</strong><span className="muted">{a.teamName}</span><small>{a.detail}</small></article>)}</div>:<div className="pad muted">No annual awards can be verified for {season}. Check the coverage table below.</div>}
          <h3 className="pad">Weekly honors · {season}</h3>
          {awardArchive.awards.filter((a:any)=>a.year===season&&a.category==="weekly").length?<table><thead><tr><th>AWARD</th><th>MANAGER</th><th>TEAM</th><th>WHY THEY WON</th></tr></thead><tbody>{awardArchive.awards.filter((a:any)=>a.year===season&&a.category==="weekly").map((a:any)=><tr key={a.id}><td><b>{a.title}</b></td><td>{a.recipient}</td><td>{a.teamName}</td><td>{a.detail}</td></tr>)}</tbody></table>:<div className="pad muted">No completed weekly matchups were returned for this season.</div>}
          <h3 className="pad">Statistical fun awards · {season}</h3>
          {awardArchive.awards.filter((a:any)=>a.year===season&&a.category==="fun").length?<div className="cards award-cards">{awardArchive.awards.filter((a:any)=>a.year===season&&a.category==="fun").map((a:any)=><article className="card award-card" key={a.id}><span className="award-season">{a.year} SEASON</span><b>{a.title}</b><strong>{a.recipient}</strong><span className="muted">{a.teamName}</span><small>{a.detail}</small></article>)}</div>:<div className="pad muted">No statistical fun awards met their eligibility rules for {season}.</div>}
        </div>
        <div className="archive-block trophy-room">
          <h2>🏆 KFC North Trophy Case</h2>
          <div className="pad muted">Every manager's career collection, built from the seasons ESPN successfully returned. Select a manager to inspect their awards and career totals.</div>
          <div className="pad controls"><label>Manager profile <select value={selectedManagerId} onChange={e=>setSelectedManagerId(e.target.value)}><option value="">Select a manager</option>{awardArchive.trophyCase.map((m:any)=><option key={m.id} value={m.id}>{m.name} · {m.championships} titles · {m.awards.length} awards</option>)}</select></label></div>
          {(()=>{const m=awardArchive.trophyCase.find((x:any)=>x.id===selectedManagerId)||awardArchive.trophyCase[0];return m?<><div className="trophy-profile"><div className="eyebrow">MANAGER CAREER COLLECTION</div><h3>{m.name}</h3><p className="muted">Team names: {m.teamNames.join(" · ")||"No team names returned"}</p><div className="cards"><article className="card"><b>{m.championships}</b><span className="muted">CHAMPIONSHIPS</span></article><article className="card"><b>{m.awards.length}</b><span className="muted">TOTAL AWARDS</span></article><article className="card"><b>{m.wins}-{m.losses}-{m.ties}</b><span className="muted">CAREER RECORD</span></article><article className="card"><b>{(m.winPct*100).toFixed(1)}%</b><span className="muted">WIN PERCENTAGE</span></article><article className="card"><b>{m.pointsFor.toFixed(1)}</b><span className="muted">CAREER POINTS FOR</span></article><article className="card"><b>{m.seasons.length}</b><span className="muted">SEASONS PLAYED</span></article></div></div><h3 className="pad">Trophy shelf</h3>{m.awards.length?<div className="cards award-cards">{m.awards.slice().sort((a:any,b:any)=>b.year-a.year).map((a:any,i:number)=><article className="card award-card trophy-item" key={a.year+"-"+a.title+"-"+i}><span className="award-season">{a.year}</span><b>{a.title}</b><small>{a.detail}</small></article>)}</div>:<div className="pad muted">No awards could be verified for this manager in the available seasons.</div>}</>:<div className="pad muted">No manager identities could be linked from the available ESPN data.</div>})()}
        </div>
        <div className="archive-block">
          <h2>Commissioner-selected fun awards</h2>
          <div className="pad muted">Add the league's memorable moments here. These entries are saved in this browser for this league only; shared, multi-device commissioner storage will be connected when league accounts and database permissions are implemented.</div>
          <form className="commissioner-form" onSubmit={e=>{e.preventDefault();if(!customAwardTitle.trim()||!customAwardRecipient.trim())return;const item={id:Date.now().toString(),year:season,title:customAwardTitle.trim(),recipient:customAwardRecipient.trim(),note:customAwardNote.trim()};const next=[...customAwards,item];setCustomAwards(next);try{localStorage.setItem("kfc-north-custom-awards-"+leagueId,JSON.stringify(next));}catch{}setCustomAwardTitle("");setCustomAwardRecipient("");setCustomAwardNote("");}}>
            <label>Award name<input value={customAwardTitle} onChange={e=>setCustomAwardTitle(e.target.value)} placeholder="e.g. Trade Machine" required /></label>
            <label>Recipient<input value={customAwardRecipient} onChange={e=>setCustomAwardRecipient(e.target.value)} placeholder="Manager name" required /></label>
            <label>Story / reason<textarea value={customAwardNote} onChange={e=>setCustomAwardNote(e.target.value)} placeholder="What happened this season?" rows={3}/></label>
            <button className="secondary" type="submit">＋ Add custom award for {season}</button>
          </form>
          {customAwards.filter((a:any)=>a.year===season).length?<table><thead><tr><th>AWARD</th><th>RECIPIENT</th><th>STORY</th><th></th></tr></thead><tbody>{customAwards.filter((a:any)=>a.year===season).map((a:any)=><tr key={a.id}><td><b>{a.title}</b></td><td>{a.recipient}</td><td>{a.note||"—"}</td><td><button className="secondary" type="button" onClick={()=>{const next=customAwards.filter((x:any)=>x.id!==a.id);setCustomAwards(next);try{localStorage.setItem("kfc-north-custom-awards-"+leagueId,JSON.stringify(next));}catch{}}}>Remove</button></td></tr>)}</tbody></table>:<div className="pad muted">No custom awards have been added for {season} yet.</div>}
        </div>
        <div className="archive-block">
          <h2>Archive coverage & calculation notes</h2>
          <table><thead><tr><th>SEASON</th><th>STATUS</th><th>DETAIL</th></tr></thead><tbody>{awardArchive.coverage.map((s:any)=><tr key={s.year}><td>{s.year}</td><td>{s.status==="ok"?"Verified":s.status==="auth_required"?"Authentication required":s.status==="not_found"?"Not found":"Unavailable"}</td><td>{s.warning||"ESPN season data received."}</td></tr>)}</tbody></table>
          <div className="pad muted">MVP formula: 45% winning percentage, 45% points scored, 10% point differential, normalized within each season. Regular-season champion uses winning percentage, then wins, then points scored. Weekly awards use completed ESPN matchup scores. League Champion is shown only when ESPN supplies finalRank = 1. Trade Machine, Waiver Wizard, Choke Artist and other narrative awards remain commissioner-selected rather than guessed from incomplete data.</div>
        </div>
      </>}
    </section>}
    {tab==="HISTORY"&&<section className="panel"><h2>Historical season archive · 2019–2026</h2><div className="pad muted">Checking ESPN availability for each season. Only verified responses are counted; this first pass reads from ESPN and does not yet permanently save the records.</div>{historyLoading&&<div className="pad">Checking eight seasons against ESPN… this can take a little while.</div>}{historyError&&<div className="error">{historyError}</div>}{history&&<><div className="cards"><div className="card"><b>{history.availableSeasons}/{history.totalSeasons}</b><span className="muted">SEASONS AVAILABLE</span></div><div className="card"><b>{history.seasons.reduce((n:number,s:any)=>n+s.teamCount,0)}</b><span className="muted">SEASON-TEAM RECORDS</span></div><div className="card"><b>{history.seasons.reduce((n:number,s:any)=>n+s.matchupCount,0)}</b><span className="muted">SCHEDULE ENTRIES</span></div></div><table><thead><tr><th>SEASON</th><th>STATUS</th><th>TEAMS</th><th>MATCHUPS</th><th>DETAIL</th></tr></thead><tbody>{history.seasons.map((s:any)=><tr key={s.year}><td><b>{s.year}</b></td><td>{s.status==="ok"?"Available":s.status==="auth_required"?"Authentication required":s.status==="not_found"?"Not found":"Unavailable"}</td><td>{s.teamCount}</td><td>{s.matchupCount}</td><td>{s.warnings?.join(" ")||"ESPN response received"}</td></tr>)}</tbody></table></>}</section>}
    <section className="panel"><h2>Archive coverage</h2><div className="pad muted">Target archive: 2019–2026. Open HISTORY to check each season independently. Historical access can vary by season.</div></section>
    <footer className="muted" style={{textAlign:"center",padding:20,fontSize:11}}>LEAGUE DATA IS SHOWN ONLY WHEN RETURNED AND VALIDATED BY ESPN</footer>
  </main>;
}
