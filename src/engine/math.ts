export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0..1 progress of `t` through a window that opens at `from` and lasts `dur`. */
export const prog = (t: number, from: number, dur: number) => clamp((t - from) / dur);
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const inCubic = (x: number) => x * x * x;
export const outCubic = (x: number) => 1 - (1 - x) ** 3;
export const outExpo = (x: number) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));
export const inExpo = (x: number) => (x <= 0 ? 0 : 2 ** (10 * x - 10));
export const outBack = (x: number, s = 1.7) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
export const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** Stateless random: the same seed and index always give the same number, so seeking replays identically. */
export function rand(seed: number, i = 0): number {
  let a = (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}
export const range = (seed: number, i: number, a: number, b: number) => lerp(a, b, rand(seed, i));
export const pick = <T>(list: readonly T[], seed: number, i = 0): T => list[Math.floor(rand(seed, i) * list.length) % list.length]!;
/** Smooth 1D wobble in -1..1. */
export function wobble(seed: number, x: number): number {
  const i = Math.floor(x);
  return lerp(rand(seed, i), rand(seed, i + 1), smooth(x - i)) * 2 - 1;
}

/** A 3D placement: three axes and an origin, stored as [x-axis, y-axis, z-axis, origin]. Methods return a new one. */
export class Xf {
  readonly m: number[];
  constructor(m: number[]) {
    this.m = m;
  }
  static readonly id = new Xf([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  t(x: number, y: number, z = 0): Xf {
    const m = this.m.slice();
    for (let i = 0; i < 3; i++) m[9 + i]! += m[i]! * x + m[3 + i]! * y + m[6 + i]! * z;
    return new Xf(m);
  }
  s(x: number, y = x, z = x): Xf {
    const m = this.m.slice();
    for (let i = 0; i < 3; i++) {
      m[i]! *= x;
      m[3 + i]! *= y;
      m[6 + i]! *= z;
    }
    return new Xf(m);
  }
  private rot(a: number, b: number, r: number): Xf {
    if (!r) return this;
    const m = this.m.slice();
    const c = Math.cos(r);
    const s = Math.sin(r);
    for (let i = 0; i < 3; i++) {
      const u = this.m[a + i]!;
      const v = this.m[b + i]!;
      m[a + i] = u * c + v * s;
      m[b + i] = v * c - u * s;
    }
    return new Xf(m);
  }
  rx(r: number): Xf {
    return this.rot(3, 6, r);
  }
  ry(r: number): Xf {
    return this.rot(6, 0, r);
  }
  rz(r: number): Xf {
    return this.rot(0, 3, r);
  }
  point(x: number, y: number, z = 0): [number, number, number] {
    const m = this.m;
    return [
      m[9]! + m[0]! * x + m[3]! * y + m[6]! * z,
      m[10]! + m[1]! * x + m[4]! * y + m[7]! * z,
      m[11]! + m[2]! * x + m[5]! * y + m[8]! * z,
    ];
  }
}
