// Existing clocks store a finite deadline. Reserve a distant deadline for count-up mode.
export const STOPWATCH = 52560000;
export function validMinutes(n:number){return Number.isInteger(n)&&n>=1&&n<=1440}
export function clockText(seconds:number){
  const n=Math.max(0,Math.floor(seconds));
  return [...(n>=3600?[Math.floor(n/3600)]:[]),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');
}
export function seatTime(now:number,started:number,at:number,paused:boolean,extra:number,minutes:number){
  const elapsed=(paused?at:now)-started-extra;
  if(!started||!at||now-at>6*3600000||elapsed>=minutes*60000)return null;
  return Math.max(0,Math.floor(elapsed/1000));
}
