const states=["Pending", "Paid", "Cancelled"];
const money=v=>(v/100).toLocaleString("en-IN",{style:"currency",currency:"INR"});
import React,{useState} from "react";
import {createRoot} from "react-dom/client";

function App(){
  const [me,setMe]=useState(null), [rows,setRows]=useState([]), [msg,message]=useState("");
  const [busy,lock]=useState(false);
  const token=React.useRef("");
  function logout(){token.current=""; setMe(null);setRows([]);message("")}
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
  async function reload() {
    const data = await api("items");

    const normalizedData = data.map(item => ({
        id: item.id ?? item.ID,
        title: item.title ?? item.TITLE,
        stage: item.stage ?? item.STAGE,
        amount: item.amount ?? item.AMOUNT ?? 0
    }));

    setRows(normalizedData);
}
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
  return <main><small>ARROWSTACK &nbsp; / &nbsp; PROJECT 03</small><h1>Order analytics</h1>
    <aside role="status">{msg}</aside>
    {!me?<section className="login"><h2>Welcome</h2><p>First visit? Create a local account for this app. Use test data only.</p>
      <form onSubmit={login}><label>Email<input name="email" type="email" required maxLength="180"/></label>
      <label>Password · 10–72 bytes, at least 10 characters<input type="password" name="password" minLength="10" required/></label>
      <button disabled={busy}>Sign in</button><button value="register" className="sub" disabled={busy}>Create account</button></form></section>:
      <><div className="row"><span className="grow">{me.email} · {me.role}</span><button disabled={busy} className="sub" onClick={logout}>Sign out</button></div>
            <section><div className="row"><div className="grow">Orders<br/><strong>{rows.length}</strong></div><div className="grow">Paid revenue<br/><strong>{money(rows.filter(r=>r.stage==="Paid").reduce((sum,r)=>sum+r.amount,0))}</strong></div></div>
{states.map(s=><p key={s}>{s} · {rows.filter(r=>r.stage===s).length} <progress aria-label={s} max={rows.length||1} value={rows.filter(r=>r.stage===s).length}/></p>)}</section>
      <section><form onSubmit={e=>{
        e.preventDefault();const form=e.currentTarget;
        const v=Object.fromEntries(new FormData(form));
        run(async()=>{await api("items","POST",{...v,amount:Math.round(Number(v.amount||0)*100)});form.reset();await reload()})
      }}>
      <label>Order reference<input name="title" maxLength="100" required/></label>
      <label>Amount (₹)<input type="number" name="amount" min="0.01" max="10000000" step="0.01" required/></label>
      <select aria-label="Status" name="status">{states.map(s=><option key={s}>{s}</option>)}</select>
      <button disabled={busy}>Add order</button></form></section>
      {!rows.length&&<p>Add your first order above.</p>}
      {rows.map(r=>{
        const update=(title,status)=>run(async()=>{await api("items/"+r.id,"PUT",{title,status,amount:r.amount});await reload()});
        return <article key={r.id}><b className="grow">{r.title}</b> <b>{money(r.amount)}</b>
          <select disabled={busy} aria-label={"Status for "+r.title} value={r.stage} onChange={e=>update(r.title,e.target.value)}>{states.map(s=><option key={s}>{s}</option>)}</select>
          <button disabled={busy} className="sub" onClick={()=>{let t=prompt("New title",r.title);if(t)update(t,r.stage)}}>Rename</button>
          <button disabled={busy} className="sub" onClick={()=>{if(confirm("Delete this order?"))run(async()=>{await api("items/"+r.id,"DELETE");await reload()})}}>Delete</button>
        </article>
      })}

      </>}
  </main>
}
createRoot(document.getElementById("root")).render(<App/>)

