// Układ przestrzenny: osiem budynków do zburzenia wokół skrzyżowania.
import { L } from './util.js';
import { building } from './budynki.js';
export const ROAD = { ax: 7, nz: 5.6, walk: 4 }; // aleja (wzdłuż x) ma 2*7 m, ulica (wzdłuż z) 2*5.6 m
export const X = ROAD.nz + ROAD.walk, Z = ROAD.ax + ROAD.walk;
export function layout(sim, geo, sg, seg = 2, fine = 0) {
  const f = (n, uv, em, from = 0) => { const r = []; for (let i = 0; i < n; i++) r[i + from] = [uv[i], em]; return r; };
  const hotel = building(sim, geo, {
    name: 'hotel', title: 'Hotel Bursztyn', seed: 11, seg, fine, x0: X, z0: -Z - 15.2, w: 18.6, d: 15.2, floors: [4.5, 3.4, 3.4, 3.4, 3.4], faces: { S: 'front', W: 'front', N: 'back', E: 'back' },
    style: { layer: L.stone, tint: [1.42, 1.36, 1.22], gl: L.stone, gt: [1.2, 1.13, 1.0], joints: true, bay: 3.1, pier: .54, pilaster: .13, panel: [.62, .78, .68], surround: true, frame: [.035, .05, .045], signBody: { l: L.flat, t: [.16, .018, .022], r: .4 }, door: { S: 1, W: 3 }, fascia: { S: f(3, sg.hotelS, 26), W: f(3, sg.hotelW, 26, 2) } },
    chimneys: [[.75, .25], [.3, .2]], units: [[.5, .6], [.62, .62], [.2, .75]], letters: [{ face: 'S', u: 3.4, w: 1.35, h: 1.9, uv: sg.letters, e: 70 }], blade: { face: 'W', u: 14.6, v0: 6.2, v1: 14.8, out: 1.45, floor: 1, uv: sg.blade, body: [.02, .11, .11] },
  });
  const cafe = building(sim, geo, {
    name: 'kawiarnia', title: 'Kawiarnia Pod Dzwonkiem', seed: 23, seg, fine, x0: -X - 13.2, z0: -Z - 10, w: 13.2, d: 10, floors: [3.9, 3.5], faces: { S: 'front', E: 'front', N: 'back', W: 'back' },
    style: { layer: L.brick, tint: [.98, .82, .76], bay: 3.3, pier: .6, frame: [.7, .68, .62], surround: true, sash: 2, signBody: { l: L.flat, t: [.03, .09, .06], r: .4 }, door: { E: 1 }, fascia: { S: f(3, sg.cafe, 0, 1), E: f(3, sg.cafe, 0) }, awning: { S: 1, E: 1, a: [.55, .05, .05], b: [.92, .9, .84] }, floor: [.9, .75, .6] },
    chimneys: [[.2, .3], [.8, .25]], units: [[.5, .5]],
  });
  const ten = building(sim, geo, {
    name: 'kamienica', title: 'Kamienica nr 8', seed: 37, seg, fine, x0: X, z0: Z, w: 14.4, d: 11.4, floors: [4, 3.4, 3.4], faces: { N: 'front', W: 'front', S: 'back', E: 'back' },
    style: { layer: L.plaster, tint: [.86, .52, .26], gl: L.plaster, gt: [.5, .42, .36], joints: true, bay: 2.9, pier: .56, pilaster: .08, panel: [.95, .84, .66], surround: true, sash: 2, frame: [.72, .7, .66], signBody: { l: L.flat, t: [.03, .06, .12], r: .4 }, door: { W: 1 }, fascia: { N: f(4, sg.shops, 0), W: f(2, sg.shops2, 0, 2) } },
    chimneys: [[.3, .7], [.7, .7]], units: [[.5, .3]],
  });
  const dark = [.05, .052, .056];
  const kino = building(sim, geo, {
    name: 'kino', title: 'Kino Zorza', seed: 51, seg, fine, x0: X + 19.3, z0: -Z - 14, w: 11, d: 14, floors: [4.6, 3.6, 3.6], faces: { S: 'front', N: 'back', W: 'back', E: 'back' },
    style: { layer: L.plaster, tint: [.33, .47, .46], gl: L.plaster, gt: [.20, .28, .28], bay: 2.75, pier: .62, pilaster: .32, frame: dark, sash: 1, sill: .5, modern: true, signBody: { l: L.flat, t: [.7, .66, .56], r: .4 }, door: { S: 1 }, fascia: { S: f(3, sg.kino, 34, 1).map((x, i) => i ? x : undefined) }, canopy: { S: 1, d: 1.9, m: { l: L.flat, t: [.62, .58, .48], r: .4 } }, rooms: [[.55, .1, .1], [.4, .08, .1]], floor: [.7, .3, .28] },
    units: [[.3, .6], [.7, .4]], letters: [{ face: 'S', u: 1.9, w: 1.42, h: 2.0, uv: sg.zorza, e: 80 }], blade: { face: 'S', u: .45, v0: 5.4, v1: 12, out: 1.3, floor: 1, uv: sg.bladeK, body: [.12, .012, .02] },
    plates: [0, 3].map((k, i) => ({ face: 'S', u0: k * 2.75 + .72, u1: k * 2.75 + 2.03, v0: 1.0, v1: 2.86, d: .1, uv: sg.films[i], floor: 0, e: 6 })),
  });
  const poczta = building(sim, geo, {
    name: 'poczta', title: 'Poczta Główna', seed: 63, seg, fine, x0: -X - 27.6, z0: -Z - 12, w: 13.6, d: 12, floors: [4.4, 3.6, 3.6], faces: { S: 'front', N: 'back', W: 'back', E: 'back' },
    style: { layer: L.stone, tint: [.98, .98, 1.02], gl: L.blocks, gt: [.86, .84, .8], bay: 3.4, pier: .66, pilaster: .16, panel: [.72, .72, .7], surround: true, frame: [.16, .07, .035], sash: 2, signBody: { l: L.flat, t: [.2, .02, .02], r: .4 }, door: { S: 2 }, fascia: { S: f(3, sg.poczta, 0) } }, chimneys: [[.2, .3], [.8, .3]], units: [[.5, .6]],
  });
  const pawilon = building(sim, geo, {
    name: 'pawilon', cap: .6, title: 'Dom Towarowy Meteor', seed: 71, seg, fine, x0: X + 15.1, z0: Z, w: 14.4, d: 12.6, floors: [4.6, 3.9], faces: { N: 'front', S: 'back', W: 'back', E: 'back' },
    style: { layer: L.concrete, tint: [1.75, 1.72, 1.66], gl: L.concrete, gt: [1.6, 1.58, 1.52], bay: 3.6, pier: .17, frame: dark, sash: 3, sill: .28, head: .5, gsill: .22, modern: true, signBody: { l: L.flat, t: [.75, .74, .7], r: .4 }, door: { N: 2 }, fascia: { N: f(3, sg.pawilon, 0) }, canopy: { N: 1, d: 1.5, m: { l: L.concrete, t: [1.5, 1.48, 1.42], r: 1 } }, rooms: [[.8, .78, .7], [.35, .5, .62]], floor: [.95, .95, .92] },
    units: [[.3, .5], [.45, .5], [.7, .65]], letters: [{ face: 'N', u: 2.4, w: 1.5, h: 1.9, uv: sg.meteor, e: 80 }],
  });
  const druk = building(sim, geo, {
    name: 'drukarnia', title: 'Drukarnia Klisza', seed: 83, seg, fine, x0: X, z0: Z + 12.1, w: 11.6, d: 14.4, floors: [4.2, 3.5, 3.5, 3.5], faces: { W: 'front', N: 'back', S: 'back', E: 'back' },
    style: { layer: L.brick, tint: [.60, .46, .42], bay: 3.6, pier: .5, pilaster: .1, frame: [.03, .035, .04], sash: 4, sill: .7, head: .5, signBody: { l: L.flat, t: [.03, .03, .035], r: .4 }, door: { W: 2 }, fascia: { W: f(2, sg.druk, 0, 0) }, rooms: [[.6, .6, .56], [.5, .55, .5]] }, chimneys: [[.75, .3], [.75, .7]], units: [[.4, .5]],
  });
  const wieza = building(sim, geo, {
    name: 'wieza', title: 'Wieża zegarowa', seed: 97, seg, fine, x0: -26.2, z0: 21.6, w: 5.2, d: 5.2, floors: [4.4, 3.8, 3.8, 3.8, 3.6], faces: { N: 'front', E: 'front', S: 'front', W: 'front' }, noFurn: true,
    style: { layer: L.brick, tint: [.92, .70, .60], gl: L.blocks, gt: [.95, .9, .82], bay: 5.2, pier: 1.65, pilaster: .14, surround: true, frame: [.05, .06, .05], sash: 1, signBody: { l: L.flat, t: [.1, .1, .1], r: .4 }, door: { E: 0, N: 0 } },
    spire: { n: 7, h: 6.4, t: [.16, .34, .27], pow: .85 }, plates: ['N', 'E', 'S', 'W'].map(k => ({ face: k, u0: 1.35, u1: 3.85, v0: 16.6, v1: 19.1, d: .18, uv: sg.clock, floor: 4, e: 10, body: [.05, .055, .05] })),
  });
  return { hotel, cafe, ten, kino, poczta, pawilon, druk, wieza };
}
