import type { Element } from '@xmldom/xmldom';
import { elementChildren } from './rig-surface';

const tolerances: Record<string, number> = {
  '24': .22, '25': .22,
  '84': .012, '85': .18, '86': .012, '87': .18,
};

/** Keep the sampled deformation within a small artboard-space error.
 * Visibility, transforms, gait timing and authored easing stay intact. */
export function compactWalkGeometry(animation: Element, preserveSteps=false, positionTolerance=.22) {
  for (const object of elementChildren(animation)) {
    if (object.tagName !== 'KeyedObject') continue;
    for (const track of elementChildren(object)) {
      const key=track.getAttribute('propertyKey') ?? '';
      const tolerance = key==='24'||key==='25'?positionTolerance:tolerances[key];
      if (!tolerance) continue;
      const keys = elementChildren(track);
      if (keys.length < 3 || keys.some(key => key.tagName !== 'KeyFrameDouble' ||
        (!preserveSteps&&key.getAttribute('interpolationType') !== 'linear'))) continue;
      const samples = keys.map(key => ({
        frame: Number(key.getAttribute('frame')), value: Number(key.getAttribute('value')),
      }));
      if (samples.some((sample, index) => !Number.isFinite(sample.frame) || !Number.isFinite(sample.value) ||
        (index > 0 && sample.frame <= samples[index - 1].frame))) continue;

      const keep = new Set([0, keys.length - 1]);
      if(preserveSteps){
        keys.slice(0,-1).forEach((key,index)=>{
          if(key.getAttribute('interpolationType')!=='linear'){
            keep.add(index);
            keep.add(index+1);
          }
        });
      }
      const boundaries=[...keep].sort((a,b)=>a-b);
      const ranges=boundaries.slice(1).map((end,index)=>[boundaries[index],end]);
      while (ranges.length) {
        const [first, last] = ranges.pop()!;
        const a = samples[first], b = samples[last];
        const slope = (b.value - a.value) / (b.frame - a.frame);
        let split = -1, error = tolerance;
        for (let index = first + 1; index < last; index++) {
          const sample = samples[index];
          const distance = Math.abs(sample.value - (a.value + (sample.frame - a.frame) * slope));
          if (distance > error) {
            error = distance;
            split = index;
          }
        }
        if (split !== -1) {
          keep.add(split);
          if (split - first > 1) ranges.push([first, split]);
          if (last - split > 1) ranges.push([split, last]);
        }
      }
      keys.forEach((key, index) => { if (!keep.has(index)) track.removeChild(key); });
    }
  }
}
