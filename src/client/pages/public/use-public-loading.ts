import { useEffect, useLayoutEffect, useState } from 'react';

export const PUBLIC_LOADING_TIMING = {
  entrance: { minimum:1800, background:1600, exit:1600 },
  page: { close:450, minimum:450, background:450, fold:0, tip:0, exit:450 },
} as const;
type Stage = 'waiting' | 'fading' | 'departing' | 'hidden';
type Presentation = { stage:Stage; initial:boolean; cycle:number };

// Readiness and presentation stay separate. The initial sweep releases when
// the umbrella clears; page doors release only after both panels clear.
export function usePublicLoading(busy: boolean, reduced: boolean, initial: boolean, doorClosed = false) {
  const [presentation,setPresentation] = useState<Presentation>({stage:'waiting',initial,cycle:0});
  const [minimum,setMinimum] = useState({cycle:-1,elapsed:false});
  const [bypassed,setBypassed] = useState(false);
  const {stage,cycle} = presentation;
  const timing = PUBLIC_LOADING_TIMING[presentation.initial?'entrance':'page'];
  const visible = !bypassed && stage!=='hidden';
  const leaving = visible && (stage==='fading'||stage==='departing');
  const blocking = visible && stage!=='departing';
  const minimumElapsed = reduced || (doorClosed && cycle === 0 && !initial) || (minimum.cycle===cycle && minimum.elapsed);

  useLayoutEffect(() => {
    if (bypassed) return;
    if (busy) {
      if (stage==='hidden'||stage==='departing') {
        setPresentation({stage:'waiting',initial:false,cycle:cycle+1});
      } else if (stage==='fading') {
        setPresentation(previous=>({...previous,stage:'waiting'}));
      }
      return;
    }
    if (reduced && stage!=='hidden') {
      setPresentation(previous=>({...previous,stage:'hidden'}));
    } else if (stage==='waiting' && minimumElapsed) {
      setPresentation(previous=>({...previous,stage:'fading'}));
    }
  }, [busy,reduced,bypassed,stage,cycle,minimumElapsed]);

  useEffect(() => {
    if (!visible || reduced) return;
    // A new cycle has a new minimum token, so a previous elapsed timer cannot
    // accidentally skip the next loading screen's existing minimum duration.
    const timer=window.setTimeout(()=>setMinimum({cycle,elapsed:true}),timing.minimum);
    return ()=>window.clearTimeout(timer);
  }, [cycle,visible,reduced,timing.minimum]);

  useEffect(() => {
    if (!leaving || reduced) return;
    const release=window.setTimeout(()=>setPresentation(previous=>
      previous.cycle===cycle && previous.stage==='fading'?{...previous,stage:'departing'}:previous
    ),timing.background);
    const finish=window.setTimeout(()=>setPresentation(previous=>
      previous.cycle===cycle && (previous.stage==='fading'||previous.stage==='departing')?{...previous,stage:'hidden'}:previous
    ),timing.exit);
    return ()=>{window.clearTimeout(release);window.clearTimeout(finish);};
  }, [cycle,leaving,reduced,timing.background,timing.exit]);

  useEffect(() => {
    if (!visible) return;
    const timer=window.setTimeout(()=>setBypassed(true),30_000);
    return ()=>window.clearTimeout(timer);
  }, [cycle,visible]);

  return { visible,blocking,leaving,initial:presentation.initial,cycle,skip:()=>setBypassed(true) };
}
