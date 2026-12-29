// Ruch uliczny i przechodnie. Auta i tramwaje jadą po torach ruchu, stają na światłach, przed
// pieszym i przed gruzem. Piesi chodzą po chodnikach, a po wybuchu uciekają: nikt nie ginie.
import * as THREE from '../lib/three.module.js';
import { rng, clamp, lerp, L } from './util.js';
import { base } from './sim.js';
import { geoMesh } from './render.js';
import * as M from './miasto.js';
const FAR = 116, LANE = 4.3, SL = 2.5, CYC = 28;

// ---------- tory ruchu ----------
function path(pts, axis, stop) {
  const X = [], Z = [], step = .5; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / step)); for (let k = 0; k < n; k++) { X.push(lerp(a[0], b[0], k / n)); Z.push(lerp(a[1], b[1], k / n)); } } const e = pts[pts.length - 1]; X.push(e[0]); Z.push(e[1]);
  const S = [0]; for (let i = 1; i < X.length; i++) S.push(S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1])); const len = S[S.length - 1];
  const at = s => { s = clamp(s, 0, len - .01); let i = Math.min(S.length - 2, Math.floor(s / len * (S.length - 1))); while (i > 0 && S[i] > s) i--; while (i < S.length - 2 && S[i + 1] < s) i++; const t = (s - S[i]) / (S[i + 1] - S[i] || 1); return [lerp(X[i], X[i + 1], t), lerp(Z[i], Z[i + 1], t)]; };
  let st = 0; for (let i = 0; i < X.length; i++) { const d = axis === 'a' ? Math.abs(X[i]) : Math.abs(Z[i]); if (d > stop) st = S[i]; else break; } return { at, len, stop: st, axis };
}
const arc = (cx, cz, a0, a1, r = 5) => Array.from({ length: 9 }, (_, i) => { const a = lerp(a0, a1, i / 8); return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; }), H = Math.PI / 2;
const PATHS = [
  path([[-FAR, LANE], [FAR, LANE]], 'a', 9.8), path([[FAR, -LANE], [-FAR, -LANE]], 'a', 9.8), path([[SL, FAR], [SL, -FAR]], 's', 11.3), path([[-SL, -FAR], [-SL, FAR]], 's', 11.3),
  path([[-FAR, LANE], ...arc(-7.5, 9.3, -H, 0), [-SL, FAR]], 'a', 9.8), path([[FAR, -LANE], ...arc(7.5, -9.3, H, Math.PI), [SL, -FAR]], 'a', 9.8),
  path([[SL, FAR], ...arc(7.5, 9.3, Math.PI, Math.PI + H), [FAR, LANE]], 's', 11.3), path([[-SL, -FAR], ...arc(-7.5, -9.3, 0, H), [-FAR, -LANE]], 's', 11.3),
], TRAMS = [path([[FAR, -1.65], [-FAR, -1.65]], 'a', 9.8), path([[-FAR, 1.65], [FAR, 1.65]], 'a', 9.8)];

export class Traffic {
  constructor(c) {
    Object.assign(this, c); this.r = rng(404); this.t = 3; this.v = []; this.last = -99; this.occ = new Set(); this.occT = 0; const r = this.r, n = this.q.cars;
    const kinds = ['sedan', 'hatch', 'taxi', 'van', 'hatch', 'sedan', 'sedan', 'taxi', 'hatch', 'van', 'sedan', 'hatch'], cols = [[.30, .035, .03], [.10, .17, .28], [.80, .44, .008], [.62, .60, .54], [.42, .44, .45], [.045, .10, .07], [.50, .42, .26], [.80, .44, .008], [.05, .055, .06], [.16, .22, .30], [.36, .20, .08], [.60, .60, .58]];
    const start = [[0, 62], [1, 78], [2, 60], [3, 92], [1, 40], [0, 158], [2, 172], [6, 30], [3, 20], [0, 20], [1, 150], [4, 88]];
    for (let i = 0; i < n; i++) { const o = this.makeCar(kinds[i], cols[i], 0, 0, 0, true); this.v.push({ o, kind: 'car', half: o.half, p0: start[i][0], s0: start[i][1], vm: 8.2 + r() * 2.4 }); }
    for (let i = 0; i < this.q.trams; i++) { const o = this.makeTram(); this.v.push({ o, kind: 'tram', half: 6.6, p0: i, s0: i ? 34 : FAR + 17.8, vm: 8.6 }); }
    for (const v of this.v) { v.o.traffic = v; v.o.onWake = () => { if (v.st === 'off') return; const d = this.dir(v), sp = v.v; v.st = 'off'; v.o.body.setLinvel({ x: d[0] * sp, y: .2, z: d[1] * sp }, true); if (v.kind === 'tram') for (let k = 0; k < 4; k++) this.peds?.eject(v.x + d[0] * (k * 3 - 4), v.z + (k % 2 ? 2 : -2), k * .3 + .5); else if (Math.random() < .8) this.peds?.eject(v.x - d[1] * 1.6, v.z + d[0] * 1.6, .7); }; }
    // zmienne światła na sygnalizatorach
    const cg = new THREE.CircleGeometry(.098, 14), mat = c2 => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c2), toneMapped: false }), mt = [mat([7, .25, .12]), mat([6, 2.6, .15]), mat([.15, 5, 2])]; this.sig = this.sim.props.filter(o => o.kind === 'sig').map(o => { const l = mt.map((m, i) => { const e = new THREE.Mesh(cg, m); e.position.set(0, 3.32 - i * .3, .362); e.userData.skip = 1; o.mesh.add(e); return e; }); return { l, axis: Math.abs(Math.sin(o.home.ry)) > .5 ? 'a' : 's' }; }); this.reset();
  }
  reset() { this.t = 3; this.last = -99; this.occ.clear(); for (const v of this.v) { v.path = v.kind === 'tram' ? TRAMS[v.p0] : PATHS[v.p0]; v.s = v.s0; v.st = 'go'; v.v = v.vm * .7; v.block = 0; v.stopT = 0; v.done = false; v.wh = 0; v.panic = 0; v.o.fixed = true; v.o.body.setBodyType(this.R.RigidBodyType.KinematicPositionBased, true); this.place(v, 0, true); } }
  light(axis) { const t = this.t % CYC; return axis === 'a' ? (t < 10 ? 'g' : t < 11.5 ? 'y' : 'r') : (t < 13 ? 'r' : t < 24 ? 'g' : t < 25.5 ? 'y' : 'r'); }
  dir(v) { const a = v.path.at(v.s - .4), b = v.path.at(v.s + .4), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
  place(v, dt, tele) {
    const w = v.half * .62, f = v.path.at(v.s + w), b = v.path.at(v.s - w), x = (f[0] + b[0]) / 2, z = (f[1] + b[1]) / 2, S = this.sim, hf = S.surf(f[0], f[1]), hb = S.surf(b[0], b[1]), l = Math.hypot(f[0] - b[0], f[1] - b[1]) || 1, yaw = Math.atan2((f[1] - b[1]) / l, -(f[0] - b[0]) / l);
    const lim = q => clamp(q, -.25, .5), y = (lim(hf) + lim(hb)) / 2 + .015, pi = Math.atan2(lim(hf) - lim(hb), l); v.y = tele ? y : lerp(v.y ?? y, y, .3); v.pi = tele ? pi : lerp(v.pi ?? 0, pi + v.acc * .012, .25); v.x = x; v.z = z; v.yaw = yaw;
    const q = v.q || (v.q = new THREE.Quaternion()), e = v.e || (v.e = new THREE.Euler(0, 0, 0, 'YXZ')); e.set(0, yaw, -v.pi); q.setFromEuler(e); const o = v.o; o.mesh.position.set(x, v.y, z); o.mesh.quaternion.copy(q); if (tele) { o.body.setTranslation({ x, y: v.y, z }, true); o.body.setRotation(q, true); } else { o.body.setNextKinematicTranslation({ x, y: v.y, z }); o.body.setNextKinematicRotation(q); }
    if (o.wheels) { v.wh += v.v * dt / .325; for (const wh of o.wheels) wh.rotation.set(0, wh.userData.s < 0 ? Math.PI : 0, wh.userData.s < 0 ? -v.wh : v.wh); }
  }
  occupancy() { const S = this.sim, C = this.occ; C.clear(); const put = (x, z) => C.add(Math.floor(x / 1.4) * 1000 + Math.floor(z / 1.4)); for (const i of S.loose) { const k = i * 3; if (Math.max(S.half[k], S.half[k + 1], S.half[k + 2]) > .26 && S.pos[k + 1] < S.surf(S.pos[k], S.pos[k + 2]) + 1.4) put(S.pos[k], S.pos[k + 2]); } for (const c of S.clusters) for (const i of c.ids) { const k = i * 3; if (S.pos[k + 1] < 2) put(S.pos[k], S.pos[k + 2]); } for (const o of S.props) if (!o.fixed && !o.dead && o.mass > .02 && o.body) { const t = o.body.translation(); if (t.y < 1.6) put(t.x, t.z); } }
  blocked(x, z) { return this.occ.has(Math.floor(x / 1.4) * 1000 + Math.floor(z / 1.4)) || Math.abs(this.sim.surf(x, z) - base(x, z)) > .34; }
  ahead(v) { // najbliższa przeszkoda na torze: [odległość, rodzaj]
    const reach = 4 + v.v * .9 + v.v * v.v / 7, P = this.player.p, wide = v.kind === 'tram' ? 1.9 : 1.65; let best = 1e9, kind = '';
    const li = this.light(v.path.axis), ds = v.path.stop - (v.s + v.half); if (ds > -.4 && ds < reach + 2 && li !== 'g' && !(v.panic > 0 && ds < 3) && !(li === 'y' && ds < v.v * .8)) { best = ds; kind = 'light'; }
    if (v.kind === 'tram' && !v.done) { const q = v.p0 ? FAR + 17.8 : FAR + 17.8, d = q - v.s; if (d > -.5 && d < reach + 2 && d + .4 < best) { best = Math.max(0, d) + .9; kind = 'stop'; } }
    for (let d = v.half + .5; d < v.half + reach && d - v.half < best; d += 1.1) {
      const p = v.path.at(v.s + d); if (v.s + d > v.path.len) break; const g = d - v.half;
      for (const w of this.v) { if (w === v || w.s < 0) continue; if (Math.abs(w.x - p[0]) > 9 || Math.abs(w.z - p[1]) > 9 || w.st === 'off') continue; const c = Math.cos(w.yaw), s = Math.sin(w.yaw); for (const k of w.kind === 'tram' ? [-1, -.5, 0, .5, 1] : [-1, 0, 1]) if (Math.hypot(w.x + c * k * (w.half - .6) - p[0], w.z - s * k * (w.half - .6) - p[1]) < wide) { if (g < best) { best = g; kind = 'veh'; } break; } }
      if (this.blocked(p[0], p[1]) && g < best) { best = g; kind = 'obst'; } if (Math.hypot(P.x - p[0], P.z - p[1]) < 1.5 && P.y < 2 && g < best) { best = g; kind = 'ped'; } if (this.peds?.near(p[0], p[1], 1.35) && g < best) { best = g; kind = 'ped'; }
    }
    return [best, kind];
  }
  boom(x, z, time) { this.last = time; for (const v of this.v) { if (v.st !== 'go') continue; const d = Math.hypot(v.x - x, v.z - z); if (d < 45) { v.panic = 9; const f = this.dir(v), to = (x - v.x) * f[0] + (z - v.z) * f[1]; v.toward = to > 0 && d < 34; } } }
  step(dt) {
    this.t += dt; const S = this.sim, now = S.time; if (now - this.occT > .35) { this.occT = now; this.occupancy(); }
    for (const g of this.sig) { const l = this.light(g.axis); g.l[0].visible = l === 'r'; g.l[1].visible = l === 'y'; g.l[2].visible = l === 'g'; }
    for (const v of this.v) {
      if (v.st !== 'go') continue; v.panic = Math.max(0, v.panic - dt);
      if (v.s >= v.path.len - v.half - 1) { // koniec trasy: wraca inną drogą, gdy jest spokojnie i wjazd wolny
        const list = v.kind === 'tram' ? [v.p0] : [0, 1, 2, 3, 4, 5, 6, 7]; const k = list[this.r() * list.length | 0], p = v.kind === 'tram' ? TRAMS[k] : PATHS[k], a = p.at(v.half + 1); v.v = 0; if (now - this.last < 12 || this.v.some(w => w !== v && w.st === 'go' && Math.hypot(w.x - a[0], w.z - a[1]) < 15 + (v.kind === 'tram' ? 12 : 0))) continue; v.path = p; v.s = v.half + 1; v.v = v.vm * .8; v.done = false; v.block = 0; this.place(v, dt, true); continue;
      }
      const [g, k] = this.ahead(v), a = 6.5, vm = v.vm * (v.panic > 0 && !v.toward ? 1.65 : 1), want = g > 1e8 ? vm : Math.min(vm, Math.sqrt(Math.max(0, 2 * a * .62 * (g - (k === 'light' ? .4 : 1.3))))); const v0 = v.v; v.v += clamp(want - v.v, -(k === 'light' || k === 'stop' ? 6 : 13) * dt, 2.9 * dt); if (v.v < .06 && want < .1) v.v = 0; v.acc = lerp(v.acc || 0, (v.v - v0) / Math.max(dt, .001), .1); v.s += v.v * dt;
      if (v.v < .3 && k) {
        v.block += dt; if (k === 'stop' && v.block > 6.5) { v.done = true; v.block = 0; this.au.bell?.(this.near(v)); }
        if (k === 'ped' && v.block > 2.2 && Math.random() < dt * .35) this.au.honk(this.near(v)); if (k === 'veh' && v.block > 5 && Math.random() < dt * .06) this.au.honk(this.near(v));
        const lim = k === 'obst' ? (v.panic > 0 ? 1.1 : 3.2) : k === 'veh' && v.panic > 0 ? 2.4 : 1e9; if (v.block > lim) this.leave(v);
      } else v.block = 0;
      if (v.panic > 0 && v.toward && v.v < 1 && v.kind === 'car' && (v.tw = (v.tw || 0) + dt) > .9) this.leave(v); else if (v.panic > 0 && v.toward && v.kind === 'car') v.v = Math.max(0, v.v - 9 * dt); else v.tw = 0;
      if (v.st === 'go') this.place(v, dt);
    }
  }
  near(v) { return Math.hypot(v.x - this.player.p.x, v.z - this.player.p.z); }
  leave(v) { v.v = 0; this.sim.wake(v.o); if (v.st !== 'off') v.st = 'off'; }
}

// ---------- przechodnie ----------
const C = [[7.5, 8.9], [-7.5, 8.9], [-7.5, -8.9], [7.5, -8.9]], ENDS = [[66, 8.9], [-66, 8.9], [-66, -8.9], [66, -8.9], [7.5, 66], [-7.5, 66], [-7.5, -66], [7.5, -66]];
const SK = [[.62, .40, .28], [.70, .47, .34], [.50, .31, .20], [.30, .17, .10], [.66, .44, .33]], HA = [[.05, .03, .02], [.12, .07, .035], [.30, .19, .08], [.02, .02, .022], [.35, .33, .31], [.22, .08, .03]], TO = [[.55, .10, .08], [.10, .20, .36], [.78, .74, .66], [.13, .28, .20], [.72, .46, .10], [.22, .22, .25], [.36, .20, .34], [.62, .60, .56], [.12, .32, .38], [.50, .30, .22]], BO = [[.05, .07, .13], [.12, .11, .10], [.30, .25, .18], [.03, .03, .035], [.22, .24, .27]];
export class Peds {
  constructor(c) {
    Object.assign(this, c); const r = this.r = rng(777), N = this.N = this.q.peds; this.P = []; this.evac = 0; this.lastB = -99; const mat = new THREE.MeshStandardMaterial({ roughness: .82 }), IM = (g, n) => { const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.n = 0; this.scene.add(m); return m; };
    const limb = new THREE.CylinderGeometry(.5, .40, 1, 9, 1); { const p = limb.attributes.position; limb.translate(0, -.5, 0); } const tor = new THREE.CylinderGeometry(.5, .45, 1, 14, 6); { const p = tor.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + .5, k = y > .95 ? .52 : y > .8 ? .96 : y > .5 ? 1.0 : y > .3 ? .88 : .98; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } tor.computeVertexNormals(); tor.translate(0, .5, 0); }
    const sph = new THREE.SphereGeometry(1, 12, 9), shoe = new THREE.BoxGeometry(1, 1, 1, 2, 1, 3); { const p = shoe.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < -.2) p.setXYZ(i, p.getX(i) * .72, p.getY(i) > 0 ? .05 : -.5, p.getZ(i)); shoe.computeVertexNormals(); }
    const skirt = new THREE.CylinderGeometry(.30, .5, 1, 12, 1, true); skirt.translate(0, -.5, 0); this.im = { limb: IM(limb, N * 11), tor: IM(tor, N), sph: IM(sph, N * 11), shoe: IM(shoe, N * 2), skirt: IM(skirt, N), bag: IM(new THREE.BoxGeometry(1, 1, 1), N) }; this.im.skirt.material = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide });
    for (let i = 0; i < N; i++) { const w = r() < .5; this.P.push({ i, w, h: (w ? .93 : 1) * (.95 + r() * .1), fat: .92 + r() * .28, sk: SK[r() * SK.length | 0], ha: HA[r() * HA.length | 0], to: TO[r() * TO.length | 0], bo: BO[r() * BO.length | 0], sleeve: r() < .55, skirt: w && r() < .45, bag: r() < .3, long: w && r() < .7, sp: 1.15 + r() * .5, ph: r() * 6, off: (r() - .5) * 1.7, wave: r() < .35, x: 0, y: 0, z: 0, yaw: 0, v: 0, st: 'off' }); }
    this.idle = [[-14.2, -9.3, 1.6], [-15.9, -9.6, 1.4], [-20.8, -9.2, 1.7], [-13.0, 14.6, 1.0], [-12.2, 15.6, -2.2], [-29.5, 18.9, 3.1]]; this.V = new THREE.Vector3(); this.reset();
  }
  reset() { const r = this.r; this.evac = 0; this.lastB = -99; this.sim.blds.forEach(b => b.evac = false); this.P.forEach((p, i) => { p.st = 'off'; p.fl = 0; p.lie = 0; if (i < this.q.walkers) { if (i < Math.min(this.idle.length, this.q.walkers >> 2)) { const d = this.idle[i]; Object.assign(p, { x: d[0], z: d[1], yaw: d[2], st: 'idle', v: 0 }); } else { const c = i % 4, k = r() < .6; p.st = 'walk'; p.c = c; const e = k ? ENDS[c] : ENDS[c + 4]; const t = i % 3 === 0 ? r() * .12 : r() * .75; p.x = lerp(C[c][0], e[0], t); p.z = lerp(C[c][1], e[1], t); if (r() < .7) { p.tx = C[c][0]; p.tz = C[c][1]; p.at = c; } else { p.tx = e[0]; p.tz = e[1]; p.at = -1; } this.offs(p); } p.y = this.sim.surf(p.x, p.z); } }); }
  offs(p) { const dx = p.tx - p.x, dz = p.tz - p.z; Math.abs(dx) > Math.abs(dz) ? (p.tz += p.off * .55) : (p.tx += p.off * .55); }
  near(x, z, d) { for (const p of this.P) if (p.st !== 'off' && Math.abs(p.x - x) < d && Math.abs(p.z - z) < d) return true; return false; }
  free() { return this.P.find(p => p.st === 'off' && !p.wait); }
  eject(x, z, delay) { const p = this.free(); if (!p) return; Object.assign(p, { x, z, y: this.sim.surf(x, z), wait: delay, yaw: this.r() * 6, v: 0 }); }
  flee(p, x, z) { // wybór wyjścia: jak najdalej od wybuchu, wzdłuż ulicy
    p.st = 'flee'; const plaza = p.z > 11.5 && p.x < -9.8, onA = Math.abs(p.z) < 11.2, onS = Math.abs(p.x) < 9.8; let best = null, bs = -1e9; const ax = p.x - x, az = p.z - z, l = Math.hypot(ax, az) || 1;
    ENDS.forEach((e, i) => { const horiz = i < 4; if (!plaza && (horiz ? !onA : !onS)) return; const dx = e[0] - p.x, dz = e[1] - p.z, m = Math.hypot(dx, dz) || 1, s = (dx * ax + dz * az) / (m * l) - (horiz ? Math.abs(e[1] - p.z) : Math.abs(e[0] - p.x)) * .02 + this.r() * .25; if (s > bs) { bs = s; best = e; } }); best = best || ENDS[p.x > 0 ? 0 : 1]; const hz = Math.abs(best[0]) > 20; p.rt = []; if (plaza) p.rt.push(hz ? [clamp(p.x + Math.sign(best[0]) * 5, -34, 0), 8.8 + this.r()] : [-7.6 - this.r(), p.z + Math.sign(best[1]) * 5]); else p.rt.push(hz ? [p.x + Math.sign(best[0]) * 7, best[1] + (this.r() - .5) * 2.2] : [best[0] + (this.r() - .5) * 2.2, p.z + Math.sign(best[1]) * 7]); p.rt.push([best[0], best[1]]);
  }
  boom(x, y, z, R, time) {
    this.lastB = time; for (const p of this.P) { if (p.st === 'off') continue; const d = Math.hypot(p.x - x, p.z - z), hy = Math.abs(p.y + 1 - y); if (Math.hypot(d, hy) < R * 2.1 && p.st !== 'air' && p.st !== 'lie') { const k = 1 - Math.hypot(d, hy) / (R * 2.1); p.st = 'air'; p.vx = (p.x - x) / (d || 1) * (3 + 6 * k); p.vz = (p.z - z) / (d || 1) * (3 + 6 * k); p.vy = 3 + 3.5 * k; p.spin = 5 + this.r() * 4; p.tu = 0; p.bx = x; p.bz = z; } else if (d < 75 && p.st !== 'air' && p.st !== 'lie') { p.re = d / 90 + .1 + this.r() * .55; p.bx = x; p.bz = z; } }
    for (const b of this.sim.blds) if (!b.evac && b.doors.length && x > b.x0 - 9 && x < b.x1 + 9 && z > b.z0 - 9 && z < b.z1 + 9) { b.evac = true; for (let k = 0; k < this.q.guests; k++) { const d = b.doors[k % b.doors.length]; this.eject(d[0] + (this.r() - .5), d[1] + (this.r() - .5), .5 + k * .45 + this.r() * .4); } }
  }
  step(dt, sig) {
    const S = this.sim, now = S.time, r = this.r, pl = this.player.p, calm = now - this.lastB > 16;
    if (!this.obs || now - this.obT > 1) { this.obT = now; this.obs = S.props.filter(o => !o.dead && !o.temp && !o.traffic && (o.fixed || o.kind !== 'car')).map(o => { const t = o.body.translation(); return [t.x, t.z, o.kind === 'kiosk' ? 1.9 : o.kind === 'slup' ? 1.1 : o.kind === 'bench' ? .95 : .55]; }); }
    if (calm && now - (this.spT || 0) > 2.2) { this.spT = now; if (this.P.filter(p => p.st !== 'off').length < this.q.walkers) { const p = this.free(); if (p) { const i = r() * 8 | 0, e = ENDS[i], c = i % 4; Object.assign(p, { x: e[0], z: e[1], y: .14, st: 'walk', c, tx: C[c][0], tz: C[c][1], at: c, re: 0, v: 1 }); this.offs(p); } } }
    for (const p of this.P) {
      if (p.wait) { p.wait -= dt; if (p.wait <= 0) { p.wait = 0; p.y = S.surf(p.x, p.z); this.flee(p, p.x - Math.sin(p.yaw) * 2, p.z - Math.cos(p.yaw) * 2); } continue; } if (p.st === 'off') continue;
      if (p.st === 'air') { p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.tu += p.spin * dt; const g = S.surf(p.x, p.z); if (p.y < g && p.vy < 0) { p.y = g; p.st = 'lie'; p.lie = 1.3 + r() * 1.2; } continue; }
      if (p.st === 'lie') { p.lie -= dt; p.y = lerp(p.y, S.surf(p.x, p.z), .3); if (p.lie <= 0) this.flee(p, p.bx, p.bz); continue; }
      if (p.re > 0) { p.re -= dt; if (p.re <= 0 && p.st !== 'flee') { this.flee(p, p.bx, p.bz); } }
      let sp = 0, tx = p.x, tz = p.z;
      if (p.st === 'walk') {
        tx = p.tx; tz = p.tz; sp = p.sp; if (Math.hypot(tx - p.x, tz - p.z) < .5) {
          if (p.at === -1) { const e = p.x * p.x > p.z * p.z ? [Math.sign(p.x), 0] : [0, 1]; p.at = p.c; p.tx = C[p.c][0]; p.tz = C[p.c][1]; this.offs(p); }
          else { const c = p.c = p.at, q = p.want ?? (p.want = r()); if (q < .3) { p.want = undefined; const e = ENDS[c + (r() < .5 ? 0 : 4)]; p.tx = e[0]; p.tz = e[1]; p.at = -1; this.offs(p); } else { const cross = q < .68 ? 's' : 'a', to = cross === 's' ? [1, 0, 3, 2][c] : [3, 2, 1, 0][c], t = sig.t % CYC, ok = cross === 's' ? (t < 5.5) : (t > 13 && t < 16.5); sp = 0; p.look = Math.atan2(-(C[to][0] - p.x), -(C[to][1] - p.z)); if (ok) { p.want = undefined; p.tx = C[to][0]; p.tz = C[to][1]; p.at = to; this.offs(p); } } }
        }
      } else if (p.st === 'flee') { const t = p.rt[0]; tx = t[0]; tz = t[1]; sp = 4.4 + p.sp * .8; if (Math.hypot(tx - p.x, tz - p.z) < 1.3) { p.rt.shift(); if (!p.rt.length) { p.st = 'off'; this.evac++; this.onEvac?.(); continue; } } }
      let dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (sp === 0) { dx = dz = 0; }
      // omijanie: słupy, drzewa, gracz, inni, leje i gruz
      let ax = 0, az = 0; const av = (ox, oz, R) => { const ex = p.x - ox, ez = p.z - oz, d = Math.hypot(ex, ez); if (d < R + .75 && d > .01) { const w = (R + .75 - d) / .75, si = dx * ez - dz * ex >= 0 ? 1 : -1; ax += ex / d * w * .7 - dz * si * w * .9 * (sp ? 1 : 0); az += ez / d * w * .7 + dx * si * w * .9 * (sp ? 1 : 0); } }; for (const o of this.obs) if (Math.abs(o[0] - p.x) < 3 && Math.abs(o[1] - p.z) < 3) av(o[0], o[1], o[2]); av(pl.x, pl.z, .5); for (const q of this.P) if (q !== p && q.st !== 'off' && Math.abs(q.x - p.x) < 1 && Math.abs(q.z - p.z) < 1) av(q.x, q.z, .05);
      if (sp > 0) { const h0 = S.surf(p.x, p.z); if (Math.abs(S.surf(p.x + dx * 1.2, p.z + dz * 1.2) - h0) > .4 || sig.blocked(p.x + dx * 1.3, p.z + dz * 1.3)) { const a = S.surf(p.x + dx - dz * 1.4, p.z + dz + dx * 1.4), b = S.surf(p.x + dx + dz * 1.4, p.z + dz - dx * 1.4), s = Math.abs(a - h0) < Math.abs(b - h0) ? 1 : -1; ax += -dz * s * .9; az += dx * s * .9; sp *= .75; } }
      let mx = dx + ax, mz = dz + az; const ml = Math.hypot(mx, mz); if (ml > .05) { const k = sp > 0 ? sp / Math.max(1, ml) : Math.min(1, ml); const nx = p.x + mx * k * dt, nz = p.z + mz * k * dt; if (!this.inside(nx, nz)) { p.x = nx; p.z = nz; } else if (!this.inside(nx, p.z)) p.x = nx; else if (!this.inside(p.x, nz)) p.z = nz; const yaw = Math.atan2(-mx, -mz); if (sp > 0 || ml > .4) p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * Math.min(1, dt * 9); p.v = lerp(p.v, sp > 0 ? sp : ml * .8, Math.min(1, dt * 7)); } else { p.v = lerp(p.v, 0, Math.min(1, dt * 8)); if (p.look !== undefined && p.st === 'walk') p.yaw += Math.atan2(Math.sin(p.look - p.yaw), Math.cos(p.look - p.yaw)) * Math.min(1, dt * 5); }
      p.ph += dt * (p.v > 2.6 ? 6.2 + p.v * .95 : p.v * 4.4) + (p.v < .1 ? dt * .6 : 0); const g = S.surf(p.x, p.z); p.y = Math.abs(g - p.y) > 1.2 ? g : lerp(p.y, g, Math.min(1, dt * 12));
    }
  }
  inside(x, z) { for (const b of this.sim.blds) if (x > b.x0 - .15 && x < b.x1 + .15 && z > b.z0 - .15 && z < b.z1 + .15 && !(b.ru > .8)) return !b.doors.some(d => Math.hypot(d[0] - x, d[1] - z) < 1.4); return false; }
  pack() { const a = new Float32Array(this.N * 7), SC = { off: 0, idle: 1, walk: 1, flee: 2, air: 3, lie: 4 }; this.P.forEach((p, i) => a.set([p.x, p.y, p.z, p.yaw, p.ph, p.v, (SC[p.st] || 0) + (p.st === 'air' ? Math.min(.99, (p.tu % 6.283) / 6.3) : 0)], i * 7)); return a; }
  draw(D = this.pack()) { // pozy postaci: 5 wywołań rysowania na wszystkich
    const I = this.im; for (const k in I) I[k].n = 0; const B = this.B || (this.B = new THREE.Matrix4()), m = this.m || (this.m = new THREE.Matrix4()), q = this.qq || (this.qq = new THREE.Quaternion()), s3 = this.s3 || (this.s3 = new THREE.Vector3()), a3 = this.a3 || (this.a3 = new THREE.Vector3()), e = this.ee || (this.ee = new THREE.Euler(0, 0, 0, 'YXZ')), DN = this.dn || (this.dn = new THREE.Vector3(0, -1, 0));
    const put = (im, c, k = 1) => { m.premultiply(B); im.setMatrixAt(im.n, m); im.instanceColor.setXYZ(im.n, c[0] * k, c[1] * k, c[2] * k); im.n++; }, limb = (x0, y0, z0, x1, y1, z1, r, c) => { a3.set(x1 - x0, y1 - y0, z1 - z0); const l = a3.length(); q.setFromUnitVectors(DN, a3.divideScalar(l)); m.compose(this.V.set(x0, y0, z0), q, s3.set(r * 2, l * 1.03, r * 2)); put(I.limb, c); }, ball = (x, y, z, sx, sy, sz, c) => { q.identity(); m.compose(this.V.set(x, y, z), q, s3.set(sx, sy, sz)); put(I.sph, c); };
    for (let i = 0; i < this.N; i++) {
      const o = i * 7, code = D[o + 6]; if (code < .5) continue; const p = this.P[i], st = Math.floor(code), v = D[o + 5], ph = D[o + 4], run = clamp((v - 2) / 2.4, 0, 1), am = st >= 3 ? 0 : clamp(v / 1.5, 0, 1) * (.42 + .5 * run); let pitch = -.05 * am - .2 * run, y = D[o + 1], lift = 0;
      if (st === 3) { pitch = (code - 3) * 6.283; lift = .9; } if (st === 4) { pitch = -1.5; lift = .16; } e.set(pitch, D[o + 3], 0); q.setFromEuler(e); const h = p.h; B.compose(this.V.set(D[o], y + (st < 3 ? Math.abs(Math.sin(ph)) * .035 * am * (1 + run) : 0) + (st === 3 ? .5 : lift), D[o + 2]), q, s3.set(h, h, h)); if (st === 3) { m.makeTranslation(0, -.9, 0); B.multiply(m); }
      const F = p.fat, hip = .90, sh = 1.40; q.identity(); m.compose(this.V.set(0, .88, 0), q, s3.set(.375 * F, .555, .225 * F)); put(I.tor, p.to); ball(0, .92, 0, .165 * F, .11, .125 * F, p.skirt ? p.to : p.bo);
      for (const s of [1, -1]) {
        const w = Math.sin(ph + (s > 0 ? 0 : Math.PI)), kn = Math.max(0, Math.sin(ph + (s > 0 ? 0 : Math.PI) + 2.2)), th = st === 3 ? .5 * s : st === 4 ? .1 * s : w * am, kf = st === 3 ? .8 : (kn * (.7 + .7 * run) + .06) * (am > .02 ? Math.min(1, am * 2) : .3), x = s * .088 * F, ky = hip - Math.cos(th) * .43, kz = -Math.sin(th) * .43, a2 = th - kf, fy = ky - Math.cos(a2) * .42, fz = kz - Math.sin(a2) * .42; const lc = p.skirt ? p.sk : p.bo; limb(x, hip, 0, x, ky, kz, .078 * F, lc); limb(x, ky, kz, x, fy, fz, .055, lc); q.setFromAxisAngle(a3.set(1, 0, 0), a2 * .8); m.compose(this.V.set(x, fy - .025, fz - .045), q, s3.set(.092, .085, .25)); put(I.shoe, [.03, .025, .02]);
        const aw = -w * am * (1 + .3 * run), up = st === 3 || (st === 2 && p.wave), sx = s * (.178 * F), el = .28 + run * 1.25 + (up ? .3 : 0), aa = up ? 2.5 + w * .25 : aw, ex = sx + s * (up ? .12 : .035), ey = sh - Math.cos(aa) * .28, ez = -Math.sin(aa) * .28, hx = ex, hy2 = ey - Math.cos(aa + el) * .25, hz = ez - Math.sin(aa + el) * .25; limb(sx, sh, 0, ex, ey, ez, .049 * F, p.to); limb(ex, ey, ez, hx, hy2, hz, .038, p.sleeve ? p.to : p.sk); ball(hx, hy2 - .03, hz, .038, .055, .042, p.sk); ball(sx * .95, sh - .02, 0, .066 * F, .062, .068, p.to);
      }
      if (p.skirt) { q.identity(); m.compose(this.V.set(0, .96, 0), q, s3.set(.52 * F, .46, .42 * F + am * .25)); put(I.skirt, p.bo, 1.6); } if (p.bag && st < 3) { q.identity(); m.compose(this.V.set(.26 * F, .86, .02), q, s3.set(.09, .24, .28)); put(I.bag, p.bo, 1.4); }
      limb(0, 1.52, 0, 0, 1.40, .005, .052, p.sk); ball(0, 1.590, -.012, .083, .118, .1, p.sk); ball(0, 1.575, -.108, .014, .022, .018, p.sk); for (const u of [-1, 1]) ball(u * .031, 1.602, -.099, .0115, .013, .01, [.012, .01, .01]); ball(0, 1.632, .016, .092, .092, .102, p.ha); if (p.long) ball(0, 1.53, .06, .085, .15, .05, p.ha);
    }
    for (const k in I) { const im = I[k]; im.count = im.n; im.visible = im.n > 0; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; }
  }
}
