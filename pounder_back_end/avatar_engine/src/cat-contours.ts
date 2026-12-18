import type { Point } from './rig-surface';
import type { PortraitEar, RivePatch } from './shared/rive-design';

export type Bounds = { x: number; y: number; top: number; width: number; height: number };

/** Extend a coarse, observed nose-bridge patch so the muzzle doesn't cover it. */
export function catMuzzleBridge(patch: RivePatch, muzzle: string): Point[] {
  if (patch.side !== 'center' || patch.points.length !== 3) return patch.points;
  const [tip, ...base] = [...patch.points].sort((a,b)=>a.y-b.y);
  if (tip.y < .12 || tip.y > .30 || base.some(point=>point.y < .27 || Math.abs(point.x) > .21)) {
    return patch.points;
  }
  const difference = Math.hypot(...[1,3,5].map(i=>parseInt(patch.color.slice(i,i+2),16)-parseInt(muzzle.slice(i,i+2),16)));
  if (difference > 35) return patch.points;
  return patch.points.map(point=>point===tip?{x:tip.x,y:tip.y-.22}:point);
}

export function catMuzzleAnchors(box: Bounds, yaw: number) {
  const turn = Math.abs(yaw);
  const x = box.x + box.width * yaw * .365;
  const noseY = box.top + box.height * (.25 - turn * .065);
  return {
    x, noseY,
    noseWidth: box.width * (.105 + turn * .014),
    noseHeight: box.height * (.10 + turn * .04),
    mouthY: noseY + box.height * .25,
  };
}

export function catEar(box: Bounds, side: -1 | 1, ear: PortraitEar, yaw: number, tuft: number): Point[] {
  const rear = side * yaw > 0;
  const overlap = Math.abs(yaw) * (rear ? .185 : .115);
  const x = box.x + box.width * (side * (.29 - overlap) + ear.set * .55);
  const y = box.top + box.height * (.16 + (rear ? .04 * Math.abs(yaw) : 0));
  const width = box.width * .177 * ear.width * (rear ? 1 - .35 * Math.abs(yaw) : 1);
  const fold = Math.max(ear.fold, ear.shape === 'folded' ? .74 : 0);
  const height = box.height * .40 * ear.height * (1 - fold * .59)*(1+(rear?-.16:.06)*Math.abs(yaw));
  const round = ear.shape === 'drop' ? .27 : .08;
  return [
    {x:x-width,y:y+height*.22},{x:x-width*.88,y:y-height*.28},
    {x:x+side*width*.38-width*round,y:y-height*(1+tuft*.19)},
    {x:x+side*width*.38+width*round,y:y-height*(.98+tuft*.19)},
    {x:x+width*.80,y:y-height*.38},{x:x+width,y:y+height*.20},
    {x:x,y:y+height*.43},
  ];
}

export function catWhisker(box: Bounds, side: -1 | 1, row: number, length: number, yaw: number): Point[] {
  const near = side * yaw <= 0;
  const extent = (.19 + length * .58) * (near ? 1+.33*Math.abs(yaw) : 1 - Math.abs(yaw) * .82);
  const anchor = catMuzzleAnchors(box, yaw);
  const x = box.x + (anchor.x - box.x) * .66 + side * box.width * (.19 - .07 * Math.abs(yaw));
  const y = anchor.mouthY + box.height * row * .14;
  const endX = x + side * box.width * extent;
  const endY = y + box.height * (row * .21 - .08);
  const midX = x + (endX-x)*.55;
  const midY = y + (endY-y)*.65 - box.height*.07;
  const stroke = Math.max(.24,box.width*.012);
  return [{x,y:y-stroke},{x:midX,y:midY-stroke*.59},{x:endX,y:endY},
    {x:midX,y:midY+stroke*.59},{x,y:y+stroke}];
}
