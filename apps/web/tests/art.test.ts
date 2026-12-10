import { describe, expect, it } from 'vitest';
import { CHARACTERS, charSvg } from '../src/art/characters';
import { HAT_ART, THROW_ART, overlayArt } from '../src/art/props';
import { HATS } from '@dance-arena/core/unlocks';
import { CHAR_IDS, THROW_IDS } from '@dance-arena/core/types';

const PARTS = ['class="arm l"', 'class="arm r"', 'class="feet"', 'class="foot l"', 'class="foot r"', 'class="bod"', 'class="eyes"', 'class="look"',
  'class="lids"', 'class="brows"', 'class="heyes"', 'class="xeyes"', 'class="sleepy"', 'class="mc"', 'class="mo"', 'class="mf"', 'class="ms"',
  'class="hat"', 'class="ov"', 'class="held"'];

describe('character art', () => {
  it('draws all five in roster order', () => {
    expect(CHARACTERS.map((c) => c.id)).toEqual([...CHAR_IDS]);
  });

  it('has every animatable part, so every move and face works on every character', () => {
    for (const c of CHARACTERS) {
      const svg = charSvg(c, 'u1');
      for (const p of PARTS) expect(svg, `${c.id} ${p}`).toContain(p);
    }
  });

  it('scopes gradient ids so two copies on one page do not clash', () => {
    for (const c of CHARACTERS) {
      const a = charSvg(c, 'aa');
      const ids = [...a.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
      expect(ids.length, c.id).toBeGreaterThan(0);
      for (const id of ids) expect(id!.startsWith('aa'), id).toBe(true);
    }
  });

  it('keeps hit areas and anchors inside the drawing', () => {
    for (const c of CHARACTERS) {
      expect(c.hit.rx).toBeGreaterThan(0.2);
      expect(c.hit.cx + c.hit.rx).toBeLessThanOrEqual(1);
      for (const p of [c.hat, c.faceAt, c.hand]) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(200);
      }
    }
  });
});

describe('props art', () => {
  it('has a picture for every throwable and hat', () => {
    for (const t of THROW_IDS) expect(THROW_ART[t].length).toBeGreaterThan(20);
    expect(HAT_ART.length).toBe(HATS.length);
  });

  it('draws splats and wet overlays', () => {
    expect(overlayArt('splatRed', 100, 100, 40)).toContain('splat');
    expect(overlayArt('splatCream', 100, 100, 40)).toContain('#fff4f8');
    expect(overlayArt('wet', 100, 100, 40)).toContain('wet');
  });
});
