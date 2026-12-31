// Draws one of story mode's places on its own.
import { lightOf } from "../src/engine/places.ts";
import { Renderer } from "../src/engine/renderer.ts";
(window as any).place = (names: string[], w: number, h: number, t: number, h1: number, h2: number, seed = 12345) => {
  const c = document.createElement("canvas");
  const r = new Renderer(c);
  r.resize(w, h);
  return names.map((n) => {
    r.begin();
    const s = performance.now();
    r.background(`at-${n}` as any, lightOf(n as any, { h1, h2, vivid: 0.9, light: 0.4 }), { t, beat: 0.4, loud: 0.6, seed: seed + n.length * 77, cam: [0, 0, 0.05] });
    r.end();
    const err = r.gl.getError();
    return [c.toDataURL("image/jpeg", 0.92), err, performance.now() - s];
  });
};
