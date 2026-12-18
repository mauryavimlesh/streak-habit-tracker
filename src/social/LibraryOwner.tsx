import React,{useState} from 'react';
import {Settings2} from 'lucide-react';
import {ALWAYS,saveConfig,unblockReader,type Config} from './globalAccess';
import {meetCode} from './meetTime';
import {Drawer,type Run} from './ui';

export function LibraryOwner({config,run,bans}:{config:Config;run:Run;bans:string[]}){
  const [show,toggle]=useState(false);
  const [code,edit]=useState(config.code);
  const [date,time]=useState('');
  const [status,say]=useState('');
  function save(until:number){
    void run(async()=>{
      try{await saveConfig(code,until);say('Library settings saved.')}
      catch{say('Could not save. Check your link and connection.')}
    })
  }
  return <>
    <button onClick={()=>{edit(config.code);say('');toggle(true)}}><Settings2 size={17}/> Owner controls</button>
    {show&&<Drawer name="Global Library" close={()=>toggle(false)}>
      <p>Only you can change entry, replace the link or ban readers.</p>
      <label>Google Meet link or code<input value={code} onChange={e=>edit(e.target.value)}/></label>
      <button disabled={!meetCode(code)} onClick={()=>save(ALWAYS)}>Open until I close</button>
      <label>Close at · local time<input type="datetime-local" value={date} onChange={e=>time(e.target.value)}/></label>
      <button disabled={!meetCode(code)||!(Date.parse(date)>Date.now())} onClick={()=>save(Date.parse(date))}>Open until selected time</button>
      <button onClick={()=>{if(confirm('Close entry for everyone? Existing Google calls continue.'))save(0)}}>Close entry now</button>
      <small>In Meet, enable Host management to remove callers or end a call for everyone. Replace the link to retire a shared code.</small>
      <h3>Blocked readers · {bans.length}</h3>
      {bans.map(id=><button key={id} onClick={()=>run(()=>unblockReader(id))}>Unblock Reader {id.slice(-6)}</button>)}
      <p role="status">{status}</p>
    </Drawer>}
  </>
}
