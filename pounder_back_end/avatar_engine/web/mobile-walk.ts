import type { Document, Element } from '@xmldom/xmldom';
import { elementChildren } from '../src/rig-surface';
import { compactWalkGeometry } from '../src/walk-geometry';

const vertexProperties = new Map([
  ['24', 'x'], ['25', 'y'],
  ['84', 'inRotation'], ['85', 'inDistance'],
  ['86', 'outRotation'], ['87', 'outDistance'],
]);

type Track = { object: Element; property: Element; key: string };

/** Drop tracks that cannot affect the rest pose or any animation blend. */
export function optimizeMobileWalk(document: Document, compact: boolean) {
  const animations = Array.from(document.getElementsByTagName('LinearAnimation'));
  const walk = animations.find(animation => animation.getAttribute('name') === 'Walk');
  if (!walk) return;
  if (compact) compactWalkGeometry(walk);

  const vertices = new Map<string, Element>();
  for (const tag of ['StraightVertex', 'CubicDetachedVertex']) {
    for (const vertex of Array.from(document.getElementsByTagName(tag))) {
      const id = vertex.getAttribute('id');
      if (id) vertices.set(id, vertex);
    }
  }
  const tracksByVertex = new Map<string, Track[]>();
  for (const animation of animations) {
    for (const object of elementChildren(animation)) {
      if (object.tagName !== 'KeyedObject') continue;
      const id = object.getAttribute('objectId') ?? '';
      if (!vertices.has(id)) continue;
      const tracks = tracksByVertex.get(id) ?? [];
      for (const property of elementChildren(object)) {
        const key = property.getAttribute('propertyKey') ?? '';
        if (vertexProperties.has(key)) tracks.push({object, property, key});
      }
      tracksByVertex.set(id, tracks);
    }
  }

  for (const [id, tracks] of tracksByVertex) {
    const vertex = vertices.get(id)!;
    const rest = (key: string) => Number(vertex.getAttribute(vertexProperties.get(key)!) ?? 0);
    const constant = (key:string) => tracks.filter(track => track.key === key).every(({property}) =>
      elementChildren(property).every(frame => frame.tagName === 'KeyFrameDouble' &&
        Number(frame.getAttribute('value')) === rest(key)));
    const removable = new Set([...vertexProperties.keys()].filter(constant));
    // A handle with zero length has no direction throughout the state machine.
    if (removable.has('85') && rest('85') === 0) removable.add('84');
    if (removable.has('87') && rest('87') === 0) removable.add('86');
    for (const {object, property, key} of tracks) {
      if (!removable.has(key)) continue;
      object.removeChild(property);
      if (!elementChildren(object).length) object.parentNode!.removeChild(object);
    }
  }
}
