import React, {useMemo, useState} from 'react';
import {useNavigate, useSearchParams} from 'react-router';
import {CalendarDays, CircleUserRound, LayoutDashboard, Minus, Plus} from 'lucide-react';
import {calculateHabitStreakStats} from '../lib/habitEngine';
import {getStoredLifetimeXP} from '../lib/xpService';
import {useAuth} from '../lib/AuthContext';
import {addDays,parseDateKey} from '../lib/dateUtils';
import type {Habit,HabitLog} from '../lib/habitService';
import {dailyEntries,historyGrid,strength} from './history';
import {EditorialDashboard} from './EditorialDashboard';
import {StreakHabitDetailView} from './StreakHabitDetailView';
import type {HabitAccentTheme, HabitIconKey,HeatmapCell} from './types';

const themes:Record<string,HabitAccentTheme>={primary:'emerald',lime:'emerald',orange:'orange',pink:'rose',violet:'indigo',cyan:'cyan',yellow:'amber'};
const icons:Record<string,HabitIconKey>={activity:'activity',coffee:'coffee',droplets:'droplet','book-open':'book',moon:'moon',dumbbell:'dumbbell',brain:'brain',sun:'sun',target:'timer',list:'pencil'};
const pretty=(date:string)=>parseDateKey(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit'});
interface Props {
  habits:Habit[]; logs:HabitLog[]; today:string; streak:number; progress:Record<string,number>;
  toggle:(h:Habit)=>Promise<void>; adjust:(h:Habit,n:number)=>Promise<void>; message:string|null;
}
export function HabitDashboard({habits,logs,today,streak,progress,toggle,adjust,message}:Props){
  const nav=useNavigate();
  const {profile,isGuest}=useAuth();
  const [params]=useSearchParams();
  const [page,setPage]=useState(0);
  const [hint,setHint]=useState('');
  const [busy,setBusy]=useState('');
  const mini=useMemo(()=>historyGrid(today,10),[today]);
  const weekDates=useMemo(()=>historyGrid(today,1),[today]);
  const byHabit=useMemo(()=>{
    const groups=new Map<string,HabitLog[]>();
    for(const l of logs){
      if(!groups.has(l.habitId)) groups.set(l.habitId,[]);
      groups.get(l.habitId)!.push(l);
    }
    return groups;
  },[logs]);
  const items=habits.map(h=>{
    const id=h.id!, value=progress[id] || 0;
    const entries=dailyEntries(h,byHabit.get(id)||[],today);
    const completedToday=value>=(h.minimumTarget??(h.targetValue||1));
    if(value || entries.has(today)) entries.set(today,{...entries.get(today),userId:h.userId,habitId:id,date:today,status:completedToday?'completed':'in_progress',progressValue:value,targetValue:h.targetValue,minimumTarget:h.minimumTarget});
    const cell=(date:string):HeatmapCell=>{
      const log=entries.get(date);
      const level=strength(h,log);
      return {date,level,label: date ? pretty(date)+' · '+(level>1?'Done':level?'Partial':'No check-in') : 'Future date'};
    };
    const hRecords=[...entries.values()].filter(l=>strength(h,l)>0).sort((a,b)=>b.date.localeCompare(a.date));
    const hStats=calculateHabitStreakStats(h,hRecords,today);
    return {id,h,entries,cell,completedToday,name:h.name,theme:themes[h.color]||'amber',icon:icons[h.icon]||'sparkles' as HabitIconKey,recentCells:mini.map(cell),streak:hStats.currentStreak,category:h.category};
  });
  const selected=items.find(x=>x.id===params.get('habit'));
  async function save(h:Habit,delta?:number){
    if(busy)return;
    setBusy(h.id!);
    try{await (delta===undefined?toggle(h):adjust(h,delta))}finally{setBusy('')}
  }
  const toast=message && <p className="sp-notice" role="status">{message}</p>;
  const rawName=profile?.displayName||profile?.name||'Explorer';
  const userName=!isGuest?(rawName.replace(/^Guest\s+/i,'').trim()||'Explorer'):rawName;
  const userInitial=userName.charAt(0).toUpperCase();
  const lifetimeXP=Math.max(getStoredLifetimeXP(),Number((profile as any)?.lifetimeXP||0));
  const weekPoints=useMemo(()=>{
    const dayLabels=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    return weekDates.map((d,i)=>{
      const count=items.filter(item=>strength(item.h,item.entries.get(d))>1).length;
      const pct=items.length>0?Math.round((count/items.length)*100):0;
      return {label:dayLabels[i]||d.slice(8),count,pct};
    });
  },[weekDates,items]);
  if(!selected) return <>
    <EditorialDashboard
      habits={items}
      globalStreak={streak}
      lifetimeXP={lifetimeXP}
      weekPoints={weekPoints}
      busy={busy}
      userName={userName}
      userInitial={userInitial}
      onAddHabit={()=>nav('/habits/new')}
      onSelectHabit={item=>{setPage(0);setHint('');nav('/?habit='+encodeURIComponent(item.id))}}
      onToggleCheckIn={id=>void save(items.find(x=>x.id===id)!.h)}
      onNavigate={path=>nav(path)}
    />
    {toast}
  </>;
  const {h,entries,id,cell}=selected;
  const dates=historyGrid(today,20,page);
  const records=[...entries.values()].filter(l=>strength(h,l)>0).sort((a,b)=>b.date.localeCompare(a.date));
  const stats=calculateHabitStreakStats(h,records,today);
  const unit=h.targetUnit||'units';
  const amount=(l:HabitLog)=>l.progressValue??l.targetValue??h.targetValue??1;
  const binary=h.targetType==='binary'||(!h.targetUnit && h.targetValue===1);
  const scheduled=historyGrid(today,1).map((d,i)=>({d,i})).filter(({i})=>{
    if(h.frequencyType!=='selected_days' && h.frequencyType!=='weekly')return true;
    if(h.scheduleDays?.length) return h.scheduleDays.includes((i+1)%7);
    return !h.frequencyValue?.length||h.frequencyValue.includes(['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]);
  });
  const weekly=scheduled.filter(({d})=>strength(h,entries.get(d))>1).length;
  const step=unit==='min'?5:1;
  const value=progress[id]||0;
  return <>
    <StreakHabitDetailView habit={{...selected,weeksCells:dates.map(cell),periodLabel:page ? pretty(dates[0])+' – '+pretty(dates.at(-1)!) : 'Last 20 weeks',
      canGoNextPeriod:page>0,currentStreak:stats.currentStreak,bestStreak:stats.bestStreak,totalCheckIns:stats.totalSuccessfulDays,
      sinceLabel:records.length?'Since '+pretty(records.at(-1)!.date):'No records yet',
      avgDuration:binary?stats.completionRate:Math.round(records.reduce((n,l)=>n+amount(l),0)/Math.max(1,records.length)*10)/10,
      durationUnitLabel:binary?'% of tracked days':unit,weeklyGoalPercent:weekly*100/Math.max(1,scheduled.length),
      recentSessions:records.slice(0,10).map(l=>({id:l.date,dateLabel:l.date===today?'Today':l.date===addDays(today,-1)?'Yesterday':pretty(l.date),
        durationLabel:binary?'Done':amount(l)+' '+(l.targetUnit||unit)}))}}
      onBack={()=>nav('/',{replace:true})} onEdit={()=>nav('/habits/new?edit='+encodeURIComponent(id))}
      onPrevPeriod={()=>{setPage(page+1);setHint('')}} onNextPeriod={()=>{setPage(Math.max(page-1,0));setHint('')}}
      onSelectCell={c=>setHint(c.label!)} info={hint}
      controls={<div className="sp-adjust">
        {binary?<button disabled={!!busy} onClick={()=>void save(h)}>{selected.completedToday?'Undo check-in':'Check in'}</button>:<>
          <button aria-label="Decrease progress" disabled={!!busy||!value} onClick={()=>void save(h,-step)}><Minus/></button>
          <span>Today · {value} / {h.targetValue} {unit}</span>
          <button aria-label="Increase progress" disabled={!!busy} onClick={()=>void save(h,step)}><Plus/></button></>}
      </div>}/>
    {toast}
  </>;
}
