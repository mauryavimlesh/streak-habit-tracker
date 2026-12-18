import React,{useState} from 'react';
import {STOPWATCH,validMinutes} from './flexible';

export function DurationPicker({value,choose}:{value:number;choose:(n:number)=>void}){
  const [draft,set]=useState(value===STOPWATCH?'':String(value));
  function pick(n:number){set(n===STOPWATCH?'':String(n));choose(n)}
  return <>
    <div className="line">{[15,25,50,90].map(n=><button key={n} aria-pressed={value===n} onClick={()=>pick(n)}>{n}m</button>)}</div>
    <label>Custom minutes · 1 to 1,440<input type="number" inputMode="numeric" min={1} max={1440} placeholder="e.g. 180" value={draft} onChange={e=>{
      set(e.target.value);
      choose(validMinutes(+e.target.value)?+e.target.value:0);
    }}/></label>
    {!value&&<small role="alert">Enter whole minutes from 1 to 1,440.</small>}
    <button aria-pressed={value===STOPWATCH} onClick={()=>pick(STOPWATCH)}>Stopwatch · no countdown</button>
  </>
}
