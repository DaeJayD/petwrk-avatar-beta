export const RIG_PROFILES={
  otty:{label:'Original Otty',torso:1,legs:1},
  compact:{label:'Compact',torso:.92,legs:.9},
  'long-body':{label:'Longer body',torso:1.12,legs:.95},
  'long-legged':{label:'Longer legs',torso:.98,legs:1.12},
} as const;
export type RigProfile=keyof typeof RIG_PROFILES;
export const MOTION_DEFAULTS={pace:1,bounce:1,posture:0,greeting:false,touchResponse:'rollover' as 'rollover'|'affection'};
export const PERSONALITIES={
  Original:{...MOTION_DEFAULTS},
  Calm:{pace:.85,bounce:.8,posture:-.04,greeting:true,touchResponse:'affection' as const},
  Playful:{pace:1.15,bounce:1.2,posture:.04,greeting:true,touchResponse:'rollover' as const},
};
