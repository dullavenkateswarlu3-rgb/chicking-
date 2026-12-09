import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Clock3, LogIn, LogOut, Users, CalendarDays, ShieldCheck, RefreshCw, Download, Plus, Wallet, UtensilsCrossed } from "lucide-react";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;
const money = n => new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(Number(n||0));
const dateText = d => new Date(d).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"});
const duration = (a,b) => Math.max(0,(new Date(b||Date.now())-new Date(a))/3600000);

export default function App(){
  const [session,setSession]=useState(null), [profile,setProfile]=useState(null), [active,setActive]=useState(null);
  const [entries,setEntries]=useState([]), [staff,setStaff]=useState([]), [tab,setTab]=useState("overview");
  const [email,setEmail]=useState(""), [password,setPassword]=useState(""), [busy,setBusy]=useState(false), [message,setMessage]=useState("");
  const [newEmail,setNewEmail]=useState(""), [newName,setNewName]=useState(""), [newRate,setNewRate]=useState("12.21");
  const configured=!!supabase;
  useEffect(()=>{ if(!supabase)return; supabase.auth.getSession().then(({data})=>setSession(data.session)); const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s)); return ()=>subscription.unsubscribe(); },[]);
  useEffect(()=>{ if(session) load(); else {setProfile(null);setEntries([]);setStaff([]);} },[session]);
  async function load(){
    const {data:p,error:pe}=await supabase.from("profiles").select("*").eq("id",session.user.id).single();
    if(pe){setMessage(pe.message);return;} setProfile(p);
    const {data:e,error:ee}=await supabase.from("time_entries").select("*").order("clock_in",{ascending:false}).limit(500);
    if(ee)setMessage(ee.message); else setEntries(e||[]);
    if(p.role==="manager"){const {data:s,error:se}=await supabase.from("profiles").select("*").order("full_name"); if(se)setMessage(se.message); else setStaff(s||[]);}
  }
  async function signIn(ev){ev.preventDefault();setBusy(true);setMessage("");const {error}=await supabase.auth.signInWithPassword({email,password});if(error)setMessage(error.message);setBusy(false);}
  async function signOut(){await supabase.auth.signOut();}
  async function punch(){
    setBusy(true);setMessage("");
    if(active){const {error}=await supabase.from("time_entries").update({clock_out:new Date().toISOString()}).eq("id",active.id);if(error)setMessage(error.message);}
    else {const {error}=await supabase.from("time_entries").insert({employee_id:session.user.id});if(error)setMessage(error.message);}
    await load();setBusy(false);
  }
  async function addStaff(ev){
    ev.preventDefault();setMessage("Create this employee in Supabase Authentication first, then add their profile using the setup guide. This portal intentionally does not expose privileged account creation.");
  }
  const myEntries=entries.filter(e=>e.employee_id===session?.user?.id);
  const mineActive=myEntries.find(e=>!e.clock_out); 
  const visible=profile?.role==="manager"?entries:myEntries;
  const total=visible.reduce((s,e)=>s+duration(e.clock_in,e.clock_out),0);
  const staffMap=useMemo(()=>Object.fromEntries(staff.map(s=>[s.id,s])),[staff]);
  function exportCsv(){
    const rows=[["Employee","Clock in","Clock out","Hours","Rate","Gross pay"],...entries.filter(e=>e.clock_out).map(e=>{const p=staffMap[e.employee_id];const h=duration(e.clock_in,e.clock_out);return [p?.full_name||e.employee_id,dateText(e.clock_in),dateText(e.clock_out),h.toFixed(2),p?.hourly_rate||"",p?.hourly_rate?(h*Number(p.hourly_rate)).toFixed(2):""]} )];
    const csv=rows.map(r=>r.map(x=>`"${String(x??"").replaceAll('"','""')}"`).join(",")).join("\n");
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="chicking-timesheets.csv";a.click();URL.revokeObjectURL(a.href);
  }
  if(!configured)return <SetupMissing/>;
  if(!session)return <main className="login-wrap"><section className="login-card"><Brand/><p className="muted center">STAFF MANAGEMENT PORTAL</p><h1>Welcome back</h1><p className="muted">Sign in with your staff account.</p><form onSubmit={signIn}><label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password"/></label><button className="primary wide" disabled={busy}><LogIn size={18}/>{busy?"Signing in…":"Sign in"}</button></form>{message&&<p className="notice">{message}</p>}<p className="tiny muted">Accounts are created by an authorised manager.</p></section></main>;
  if(!profile)return <main className="center-page"><div className="spinner"/>Loading your staff profile…</main>;
  return <div className="app"><header className="topbar"><Brand compact/><div className="user"><span>{profile.full_name}</span><span className="role">{profile.role}</span><button className="ghost" onClick={signOut}>Sign out</button></div></header>
    <main className="container"><div className="welcome"><div><p className="eyebrow">CHICKING WELLINGBOROUGH</p><h1>{profile.role==="manager"?"Manager dashboard":"Your shift"}</h1><p className="muted">{new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</p></div><button className="ghost" onClick={load}><RefreshCw size={16}/> Refresh</button></div>
    {message&&<p className="notice">{message}</p>}
    {profile.role==="employee"? <><section className="clock-card"><div className="clock-icon"><Clock3 size={25}/></div><p className="eyebrow light">YOUR CURRENT STATUS</p><h2>{mineActive?"You are clocked in":"You are not clocked in"}</h2>{mineActive&&<p className="light">Started {dateText(mineActive.clock_in)}</p>}<button className={mineActive?"clock-out":"clock-in"} onClick={punch} disabled={busy}>{mineActive?<LogOut/>:<LogIn/>}{busy?"Please wait…":mineActive?"Clock out":"Clock in"}</button><p className="light small">Use this when you start or finish your shift at work.</p></section><div className="stats"><Stat label="Recorded hours" value={`${total.toFixed(2)} h`} icon={<Clock3/>}/><Stat label="Shifts recorded" value={myEntries.length} icon={<CalendarDays/>}/></div><section className="panel"><h2>My recent shifts</h2><EntryTable entries={myEntries} staffMap={staffMap} employeeMode/></section></>
    : <><div className="stats"><Stat label="Staff accounts" value={staff.length} icon={<Users/>}/><Stat label="Currently clocked in" value={entries.filter(e=>!e.clock_out).length} icon={<Clock3/>}/><Stat label="Recorded hours" value={`${total.toFixed(2)} h`} icon={<CalendarDays/>}/></div><nav className="tabs"><button className={tab==="overview"?"selected":""} onClick={()=>setTab("overview")}>Timesheets</button><button className={tab==="staff"?"selected":""} onClick={()=>setTab("staff")}>Staff & pay</button></nav>{tab==="overview"?<section className="panel"><div className="panel-head"><h2>Staff time records</h2><button className="secondary" onClick={exportCsv}><Download size={16}/> Export CSV</button></div><EntryTable entries={entries} staffMap={staffMap}/></section>:<section className="panel"><h2>Staff & hourly rates</h2><p className="muted">Manage staff accounts and hourly pay rates in the Supabase dashboard. Account creation is kept separate from this public-facing app for security.</p><div className="staff-list">{staff.map(s=><div className="staff-row" key={s.id}><div><b>{s.full_name}</b><small>{s.email}</small></div><b>{money(s.hourly_rate)}/hr</b></div>)}</div><form className="inline-form" onSubmit={addStaff}><h3>Need to add a staff member?</h3><p className="muted small">Use the secure admin steps in SETUP.md, then refresh this page.</p></form></section>}</>}
    <footer>Chicking Wellingborough · Staff portal · Times shown in UK local time</footer></main></div>
}
function Brand({compact=false}){return <div className="brand"><div className="brand-mark"><UtensilsCrossed size={compact?20:25}/></div><div><strong>CHICKING</strong><span>WELLINGBOROUGH</span>{!compact&&<em>STAFF PORTAL</em>}</div></div>}
function Stat({label,value,icon}){return <div className="stat"><div className="stat-icon">{icon}</div><div><strong>{value}</strong><span>{label}</span></div></div>}
function EntryTable({entries,staffMap,employeeMode=false}){return <div className="table-scroll"><table><thead><tr>{!employeeMode&&<th>Employee</th>}<th>Clock in</th><th>Clock out</th><th>Hours</th>{!employeeMode&&<th>Gross pay*</th>}</tr></thead><tbody>{entries.length===0?<tr><td colSpan={employeeMode?4:5} className="empty">No shifts recorded yet.</td></tr>:entries.map(e=>{const p=staffMap[e.employee_id],h=duration(e.clock_in,e.clock_out);return <tr key={e.id}>{!employeeMode&&<td>{p?.full_name||"Staff member"}</td>}<td>{dateText(e.clock_in)}</td><td>{e.clock_out?dateText(e.clock_out):<span className="live">Working</span>}</td><td>{h.toFixed(2)} h</td>{!employeeMode&&<td>{p?.hourly_rate?money(h*Number(p.hourly_rate)):"—"}</td>}</tr>})}</tbody></table></div>}
function SetupMissing(){return <main className="login-wrap"><section className="login-card"><Brand/><h1>Connect your staff portal</h1><p>Add your Supabase project URL and public anon key to a <code>.env</code> file, then restart the app. Follow <b>SETUP.md</b>.</p></section></main>}
