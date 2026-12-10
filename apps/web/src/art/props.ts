import type { ThrowId } from '@dance-arena/core/types';

/** Hats are drawn with their brim at (0, 0) and placed on each character's head. */
export const HAT_ART: readonly string[] = [
  '',
  `<path d="M-24 4 L0 -52 L24 4Z" fill="#21e6ff"/><path d="M-17 -12 L17 -12 L13 -22 L-13 -22Z M-8 -34 L8 -34 L5 -42 L-5 -42Z" fill="#ff3fa4"/><circle cy="-54" r="8" fill="#ffe14d"/>`,
  `<path d="M-30 6 A30 30 0 0 1 30 6Z" fill="#ffe14d"/><path d="M-12 -21 A30 30 0 0 1 12 -21 L8 6 L-8 6Z" fill="#ff3fa4"/><rect x="-33" y="1" width="66" height="8" rx="4" fill="#21e6ff"/><line y1="-24" y2="-34" stroke="#2a0b3a" stroke-width="3"/><g class="prop"><ellipse cx="-14" cy="-36" rx="14" ry="4" fill="#ff3fa4"/><ellipse cx="14" cy="-36" rx="14" ry="4" fill="#21e6ff"/></g>`,
  `<path d="M-28 6 L-28 -20 L-14 -6 L0 -30 L14 -6 L28 -20 L28 6Z" fill="#ffe14d" stroke="#e0a800" stroke-width="2" stroke-linejoin="round"/><circle cy="-4" r="5" fill="#ff3fa4"/><circle cx="-16" r="3.5" fill="#21e6ff"/><circle cx="16" r="3.5" fill="#21e6ff"/>`,
  `<ellipse cy="4" rx="40" ry="8" fill="#3b1d9e"/><path d="M-24 4 Q-6 -30 4 -70 Q8 -40 24 4Z" fill="#5b2fd6"/><path d="M-6 -22 l2 5 5 1 -4 3 1 5 -4 -3 -4 3 1 -5 -4 -3 5 -1Z M6 -44 l1.5 4 4 .5 -3 2.5 1 4 -3.5 -2 -3.5 2 1 -4 -3 -2.5 4 -.5Z" fill="#ffe14d"/>`,
];

/** Throwables drawn around (0, 0), about 36px across. */
export const THROW_ART: Readonly<Record<ThrowId, string>> = {
  tomato: `<circle r="15" fill="#ff3b3b"/><ellipse cx="-5" cy="-5" rx="4" ry="6" fill="#fff" opacity=".45" transform="rotate(30 -5 -5)"/><path d="M0 -14 l-8 -4 6 0 2 -6 2 6 6 0Z" fill="#2fbf5b"/>`,
  balloon: `<path d="M0 -17 C12 -17 16 -6 15 3 C14 12 7 16 0 17 C-7 16 -14 12 -15 3 C-16 -6 -12 -17 0 -17Z" fill="#21b8ff"/><path d="M0 17 l-4 5 h8Z" fill="#1584c7"/><ellipse cx="-6" cy="-7" rx="4" ry="7" fill="#fff" opacity=".55" transform="rotate(20 -6 -7)"/>`,
  cake: `<path d="M-17 10 L17 10 L17 -2 L-17 -10Z" fill="#ffd28a"/><path d="M-17 -10 L17 -2 L17 2 L-17 -5Z" fill="#ff7fc4"/><path d="M-17 -10 L17 -2 L17 -6 L-15 -14Z" fill="#fff4f8"/><circle cx="4" cy="-12" r="5" fill="#ff3b3b"/><path d="M4 -16 q2 -6 6 -7" stroke="#2fbf5b" stroke-width="2" fill="none"/>`,
  flowers: `<path d="M-3 18 L-6 0 M2 18 L4 -2 M0 18 L-1 -6" stroke="#2fbf5b" stroke-width="3"/><path d="M-8 6 L8 6 L4 20 L-4 20Z" fill="#21e6ff"/><circle cx="-7" cy="-2" r="6" fill="#ff3fa4"/><circle cx="6" cy="-4" r="6" fill="#ffe14d"/><circle cx="-1" cy="-10" r="6" fill="#b06cff"/><circle cx="-7" cy="-2" r="2" fill="#fff"/><circle cx="6" cy="-4" r="2" fill="#fff"/><circle cx="-1" cy="-10" r="2" fill="#fff"/>`,
  ball: `<circle r="15" fill="#fff"/><path d="M0 -15 A15 15 0 0 1 13 7.5 L0 0Z" fill="#ff3fa4"/><path d="M13 7.5 A15 15 0 0 1 -13 7.5 L0 0Z" fill="#21e6ff"/><path d="M-13 7.5 A15 15 0 0 1 0 -15 L0 0Z" fill="#ffe14d"/><circle r="4" fill="#fff"/><circle r="15" fill="none" stroke="#2a0b3a" stroke-width="1.5" opacity=".3"/>`,
  banana: `<path d="M-14 6 C-8 14 8 14 14 4 C10 8 -6 10 -14 6Z" fill="#ffe14d"/><path d="M-2 8 C-10 0 -14 -8 -12 -14 C-8 -8 -4 -2 2 6Z" fill="#ffd21e"/><path d="M2 8 C8 0 14 -6 16 -12 C10 -8 6 -2 0 6Z" fill="#ffd21e"/><path d="M-1 8 C-2 -2 0 -10 3 -16 C3 -8 2 0 3 8Z" fill="#ffe97a"/><circle cx="-14" cy="6" r="2" fill="#6b4a12"/>`,
  snowball: `<circle r="15" fill="#f4fbff"/><circle r="15" fill="none" stroke="#9fd8ff" stroke-width="2"/><circle cx="-5" cy="-6" r="4" fill="#fff"/><circle cx="6" cy="4" r="3" fill="#cfeaff"/><circle cx="-4" cy="7" r="2.5" fill="#cfeaff"/><path d="M8 -9 l2 -3 M10 -6 l3 -1" stroke="#9fd8ff" stroke-width="1.5" stroke-linecap="round"/>`,
  paint: `<path d="M0 -17 C12 -17 16 -6 15 3 C14 12 7 16 0 17 C-7 16 -14 12 -15 3 C-16 -6 -12 -17 0 -17Z" fill="#b06cff"/><path d="M-15 0 C-8 -4 -2 4 6 -2 C10 -5 14 -2 15 2 C14 12 7 16 0 17 C-7 16 -14 12 -15 3Z" fill="#ff3fa4"/><path d="M-12 8 C-6 6 0 12 8 8 C10 7 12 7 13 8 C10 14 5 16 0 17 C-6 16 -10 13 -12 8Z" fill="#ffe14d"/><path d="M0 17 l-4 5 h8Z" fill="#6b33b3"/><ellipse cx="-6" cy="-8" rx="3.5" ry="6" fill="#fff" opacity=".55" transform="rotate(20 -6 -8)"/>`,
};

export const throwSvg = (id: ThrowId, size = 40): string =>
  `<svg viewBox="-20 -20 40 40" width="${size}" height="${size}" aria-hidden="true" focusable="false">${THROW_ART[id]}</svg>`;

const blob = (cx: number, cy: number, r: number, bumps: number, seed: number): string => {
  const pts: string[] = [];
  for (let i = 0; i < bumps * 2; i++) {
    const a = (i / (bumps * 2)) * Math.PI * 2;
    const rr = r * (i % 2 ? 0.72 : 1 + 0.18 * Math.sin(seed + i * 1.7));
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `M${pts.join(' L')}Z`;
};

/** Face overlays for hits, placed at the character's face centre. */
export function overlayArt(kind: 'splatRed' | 'splatCream' | 'wet' | 'frost', x: number, y: number, r: number): string {
  if (kind === 'frost') {
    const flakes = [[-0.7, -0.6], [0.6, -0.5], [0.8, 0.4], [-0.6, 0.6], [0, -0.9]]
      .map(([dx, dy]) => {
        const cx = x + (dx as number) * r;
        const cy = y + (dy as number) * r;
        return `<path d="M${cx - 6} ${cy} h12 M${cx} ${cy - 6} v12 M${cx - 4} ${cy - 4} l8 8 M${cx + 4} ${cy - 4} l-8 8" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`;
      }).join('');
    return `<g class="frost"><ellipse cx="${x}" cy="${y}" rx="${r * 1.5}" ry="${r * 1.4}" fill="#cfeaff" opacity=".45" stroke="#9fd8ff" stroke-width="3"/>${flakes}</g>`;
  }
  if (kind === 'wet') {
    const drops = [[-0.6, -0.5], [0.5, -0.7], [0.7, 0.3], [-0.5, 0.6], [0.1, 0.9], [-0.9, 0.1]]
      .map(([dx, dy]) => `<path d="M${x + (dx as number) * r} ${y + (dy as number) * r - 6} q5 8 0 11 q-5 -3 0 -11Z" fill="#9fe8ff" stroke="#21b8ff" stroke-width="1.5"/>`).join('');
    return `<g class="wet"><ellipse cx="${x}" cy="${y}" rx="${r * 1.4}" ry="${r * 1.3}" fill="#21b8ff" opacity=".25"/>${drops}</g>`;
  }
  const red = kind === 'splatRed';
  const fill = red ? '#ff3b3b' : '#fff4f8';
  const edge = red ? '#c41f1f' : '#ffb3d9';
  const bits = red
    ? [[-0.3, -0.2], [0.25, 0.1], [0, 0.35], [0.35, -0.3]].map(([dx, dy]) => `<ellipse cx="${x + (dx as number) * r}" cy="${y + (dy as number) * r}" rx="3" ry="2" fill="#ffe14d"/>`).join('')
    : [[-0.35, -0.1, '#ff3fa4'], [0.3, 0.2, '#21e6ff'], [0.05, -0.35, '#ffe14d'], [-0.1, 0.35, '#b06cff']].map(([dx, dy, c]) => `<rect x="${x + (dx as number) * r}" y="${y + (dy as number) * r}" width="7" height="3" rx="1.5" fill="${c}" transform="rotate(${Math.round((dx as number) * 200)} ${x + (dx as number) * r} ${y + (dy as number) * r})"/>`).join('') + `<circle cx="${x + 6}" cy="${y - r * 0.55}" r="7" fill="#ff3b3b"/>`;
  const drips = [-0.4, 0.1, 0.5].map((dx, i) => `<rect x="${x + dx * r - 4}" y="${y + r * 0.5}" width="8" height="${14 + i * 8}" rx="4" fill="${fill}"/>`).join('');
  return `<g class="splat"><path d="${blob(x, y, r * 0.95, 7, 1)}" fill="${edge}"/>${drips}<path d="${blob(x, y, r * 0.85, 7, 2)}" fill="${fill}"/>${bits}</g>`;
}

export const bouquetArt = (x: number, y: number): string =>
  `<g class="bouquet" transform="translate(${x} ${y - 14}) scale(1.1)">${THROW_ART.flowers}</g>`;
