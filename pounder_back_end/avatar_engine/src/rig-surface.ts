import type {Element} from '@xmldom/xmldom';

export type Point = {x: number; y: number};

const add = (a: Point, b: Point): Point => ({x: a.x + b.x, y: a.y + b.y});
const subtract = (a: Point, b: Point): Point => ({x: a.x - b.x, y: a.y - b.y});
const scale = (p: Point, amount: number): Point => ({x: p.x * amount, y: p.y * amount});
const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;
const lerp = (a: Point, b: Point, t: number): Point => add(a, scale(subtract(b, a), t));
const center = (points: Point[]): Point => scale(points.reduce(add, {x: 0, y: 0}), 1 / points.length);

export const elementChildren = (node: Element): Element[] =>
  Array.from(node.childNodes).filter(n => n.nodeType === 1) as Element[];

export function vertexPositionKeys(node: Element): [string, string] {
  return node.tagName.endsWith('Vertex') ? ['24', '25'] : ['13', '14'];
}

/** Reserve at least two frames for interpolated changes, including the end key. */
export function smoothFrames<T extends {frame:number}>(poses:T[]):T[]{
  if(poses.length<3||poses.at(-1)!.frame-poses[0].frame<2)return poses;
  const first=poses[0],last=poses.at(-1)!;
  const sampled=[first];
  for(const pose of poses.slice(1,-1)){
    if(pose.frame-sampled.at(-1)!.frame>=2&&last.frame-pose.frame>=2)sampled.push(pose);
  }
  sampled.push(last);
  return sampled;
}

type SurfaceBinding = {edge: number; next: number; weights: [number, number, number]};

/** Bind to the center and two named outline vertices in their authored order.
 * The same weights apply at every keyframe. A clipped point outside the outline
 * can extend past its edge using the same local frame. */
export function bindSurface(point: Point, outline: Point[]): SurfaceBinding | undefined {
  if(outline.length < 3) return;
  const middle = center(outline);
  const relative = subtract(point, middle);
  let closest: SurfaceBinding | undefined;
  let best = Infinity;
  for(let edge = 0; edge < outline.length; edge++){
    const next = (edge + 1) % outline.length;
    const a = subtract(outline[edge], middle), b = subtract(outline[next], middle);
    const area = cross(a, b);
    if(Math.abs(area) < .001) continue;
    const u = cross(relative, b) / area, v = cross(a, relative) / area;
    const w = 1 - u - v;
    const penalty = Math.max(0, -u) * 4 + Math.max(0, -v) * 4 + Math.max(0, -w);
    if(penalty < best){
      best = penalty;
      closest = {edge, next, weights: [w, u, v]};
      if(penalty === 0) break;
    }
  }
  return best <= 4 ? closest : undefined;
}

export function applySurface(binding: SurfaceBinding, outline: Point[]): Point {
  const [w, u, v] = binding.weights;
  return add(add(scale(center(outline), w), scale(outline[binding.edge], u)), scale(outline[binding.next], v));
}

/** Round only the corners. Each input corner contributes two Bézier vertices,
 * so every pose has compatible winding and the same number of control points. */
export function roundedMark(points: Point[], rounding: number) {
  return points.flatMap((corner, i) => {
    const start = lerp(corner, points[(i + points.length - 1) % points.length], rounding);
    const end = lerp(corner, points[(i + 1) % points.length], rounding);
    return [
      {point: start, incoming: start, outgoing: lerp(start, corner, 2 / 3)},
      {point: end, incoming: lerp(end, corner, 2 / 3), outgoing: end},
    ];
  });
}

export function makeCurvedMark(doc: NonNullable<Element['ownerDocument']>, points: Point[], hex: string, id: () => string, feather: number) {
  const path = doc.createElement('PointsPath');
  path.setAttribute('isClosed', 'true');
  const area = points.reduce((sum, p, i) => sum + cross(p, points[(i + 1) % points.length]), 0);
  path.setAttribute('isClockwise', String(area > 0));
  const vertices = roundedMark(points, .31).map(curve => {
    const node = doc.createElement('CubicDetachedVertex');
    node.setAttribute('id', id());
    const values = curveValues(curve);
    for(const [name, value] of Object.entries(values)) node.setAttribute(name, String(value));
    path.appendChild(node);
    return node;
  });
  const fill = doc.createElement('Fill');
  const color = doc.createElement('SolidColor');
  color.setAttribute('colorValue', hex);
  fill.appendChild(color);
  if(feather > 0){
    fill.setAttribute('fillRule', 'clockwise');
    const blur = doc.createElement('Feather');
    blur.setAttribute('strength', String(feather));
    blur.setAttribute('spaceValue', 'local');
    fill.appendChild(blur);
  }
  return {path, fill, vertices};
}

function curveValues(curve: ReturnType<typeof roundedMark>[number]) {
  const incoming = subtract(curve.incoming, curve.point);
  const outgoing = subtract(curve.outgoing, curve.point);
  return {
    x: curve.point.x, y: curve.point.y,
    inRotation: Math.atan2(incoming.y, incoming.x),
    outRotation: Math.atan2(outgoing.y, outgoing.x),
    inDistance: Math.hypot(incoming.x, incoming.y),
    outDistance: Math.hypot(outgoing.x, outgoing.y),
  };
}

export function keyCurvedMark(animation: Element, vertices: Element[], poses: {frame: number; points: Point[]}[]) {
  const doc = animation.ownerDocument!;
  const keys = {x: '24', y: '25', inRotation: '84', inDistance: '85', outRotation: '86', outDistance: '87'} as const;
  const curves = smoothFrames(poses).map(({frame, points}) => ({frame, vertices: roundedMark(points, .31).map(curveValues)}));
  vertices.forEach((vertex, i) => {
    const object = doc.createElement('KeyedObject');
    object.setAttribute('objectId', vertex.getAttribute('id')!);
    for(const name of Object.keys(keys) as (keyof typeof keys)[]){
      const property = doc.createElement('KeyedProperty');
      property.setAttribute('propertyKey', keys[name]);
      let previous = 0;
      curves.forEach(({frame, vertices}, index) => {
        let v = vertices[i][name];
        if(name.endsWith('Rotation') && index > 0) v += Math.round((previous - v) / (2 * Math.PI)) * 2 * Math.PI;
        previous = v;
        const key = doc.createElement('KeyFrameDouble');
        key.setAttribute('frame', String(frame));
        key.setAttribute('value', String(v));
        key.setAttribute('interpolationType', 'linear');
        property.appendChild(key);
      });
      object.appendChild(property);
    }
    animation.appendChild(object);
  });
}
