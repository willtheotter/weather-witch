// A small GRIB2 decoder: just enough for NOAA GFS fields on a regular
// lat/lon grid (grid template 3.0) with simple packing (5.0) or complex
// packing with or without spatial differencing (5.2, 5.3), and no bitmap.
// Spec: WMO Manual on Codes, FM 92 GRIB edition 2.

export interface GribField {
  /** Values in the field's units, row by row in the file's scan order. */
  values: Float32Array;
  nx: number;
  ny: number;
  /** First grid point and steps, degrees. Latitude steps down when dLat < 0. */
  lat1: number;
  lon1: number;
  dLat: number;
  dLon: number;
  /** Model run (reference) time and valid time, epoch ms. */
  run: number;
  valid: number;
  discipline: number;
  category: number;
  parameter: number;
}

const u8 = (b: DataView, o: number) => b.getUint8(o);
const u16 = (b: DataView, o: number) => b.getUint16(o);
const u32 = (b: DataView, o: number) => b.getUint32(o);
/** GRIB stores signed integers as sign and magnitude, not two's complement. */
const s16 = (b: DataView, o: number) => {
  const v = b.getUint16(o);
  return v & 0x8000 ? -(v & 0x7fff) : v;
};
const s32 = (b: DataView, o: number) => {
  const v = b.getUint32(o);
  return v & 0x80000000 ? -(v & 0x7fffffff) : v;
};
function sN(b: DataView, o: number, n: number) {
  let v = 0;
  for (let i = 0; i < n; i++) v = v * 256 + b.getUint8(o + i);
  const sign = 2 ** (8 * n - 1);
  return v >= sign ? -(v - sign) : v;
}

/** Reads unsigned integers of any width, most significant bit first. */
class Bits {
  private pos: number; // in bits
  constructor(
    private bytes: Uint8Array,
    start: number
  ) {
    this.pos = start * 8;
  }
  read(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const byte = this.bytes[this.pos >> 3];
      v = v * 2 + ((byte >> (7 - (this.pos & 7))) & 1);
      this.pos++;
    }
    return v;
  }
  align() {
    this.pos = Math.ceil(this.pos / 8) * 8;
  }
  get byte() {
    return this.pos >> 3;
  }
}

const UNIT_SECONDS: Record<number, number> = { 0: 60, 1: 3600, 2: 86400, 10: 3 * 3600, 11: 6 * 3600, 12: 12 * 3600, 13: 1 };

/** Decodes every message in `buffer` (one or more GRIB2 messages back to back). */
export function decodeGrib2(buffer: ArrayBuffer): GribField[] {
  const out: GribField[] = [];
  let offset = 0;
  while (offset + 16 <= buffer.byteLength) {
    const view = new DataView(buffer, offset);
    if (String.fromCharCode(u8(view, 0), u8(view, 1), u8(view, 2), u8(view, 3)) !== 'GRIB') throw new Error('Not a GRIB message');
    if (u8(view, 7) !== 2) throw new Error('Only GRIB edition 2 is supported');
    const length = Number(view.getBigUint64(8));
    out.push(decodeMessage(new Uint8Array(buffer, offset, length)));
    offset += length;
  }
  return out;
}

function decodeMessage(bytes: Uint8Array): GribField {
  const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const discipline = u8(b, 6);
  let o = 16;
  let run = 0;
  let valid = 0;
  let grid: Pick<GribField, 'nx' | 'ny' | 'lat1' | 'lon1' | 'dLat' | 'dLon'> | null = null;
  let category = -1;
  let parameter = -1;
  let pack: { template: number; sec: number; n: number } | null = null;
  let data = -1;

  while (o < bytes.length - 4) {
    const len = u32(b, o);
    const sec = u8(b, o + 4);
    if (sec === 1) {
      run = Date.UTC(u16(b, o + 12), u8(b, o + 14) - 1, u8(b, o + 15), u8(b, o + 16), u8(b, o + 17), u8(b, o + 18));
    } else if (sec === 3) {
      const template = u16(b, o + 12);
      if (template !== 0) throw new Error(`Grid template 3.${template} is not supported`);
      const nx = u32(b, o + 30);
      const ny = u32(b, o + 34);
      const lat1 = s32(b, o + 46) / 1e6;
      const lon1 = u32(b, o + 50) / 1e6;
      const lat2 = s32(b, o + 55) / 1e6;
      const di = u32(b, o + 63) / 1e6;
      const dj = u32(b, o + 67) / 1e6;
      const scan = u8(b, o + 71);
      if (scan & 0x80 || scan & 0x20 || scan & 0x10) throw new Error(`Scanning mode ${scan} is not supported`);
      grid = { nx, ny, lat1, lon1, dLon: di, dLat: lat2 < lat1 ? -dj : dj };
    } else if (sec === 4) {
      category = u8(b, o + 9);
      parameter = u8(b, o + 10);
      const unit = u8(b, o + 17);
      const step = s32(b, o + 18);
      valid = run + step * (UNIT_SECONDS[unit] ?? 3600) * 1000;
    } else if (sec === 5) {
      pack = { template: u16(b, o + 9), sec: o, n: u32(b, o + 5) };
    } else if (sec === 6) {
      if (u8(b, o + 5) !== 255) throw new Error('Bitmaps are not supported');
    } else if (sec === 7) {
      data = o + 5;
    }
    o += len;
  }
  if (!grid || !pack || data < 0) throw new Error('Incomplete GRIB message');
  const values = unpack(b, bytes, pack, data);
  if (values.length !== grid.nx * grid.ny) throw new Error('Value count does not match the grid');
  return { values, ...grid, run, valid, discipline, category, parameter };
}

function unpack(b: DataView, bytes: Uint8Array, pack: { template: number; sec: number; n: number }, data: number): Float32Array {
  const s = pack.sec;
  const R = b.getFloat32(s + 11);
  const E = s16(b, s + 15);
  const D = s16(b, s + 17);
  const nbits = u8(b, s + 19);
  const scale = (x: number) => (R + x * 2 ** E) / 10 ** D;
  const n = pack.n;
  const out = new Float32Array(n);

  if (pack.template === 0) {
    const bits = new Bits(bytes, data);
    for (let i = 0; i < n; i++) out[i] = scale(nbits ? bits.read(nbits) : 0);
    return out;
  }
  if (pack.template !== 2 && pack.template !== 3) throw new Error(`Packing template 5.${pack.template} is not supported`);
  if (u8(b, s + 22) !== 0) throw new Error('Missing-value management is not supported');

  const ng = u32(b, s + 31);
  const widthRef = u8(b, s + 35);
  const widthBits = u8(b, s + 36);
  const lengthRef = u32(b, s + 37);
  const lengthInc = u8(b, s + 41);
  const lastLength = u32(b, s + 42);
  const lengthBits = u8(b, s + 46);
  const order = pack.template === 3 ? u8(b, s + 47) : 0;
  const extra = pack.template === 3 ? u8(b, s + 48) : 0;

  // Spatial differencing: first values and the overall minimum come first.
  let p = data;
  const first: number[] = [];
  let minsd = 0;
  if (order) {
    for (let k = 0; k < order; k++, p += extra) first.push(sN(b, p, extra));
    minsd = sN(b, p, extra);
    p += extra;
  }

  const bits = new Bits(bytes, p);
  const refs = new Array<number>(ng);
  for (let g = 0; g < ng; g++) refs[g] = bits.read(nbits);
  bits.align();
  const widths = new Array<number>(ng);
  for (let g = 0; g < ng; g++) widths[g] = widthRef + bits.read(widthBits);
  bits.align();
  const lengths = new Array<number>(ng);
  for (let g = 0; g < ng; g++) lengths[g] = lengthRef + lengthInc * bits.read(lengthBits);
  lengths[ng - 1] = lastLength;
  bits.align();

  const raw = new Float64Array(n);
  let i = 0;
  for (let g = 0; g < ng; g++) {
    const w = widths[g];
    for (let k = 0; k < lengths[g] && i < n; k++) raw[i++] = refs[g] + (w ? bits.read(w) : 0);
  }
  if (i !== n) throw new Error('Packed data ended early');

  if (order === 1) {
    raw[0] = first[0];
    for (let k = 1; k < n; k++) raw[k] = raw[k] + minsd + raw[k - 1];
  } else if (order === 2) {
    raw[0] = first[0];
    raw[1] = first[1];
    for (let k = 2; k < n; k++) raw[k] = raw[k] + minsd + 2 * raw[k - 1] - raw[k - 2];
  }
  for (let k = 0; k < n; k++) out[k] = scale(raw[k]);
  return out;
}

/** Bilinear value at (lat, lon) on a global or regional field; NaN outside it. */
export function sampleField(f: Pick<GribField, 'values' | 'nx' | 'ny' | 'lat1' | 'lon1' | 'dLat' | 'dLon'>, lat: number, lon: number): number {
  const fy = (lat - f.lat1) / f.dLat;
  let fx = (((lon - f.lon1) % 360) + 360) % 360 / f.dLon;
  const global = Math.round(f.nx * f.dLon) === 360;
  if (fy < 0 || fy > f.ny - 1 || (!global && fx > f.nx - 1)) return NaN;
  const y0 = Math.min(Math.floor(fy), f.ny - 2);
  const x0 = Math.floor(fx) % f.nx;
  const x1 = global ? (x0 + 1) % f.nx : Math.min(x0 + 1, f.nx - 1);
  fx -= Math.floor(fx);
  const ty = fy - y0;
  const at = (x: number, y: number) => f.values[y * f.nx + x];
  const top = at(x0, y0) * (1 - fx) + at(x1, y0) * fx;
  const bottom = at(x0, y0 + 1) * (1 - fx) + at(x1, y0 + 1) * fx;
  return top * (1 - ty) + bottom * ty;
}
