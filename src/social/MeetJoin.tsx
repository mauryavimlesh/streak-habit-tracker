import React,{useState} from 'react';
import {Video,ArrowUpRight} from 'lucide-react';
import {meetCode} from './meetTime';
import './connect.css';

export function MeetJoin({share,pending}:{share?:(code:string)=>void;pending?:boolean}){
  const [input,edit]=useState('');
  const [checked,validate]=useState(false);
  const code=meetCode(input);
  const invalid=checked&&!code;
  return <section className="meet-fast" aria-label="Join Google Meet">
    <div className="meet-label"><span><Video size={17}/> Google Meet</span><a href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer">New meeting ↗</a></div>
    <form onSubmit={e=>{
      e.preventDefault();
      if(!code){validate(true);return}
      window.open('https://meet.google.com/'+code,'_blank','noopener,noreferrer');
    }}>
      <input type="text" maxLength={2048} autoCapitalize="none" autoComplete="off" spellCheck={false}
        placeholder="Meet link or code" aria-label="Meet link or code" aria-invalid={invalid}
        value={input} onChange={e=>{edit(e.target.value);validate(false)}}/>
      {code?<a className="meet-go" href={'https://meet.google.com/'+code} target="_blank" rel="noopener noreferrer">Join <ArrowUpRight size={16}/></a>:
        <button className="meet-go" type="submit">Join <ArrowUpRight size={16}/></button>}
    </form>
    {share&&code&&<button type="button" disabled={pending} onClick={()=>share(code)}>Share with group</button>}
    {invalid&&<p role="alert">Use a Meet link or a code like abc-defg-hij.</p>}
    {code&&<small>Opens {code} in Google Meet</small>}
  </section>;
}
export function MeetPage(){
  return <main className="meet-page"><div><a href="/">‹ STREAK</a><h1>Join a meeting</h1><MeetJoin/>
    <p>Google Meet opens separately. Choose your camera and mic settings there.</p>
    <a href="/focus?local=1">Study without video →</a></div></main>
}
