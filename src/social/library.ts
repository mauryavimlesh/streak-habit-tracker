export const modes = ['Silent','Discussion','Pomodoro'] as const;
export function activeSeats<T extends {id:string;at?:{toMillis:()=>number};status?:string}>(
  seats:T[],members:string[],blocked:string[],now:number
){
  return seats.filter(p=>members.includes(p.id)&&!blocked.includes(p.id)&&p.status!=='Away'
    && !!p.at && now-p.at.toMillis()<95000);
}
export function privacyStats(share:boolean,total:number,streak:number){
  return share ? {total,streak} : {total:-1,streak:-1};
}
export function validPeer(own:string,other:string,session:string,remote:string){
  return own!==other && !!session && !!remote && session!==remote;
}
