import React from 'react';

/** Right half of the outline, from the neck down: control points of each curve, as distance from the center and height. */
const HALF = [
  [16, 46, 38, 50, 54, 58], [63, 63, 60, 92, 56, 112], [62, 130, 57, 146, 52, 154], [47, 170, 46, 180, 47, 192],
  [51, 214, 68, 232, 72, 262], [76, 292, 72, 332, 66, 398],
];
const CENTER = 220;

const outline = (() => {
  const at = (x: number, side: 1 | -1) => CENTER + side * x;
  let d = `M${at(13, 1)} 6L${at(13, 1)} 34`;
  for (const c of HALF) d += `C${c.map((v, i) => (i % 2 ? v : at(v, 1))).join(' ')}`;
  // Inner legs, then the same outline mirrored back up to the neck.
  d += `L${at(8, 1)} 398C${at(8, 1)} 360 ${at(4, 1)} 326 ${CENTER} 306C${at(4, -1)} 326 ${at(8, -1)} 360 ${at(8, -1)} 398L${at(66, -1)} 398`;
  for (let i = HALF.length - 1; i >= 0; i--) {
    const c = HALF[i];
    const [x, y] = i ? [HALF[i - 1][4], HALF[i - 1][5]] : [13, 34];
    d += `C${at(c[2], -1)} ${c[3]} ${at(c[0], -1)} ${c[1]} ${at(x, -1)} ${y}`;
  }
  return `${d}L${at(13, -1)} 6Z`;
})();
const arm = (side: 1 | -1) => {
  const x = (n: number) => CENTER + side * n;
  return `M${x(58)} 74C${x(76)} 110 ${x(78)} 150 ${x(86)} 178S${x(98)} 236 ${x(100)} 262`;
};

/** Neutral torso, drawn in a 440 × 410 box and centered at x = 220. */
export const BodySilhouette: React.FC<{ fill: string }> = ({ fill }) => (
  <g>
    <path d={arm(1)} fill="none" stroke={fill} strokeWidth="25" strokeLinecap="round" />
    <path d={arm(-1)} fill="none" stroke={fill} strokeWidth="25" strokeLinecap="round" />
    <path d={outline} fill={fill} />
  </g>
);
