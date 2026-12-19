import {pauseTime,type Pause} from './pause';
import {STOPWATCH,clockText} from './flexible';

export function groupTimer(start:number,minutes:number,now:number,pause:Pause|undefined,until=0){
  const paused=!!start&&pause?.session===start&&!!pause.since;
  const elapsed=Math.max(0,now-start-pauseTime(pause,start,now));
  const target=minutes*60000;
  const left=Math.max(0,Math.min(target-elapsed,until?until-now:Infinity));
  const countUp=minutes===STOPWATCH;
  return {paused,done:!!start&&(!paused||!!until)&&left===0,
    text:clockText(countUp?Math.floor(elapsed/1000):Math.ceil(left/1000))};
}
