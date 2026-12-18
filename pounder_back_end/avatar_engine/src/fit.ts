export const views = ['front', 'three-quarter', 'profile-right', 'profile-left', 'unknown'] as const;
export type View = typeof views[number];
export type Trait = 'head' | 'muzzle' | 'ears';
export type Hint = { trait: Trait; alternative: unknown; reason: string };
