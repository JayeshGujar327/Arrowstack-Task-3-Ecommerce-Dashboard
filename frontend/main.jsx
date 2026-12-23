const states=["Pending", "Paid", "Cancelled"];
const money=v=>(v/100).toLocaleString("en-IN",{style:"currency",currency:"INR"});
import React,{useState} from "react";
import {createRoot} from "react-dom/client";

function App(){
  const [me,setMe]=useState(null), [rows,setRows]=useState([]), [msg,message]=useState("");
  const [busy,lock]=useState(false);
  const token=React.useRef("");
  function logout(){edit(null);reset();go("Overview");token.current=""; setMe(null);setRows([]);message("")}
  async function api(path,method="GET",body){
    const headers={"Content-Type":"application/json"};
    if(token.current) headers.Authorization="Bearer "+token.current;
    const r=await fetch("/api/"+path,{method,headers,body:JSON.stringify(body)});
    if(!r.ok){
      if(r.status===401 && token.current)logout();
      throw Error(({400:"Check your inputs.",401:"Check your login or sign in again.",403:"Administrator access required.",404:"Item unavailable.",409:"Account already registered. Choose Sign in."})[r.status]||"Request failed. Check the backend terminal.");
    }
    const text=await r.text();
    return text?JSON.parse(text):null;
  }
  async function run(fn){
    lock(true);message("");
    try{await fn()}catch(e){message(e.message)}finally{lock(false)}
  }
  async function reload(){setRows(await api("items"))}
  function login(e){
    e.preventDefault();
    const credentials=Object.fromEntries(new FormData(e.currentTarget));
    const register=e.nativeEvent.submitter?.value==="register";
    run(async()=>{
      if(register)await api("register","POST",credentials);
      token.current=(await api("login","POST",credentials)).token;
      setMe(await api("me"));
      await reload()
    })
  }
  const [dark,theme]=useState(localStorage.commerceTheme==="dark")
  const [q,search]=useState(""),[stage,filter]=useState("All"),[from,start]=useState(""),[to,end]=useState("")
  const [page,go]=useState("Overview"),[draft,edit]=useState(null),[sort,order]=useState("Newest")
  const modal=React.useRef(null)
  React.useEffect(()=>{if(draft&&!modal.current.open)modal.current.showModal()},[draft])
  function reset(){search("");filter("All");start("");end("");order("Newest")}
  const today=new Date()
  const day=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
  const selected=rows.filter(r=>(stage==="All"||r.stage===stage)&&
    (!from||r.date>=from)&&(!to||(r.date&&r.date<=to))&&
    (r.title+" "+(r.customer||"")).toLowerCase().includes(q.toLowerCase().trim()))
    .sort((a,b)=>sort==="Highest amount"?b.amount-a.amount:(b.date||"").localeCompare(a.date||"")||b.id-a.id)
  const paid=selected.filter(r=>r.stage==="Paid")
  const sum=rs=>rs.reduce((a,b)=>a+b.amount,0)
  const total=sum(paid)
  const buckets={}
  for(const r of paid){
    const k=r.date?.slice(0,7)||"Undated"
    buckets[k]=(buckets[k]||0)+r.amount
  }
  const months=Object.keys(buckets).sort()
  const peak=Math.max(1,...Object.values(buckets))
  function open(item){message("");edit(item)}
  function save(e){
    e.preventDefault()
    if(busy)return
    const d=draft
    run(async()=>{
      const route=d.id?"items/"+d.id:"items"
      if(d.remove)await api(route,"DELETE")
      else await api(route,d.id?"PUT":"POST",{title:d.title.trim(),status:d.stage,customer:d.customer.trim(),date:d.date||null,amount:Math.round(Number(d.rupees)*100)})
      edit(null);reset();await reload()
    })
  }
  function csv(){
    const cell=x=>{
      let s=String(x??"")
      if(/^\s*[=+@-]/.test(s))s="'"+s
      return '"'+s.replaceAll('"','""')+'"'
    }
    const lines=[["Reference","Customer","Date","Status","Amount INR"],...selected.map(r=>[r.title,r.customer,r.date,r.stage,(r.amount/100).toFixed(2)])]
    const a=document.createElement("a")
    a.href=URL.createObjectURL(new Blob(["\uFEFF"+lines.map(row=>row.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}))
    a.download="orders-"+day+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
  const toggle=<button type="button" className="muted" onClick={()=>{localStorage.commerceTheme=dark?"light":"dark";theme(!dark)}}>{dark?"Light":"Dark"} mode</button>
  const brand=<b className="brand"><i>◈</i> CommerceIQ</b>
  if(!me)return <div className={"login "+(dark?"dark":"")}><form onSubmit={login}>
    {brand}<h1>Order workspace</h1><p>Sign in or create an account with test data.</p>
    {msg&&<p role="alert">{msg}</p>}
    <label>Email address<input name="email" type="email" required maxLength={180}/></label>
    <label>Password · 10 characters minimum<input type="password" name="password" required minLength={10}/></label>
    <button disabled={busy}>Sign in</button><button className="muted" disabled={busy} value="register">Create account</button>{toggle}
  </form></div>
  return <div className={"layout "+(dark?"dark":"")}>
    <nav>{brand}<small>WORKSPACE</small>
    {["Overview","Orders"].map(s=><button key={s} aria-pressed={page===s} onClick={()=>go(s)}>{s}</button>)}
    <div className="spacer"/><span>{me.email}</span>{toggle}<button disabled={busy} onClick={logout}>Sign out</button></nav>
    <main><header><div><small>ARROWSTACK / 03</small><h1>{page}</h1></div>
    <div className="row"><button className="muted" onClick={csv} disabled={!selected.length}>Export CSV</button>
    <button disabled={busy} onClick={()=>open({title:"",customer:"",rupees:"",stage:"Pending",date:day})}>＋ New order</button></div></header>
    {msg&&!draft&&<p role="alert">{msg}</p>}
    <div className="row toolbar"><input type="search" placeholder="Reference or customer" aria-label="Search orders" value={q} onChange={e=>search(e.target.value)}/>
    <select aria-label="Filter by status" value={stage} onChange={e=>filter(e.target.value)}><option value="All">All statuses</option>{states.map(s=><option key={s}>{s}</option>)}</select>
    <label>From <input type="date" value={from} onChange={e=>start(e.target.value)}/></label>
    <label>To <input type="date" value={to} onChange={e=>end(e.target.value)}/></label>
    <button className="muted" onClick={reset}>Reset</button></div>
    {from&&to&&from>to&&<p role="alert">Choose an end date on or after the start date.</p>}
    {page==="Overview"&&<>
    <div className="stats">{[["Orders",selected.length],["Paid revenue",money(total)],["Awaiting payment",money(sum(selected.filter(r=>r.stage==="Pending")))],["Average paid order",paid.length?money(Math.round(total/paid.length)):"—"]].map(([name,v])=><section key={name}><span>{name}</span><strong>{v}</strong></section>)}</div>
    <div className="charts">
      <section><h2>Paid revenue by order month</h2>
      {!months.length&&<p>No paid orders in this view.</p>}
      <div className="bars">{months.map(k=><button key={k} title={k==="Undated"?"Edit the order to add a date":"Filter by this month"} disabled={k==="Undated"} onClick={()=>{
        start(k+"-01");end(k+"-"+new Date(+k.slice(0,4),+k.slice(5),0).getDate());filter("Paid")
      }}><span>{k}</span><i style={{width:100*buckets[k]/peak+"%"}}/><b>{money(buckets[k])}</b></button>)}</div></section>
      <section><h2>Order status</h2>{states.map(s=>{
        const n=selected.filter(r=>r.stage===s).length
        return <button className="split" key={s} onClick={()=>filter(stage===s?"All":s)}><span className={s}>{s}</span><progress value={n} max={selected.length||1}/><b>{n}</b></button>
      })}</section>
    </div></>}
    <section><header><h2>Orders · {selected.length}</h2>
      <select aria-label="Sort orders" value={sort} onChange={e=>order(e.target.value)}><option>Newest</option><option>Highest amount</option></select></header>
      <div className="scroll"><table><thead><tr>{["Reference","Customer","Order date","Amount","Status","Actions"].map(c=><th key={c}>{c}</th>)}</tr></thead>
      <tbody>{selected.map(r=><tr key={r.id}><td><b>{r.title}</b></td><td>{r.customer||"—"}</td><td>{r.date||"Undated"}</td><td>{money(r.amount)}</td>
      <td><span className={r.stage}>{r.stage}</span></td>
      <td><div className="row"><button disabled={busy} className="muted" onClick={()=>open({...r,customer:r.customer||"",date:r.date||"",rupees:(r.amount/100).toFixed(2)})}>Edit</button>
      <button disabled={busy} className="danger" onClick={()=>open({...r,remove:true})}>Delete</button></div></td></tr>)}</tbody></table></div>
      {!selected.length&&<p>{rows.length?"No results. Try Reset.":"Add your first order to get started."}</p>}
      <p>Totals and CSV reflect the current filters. Date filters exclude undated orders.</p>
    </section>
    {draft&&<dialog ref={modal} aria-labelledby="editor" onCancel={e=>{e.preventDefault();if(!busy)edit(null)}}>
      <form onSubmit={save}>
      <h2 id="editor">{draft.remove?"Delete order?":draft.id?"Edit order":"New order"}</h2>
      {msg&&<p role="alert">{msg}</p>}
      {draft.remove?<p>Remove {draft.title} permanently?</p>:<>
      <label>Reference<input autoFocus required maxLength={100} value={draft.title} onChange={e=>edit({...draft,title:e.target.value})}/></label>
      <label>Customer name (optional)<input maxLength={100} value={draft.customer} onChange={e=>edit({...draft,customer:e.target.value})}/></label>
      <label>Amount in rupees<input type="number" min="0.01" step="0.01" max="10000000" required value={draft.rupees} onChange={e=>edit({...draft,rupees:e.target.value})}/></label>
      <label>Order date<input type="date" min="1000-01-01" max="9999-12-31" value={draft.date} onChange={e=>edit({...draft,date:e.target.value})}/></label>
      <label>Status<select value={draft.stage} onChange={e=>edit({...draft,stage:e.target.value})}>{states.map(s=><option key={s}>{s}</option>)}</select></label></>}
      <div className="row"><button type="button" disabled={busy} className="muted" onClick={()=>edit(null)}>Cancel</button>
      <button disabled={busy||!draft.title.trim()} className={draft.remove?"danger":""}>{draft.remove?"Delete":"Save order"}</button></div></form></dialog>}
    </main></div>
}
createRoot(document.getElementById("root")).render(<App/>)
