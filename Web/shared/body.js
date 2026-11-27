// Hit parts of the character, in the character's local frame relative to the capsule centre
// (cm; x forward, y right, z up). They follow the character model's shape: head, body, two arms
// holding the gun forward, two legs. Unreal reads the same table (keep both in sync).
// part: 'head' uses the gun's HeadMult, 'limb' uses LimbMult, 'body' is x1.

const STAND = [
  { name: 'head', part: 'head', c: [2, 0, 72], r: 17 },
  { name: 'torso', part: 'body', c: [0, 0, 28], size: [30, 44, 56] },
  { name: 'armR', part: 'limb', c: [20, 17, 34], size: [42, 13, 13] },
  { name: 'armL', part: 'limb', c: [24, -9, 33], size: [44, 13, 13], yaw: 18 },
  { name: 'legR', part: 'limb', c: [0, 11, -45], size: [18, 18, 90] },
  { name: 'legL', part: 'limb', c: [0, -11, -45], size: [18, 18, 90] },
];

const CROUCH = [
  { name: 'head', part: 'head', c: [6, 0, 37], r: 17 },
  { name: 'torso', part: 'body', c: [4, 0, -2], size: [32, 44, 50] },
  { name: 'armR', part: 'limb', c: [24, 17, 4], size: [42, 13, 13] },
  { name: 'armL', part: 'limb', c: [28, -9, 3], size: [44, 13, 13], yaw: 18 },
  { name: 'legR', part: 'limb', c: [6, 11, -40], size: [40, 18, 30] },
  { name: 'legL', part: 'limb', c: [6, -11, -40], size: [40, 18, 30] },
];

export function bodyParts(crouched) { return crouched ? CROUCH : STAND; }
