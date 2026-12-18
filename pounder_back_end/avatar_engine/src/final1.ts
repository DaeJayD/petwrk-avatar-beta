import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DOMParser, XMLSerializer, type Element } from '@xmldom/xmldom';
import { applySurface, bindSurface, elementChildren as children, keyCurvedMark, makeCurvedMark, vertexPositionKeys, type Point } from './rig-surface';
import { defaultCatDetails, neutralBuild, portraitDefaults, type RiveDesign, type RivePatch } from './shared/rive-design';
import { catEar, catMuzzleAnchors, catMuzzleBridge, catWhisker } from './cat-contours';
import { compactWalkGeometry } from './walk-geometry';

export const final1 = {
  id: 'final-design-1', name: 'Petwrk Final Design 1',
  source: fileURLToPath(new URL('../designs/final-design-1/',import.meta.url)),
  poseSeconds: { 'profile-right': 1.6, 'profile-left': 3.65 },
  async revision() {
    const hash = createHash('sha256').update('final1-coat-and-turns-v9');
    const assets = (await readdir(path.join(this.source, 'assets'), { withFileTypes: true })).filter(file => file.isFile());
    for (const file of ['scene.rml', 'progression.luau', 'rive.yaml', ...assets.map(file => `assets/${file.name}`).sort()]) {
      hash.update(file).update(await readFile(path.join(this.source, file)));
    }
    return hash.digest('hex').slice(0, 12);
  },
  author: authorFinal1,
} as const;
export const finalCat = {
  ...final1, id: 'final-design-1-cat', name: 'Petwrk Final Design 1 · Cat',
  async revision() {
    return createHash('sha256').update(await final1.revision()).update('cat-contours-v8').digest('hex').slice(0, 12);
  },
  author: (source: string, design: RiveDesign, scale: number) => authorFinal1(source, design, scale, true),
} as const;
export const finalRoom = (species: 'cat' | 'dog') => species === 'cat' ? finalCat : final1;
export const isFinalRoom = (renderer: string) => renderer === final1.id || renderer === finalCat.id;

const elements = (node: Element, tag: string) => Array.from(node.getElementsByTagName(tag));
const name = (node: Element) => node.getAttribute('name') ?? '';
const get = (node: Element, key: string, fallback = 0) => node.hasAttribute(key) ? Number(node.getAttribute(key)) : fallback;
const put = (node: Element, key: string, n: number) => node.setAttribute(key, String(Math.round(n * 100000) / 100000));
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));
const points = (node: Element) => elements(node, 'PointsPath').flatMap(path => children(path).filter(child => child.tagName.endsWith('Vertex')));
const bounds = (items: Point[]) => {
  const x = items.map(p => p.x), y = items.map(p => p.y);
  const left = Math.min(...x), right = Math.max(...x), top = Math.min(...y), bottom = Math.max(...y);
  return { left, top, width: right - left, height: bottom - top, x: (left + right) / 2, y: (top + bottom) / 2 };
};
const tone = (color: string, amount: number) => 'FF' + [1, 3, 5].map(i => {
  const value = parseInt(color.slice(i, i + 2), 16);
  return Math.round(amount < 0 ? value * (1 + amount) : value + (255 - value) * amount).toString(16).padStart(2, '0');
}).join('').toUpperCase();

/** Edit only the original character subtree and its property values. */
export function authorFinal1(source: string, design: RiveDesign | null, avatarScale = 1, cat = false) {
  if (!design) return { rml: source, mappedRegions: [], unmappedRegions: [] };
  const document = new DOMParser().parseFromString(source, 'application/xml');
  const root = document.documentElement!;
  const character = elements(root, 'Node').find(node => name(node) === 'Character');
  if (!character) throw new Error('Final Design 1 character hierarchy was not found.');
  const keyed = new Map<string, Element[]>();
  for (const object of elements(root, 'KeyedObject')) {
    const id = object.getAttribute('objectId')!;
    const previous = keyed.get(id);
    if (previous) previous.push(object);
    else keyed.set(id, [object]);
  }
  let nextId = elements(root, '*').reduce((id, node) => Math.max(id, Number(node.getAttribute('id')?.match(/^0:(\d+)$/)?.[1] ?? 0)), 100000) + 1;
  const id = () => `0:${nextId++}`;
  const tracks = (node: Element) => keyed.get(node.getAttribute('id') ?? '') ?? [];
  const region = (key: string) => design.regions.find(region => region.region === key && region.visibility === 'observed');
  const regional = (key: string, fallback: string) => region(key)?.baseColor ?? fallback;
  const mapped = new Set<string>();
  const feline = design.cat ?? defaultCatDetails;
  const build = design.build ?? neutralBuild;
  const silhouette = {
    balanced: { torso: 1, height: 1, breadth: 1 },
    compact: { torso: .90, height: .86, breadth: 1.07 },
    long: { torso: 1.17, height: .92, breadth: .99 },
    sturdy: { torso: 1, height: .96, breadth: 1.08 },
    lean: { torso: 1.04, height: 1.07, breadth: .95 },
  }[build.shape ?? 'balanced'];
  const fittedWidth = clamp(design.head.width * { round: 1, wedge: .96, broad: 1.06, long: .94, boxy: 1.03, fluffy: 1.04 }[design.head.shape], .85, 1.19);
  const catReach = cat ? Math.max(...(['left','right'] as const).map(side=>{
    const ear=design.portrait?.ears[side];
    const tuft=side==='left'?feline.leftTuft:feline.rightTuft;
    return (ear?.height??1)*(1+tuft*.19)*(1-(ear?.fold??0)*.59);
  })) : 1;
  // Keep tall ear tips inside the portrait while holding the nose and bowl anchor.
  const felineHeight = .76-Math.max(0,catReach-1)*.21-Math.max(0,catReach-1.15)*.44;
  const width = cat ? (.796+.59*(fittedWidth-1))*Math.sqrt(felineHeight/.76) : fittedWidth;
  const height = clamp(design.head.height, .93, 1.08) * (cat ? felineHeight : 1);
  const earHeight = { folded: .70, drop: 1, 'long-drop': 1.22, pointed: -.52 };
  const earWidth = { folded: 1.08, drop: 1, 'long-drop': .86, pointed: .65 };
  const muzzleWidth = { flat: 1.06, short: 1.03, medium: 1, long: .94 }[design.muzzle];

  const dark = (hex: string) => parseInt(hex.slice(1,3),16)*.2126 + parseInt(hex.slice(3,5),16)*.7152 + parseInt(hex.slice(5),16)*.0722 < 75;
  const inkTone = (hex: string, detail = false) => dark(hex) ? detail ? .32 : -.55 : detail ? -.40 : -.64;
  function paint(shape: Element, hex: string, shade = 0, strokeOnly = false) {
    for (const part of children(shape)) {
      if (part.tagName !== 'Stroke' && (strokeOnly || part.tagName !== 'Fill')) continue;
      const coat=dark(hex)&&/crown|torso|foreleg|forearm|haunch|paw|flag tail|silhouette|bib/i.test(name(shape));
      const value = tone(hex, part.tagName === 'Stroke' ? inkTone(hex, strokeOnly) :
        coat&&shade<=0?Math.max(shade,0)+Math.max(0,.086-parseInt(hex.slice(1,3),16)/380):shade);
      for (const color of elements(part, 'SolidColor')) {
        color.setAttribute('colorValue', value);
        for (const object of tracks(color)) for (const k of elements(object, 'KeyFrameColor')) k.setAttribute('value', value);
      }
    }
  }

  if (avatarScale !== 1 || silhouette.height !== 1 || silhouette.breadth !== 1) {
    const stage = character.parentNode as Element;
    const camera = stage.parentNode as Element;
    for (const object of tracks(camera)) {
      const animation = object.parentNode as Element;
      if (!['Play', 'Walk'].includes(name(animation))) continue;
      const cameraScale = children(object).find(track => track.getAttribute('propertyKey') === '16');
      if (!cameraScale) continue;
      // Keep the portrait and its care props in place. The stage origin lies on the paw contact plane.
      const expanded = Math.min(...children(cameraScale).map(frame => get(frame, 'value')));
      const portrait = get(camera, 'scaleX', 1);
      const stageKeys = document.createElement('KeyedObject');
      stageKeys.setAttribute('objectId', stage.getAttribute('id')!);
      for (const key of ['16', '17']) {
        const targetScale = avatarScale * (key === '16' ? silhouette.breadth : silhouette.height);
        const track = cameraScale.cloneNode(true) as Element;
        track.setAttribute('propertyKey', key);
        for (const frame of children(track)) {
          const weight = clamp((portrait - get(frame, 'value')) / (portrait - expanded), 0, 1);
          put(frame, 'value', 1 + (targetScale - 1) * weight);
        }
        stageKeys.appendChild(track);
      }
      animation.appendChild(stageKeys);
      const expandedWidth = avatarScale * silhouette.breadth * Math.max(1, silhouette.torso);
      if(expandedWidth>1){
        const travel=tracks(stage).filter(object=>object.parentNode===animation).flatMap(object=>children(object))
          .find(track=>track.getAttribute('propertyKey')==='13');
        if(travel)for(const frame of children(travel))put(frame,'value',get(frame,'value')*Math.max(.46,1-1.55*(expandedWidth-1)));
      }
    }
  }

  function nodeValue(node: Element, field: string, key: string, change: (n: number) => number, fallback = 0) {
    put(node, field, change(get(node, field, fallback)));
    for (const object of tracks(node)) for (const track of children(object)) {
      if (track.getAttribute('propertyKey') === key) for (const k of children(track)) put(k, 'value', change(get(k, 'value')));
    }
  }

  if (cat) {
    const stage=character.parentNode as Element;
    const play=tracks(stage).find(object=>name(object.parentNode as Element)==='Play');
    if(play){
      const y=document.createElement('KeyedProperty');
      y.setAttribute('propertyKey','14');
      const poses=[[0,0],[63,0],[68,-11],[74,-20],[81,-13],[90,0],
        [174,0],[179,-11],[185,-20],[192,-13],[201,0],[306,0]];
      for(const [frame,offset] of poses){
        const key=document.createElement('KeyFrameDouble');
        put(key,'frame',frame);put(key,'value',get(stage,'y')+offset);
        key.setAttribute('interpolationType','linear');
        y.appendChild(key);
      }
      play.appendChild(y);
    }
    const nodes = new Map(elements(character,'Node').map(node=>[node.getAttribute('id'),node]));
    for(const object of elements(root,'KeyedObject')){
      const target=nodes.get(object.getAttribute('objectId'));
      if(!target)continue;
      const animation=name(object.parentNode as Element);
      const label=name(target);
      if(animation==='Play'&&label==='Shoulders and pelvis'){
        for(const track of children(object).filter(track=>track.getAttribute('propertyKey')==='14'))for(const key of children(track)){
          const n=get(key,'frame');
          const crouch=Math.max(0,1-Math.min(Math.abs(n-61),Math.abs(n-172))/9);
          put(key,'value',get(key,'value')+crouch*9);
        }
      }
      if(!['Idle','Greet'].includes(animation))continue;
      if(label.includes('Tail')&&animation==='Greet'){
        for(const track of children(object).filter(track=>track.getAttribute('propertyKey')==='15'))
          for(const frame of children(track))put(frame,'value',get(frame,'value')*.34);
      }
      if(label.includes('blink'))for(const track of children(object).filter(track=>track.getAttribute('propertyKey')==='17')){
        const frames=children(track);
        if(frames.length===5){
          put(frames[1],'frame',get(frames[1],'frame')-4);
          put(frames[4],'frame',get(frames[4],'frame')+5);
        }
      }
    }
  }

  function position(node: Element, animation?: Element, frame?: number) {
    const [xKey, yKey] = vertexPositionKeys(node);
    const result = { x: get(node, 'x'), y: get(node, 'y') };
    if (!animation || frame === undefined) return result;
    const tracked = tracks(node).find(object => object.parentNode === animation);
    for (const track of tracked ? children(tracked) : []) {
      const key = track.getAttribute('propertyKey');
      if (key !== xKey && key !== yKey) continue;
      const keys = children(track);
      const next = keys.findIndex(k => get(k, 'frame') >= frame);
      const upper = keys[next < 0 ? keys.length - 1 : next];
      const lower = keys[Math.max(0, next - 1)];
      const fraction = !lower || !upper || lower === upper || next < 0 || frame === get(upper, 'frame') ? 1
        : lower.getAttribute('interpolationType') === 'hold' ? 0 : (frame - get(lower, 'frame')) / (get(upper, 'frame') - get(lower, 'frame'));
      if (upper) result[key === xKey ? 'x' : 'y'] = get(lower ?? upper, 'value') * (1 - fraction) + get(upper, 'value') * fraction;
    }
    return result;
  }

  function shapeScale(shapes: Element[], anchor: Element, sx: number, sy: number, anchorY: 'center' | 'top' | 'bottom' | 'root' = 'center', shift = 0) {
    if (sx === 1 && sy === 1 && shift === 0) return;
    const anchorPoints = points(anchor);
    if (!anchorPoints.length) return;
    const pivotAt = (animation?: Element, frame?: number): Point => {
      if (anchorY === 'root') return position(anchorPoints[0], animation, frame);
      const box = bounds(anchorPoints.map(v => position(v, animation, frame)));
      const y = anchorY === 'bottom' ? box.top + box.height : anchorY === 'top' ? box.top + (sy < 0 ? box.height * .16 : 0) : box.y;
      return { x: box.x, y };
    };
    const rest = pivotAt();
    const frames = new Map<Element, Map<number, Point>>();
    const keyedPivot = (animation: Element, frame: number) => {
      let timeline = frames.get(animation);
      if (!timeline) { timeline = new Map(); frames.set(animation, timeline); }
      let sample = timeline.get(frame);
      if (!sample) { sample = pivotAt(animation, frame); timeline.set(frame, sample); }
      return sample;
    };
    const edits: { target: Element; field: string; value: number }[] = [];
    for (const v of shapes.flatMap(points)) {
      const [xKey, yKey] = vertexPositionKeys(v);
      edits.push({ target: v, field: 'x', value: rest.x + (get(v, 'x') - rest.x) * sx + shift });
      edits.push({ target: v, field: 'y', value: rest.y + (get(v, 'y') - rest.y) * sy });
      for (const object of tracks(v)) for (const track of children(object)) {
        const property = track.getAttribute('propertyKey');
        if (property !== xKey && property !== yKey) continue;
        for (const key of children(track)) {
          const point = keyedPivot(object.parentNode as Element, get(key, 'frame'));
          const pivot = property === xKey ? point.x : point.y;
          edits.push({ target: key, field: 'value', value: pivot + (get(key, 'value') - pivot) * (property === xKey ? sx : sy) + (property === xKey ? shift : 0) });
        }
      }
      if (v.tagName === 'CubicDetachedVertex') for (const side of ['in', 'out']) {
        const rotation = get(v, `${side}Rotation`), distance = get(v, `${side}Distance`);
        const x = Math.cos(rotation) * distance * sx, y = Math.sin(rotation) * distance * sy;
        edits.push({ target: v, field: `${side}Rotation`, value: Math.atan2(y, x) }, { target: v, field: `${side}Distance`, value: Math.hypot(x, y) });
      }
    }
    for (const edit of edits) put(edit.target, edit.field, edit.value);
  }

  function outlineFrames(outline: Element[]) {
    const frameMap = new Map<Element, Set<number>>();
    for (const vertex of outline) for (const object of tracks(vertex)) {
      const animation = object.parentNode as Element;
      const frames = frameMap.get(animation) ?? new Set<number>();
      for (const timestamp of elements(object, 'KeyFrameDouble')) frames.add(get(timestamp, 'frame'));
      frameMap.set(animation, frames);
    }
    return frameMap;
  }

  function hide(shape: Element) {
    nodeValue(shape, 'opacity', '18', () => 0, 1);
  }

  // Apply each pose against the untouched source geometry before changing any
  // vertex. The compact muzzle and every attachment then share the same surface.
  function felinePad(muzzle:Element,crown:Element,turn:boolean,projection:number){
    const vertices=points(muzzle),head=points(crown);
    const edits:{node:Element;field:string;v:number}[]=[];
    function fit(animation?:Element,frame?:number){
      const face=bounds(head.map(v=>position(v,animation,frame)));
      const raw=vertices.map(v=>position(v,animation,frame)),box=bounds(raw);
      const yaw=turn?clamp((box.x-face.x)/face.width*2.7,-1,1):1;
      const t=Math.abs(yaw),sign=Math.sign(yaw);
      const padWidth=face.width*(.37+(projection-1)*.15);
      const edge=face.x+sign*face.width*(.535+(projection-1)*.12);
      const targetX=edge-sign*padWidth*.5;
      return raw.map(point=>{
        const u=sign*(point.x-box.x)/box.width,v=(point.y-box.y)/box.height;
        const x=targetX+sign*padWidth*(u-.18*Math.max(0,v)*Math.max(0,u+.3));
        const y=face.top+face.height*(.765+v*.255-.065*u);
        return {x:point.x+(x-point.x)*t,y:point.y+(y-point.y)*t};
      });
    }
    const rest=fit();
    const poses=new Map<Element,Map<number,Point[]>>();
    for(const [animation,frames] of outlineFrames(vertices)){
      poses.set(animation,new Map([...frames].map(frame=>[frame,fit(animation,frame)])));
    }
    vertices.forEach((vertex,i)=>{
      for(const field of ['x','y'] as const)edits.push({node:vertex,field,v:rest[i][field]});
      for(const object of tracks(vertex))for(const track of children(object)){
        const key=track.getAttribute('propertyKey');
        if(key!=='24'&&key!=='25')continue;
        for(const sample of children(track)){
          const pose=poses.get(object.parentNode as Element)?.get(get(sample,'frame'));
          if(pose)edits.push({node:sample,field:'value',v:pose[i][key==='24'?'x':'y']});
        }
      }
      if(vertex.tagName==='CubicDetachedVertex'){
        for(const h of ['inDistance','outDistance'])put(vertex,h,get(vertex,h)*.66);
      }
    });
    for(const {node,field,v} of edits)put(node,field,v);
    for(const stroke of children(muzzle).filter(node=>node.tagName==='Stroke'))put(stroke,'thickness',.68);
  }

  function feature(label: string, anchor: Element, vertices: Element[], contour: (animation?: Element, frame?: number) => Point[], color: string, edged = false) {
    const shape = document.createElement('Shape');
    shape.setAttribute('name', label);
    const drawing = makeCurvedMark(document, contour(), tone(color, 0), id, 0);
    shape.appendChild(drawing.path);
    shape.appendChild(drawing.fill);
    if (edged) {
      const ink = document.createElement('SolidColor');
      ink.setAttribute('colorValue', tone(color, inkTone(color)));
      const stroke = document.createElement('Stroke');
      stroke.setAttribute('join', 'round');
      put(stroke, 'thickness', 1.55);
      stroke.appendChild(ink);
      shape.appendChild(stroke);
    }
    anchor.parentNode!.insertBefore(shape, anchor);
    for (const [animation, frames] of outlineFrames(vertices)) {
      keyCurvedMark(animation, drawing.vertices, [...frames].sort((a,b)=>a-b).map(frame=>({frame,points:contour(animation,frame)})));
    }
    return shape;
  }

  function addPatches(shape: Element, key: string, side: 'front' | 'left' | 'right', farEye?: Element, segment?: 'upper' | 'lower', base?: string, muzzleDirection = 0) {
    const spec = region(key);
    const outline = points(shape);
    if (!spec || outline.length < 3) return;
    const patches: RivePatch[] = [...spec.patches];
    if (segment && spec.baseColor && spec.baseColor.toLowerCase() !== base?.toLowerCase()) {
      patches.push({color: spec.baseColor,points: [{x:-.5,y:-.48},{x:-.26,y:-.39},{x:.23,y:-.44},{x:.5,y:-.48},{x:.5,y:.5},{x:-.5,y:.5}]});
    }
    if (!patches.length) return;
    const frameMap = outlineFrames(outline);
    const original = outline.map(vertex => position(vertex));
    const area = bounds(original);
    let mirrored = false;
    for(let parent=shape.parentNode as Element;parent!==character;parent=parent.parentNode as Element){
      if(name(parent)==='Direction'&&get(parent,'scaleX',1)<0){mirrored=true;break;}
    }
    let previousMask: { node: Element; far: boolean } | undefined;
    for (const patch of patches) {
      // The frontal atlas uses the screen's left as the near side. Keep lateral marks on that side when turning.
      const cheek = patch.points.reduce((sum, p) => sum + p.x, 0) / patch.points.length;
      const anatomicalSide = patch.side ?? (cheek < -.075 ? 'right' : cheek > .075 ? 'left' : 'center');
      const lateral=key==='head'||key==='muzzle'||key==='chest'||(cat&&!!patch.side&&(key==='body'||key==='tail'));
      const farSide=lateral&&side!=='front'&&anatomicalSide!=='center'&&side!==anatomicalSide;
      if(farSide&&!farEye)continue;
      const contour = cat && key === 'head' ? catMuzzleBridge(patch, regional('muzzle',design.palette.muzzle)) : patch.points;
      const coords = contour.map(p => {
        // The photo atlas is frontal. On a pure profile the inner edge of the
        // visible cheek sits towards the nose, with its outer edge towards the ear.
        const x = cat && key==='body' && side!=='front'
          ? (farEye&&side==='left'?-p.x:p.x)
          : cat && muzzleDirection && !farEye && side !== 'front' && anatomicalSide !== 'center'
          ? muzzleDirection * (.34 - .78 * Math.abs(p.x))
          : (mirrored ? -p.x : p.x) + (contour !== patch.points && !farEye ? muzzleDirection*.15 : 0);
        return { x, y: segment ? p.y*.5+(segment==='lower'?.25:-.25) : p.y };
      });
      const rest = coords.map(p => ({ x: area.x + p.x * area.width, y: area.y + p.y * area.height }));
      const anchors = rest.map(point => bindSurface(point, original));
      const project = (animation?: Element, frame?: number) => {
        if (!animation) return rest;
        const animated = outline.map(vertex => position(vertex, animation, frame));
        const box = bounds(animated);
        return coords.map((p, index) => anchors[index] ? applySurface(anchors[index]!, animated)
          : { x: box.x + p.x * box.width, y: box.y + p.y * box.height });
      };
      if (!shape.getAttribute('id')) shape.setAttribute('id', id());
      let mask = cat && previousMask?.far === farSide ? previousMask.node : undefined;
      if (!mask) {
        mask = document.createElement('Node');
        mask.setAttribute('name', `${key} photo marking clip`);
        if(farSide&&farEye){
          const maskId=id();
          mask.setAttribute('id',maskId);
          for(const object of tracks(farEye)){
            const opacity=children(object).find(track=>track.getAttribute('propertyKey')==='18');
            if(!opacity)continue;
            const fade=document.createElement('KeyedObject');
            fade.setAttribute('objectId',maskId);
            fade.appendChild(opacity.cloneNode(true));
            object.parentNode!.appendChild(fade);
          }
        }
        const clip = document.createElement('ClippingShape');
        clip.setAttribute('sourceId', shape.getAttribute('id')!);
        mask.appendChild(clip);
        shape.parentNode!.insertBefore(mask, shape);
        previousMask = { node: mask, far: farSide };
      }
      const marking = document.createElement('Shape');
      marking.setAttribute('name', `${key} photo marking`);
      const curved = makeCurvedMark(document, project(), tone(patch.color, 0), id, 0);
      marking.appendChild(curved.path);
      marking.appendChild(curved.fill);
      mask.appendChild(marking);
      for (const [animation, frames] of frameMap) keyCurvedMark(animation, curved.vertices,
        [...frames].sort((a, b) => a - b).map(frame => ({ frame, points: project(animation, frame) })));
      mapped.add(key);
    }
  }

  function tuft(shape: Element, label: string, angle: number, amount: number, hex: string) {
    const outline = points(shape);
    if (amount < .08 || outline.length < 3) return;
    const original = outline.map(vertex => position(vertex));
    const center = bounds(original);
    const direction = { x: Math.cos(angle), y: Math.sin(angle) };
    const boundaries = original.flatMap((a, index) => {
      const b = original[(index + 1) % original.length];
      const vx = b.x - a.x, vy = b.y - a.y;
      const cross = direction.x * vy - direction.y * vx;
      if (Math.abs(cross) < .001) return [];
      const ax = a.x - center.x, ay = a.y - center.y;
      const along = (ax * direction.y - ay * direction.x) / cross;
      const distance = (ax * vy - ay * vx) / cross;
      return along >= 0 && along <= 1 && distance >= 0 ? [{index,along,distance}] : [];
    });
    const anchor = boundaries.sort((a,b)=>b.distance-a.distance)[0];
    if(!anchor)return;
    const texture = design?.portrait?.fur.texture ?? 'smooth';
    const plush = texture === 'plush';
    const half = plush ? 11 : texture === 'curly' ? 6.5 : texture === 'shaggy' ? 5.6 : 5;
    const forehead=label.startsWith('Forehead');
    const reach = amount * (forehead ? 5.3 : texture === 'plush' ? 12 : texture === 'shaggy' ? 11 : texture === 'wavy' ? 8 : 6);
    const bend = texture === 'smooth' ? 0 : texture === 'curly' ? 3.8 : 2.1;
    const project = (animation?: Element, frame?: number) => {
      const points = animation ? outline.map(vertex => position(vertex, animation, frame)) : original;
      const box = bounds(points), a=points[anchor.index], b=points[(anchor.index+1)%points.length];
      const tip={x:a.x+(b.x-a.x)*anchor.along,y:a.y+(b.y-a.y)*anchor.along};
      const length = Math.max(1, Math.hypot(tip.x - box.x, tip.y - box.y));
      const x = (tip.x-box.x)/length, y = (tip.y-box.y)/length;
      const at = (out: number, along: number) => ({ x: tip.x + out*x - along*y, y: tip.y + out*y + along*x });
      return plush ? [at(-7,-half),at(reach*.19,-half*.8),at(reach*.76,-half*.53),at(reach,-half*.14),
        at(reach*.91,half*.24),at(reach*.53,half*.6),at(-7,half)] : [at(-5,-half),at(reach*.44,-half*.74),at(reach,bend),at(reach*.52,half*.72),at(-5,half)];
    };
    const mark = document.createElement('Shape');
    mark.setAttribute('name', label);
    const curved = makeCurvedMark(document, project(), tone(hex, 0), id, 0);
    const sourceStroke = children(shape).find(node => node.tagName==='Stroke');
    const stroke = document.createElement('Stroke');
    for(const field of ['thickness','cap','join'])if(sourceStroke?.hasAttribute(field))stroke.setAttribute(field,sourceStroke.getAttribute(field)!);
    if(plush)put(stroke,'thickness',get(sourceStroke??shape,'thickness',2)*.68);
    const ink = document.createElement('SolidColor');
    ink.setAttribute('colorValue',tone(hex,plush?inkTone(hex)*.57:inkTone(hex)));
    stroke.appendChild(ink);
    mark.appendChild(curved.path); mark.appendChild(curved.fill); mark.appendChild(stroke);
    shape.parentNode!.insertBefore(mark,shape.nextSibling);
    for(const [animation,frames] of outlineFrames(outline)) keyCurvedMark(animation,curved.vertices,
      [...frames].sort((a,b)=>a-b).map(frame=>({frame,points:project(animation,frame)})));
  }

  for (const view of children(character).filter(node => node.tagName === 'Node')) {
    const shapes = elements(view, 'Shape');
    const find = (value: string) => shapes.find(shape => name(shape) === value);
    const crown = find('Ochre crown');
    const muzzle = find('Cream muzzle');
    const isTurn = name(view).includes('walk turn artwork');
    const side = name(view).toLowerCase().includes('left') ? 'left' : name(view).toLowerCase().includes('right') ? 'right' : 'front';
    const face = elements(view, 'Node').find(node => name(node) === 'Facial drawing');
    const ears = shapes.filter(shape => name(shape) === 'Ear silhouette');
    const farEye=isTurn?shapes.find(shape=>name(shape)==='Eye ink'&&tracks(shape).some(object=>children(object).some(track=>track.getAttribute('propertyKey')==='18'))):undefined;
    const isFarIris = (iris: Element) => isTurn &&
      tracks(iris).some(object => children(object).some(track => track.getAttribute('propertyKey') === '18'));
    const earGroups = ears.map(ear => {
      if (!isTurn) return children(ear.parentNode as Element).filter(node => node.tagName === 'Shape');
      const index = shapes.indexOf(ear);
      let start = index;
      while (start > 0 && /brush hair|ear pencil|underside|fold wash/.test(name(shapes[start - 1]).toLowerCase())) start--;
      return shapes.slice(start, index + 1);
    });
    if (face && muzzle && points(muzzle).length) {
      // Keep the muzzle center at its authored position against the bowl and brush.
      const anchor = bounds(points(muzzle).map(v => position(v)));
      nodeValue(face, 'scaleX', '16', n => n * width, 1);
      nodeValue(face, 'scaleY', '17', n => n * height, 1);
      nodeValue(face, 'x', '13', n => n + anchor.x * (1 - width));
      nodeValue(face, 'y', '14', n => n + anchor.y * (1 - height)+(cat&&side!=='front'?8:0));
    } else if (crown) {
      const start = shapes.indexOf(earGroups[0]?.[0] ?? crown);
      const end = shapes.indexOf(ears.at(-1) ?? crown);
      shapeScale(shapes.slice(start, end + 1), crown, width, height);
    }
    function earSide(index:number){return (index===0)!==(side==='left')?'right':'left';}
    if (!cat) ears.forEach((ear, index) => {
      const setting=design.portrait?.ears[earSide(index)];
      const form=setting?.shape??design.ears;
      const height=clamp((setting?.height??1)*(1-.20*(setting?.fold??0)),.68,1.27);
      const shift=(setting?.set??0)*30*(index===0?-1:1);
      if(!isTurn&&shift)nodeValue(ear.parentNode as Element,'x','13',n=>n+shift);
      shapeScale(earGroups[index],ear,earWidth[form]*(setting?.width??1),earHeight[form]*height,'top',isTurn?shift:0);
    });
    if (cat && crown && muzzle) {
      for (const part of earGroups.flat()) hide(part);
      for (const part of shapes.filter(shape => /^(Smile|Smile corner|Whisker dot|Nose highlight|Arched brow|Eyebrow|Umber brush hair|Crown sunlight|Crown pencil)$/.test(name(shape)))) hide(part);
      for (const shape of shapes.filter(shape => /^(Eye ink|Hazel iris|Deep pupil|Window catchlight|Reflected glint)$/.test(name(shape)))) {
        shapeScale([shape], shape, name(shape)==='Deep pupil' ? .38 : 1.02, .79);
        if (name(shape)==='Deep pupil') {
          for(const ellipse of elements(shape,'Ellipse'))put(ellipse,'width',get(ellipse,'width')*.49);
          shape.setAttribute('name','Cat vertical pupil');
        }
      }
    }
    if (muzzle && design.portrait) {
      const snout=design.portrait.snout;
      const parts=shapes.filter(shape=>/^(Cream muzzle|Chocolate nose|Nose highlight|Whisker dot|Smile|Smile corner)$/.test(name(shape)));
      const anchor=bounds(points(muzzle).map(vertex=>position(vertex)));
      // Preserve the lower muzzle contact edge against the authored bowl while the nose and mouth follow the snout.
      const catProfile = cat && side!=='front' ? {flat:.68,short:.93,medium:1,long:1.05}[design.muzzle] : 1;
      const crownX = crown ? bounds(points(crown).map(vertex=>position(vertex))).x : anchor.x;
      const profileShift = (catProfile-1)*19 * (isTurn ? 0 : Math.sign(anchor.x-crownX));
      shapeScale(parts,muzzle,side==='front'?snout.width:snout.projection*catProfile,
        side==='front'?snout.projection:1+(snout.width-1)*.55,'bottom',profileShift);
      const bite=find('Open mouth during bite');
      if(bite){
        const bottom=anchor.top+anchor.height;
        nodeValue(bite,'x','13',n=>anchor.x+(n-anchor.x)*snout.width);
        nodeValue(bite,'y','14',n=>bottom+(n-bottom)*snout.projection);
        nodeValue(bite,'scaleX','16',n=>n*snout.width,1);
        nodeValue(bite,'scaleY','17',n=>n*snout.projection,1);
      }
    } else if(muzzle)shapeScale([muzzle],muzzle,side==='front'?muzzleWidth:{flat:.87,short:.94,medium:1,long:1.09}[design.muzzle],1);

    if(cat&&side!=='front'&&crown&&muzzle){
      const reach={flat:.68,short:.93,medium:1,long:1.13}[design.muzzle];
      felinePad(muzzle,crown,isTurn,reach*(design.portrait?.snout.projection??1));
    }
    const paws = shapes.filter(shape => name(shape) === 'Paw');
    const forelegs = shapes.filter(shape => name(shape) === 'Foreleg');
    const fur = design.portrait?.fur;
    const reach = (cat && feline.hairless ? 0 : fur?.length ?? 0) * (fur?.texture === 'smooth' ? .24 : 1);
    const bodyFur = reach * (fur?.body ?? 0);
    const ruff = reach * (fur?.ruff ?? 0);
    const chest = find('Chest bib') ?? find('Cream bib');
    const torso = find('Torso') ?? find('Profile torso');
    const tail = find('Flag tail');
    const tailFur = reach * (fur?.tail ?? 0);
    const standing = side !== 'front' || name(view) === 'Three-quarter turn';
    const bodyHex = regional('body', design.palette.coat);
    const headHex = regional('head', design.palette.face);
    if (crown && reach > .25) {
      const cheekVolume = reach * (fur?.cheeks ?? 0);
      shapeScale(shapes.filter(shape => /^(Ochre crown|Crown sunlight|Cheek wash|Crown pencil)$/.test(name(shape))), crown,
        1 + .095 * cheekVolume, 1 + .045 * reach, 'top');
    }
    if (chest) {
      shapeScale(shapes.filter(shape => /^(Chest bib|Cream bib|Bib pencil tufts)$/.test(name(shape))), chest,
        1 + (build.chestWidth - 1) * (standing ? .56 : .92) + .14 * ruff, 1 + .08 * ruff, 'bottom');
    }
    if (torso) {
      const breadth = standing ? 1 + (build.shoulderWidth - 1) * .5 + (design.body.torsoLength - 1) * .38 : build.shoulderWidth;
      shapeScale(shapes.filter(shape => /Torso|Flank hair|Coat highlight/.test(name(shape))), torso,
        breadth * (side === 'front' ? 1 : silhouette.torso) + bodyFur * .08,
        1 + (design.body.chestDepth - 1) * .52 + bodyFur * .12, 'bottom');
    }
    if (tail) {
      if(cat&&design.tail!=='plume'&&design.tail!=='short'){
        // The original dog's flag has two hard points at the end. Keep the
        // existing pivot but give the cat a continuous, round-tipped taper.
        const curled=design.tail==='curled';
        const curve=curled?[[0,0],[15,-6],[25,-21],[22,-33],[26,-36],[34,-27],[34,-13],[26,0],[14,6],[1,7]]:
          [[0,0],[14,-5],[29,-14],[39,-29],[43,-28],[42,-19],[35,-7],[25,2],[11,6],[1,7]];
        const vertices=points(tail);
        const pointAt=(fraction:number)=>{
          const i=Math.floor(fraction*curve.length),t=fraction*curve.length-i;
          const a=curve[i],b=curve[(i+1)%curve.length];
          return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
        };
        if(!isTurn&&vertices.length===curve.length){
          vertices.forEach((v,i)=>{
            const [x,y]=curve[i],past=curve[(i+curve.length-1)%curve.length],next=curve[(i+1)%curve.length];
            put(v,'x',x);put(v,'y',y);
            const angle=Math.atan2(next[1]-past[1],next[0]-past[0]);
            put(v,'outRotation',angle);put(v,'inRotation',angle+Math.PI);
            put(v,'outDistance',Math.hypot(x-next[0],y-next[1])*.32);
            put(v,'inDistance',Math.hypot(x-past[0],y-past[1])*.32);
          });
        }else if(isTurn){
          const sign=side==='right'?-1:1;
          const origin=position(vertices[0]);
          vertices.forEach((v,i)=>{
            const [x,y]=pointAt(i/vertices.length);
            const dx=origin.x+sign*x-get(v,'x'),dy=origin.y+y-get(v,'y');
            put(v,'x',get(v,'x')+dx);put(v,'y',get(v,'y')+dy);
            for(const object of tracks(v))for(const track of children(object)){
              const offset=track.getAttribute('propertyKey')==='24'?dx:dy;
              for(const key of children(track)){
                const root=position(vertices[0],object.parentNode as Element,get(key,'frame'));
                const weight=clamp((-root.y-24)/38,0,1);
                put(key,'value',get(key,'value')+offset*weight);
              }
            }
          });
        }
        const tip=find('Tail tip');
        if(tip)hide(tip);
      }
      const [length, lift] = {
        straight: [1.12, cat ? .89 : .56], curled: [.71, .94], plume: [1, 1], short: [.43, .41],
      }[design.tail];
      const volume = tailFur > .25 ? tailFur : 0;
      shapeScale(shapes.filter(shape => /^(Flag tail|Tail tip)$/.test(name(shape))), tail,
        length * (1 + .24 * volume) * (cat ? 1.33*feline.tailLength : 1), lift * (1 + .5 * volume) * (cat ? 1.16 : 1), 'root');
    }

    let muzzleDirection = 0;
    if (cat && crown && muzzle) {
      const nose = find('Chocolate nose');
      if (nose) hide(nose);
      const mouthAnchor = nose ?? muzzle;
      const muzzleOutline = points(muzzle), headOutline = points(crown);
      const outline = [...headOutline,...muzzleOutline];
      const at = (vertices: Element[], animation?: Element, frame?: number) => bounds(vertices.map(vertex=>position(vertex,animation,frame)));
      const yaw = (animation?: Element, frame?: number) => {
        if(side==='front')return 0;
        if(!isTurn)return 1;
        const head = at(headOutline,animation,frame), mouth = at(muzzleOutline,animation,frame);
        return clamp((mouth.x-head.x)/head.width*2.95,-1,1);
      };
      muzzleDirection = side !== 'front' ? Math.sign(yaw()) : 0;
      const facing = (animation?: Element, frame?: number) => side === 'front' ? 0 :
        isTurn ? yaw(animation,frame) : muzzleDirection;
      feature('Cat nose',mouthAnchor,outline,(animation,frame)=>{
        const {x,noseY:y,noseWidth:w,noseHeight:h}=catMuzzleAnchors(at(muzzleOutline,animation,frame),facing(animation,frame));
        return [{x:x-w,y:y-h*.18},{x:x-w*.6,y:y-h*.7},{x:x+w*.6,y:y-h*.7},
          {x:x+w,y:y-h*.18},{x:x+w*.28,y:y+h*.55},{x:x-w*.28,y:y+h*.55}];
      },design.palette.nose,true);
      const support = design.portrait ?? portraitDefaults(design);
      for (const sign of [-1,1] as const) {
        const eyeSide = (sign===1)!==(side==='left'&&!isTurn) ? 'left' : 'right';
        const ear = support.ears[eyeSide];
        const tuft = eyeSide==='left' ? feline.leftTuft : feline.rightTuft;
        const contour = (animation?: Element, frame?: number)=>catEar(at(headOutline,animation,frame),sign,ear,yaw(animation,frame),tuft);
        const outer=feature(`${eyeSide} cat ear outline`,crown,outline,contour,ear.color,true);
        feature(`${eyeSide} cat ear inner wash`,outer,outline,(animation,frame)=>{
          const edge=contour(animation,frame), box=bounds(edge);
          return edge.map(point=>({x:box.x+(point.x-box.x)*.60,y:box.y+(point.y-box.y)*.62+box.height*.07}));
        },dark(ear.color)?'#875f66':'#c89394');
        const surface = eyeSide==='right'?'nearEar':'farEar';
        for(const patch of region(surface)?.patches??[]){
          if(!outer.getAttribute('id'))outer.setAttribute('id',id());
          const mark=feature(`${eyeSide} cat ear marking`,outer,outline,(animation,frame)=>{
            const box=bounds(contour(animation,frame));
            return patch.points.map(point=>({x:box.x+point.x*box.width,y:box.y+point.y*box.height}));
          },patch.color);
          const mask=document.createElement('Node');
          mask.setAttribute('name',`${eyeSide} cat ear marking clip`);
          const clip=document.createElement('ClippingShape');
          clip.setAttribute('sourceId',outer.getAttribute('id')!);
          outer.parentNode!.insertBefore(mask,mark);
          mask.appendChild(clip);
          mask.appendChild(mark);
          mapped.add(surface);
        }
        const whiskerColor=dark(headHex)?'#c0b1b6':'#55434a';
        if (feline.whiskers > .04) for (const row of [-1,0,1]) {
          feature(`${eyeSide} cat whisker ${row+2}`,mouthAnchor,outline,(animation,frame)=>
            catWhisker(at(muzzleOutline,animation,frame),sign,row,feline.whiskers,facing(animation,frame)),whiskerColor);
        }
        feature(`${eyeSide} cat mouth line`,mouthAnchor,outline,(animation,frame)=>{
          const box=at(muzzleOutline,animation,frame);
          const turn=facing(animation,frame);
          const {x,mouthY:y}=catMuzzleAnchors(box,turn);
          const reach=box.width*(sign*turn>0 ? .17*(1-Math.abs(turn)*.84) : .17+Math.abs(turn)*.15);
          const thickness=box.width*.014;
          return [{x,y:y-thickness},{x:x+sign*reach*.42,y:y+box.height*.11},{x:x+sign*reach,y:y+box.height*.04},
            {x:x+sign*reach*.42,y:y+box.height*.15},{x,y:y+thickness}];
        },dark(regional('muzzle',design.palette.muzzle))?'#beb0ac':'#49333c');
      }
      feature('Cat philtrum',mouthAnchor,outline,(animation,frame)=>{
        const box=at(muzzleOutline,animation,frame), line=box.width*.012;
        const {x,noseY,noseHeight,mouthY}=catMuzzleAnchors(box,facing(animation,frame));
        return [{x:x-line,y:noseY+noseHeight*.30},{x:x+line,y:noseY+noseHeight*.30},
          {x:x+line,y:mouthY},{x:x-line,y:mouthY}];
      },dark(regional('muzzle',design.palette.muzzle))?'#beb0ac':'#49333c');
    }

    for (const shape of shapes) {
      const title = name(shape);
      if (/bandana|^Profile contact/.test(title)) continue;
      const ear = earGroups.findIndex(group => group.includes(shape));
      if (ear >= 0) {
        const key = (ear === 0) !== (side === 'left') ? 'nearEar' : 'farEar';
        paint(shape, design.portrait?.ears[earSide(ear)].color ?? regional(key, design.palette.ears), title === 'Cool underside' ? -.24 : title === 'Fold wash' ? .16 : 0);
        if (!cat && title === 'Ear silhouette') addPatches(shape, key, side);
      } else if (title === 'Ochre crown') {
        paint(shape, headHex); addPatches(shape, 'head', side,farEye,undefined,undefined,muzzleDirection);
        if(cat&&!feline.hairless){
          const outline=points(shape);
          const detail='#'+tone(headHex,dark(headHex)?.33:-.40).slice(2);
          for(const sign of side==='front'||isTurn?[-1,1]:[muzzleDirection>0?-1:1]){
            for(const row of [0,1])feature('Cheek pencil fur',shape,outline,(animation,frame)=>{
              const box=bounds(outline.map(v=>position(v,animation,frame)));
              const y=.18+row*.052;
              return [[.42,y],[.35,y+.042],[.32,y+.045],[.365,y+.045]]
                .map(([u,v])=>({x:box.x+sign*u*box.width,y:box.y+v*box.height}));
            },detail);
          }
        }
      } else if (/Crown sunlight|Cheek wash/.test(title)) paint(shape, headHex, title === 'Crown sunlight' ? (dark(headHex) ? .12 : .18) : -.13);
      else if (title === 'Cream muzzle') { paint(shape, regional('muzzle', design.palette.muzzle)); addPatches(shape, 'muzzle', side,farEye,undefined,undefined,muzzleDirection); }
      else if (title === 'Chocolate nose') paint(shape, design.palette.nose, dark(headHex) ? -.2 : 0);
      else if (title === 'Nose highlight') paint(shape, design.palette.nose, .24);
      else if (title === 'Hazel iris') {
        const eyeSide = side === 'front' ? get(shape.parentNode as Element, 'x') > 0 ? 'left' : 'right'
          : isFarIris(shape) ? side === 'left' ? 'right' : 'left' : side;
        paint(shape, design.irises?.[eyeSide] ?? design.palette.eyes);
        shape.setAttribute('name', eyeSide === 'left' ? 'Left iris' : 'Right iris');
      }
      else if (/Cream bib|Chest bib/.test(title)) { paint(shape, regional('chest', design.palette.coat)); addPatches(shape, 'chest', side); }
      else if (/Tail tip|Flag tail/.test(title)) { paint(shape, regional('tail', design.palette.coat), title === 'Tail tip' ? .18 : -.14); if (title === 'Flag tail') addPatches(shape, 'tail', side,cat?farEye:undefined); }
      else if (/Crown pencil|Smile|Whisker dot/.test(title)) paint(shape, /Crown/.test(title) ? headHex : regional('muzzle', design.palette.muzzle), 0, true);
      else if (/Flank hair|Bib pencil tufts|Toe seam/.test(title)) paint(shape, title === 'Bib pencil tufts' ? regional('chest', bodyHex) : bodyHex, 0, true);
      else if (/Torso|Foreleg|Forearm|Haunch|Paw|Coat highlight/i.test(title)) {
        const ghosted = elements(shape, 'SolidColor').some(node => ['FFCFAD80','FFAC794D'].includes(node.getAttribute('colorValue') ?? ''));
        const isPaw = title === 'Paw';
        const isLeg = /^(Foreleg|Forearm|Haunch)$/.test(title);
        let key = 'body';
        if (isPaw || isLeg) {
          const index = paws.indexOf(shape);
          const lateralFar = side === 'front' ? isPaw ? get(shape.parentNode as Element,'x')>0 : forelegs.indexOf(shape)===0 : ghosted;
          const far = side === 'left' ? !lateralFar : lateralFar;
          const rear = isPaw ? side === 'front' ? index >= 2 : index % 2 === 1 : title === 'Haunch';
          const limb = `${far ? 'far' : 'near'}${rear ? 'Rear' : 'Front'}`;
          key = `${limb}${isPaw ? 'Paw' : 'Upper'}`;
          const lower = `${limb}Lower`;
          const base = regional(key, isPaw ? regional(lower, bodyHex) : bodyHex);
          const neutralThickness = cat ? (isPaw ? .87 : .92) : 1;
          const thickness = neutralThickness + (build.legThickness - 1) * (isPaw ? .45 : .84) + bodyFur * .075;
          shapeScale([shape], shape, thickness, isLeg && standing ? 1 + (design.body.legLength - 1) * .38 : 1, 'bottom');
          paint(shape, base, ghosted ? -.17 : dark(base) && isLeg ? .035 : 0);
          addPatches(shape, key, side, undefined, isLeg ? 'upper' : undefined, base);
          if (isLeg) addPatches(shape, lower, side, undefined, 'lower', base);
          continue;
        }
        paint(shape, bodyHex, ghosted ? -.16 : title === 'Coat highlight' ? (dark(bodyHex) ? .14 : .2) : 0);
        if (/Torso/i.test(title)) addPatches(shape, key, side,cat?farEye:undefined);
      }
    }
    if(isTurn && design.irises && (design.irises.left??design.palette.eyes)!==(design.irises.right??design.palette.eyes)){
      const irises=shapes.filter(shape=>name(shape)==='Left iris'||name(shape)==='Right iris');
      const far=irises.find(isFarIris), near=irises.find(shape=>shape!==far);
      const object=far&&tracks(far).find(entry=>name(entry.parentNode as Element)==='Walk');
      const opacity=object&&children(object).find(track=>track.getAttribute('propertyKey')==='18');
      if(far&&near&&object&&opacity){
        const timeline=object.parentNode as Element;
        const frames=children(opacity);
        const start=get(frames[0],'frame'),end=get(frames.at(-1)!,'frame');
        const valueAt=(keys:Element[],frame:number,fallback:number)=>{
          if(!keys.length)return fallback;
          const next=keys.findIndex(key=>get(key,'frame')>=frame);
          const high=keys[next<0?keys.length-1:next],low=keys[Math.max(0,next-1)];
          if(next<=0||low===high)return get(high,'value');
          return get(low,'value')+(get(high,'value')-get(low,'value'))*
            ((frame-get(low,'frame'))/(get(high,'frame')-get(low,'frame')));
        };
        const centerX=(iris:Element,frame:number)=>{
          const motion=tracks(iris).find(entry=>entry.parentNode===timeline);
          const field=(key:string,fallback:number)=>{
            const track=motion&&children(motion).find(el=>el.getAttribute('propertyKey')===key);
            return valueAt(track?children(track):[],frame,fallback);
          };
          return bounds(points(iris).map(vertex=>position(vertex,timeline,frame))).x*field('16',1)+field('13',0);
        };
        // The source turn fades the eye on the opposite side from its front pose.
        // Keep the near iris on its anatomical side while both eyes are visible.
        for(const iris of [far,near]){
          const group=document.createElement('Node');
          group.setAttribute('id',id());
          group.setAttribute('name',name(iris)+' artwork');
          const index=shapes.indexOf(iris);
          const parts=shapes.slice(index-3,index+2);
          view.insertBefore(group,parts[0]);
          for(const part of parts)group.appendChild(part);
          const keyedGroup=document.createElement('KeyedObject');
          keyedGroup.setAttribute('objectId',group.getAttribute('id')!);
          const x=document.createElement('KeyedProperty');
          x.setAttribute('propertyKey','13');
          for(let frame=start;frame<=end;frame++){
            const step=document.createElement('KeyFrameDouble');
            put(step,'frame',frame);
            step.setAttribute('interpolationType','linear');
            const distance=centerX(near,frame)-centerX(far,frame);
            put(step,'value',iris===far?distance:-distance*valueAt(frames,frame,1));
            x.appendChild(step);
          }
          keyedGroup.appendChild(x);
          timeline.appendChild(keyedGroup);
        }
      }
    }
    if(fur&&crown){
      const fringe=reach*(.30+.70*fur.fringe), cheeks=reach*(.25+.75*fur.cheeks);
      tuft(crown,'Forehead fur tuft',-1.42,fringe,headHex);
      if(fur.texture!=='smooth')tuft(crown,'Forehead secondary fur tuft',-1.85,fringe*.84,headHex);
      for (const angle of cheeks > .52 ? [.13,.62,2.52,3.01] : [.51,2.63]) tuft(crown,'Cheek fur silhouette',angle,cheeks,headHex);
      if(chest)for(const angle of ruff > .58 ? [.21,.76,2.37,2.93] : [.55,2.59])tuft(chest,'Neck ruff fur silhouette',angle,ruff,regional('chest',bodyHex));
      if(torso)for(const angle of [.48,2.68,3.12])tuft(torso,'Body coat silhouette',angle,bodyFur,bodyHex);
      if(tail)for(const angle of [-2.4,-1.6])tuft(tail,'Tail plume silhouette',angle,tailFur,regional('tail',bodyHex));
    }
  }
  const walk = cat && elements(root, 'LinearAnimation').find(animation => name(animation) === 'Walk');
  if (walk) compactWalkGeometry(walk);
  return { rml: new XMLSerializer().serializeToString(document), mappedRegions: [...mapped],
    unmappedRegions: design.regions.filter(item => item.patches.length && !mapped.has(item.region)).map(item => item.region) };
}
