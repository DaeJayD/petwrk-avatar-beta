import { defaultRiveDesign, type RiveDesign } from './shared/rive-design';
import type { Hint, View } from './fit';

function response(overrides: Partial<RiveDesign>): RiveDesign {
  return {
    ...defaultRiveDesign(),
    uncertainties: ['Synthetic fixture. Treat occluded markings as unknown.'],
    ...overrides,
  };
}

const partialBody = { ...defaultRiveDesign().body, visibility: 'head-only' as const };
const asymmetry: RiveDesign['regions'] = [
  { region: 'head', visibility: 'observed', baseColor: '#c6a380', patches: [
    { color: '#694b3b', points: [{ x: -0.41, y: -0.22 }, { x: -0.18, y: -0.34 }, { x: -0.10, y: 0.11 }, { x: -0.38, y: 0.21 }] },
  ] },
  { region: 'farEar', visibility: 'hidden', baseColor: null, patches: [] },
];

export type Fixture = { view: View; baseline: RiveDesign; target: RiveDesign; hints: Hint[] };
export const fixtures: Record<string, Fixture> = {
  'folded-ear-front': {
    view: 'front', baseline: response({ ears: 'folded', muzzle: 'short' }),
    target: response({ ears: 'drop', muzzle: 'short' }),
    hints: [
      { trait: 'ears', alternative: 'drop', reason: 'Compare how far the ear tips hang.' },
      { trait: 'head', alternative: { shape: 'broad', width: 1.08, height: 1 }, reason: 'Compare the width of the head outline.' },
    ],
  },
  'pointed-ear-profile': {
    view: 'profile-right', baseline: response({ ears: 'folded', muzzle: 'long' }),
    target: response({ ears: 'pointed', muzzle: 'long' }),
    hints: [{ trait: 'ears', alternative: 'pointed', reason: 'Compare the tip and height of the visible ear.' }],
  },
  'short-muzzle-profile': {
    view: 'profile-right', baseline: response({ ears: 'drop', muzzle: 'medium' }),
    target: response({ ears: 'drop', muzzle: 'short' }),
    hints: [{ trait: 'muzzle', alternative: 'short', reason: 'Compare projection from the face to nose.' }],
  },
  'long-muzzle-profile': {
    view: 'profile-right', baseline: response({ ears: 'drop', muzzle: 'medium' }),
    target: response({ ears: 'drop', muzzle: 'long' }),
    hints: [{ trait: 'muzzle', alternative: 'long', reason: 'Compare the nose projection in profile.' }],
  },
  'asymmetric-front': {
    view: 'front', baseline: response({ regions: asymmetry }),
    target: response({ regions: asymmetry, ears: 'long-drop' }),
    hints: [{ trait: 'ears', alternative: 'long-drop', reason: 'Check ear length while retaining the visible patch.' }],
  },
  'head-only-front': {
    view: 'front', baseline: response({ body: partialBody }),
    target: response({ body: partialBody, head: { shape: 'broad', width: 1.1, height: 0.94 } }),
    hints: [{ trait: 'head', alternative: { shape: 'broad', width: 1.1, height: 0.94 }, reason: 'Compare head width. The body is out of frame.' }],
  },
};
