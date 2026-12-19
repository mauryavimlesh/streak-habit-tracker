// Only narrow reads after a successful complete fetch for this account and day.
export function recentSnapshot(rows: {userId:string}[], uid:string, day:string, stamp:string|null, now:number, ttl:number){
  if (!rows.length || !stamp || !rows.every(r=>r.userId===uid)) return false;
  const [date,time]=stamp.split('|');
  const age=now-Number(time);
  return date===day && age>=0 && age<ttl;
}
