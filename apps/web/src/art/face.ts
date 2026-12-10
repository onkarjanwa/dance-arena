export interface Eye {
  x: number;
  y: number;
  rx: number;
  ry: number;
}
export interface FaceSpec {
  eyes: Eye[];
  mouth: { x: number; y: number; w: number };
  /** Colour of the eyelids, the same as the skin around the eyes. */
  lid: string;
  ink?: string;
  cheek?: string;
  cheeks?: [number, number][];
  /** 'screen' draws glowing rectangles (Bolt), otherwise round cartoon eyes. */
  style?: 'round' | 'screen' | 'small';
}

const heart = (x: number, y: number, s: number, fill: string) =>
  `<path d="M${x} ${y + s * 0.9} C${x - s * 1.6} ${y - s * 0.1} ${x - s * 0.7} ${y - s * 1.3} ${x} ${y - s * 0.4} C${x + s * 0.7} ${y - s * 1.3} ${x + s * 1.6} ${y - s * 0.1} ${x} ${y + s * 0.9}Z" fill="${fill}"/>`;

/**
 * Builds a face with every expression pre-drawn. CSS classes on the actor
 * (f-grumpy, f-smug, f-blush, f-hearts, f-dizzy, f-sleep, talk) choose what shows.
 */
export function face(s: FaceSpec): string {
  const ink = s.ink ?? '#2a0b3a';
  const { x: mx, y: my, w } = s.mouth;
  const cheek = s.cheek ?? '#ff7fc4';
  let eyes = '';
  let look = '';
  if (s.style === 'screen') {
    look = s.eyes.map((e) => `<rect x="${e.x - e.rx}" y="${e.y - e.ry}" width="${e.rx * 2}" height="${e.ry * 2}" rx="5" fill="#21e6ff"/>`).join('');
  } else if (s.style === 'small') {
    look = s.eyes.map((e) => `<ellipse cx="${e.x}" cy="${e.y}" rx="${e.rx}" ry="${e.ry}" fill="${ink}"/><circle cx="${e.x + e.rx * 0.3}" cy="${e.y - e.ry * 0.4}" r="${e.rx * 0.38}" fill="#fff"/>`).join('');
  } else {
    eyes = s.eyes.map((e) => `<ellipse cx="${e.x}" cy="${e.y}" rx="${e.rx}" ry="${e.ry}" fill="#fff"/>`).join('');
    look = s.eyes.map((e) => `<circle cx="${e.x}" cy="${e.y + 2}" r="${e.rx * 0.52}" fill="${ink}"/><circle cx="${e.x + e.rx * 0.25}" cy="${e.y - e.ry * 0.15}" r="${e.rx * 0.18}" fill="#fff"/>`).join('');
  }
  const lids = s.eyes.map((e) => `<path d="M${e.x - e.rx - 2} ${e.y + 1} A${e.rx + 2} ${e.ry + 2} 0 0 1 ${e.x + e.rx + 2} ${e.y + 1}Z" fill="${s.lid}"/>`).join('');
  const sleepy = s.eyes.map((e) => `<path d="M${e.x - e.rx} ${e.y} q${e.rx} ${e.ry * 0.7} ${e.rx * 2} 0" stroke="${ink}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join('');
  const brows = s.eyes.map((e, i) => {
    const dir = s.eyes.length === 1 ? 0 : i === 0 ? 1 : -1;
    const y = e.y - e.ry - 6;
    return s.eyes.length === 1
      ? `<path d="M${e.x - e.rx} ${y - 6} L${e.x} ${y + 2} L${e.x + e.rx} ${y - 6}" stroke="${ink}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<path d="M${e.x - e.rx} ${y - 6 * dir} L${e.x + e.rx} ${y + 6 * dir}" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`;
  }).join('');
  const hearts = s.eyes.map((e) => heart(e.x, e.y, Math.max(e.rx, e.ry) * 0.75, '#ff3fa4')).join('');
  const xs = s.eyes.map((e) => {
    const r = Math.min(e.rx, e.ry) * 0.8;
    return `<path d="M${e.x - r} ${e.y - r} L${e.x + r} ${e.y + r} M${e.x + r} ${e.y - r} L${e.x - r} ${e.y + r}" stroke="${s.style === 'screen' ? '#21e6ff' : ink}" stroke-width="4" stroke-linecap="round"/>`;
  }).join('');
  const cheeks = (s.cheeks ?? []).map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="10" ry="6" fill="${cheek}"/>`).join('');
  const mInk = s.style === 'screen' ? '#21e6ff' : ink;
  return `
  <g class="cheeks">${cheeks}</g>
  <g class="eyes">${eyes}<g class="look">${look}</g><g class="lids">${lids}</g></g>
  <g class="sleepy">${sleepy}</g>
  <g class="heyes">${hearts}</g>
  <g class="xeyes">${xs}</g>
  <g class="brows">${brows}</g>
  <path class="mc" d="M${mx - w} ${my} q${w} ${w * 0.9} ${w * 2} 0" stroke="${mInk}" stroke-width="5" stroke-linecap="round" fill="none"/>
  <path class="mf" d="M${mx - w * 0.8} ${my + 6} q${w * 0.8} ${-w * 0.7} ${w * 1.6} 0" stroke="${mInk}" stroke-width="5" stroke-linecap="round" fill="none"/>
  <path class="ms" d="M${mx - w * 0.7} ${my + 3} q${w} ${w * 0.5} ${w * 1.7} ${-w * 0.5}" stroke="${mInk}" stroke-width="5" stroke-linecap="round" fill="none"/>
  <g class="mo"><ellipse cx="${mx}" cy="${my + 6}" rx="${w * 0.8}" ry="${w * 0.7}" fill="${s.style === 'screen' ? '#21e6ff' : ink}"/>${s.style === 'screen' ? '' : `<ellipse cx="${mx}" cy="${my + 6 + w * 0.35}" rx="${w * 0.5}" ry="${w * 0.28}" fill="#ff6b8a"/>`}</g>`;
}
