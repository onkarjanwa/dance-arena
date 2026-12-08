import type { CharId } from '../core/types';
import { face } from './face';

export interface CharArt {
  id: CharId;
  name: string;
  blurb: string;
  /** Where hats sit, in the 200 x 215 viewBox. */
  hat: { x: number; y: number };
  /** Face centre and size, for splats. */
  faceAt: { x: number; y: number; r: number };
  /** Right hand, for the bouquet. */
  hand: { x: number; y: number };
  /** Hit area as a fraction of the drawn box. */
  hit: { cx: number; cy: number; rx: number; ry: number };
  color: string;
  voice: { type: OscillatorType; base: number };
  svg: (uid: string) => string;
}

const arm = (side: 'l' | 'r', ox: number, oy: number, inner: string) =>
  `<g class="arm ${side}" style="transform-origin:${ox}px ${oy}px">${inner}<g class="held"></g></g>`;

const blobby: CharArt = {
  id: 'blobby', name: 'Blobby', blurb: 'A bouncy jelly blob', color: '#ff3fa4',
  hat: { x: 100, y: 42 }, faceAt: { x: 100, y: 118, r: 46 }, hand: { x: 186, y: 114 },
  hit: { cx: 0.5, cy: 0.58, rx: 0.4, ry: 0.4 }, voice: { type: 'sine', base: 520 },
  svg: (u) => `
  <defs><radialGradient id="${u}b" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff9ad5"/><stop offset=".55" stop-color="#ff3fa4"/><stop offset="1" stop-color="#c41f7c"/></radialGradient></defs>
  <g class="feet"><ellipse class="foot l" cx="78" cy="204" rx="17" ry="9" fill="#c41f7c"/><ellipse class="foot r" cx="122" cy="204" rx="17" ry="9" fill="#c41f7c"/></g>
  ${arm('l', 42, 135, '<path d="M42 135 q-22 -2 -28 -20" stroke="#e02d8f" stroke-width="13" stroke-linecap="round" fill="none"/>')}
  ${arm('r', 158, 135, '<path d="M158 135 q22 -2 28 -20" stroke="#e02d8f" stroke-width="13" stroke-linecap="round" fill="none"/>')}
  <g class="bod">
    <path d="M100 40 q-4 -16 10 -22" stroke="#ff3fa4" stroke-width="7" stroke-linecap="round" fill="none"/>
    <path d="M100 38 C142 38 166 82 169 132 C172 182 146 202 100 202 C54 202 28 182 31 132 C34 82 58 38 100 38Z" fill="url(#${u}b)"/>
    <ellipse cx="68" cy="80" rx="10" ry="18" fill="#fff" opacity=".45" transform="rotate(25 68 80)"/>
    ${face({ eyes: [{ x: 80, y: 108, rx: 13, ry: 16 }, { x: 120, y: 108, rx: 13, ry: 16 }], mouth: { x: 100, y: 142, w: 15 }, lid: '#ff4fae', cheeks: [[62, 138], [138, 138]] })}
    <g class="ov"></g><g class="hat" transform="translate(100 42)"></g>
  </g>`,
};

const bolt: CharArt = {
  id: 'bolt', name: 'Bolt', blurb: 'A boxy little robot', color: '#8fa0ff',
  hat: { x: 100, y: 34 }, faceAt: { x: 100, y: 76, r: 42 }, hand: { x: 178, y: 148 },
  hit: { cx: 0.5, cy: 0.5, rx: 0.4, ry: 0.45 }, voice: { type: 'square', base: 260 },
  svg: (u) => `
  <defs><linearGradient id="${u}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7e0ff"/><stop offset="1" stop-color="#7d8bd6"/></linearGradient>
  <linearGradient id="${u}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb0ff"/><stop offset="1" stop-color="#5a63c9"/></linearGradient></defs>
  <g class="feet"><rect class="foot l" x="62" y="192" width="32" height="16" rx="6" fill="#3b3f8f"/><rect class="foot r" x="106" y="192" width="32" height="16" rx="6" fill="#3b3f8f"/></g>
  ${arm('l', 60, 140, '<path d="M60 140 L36 160 L24 150" stroke="#9aa6ee" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="22" cy="148" r="8" fill="#ffe14d"/>')}
  ${arm('r', 140, 140, '<path d="M140 140 L164 160 L176 150" stroke="#9aa6ee" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="178" cy="148" r="8" fill="#ffe14d"/>')}
  <g class="bod">
    <line x1="100" y1="34" x2="100" y2="16" stroke="#9aa6ee" stroke-width="5"/><circle class="bulb" cx="100" cy="12" r="8" fill="#ff3fa4"/>
    <rect x="86" y="116" width="28" height="12" fill="#5a63c9"/>
    <rect x="58" y="124" width="84" height="70" rx="16" fill="url(#${u}t)"/>
    <rect x="74" y="140" width="52" height="34" rx="8" fill="#0b1238"/>
    <circle class="led" cx="88" cy="157" r="6" fill="#ffe14d"/><circle class="led" cx="100" cy="157" r="6" fill="#21e6ff"/><circle class="led" cx="112" cy="157" r="6" fill="#ff3fa4"/>
    <rect x="38" y="60" width="10" height="26" rx="3" fill="#ff3fa4"/><rect x="152" y="60" width="10" height="26" rx="3" fill="#ff3fa4"/>
    <rect x="44" y="32" width="112" height="88" rx="22" fill="url(#${u}h)"/>
    <rect x="56" y="44" width="88" height="64" rx="14" fill="#0b1238"/>
    ${face({ eyes: [{ x: 80, y: 70, rx: 8, ry: 11 }, { x: 120, y: 70, rx: 8, ry: 11 }], mouth: { x: 100, y: 92, w: 12 }, lid: '#0b1238', style: 'screen', cheeks: [[66, 92], [134, 92]], cheek: '#ff3fa4aa' })}
    <g class="ov"></g><g class="hat" transform="translate(100 34)"></g>
  </g>`,
};

const petals = (cx: number, cy: number) =>
  [0, 72, 144, 216, 288].map((a) => {
    const r = (a * Math.PI) / 180;
    return `<circle cx="${(cx + Math.cos(r) * 7).toFixed(1)}" cy="${(cy + Math.sin(r) * 7).toFixed(1)}" r="6" fill="#ff3fa4"/>`;
  }).join('') + `<circle cx="${cx}" cy="${cy}" r="5" fill="#ffe14d"/>`;

const sprout: CharArt = {
  id: 'sprout', name: 'Sprout', blurb: 'A dancing plant in a pot', color: '#3fd46a',
  hat: { x: 100, y: 40 }, faceAt: { x: 100, y: 92, r: 40 }, hand: { x: 18, y: 168 },
  hit: { cx: 0.5, cy: 0.55, rx: 0.38, ry: 0.45 }, voice: { type: 'triangle', base: 420 },
  svg: (u) => `
  <defs><radialGradient id="${u}g" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#b6ff8a"/><stop offset=".6" stop-color="#3fd46a"/><stop offset="1" stop-color="#1d8a45"/></radialGradient>
  <linearGradient id="${u}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a5a"/><stop offset="1" stop-color="#d9542b"/></linearGradient></defs>
  <g class="feet"><ellipse class="foot l" cx="80" cy="205" rx="14" ry="8" fill="#8a3a1c"/><ellipse class="foot r" cx="120" cy="205" rx="14" ry="8" fill="#8a3a1c"/></g>
  ${arm('l', 58, 156, '<path d="M58 156 C40 150 26 156 18 168 C34 174 48 170 58 156Z" fill="#3fd46a"/><path d="M58 156 L24 166" stroke="#1d8a45" stroke-width="2"/>')}
  ${arm('r', 142, 156, '<path d="M142 156 C160 150 174 156 182 168 C166 174 152 170 142 156Z" fill="#3fd46a"/><path d="M142 156 L176 166" stroke="#1d8a45" stroke-width="2"/>')}
  <g class="bod">
    <path d="M100 44 q-4 -16 4 -26" stroke="#2fbf5b" stroke-width="5" fill="none"/>
    <path d="M101 30 c10 -8 20 -6 24 0 c-8 6 -18 6 -24 0Z" fill="#3fd46a"/>
    <g class="flower" style="transform-origin:104px 20px">${petals(104, 14)}</g>
    <g fill="url(#${u}g)"><circle cx="62" cy="96" r="22"/><circle cx="138" cy="96" r="22"/><circle cx="76" cy="60" r="24"/><circle cx="124" cy="60" r="24"/><circle cx="100" cy="88" r="50"/></g>
    ${face({ eyes: [{ x: 84, y: 86, rx: 11, ry: 13 }, { x: 116, y: 86, rx: 11, ry: 13 }], mouth: { x: 100, y: 108, w: 12 }, lid: '#3fd46a', cheeks: [[68, 108], [132, 108]] })}
    <rect x="46" y="128" width="108" height="18" rx="7" fill="#e86a3a"/>
    <path d="M54 144 L146 144 L134 200 Q100 206 66 200Z" fill="url(#${u}p)"/>
    <path d="M62 166 l10 8 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8 l6 -5" stroke="#ffe14d" stroke-width="3" fill="none" stroke-linejoin="round"/>
    <g class="ov"></g><g class="hat" transform="translate(100 40)"></g>
  </g>`,
};

const puff: CharArt = {
  id: 'puff', name: 'Puff', blurb: 'A fluffy cloud', color: '#d9d2ff',
  hat: { x: 100, y: 64 }, faceAt: { x: 100, y: 134, r: 40 }, hand: { x: 182, y: 129 },
  hit: { cx: 0.5, cy: 0.58, rx: 0.45, ry: 0.35 }, voice: { type: 'sine', base: 720 },
  svg: (u) => `
  <defs><linearGradient id="${u}c" gradientUnits="userSpaceOnUse" x1="0" y1="58" x2="0" y2="176"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#e4ddff"/><stop offset="1" stop-color="#b2a4ff"/></linearGradient></defs>
  <g class="feet"><g class="foot l"><path d="M86 170 v14" stroke="#b2a4ff" stroke-width="6" stroke-linecap="round"/><ellipse cx="84" cy="190" rx="11" ry="7" fill="#8f7dff"/></g>
  <g class="foot r"><path d="M114 170 v14" stroke="#b2a4ff" stroke-width="6" stroke-linecap="round"/><ellipse cx="116" cy="190" rx="11" ry="7" fill="#8f7dff"/></g></g>
  ${arm('l', 40, 142, '<path d="M40 142 L22 132" stroke="#c9bfff" stroke-width="8" stroke-linecap="round"/><circle cx="18" cy="129" r="11" fill="#fff"/>')}
  ${arm('r', 160, 142, '<path d="M160 142 L178 132" stroke="#c9bfff" stroke-width="8" stroke-linecap="round"/><circle cx="182" cy="129" r="11" fill="#fff"/>')}
  <g class="bod">
    <g class="cloud" fill="url(#${u}c)"><circle cx="58" cy="138" r="34"/><circle cx="142" cy="138" r="34"/><circle cx="78" cy="96" r="30"/><circle cx="126" cy="92" r="34"/><circle cx="100" cy="118" r="50"/><rect x="58" y="126" width="84" height="46" rx="22"/></g>
    ${face({ eyes: [{ x: 86, y: 126, rx: 7, ry: 10 }, { x: 114, y: 126, rx: 7, ry: 10 }], mouth: { x: 100, y: 142, w: 9 }, lid: '#ece7ff', style: 'small', cheeks: [[70, 142], [130, 142]] })}
    <g class="ov"></g><g class="hat" transform="translate(100 64)"></g>
  </g>`,
};

const zib: CharArt = {
  id: 'zib', name: 'Zib', blurb: 'A one-eyed space visitor', color: '#43c7ff',
  hat: { x: 100, y: 48 }, faceAt: { x: 100, y: 110, r: 40 }, hand: { x: 25, y: 172 },
  hit: { cx: 0.5, cy: 0.58, rx: 0.4, ry: 0.42 }, voice: { type: 'sawtooth', base: 340 },
  svg: (u) => `
  <defs><radialGradient id="${u}z" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#9ff3ff"/><stop offset=".5" stop-color="#43c7ff"/><stop offset="1" stop-color="#6a4cff"/></radialGradient></defs>
  <g class="feet"><ellipse class="foot l" cx="74" cy="200" rx="13" ry="8" fill="#4b2fd0"/><ellipse cx="100" cy="204" rx="13" ry="8" fill="#4b2fd0"/><ellipse class="foot r" cx="126" cy="200" rx="13" ry="8" fill="#4b2fd0"/></g>
  ${arm('l', 46, 140, '<path d="M46 140 q-22 4 -26 28 q-1 6 5 4" stroke="#5a7bff" stroke-width="9" stroke-linecap="round" fill="none"/>')}
  ${arm('r', 154, 140, '<path d="M154 140 q22 4 26 28 q1 6 -5 4" stroke="#5a7bff" stroke-width="9" stroke-linecap="round" fill="none"/>')}
  <g class="bod">
    <path d="M84 52 Q74 34 66 22" stroke="#6a4cff" stroke-width="5" fill="none"/><circle class="bob" cx="64" cy="20" r="7" fill="#ffe14d"/>
    <path d="M116 52 Q126 34 134 22" stroke="#6a4cff" stroke-width="5" fill="none"/><circle class="bob" cx="136" cy="20" r="7" fill="#ffe14d"/>
    <path d="M100 46 C140 46 158 96 160 140 C162 186 135 199 100 199 C65 199 38 186 40 140 C42 96 60 46 100 46Z" fill="url(#${u}z)"/>
    <circle cx="62" cy="160" r="6" fill="#6a4cff" opacity=".35"/><circle cx="140" cy="150" r="8" fill="#6a4cff" opacity=".35"/><circle cx="126" cy="178" r="5" fill="#6a4cff" opacity=".35"/>
    ${face({ eyes: [{ x: 100, y: 102, rx: 26, ry: 26 }], mouth: { x: 100, y: 150, w: 14 }, lid: '#5fd6ff', cheeks: [[66, 140], [134, 140]] })}
    <g class="ov"></g><g class="hat" transform="translate(100 48)"></g>
  </g>`,
};

export const CHARACTERS: readonly CharArt[] = [blobby, bolt, sprout, puff, zib];

export const charSvg = (c: CharArt, uid: string, extraClass = ''): string =>
  `<svg class="chr ${extraClass}" viewBox="0 0 200 215" aria-hidden="true" focusable="false">${c.svg(uid)}</svg>`;
