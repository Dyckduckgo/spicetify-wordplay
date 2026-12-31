// Draws story mode's props on their own, over a place.
import { mix } from "../src/engine/color.ts";
import { Xf } from "../src/engine/math.ts";
import { lightOf } from "../src/engine/places.ts";
import { Renderer } from "../src/engine/renderer.ts";
(window as any).prop = (id: any, place: any, mode: number, foot: number, scale: number, box: any, w: number, h: number, t: number, age: number, ground = -1) => {
  const c = document.createElement("canvas");
  const r = new Renderer(c);
  r.resize(w, h);
  r.begin();
  const light = lightOf(place, { h1: 300, h2: 40, vivid: 0.9, light: 0.4 });
  r.background(`at-${place}` as any, light, { t, beat: 0.4, loud: 0.6, seed: 12345, cam: [0, 0, 0.05] });
  const o = { t, age, beat: 0.4, seed: 777, mode, lit: [0.3, 1] as const, sil: mix(light[1], light[2], 0.3) };
  if (ground >= 0) r.prop("ground", Xf.id.t(0, foot), [-4, -2, 8, 4], light, { ...o, mode: ground });
  r.prop(id, Xf.id.t(0, foot).s(scale), box ?? [-2.2, -1.3, 4.4, 2.6], light, o);
  r.end();
  return [c.toDataURL("image/jpeg", 0.92), r.gl.getError()];
};
