import { describe, expect, it } from 'vitest';
import { cloudsOnly } from './Overlays.jsx';

const px = (r, g, b) => cloudsOnly(new Uint8ClampedArray([r, g, b, 255]))[3];

describe('clouds-only infrared tiles', () => {
  it('drops warm ground, keeps bright and tinted cloud tops', () => {
    expect(px(40, 40, 40)).toBe(0); // warm ground
    expect(px(90, 90, 90)).toBe(0); // cool ground
    expect(px(250, 250, 250)).toBe(255); // cold, high cloud
    expect(px(160, 160, 160)).toBeGreaterThan(40); // middling cloud: partly
    expect(px(150, 40, 220)).toBeGreaterThan(150); // coldest tops, tinted purple
  });
});
