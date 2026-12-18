export type Span = {start:number; end:number};
export function meetCode(input:string) {
  // Reconstruct the destination from letters only. Never forward an arbitrary pasted URL.
  const value=input.trim().toLowerCase();
  const match=/^(?:(?:https:\/\/)?meet\.google\.com\/)?([a-z]{3}-[a-z]{4}-[a-z]{3}|[a-z]{10})\/?(?:[?#][^\s]*)?$/.exec(value);
  if(!match)return '';
  const c=match[1].replaceAll('-','');
  return c.slice(0,3)+'-'+c.slice(3,7)+'-'+c.slice(7);
}
// A phone and laptop may be in the same call at once.
export function merged(spans:Span[]) {
  const result:Span[]=[];
  for(const {start,end} of spans.filter(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.end>s.start).sort((a,b)=>a.start-b.start)){
    const last=result.at(-1);
    if(last && last.end>=start) last.end=Math.max(last.end,end);
    else result.push({start,end});
  }
  return result;
}
export function duration(spans:Span[],from=0) {
  return merged(spans).reduce((n,s)=>n+Math.max(0,s.end-Math.max(from,s.start)),0);
}
