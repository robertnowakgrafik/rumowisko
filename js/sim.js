// Symulacja burzenia: kawałki, podparcie konstrukcji, bryły, wybuchy, hałda gruzu.
// Nie rysuje niczego: zdarzenia idą przez wywołania w this.on.
import { clamp, rng } from './util.js';
export const K = { PIER: 0, WALL: 1, SLAB: 2, PART: 3, FRAME: 4, GLASS: 5, FURN: 6, DECO: 7, ROOF: 8 };
export const S = { STATIC: 0, LOOSE: 1, CLUSTER: 2, GONE: 3 };
const HARD = [1.3, 1, .95, .55, .2, .05, .3, .45, .7];
export const SIZE = 80.64, GRID = { n: 112, cell: SIZE / 112, half: SIZE / 2 };
export function setGrid(n) { GRID.n = n; GRID.cell = SIZE / n; }
// poziom terenu: jezdnia 0, chodnik i parcele 0,14
export const base = (x, z) => Math.abs(x) > 5.6 && Math.abs(z) > 7 ? .14 : 0;

export class Sim {
  constructor(R, max = 6000) {
    this.R = R; this.max = max; this.n = 1; // kawałek 0 = nieruchome tło
    const f = k => new Float32Array(max * k);
    this.rest = f(3); this.half = f(3); this.pos = f(3); this.quat = f(4); this.loc = f(3); this.mass = f(1); this.dmg = f(1); this.cost0 = f(1); this.byProp = new Map(); this.frozen = new Uint8Array(max); this.calm = f(1);
    this.kind = new Uint8Array(max); this.state = new Uint8Array(max); this.bld = new Int16Array(max).fill(-1); this.floor = new Int8Array(max); this.col3 = f(3); this.matl = new Uint8Array(max);
    this.collider = new Array(max).fill(null); this.body = new Array(max).fill(null); this.nb = new Array(max); this.born = f(1);
    this.quat[3] = 1; this.tex = new Float32Array(Math.ceil(max / 256) * 256 * 3 * 4);
    this.blds = []; this.clusters = new Set(); this.loose = new Set(); this.byCol = new Map();
    this.time = 0; this.rnd = rng(7); this.later = []; this.maxLoose = 420; this.breaks = 0; this.dirtyTex = true;
    this.on = { pulver() { }, detach() { }, glass() { }, crack() { }, hit() { }, release() { }, boom() { } };
    this.heap = new Float32Array(GRID.n * GRID.n); this.heapDirty = false; this.heapT = 0; this.heapLive = 0;
    const w = this.world = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
    if ('numSolverIterations' in w) w.numSolverIterations = 3;
    this.eq = new R.EventQueue(true);
    // poza polem gry płaska ziemia, na polu gry siatka wysokości z lejami; niżej skała
    const H = SIZE / 2 - GRID.cell / 2, bx = (hx, hy, hz, x, y, z) => w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(.9));
    bx(60, 1, 160, H + 60, -1, 0); bx(60, 1, 160, -H - 60, -1, 0); bx(H, 1, 60, 0, -1, H + 60); bx(H, 1, 60, 0, -1, -H - 60); bx(H, 1, H, 0, -3.4, 0);
    const N2 = GRID.n * GRID.n; this.crater = new Float32Array(N2); this.crack = new Float32Array(N2); this.base = new Float32Array(N2); this.craterV = 0; this.heat = new Float32Array(max); this.hot = new Set();
    for (let j = 0; j < GRID.n; j++) for (let i = 0; i < GRID.n; i++) this.base[j * GRID.n + i] = base((i + .5) * GRID.cell - GRID.half, (j + .5) * GRID.cell - GRID.half);
    this.heapCollider();
    this.props = []; this.writeTex(0);
  }
  addPiece(o) { // {c:[..],h:[..],kind,b,floor,dens,color,mat}
    const i = this.n++; if (i >= this.max) throw new Error('za dużo kawałków');
    this.rest.set(o.c, i * 3); this.pos.set(o.c, i * 3); this.half.set(o.h, i * 3); this.quat[i * 4 + 3] = 1;
    this.kind[i] = o.kind; this.bld[i] = o.b; this.floor[i] = o.floor; this.col3.set(o.color || [.6, .55, .48], i * 3); this.matl[i] = o.mat || 0;
    this.mass[i] = 8 * o.h[0] * o.h[1] * o.h[2] * (o.dens ?? 2.1); this.state[i] = S.STATIC; return i;
  }
  writeTex(i) {
    const t = this.tex, k = i * 12, p = i * 3, q = i * 4;
    t[k] = this.pos[p]; t[k + 1] = this.pos[p + 1]; t[k + 2] = this.pos[p + 2]; t[k + 3] = this.state[i] === S.GONE ? -1 : (this.state[i] === S.STATIC ? 0 : 1) + Math.min(.95, this.heat[i] * .95);
    t[k + 4] = this.quat[q]; t[k + 5] = this.quat[q + 1]; t[k + 6] = this.quat[q + 2]; t[k + 7] = this.quat[q + 3];
    t[k + 8] = this.rest[p]; t[k + 9] = this.rest[p + 1]; t[k + 10] = this.rest[p + 2]; t[k + 11] = this.dmg[i]; this.dirtyTex = true; if (this.rec) this.rec.add(i);
  }
  static col(sim, i) { }
  makeDesc(i, shrink) {
    const h = this.half, p = i * 3, R = this.R;
    return R.ColliderDesc.cuboid(Math.max(.02, h[p] - shrink), Math.max(.02, h[p + 1] - shrink), Math.max(.02, h[p + 2] - shrink)).setFriction(.75).setRestitution(.04).setMass(Math.max(.02, this.mass[i]));
  }
  setCol(i, c) { this.collider[i] = c; this.byCol.set(c.handle, i); }
  dropCol(i) { const c = this.collider[i]; if (c) { this.byCol.delete(c.handle); this.world.removeCollider(c, true); this.collider[i] = null; } }
  // po zbudowaniu wszystkich domów: sąsiedztwo, zderzaki, kalibracja nośności
  finish() {
    const C = 2.2, H = new Map(), r = this.rest, h = this.half, E = .055, key = (x, y, z) => (x + 200) * 1e6 + (y + 5) * 1e3 + (z + 200);
    const cells = (i, f) => { const p = i * 3; for (let x = Math.floor((r[p] - h[p] - E) / C); x <= Math.floor((r[p] + h[p] + E) / C); x++) for (let y = Math.floor((r[p + 1] - h[p + 1] - E) / C); y <= Math.floor((r[p + 1] + h[p + 1] + E) / C); y++) for (let z = Math.floor((r[p + 2] - h[p + 2] - E) / C); z <= Math.floor((r[p + 2] + h[p + 2] + E) / C); z++) f(key(x, y, z)); };
    for (let i = 1; i < this.n; i++) { this.nb[i] = []; cells(i, k => { let a = H.get(k); if (!a) H.set(k, a = []); a.push(i); }); }
    for (let i = 1; i < this.n; i++) {
      const seen = new Set(), p = i * 3; cells(i, k => {
        for (const j of H.get(k)) if (j > i && !seen.has(j) && this.bld[i] === this.bld[j]) {
          seen.add(j); const q = j * 3; let ok = 0;
          for (let a = 0; a < 3; a++) { const o = h[p + a] + h[q + a] - Math.abs(r[p + a] - r[q + a]); if (o < -E) { ok = -9; break; } if (o > .06) ok++; }
          if (ok >= 2) { this.nb[i].push(j); this.nb[j].push(i); }
        }
      });
      this.setCol(i, this.world.createCollider(this.makeDesc(i, .012).setTranslation(r[p], r[p + 1], r[p + 2]))); this.writeTex(i);
    }
    for (const b of this.blds) { b.alive0 = b.ids.length; b.mass0 = b.ids.reduce((s, i) => s + this.mass[i], 0); b.next = 0; b.dirty = false; b.cascade = 0; b.cap = b.members.map(() => 1e9); b.cap = b.members.map((m, s) => { const u = this.stress(b, s); return Math.max(...u.map(x => x.s), .01) / .44 * (b.capK || 1); }); this.support(b, true); }
  }
  // Rozkład nacisku na słupy piętra: siła osiowa + mimośród
  stress(b, s) {
    const M = b.members[s].filter(m => m.ids.every(i => this.state[i] === S.STATIC)); if (!M.length) return [];
    let W = 0, mx = 0, mz = 0; const y0 = b.y[s] + b.h[s] * .55;
    for (const i of b.ids) if (this.state[i] === S.STATIC && this.rest[i * 3 + 1] > y0) { const m = this.mass[i]; W += m; mx += m * this.rest[i * 3]; mz += m * this.rest[i * 3 + 2]; }
    if (W < 1) return M.map(m => ({ m, s: 0 }));
    mx /= W; mz /= W; let A = 0, cx = 0, cz = 0; for (const m of M) { A += m.a; cx += m.a * m.x; cz += m.a * m.z; } cx /= A; cz /= A;
    let Ix = .5, Iz = .5; for (const m of M) { Ix += m.a * (m.x - cx) ** 2; Iz += m.a * (m.z - cz) ** 2; }
    return M.map(m => ({ m, s: W * (1 / A + (mx - cx) * (m.x - cx) / Ix + (mz - cz) * (m.z - cz) / Iz) }));
  }
  // Droga podparcia do ziemi (Dijkstra): w górę za darmo, w bok kosztuje, wiszenie kosztuje najwięcej
  support(b, calib) {
    const N = this.n, cost = this._cost || (this._cost = new Float32Array(this.max)); cost.fill(1e9); const heap = [], r = this.rest, h = this.half;
    const push = (i, c) => { let k = heap.length; heap.push([c, i]); while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break;[heap[q], heap[k]] = [heap[k], heap[q]]; k = q; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (; ;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break;[heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return t; };
    for (const i of b.ids) if (this.state[i] === S.STATIC && r[i * 3 + 1] - h[i * 3 + 1] < b.y[0] + .12 && this.craterAt(r[i * 3], r[i * 3 + 2]) < .55) { cost[i] = 0; push(i, 0); }
    const LIM = 6.4;
    while (heap.length) {
      const [c, i] = pop(); if (c > cost[i]) continue; const ki = this.kind[i]; if (ki === K.GLASS) continue; const p = i * 3;
      for (const j of this.nb[i]) {
        if (this.state[j] !== S.STATIC) continue; const q = j * 3, kj = this.kind[j]; let e;
        const above = r[q + 1] - h[q + 1] >= r[p + 1] + h[p + 1] - .14, below = r[q + 1] + h[q + 1] <= r[p + 1] - h[p + 1] + .14;
        if (above) e = (ki === K.FRAME || ki === K.FURN) ? 5 : 0; else { const d = Math.hypot(r[p] - r[q], r[p + 2] - r[q + 2]); e = below ? 2.2 + d : d * (ki === K.SLAB && kj === K.SLAB ? 1 : .85); if ((ki === K.FRAME || ki === K.PART) && kj !== K.GLASS && kj !== K.FRAME) e += 2.5; }
        const nc = Math.fround(c + e); if (nc < cost[j] && (nc < LIM + 3 || calib)) { cost[j] = nc; push(j, nc); }
      }
    }
    if (calib) { let mx = 0; for (const i of b.ids) { mx = Math.max(mx, cost[i]); this.cost0[i] = Math.min(cost[i], 40); } b.maxCost = mx; return []; }
    return b.ids.filter(i => this.state[i] === S.STATIC && cost[i] > Math.max(LIM, this.cost0[i] + 1.5));
  }
  components(ids) {
    const set = new Set(ids), out = [];
    while (set.size) { const a = set.values().next().value; set.delete(a); const comp = [a]; for (let k = 0; k < comp.length; k++) for (const j of this.nb[comp[k]]) if (set.has(j)) { set.delete(j); comp.push(j); } out.push(comp); }
    return out;
  }
  structure(b) {
    // 1. to, co nie ma drogi do ziemi, spada
    const bad = this.support(b); if (bad.length) { for (const c of this.components(bad)) this.free(c); b.next = this.time + .2; b.dirty = true; this.on.crack(b, bad[0], .4); return; }
    // 2. przeciążone słupy
    for (let s = 0; s < b.members.length; s++) {
      const u = this.stress(b, s), up = b.ids.some(i => this.state[i] === S.STATIC && this.floor[i] > s); if (!up) continue;
      u.sort((x, y) => y.s - x.s); const top = u.length ? u[0].s / b.cap[s] : 9; b.util = top;
      if (top > 1) {
        b.cascade++; const lost = 1 - u.length / b.members[s].length;
        if (!u.length || top > 2.3 || b.cascade > 5 || lost > .72) { this.release(b, s); b.cascade = 0; b.dirty = true; b.next = this.time + .8; return; }
        for (const x of u.slice(0, 1 + b.cascade)) { const i = x.m.ids[1 % x.m.ids.length]; this.on.crack(b, i, 1); this.pulverize(i, 0, -1, 0); for (const j of x.m.ids) this.addDmg(j, .8); }
        b.dirty = true; b.next = this.time + .42 - b.cascade * .05; return;
      } else if (top > .7) this.on.crack(b, u[0].m.ids[0], .3);
    }
    b.cascade = 0; b.dirty = false;
  }
  release(b, s) { // całe górne piętra stają się jedną bryłą
    const ids = b.ids.filter(i => this.state[i] === S.STATIC && this.floor[i] > s); this.on.release(b, s, ids.length); b.fallen = this.time;
    for (const c of this.components(ids)) this.free(c);
  }
  free(comp) { // odczep grupę od budynku
    comp = comp.filter(i => { if (this.kind[i] === K.GLASS && this.state[i] !== S.GONE && comp.length < 40) { this.breakGlass(i); return false; } return this.state[i] !== S.GONE; });
    if (!comp.length) return;
    if (comp.length <= 3) { for (const i of comp) this.makeLoose(i, 0, 0, 0); return; }
    this.makeCluster(comp, null);
  }
  velAt(body, x, y, z) { const v = body.linvel(), w = body.angvel(), c = body.worldCom(); x -= c.x; y -= c.y; z -= c.z; return [v.x + w.y * z - w.z * y, v.y + w.z * x - w.x * z, v.z + w.x * y - w.y * x]; }
  makeCluster(ids, from) {
    let m = 0, x = 0, y = 0, z = 0; for (const i of ids) { const w = this.mass[i], p = i * 3; m += w; x += w * this.pos[p]; y += w * this.pos[p + 1]; z += w * this.pos[p + 2]; } x /= m; y /= m; z /= m;
    const R = this.R, d = R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(.02).setAngularDamping(.12); let q = [0, 0, 0, 1];
    if (from) { const r = from.rotation(), v = this.velAt(from, x, y, z), w = from.angvel(); q = [r.x, r.y, r.z, r.w]; d.setRotation(r).setLinvel(v[0], v[1], v[2]).setAngvel(w); }
    const body = this.world.createRigidBody(d), cl = { body, ids: new Set(ids), n0: ids.length, hits: 0, born: this.time, pv: null, pw: null, still: 0 };
    for (const i of ids) {
      this.dropCol(i); const p = i * 3, l = qrot([-q[0], -q[1], -q[2], q[3]], this.pos[p] - x, this.pos[p + 1] - y, this.pos[p + 2] - z);
      this.loc.set(l, p); this.body[i] = cl; this.state[i] = S.CLUSTER;
      if (this.kind[i] === K.GLASS) { this.writeTex(i); continue; }
      const c = this.world.createCollider(this.makeDesc(i, .03).setTranslation(l[0], l[1], l[2]).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(this.mass[i] * 9.81 * 14 * HARD[this.kind[i]]), body); this.setCol(i, c);
    }
    this.clusters.add(cl); return cl;
  }
  makeLoose(i, vx, vy, vz, spin = 1) {
    if (this.state[i] === S.GONE || this.state[i] === S.LOOSE) return;
    if (this.kind[i] === K.GLASS) return this.breakGlass(i);
    let v = [0, 0, 0]; const cl = this.state[i] === S.CLUSTER ? this.body[i] : null, p = i * 3; if (cl) { v = this.velAt(cl.body, this.pos[p], this.pos[p + 1], this.pos[p + 2]); cl.ids.delete(i); } else this.touch(i);
    if (this.loose.size >= this.maxLoose) { let o = -1; for (const j of this.loose) { if (this.body[j].isSleeping() || this.mass[j] < .25) { o = j; break; } } if (o < 0) o = this.loose.values().next().value; this.pulverize(o, 0, 0, 0, true); }
    this.dropCol(i); const q = i * 4, r = this.rnd, d = this.R.RigidBodyDesc.dynamic().setTranslation(this.pos[p], this.pos[p + 1], this.pos[p + 2]).setRotation({ x: this.quat[q], y: this.quat[q + 1], z: this.quat[q + 2], w: this.quat[q + 3] })
      .setLinvel(v[0] + vx, v[1] + vy, v[2] + vz).setAngvel({ x: (r() - .5) * 5 * spin, y: (r() - .5) * 5 * spin, z: (r() - .5) * 5 * spin }).setLinearDamping(.05).setAngularDamping(.4);
    const b = this.world.createRigidBody(d); this.body[i] = b; this.state[i] = S.LOOSE; this.born[i] = this.time; this.calm[i] = 0; this.frozen[i] = 0;
    this.setCol(i, this.world.createCollider(this.makeDesc(i, .035).setActiveEvents(this.R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(this.mass[i] * 9.81 * 22), b)); this.loose.add(i); this.writeTex(i); this.on.detach(i);
  }
  // odłamki, które się uspokoiły, zastygają; budzi je dopiero wybuch, laser, lej albo brak oparcia
  freeze(i) { this.frozen[i] = 1; this.body[i].setBodyType(this.R.RigidBodyType.Fixed, false); }
  thaw(i) { if (!this.frozen[i]) return; this.frozen[i] = 0; this.calm[i] = 0; this.born[i] = this.time; this.body[i].setBodyType(this.R.RigidBodyType.Dynamic, true); }
  thawNear(x, y, z, r) { const P = this.pos; for (const i of this.loose) if (this.frozen[i]) { const k = i * 3, a = P[k] - x, b = P[k + 1] - y, c = P[k + 2] - z; if (a * a + b * b + c * c < r * r) this.thaw(i); } }
  touch(i) { const b = this.blds[this.bld[i]]; if (b && !b.dirty) { b.dirty = true; b.next = this.time + .16; } }
  addDmg(i, d) { this.dmg[i] = Math.min(1, this.dmg[i] + d); this.writeTex(i); }
  breakGlass(i) { if (this.state[i] === S.GONE) return; if (this.state[i] === S.CLUSTER) this.body[i].ids.delete(i); this.dropCol(i); this.state[i] = S.GONE; this.writeTex(i); this.on.glass(i); }
  pulverize(i, vx = 0, vy = 0, vz = 0, quiet = false) {
    const st = this.state[i]; if (st === S.GONE) return; if (this.kind[i] === K.GLASS) return this.breakGlass(i);
    const p = i * 3; let v = [vx, vy, vz];
    if (st === S.LOOSE) { if (this.frozen[i]) { this.frozen[i] = 0; this.thawNear(this.pos[p], this.pos[p + 1], this.pos[p + 2], 1.5); } const l = this.body[i].linvel(); v = [v[0] + l.x, v[1] + l.y, v[2] + l.z]; this.loose.delete(i); this.byCol.delete(this.collider[i].handle); this.collider[i] = null; this.world.removeRigidBody(this.body[i]); this.body[i] = null; }
    else { if (st === S.CLUSTER) { const l = this.velAt(this.body[i].body, this.pos[p], this.pos[p + 1], this.pos[p + 2]); v = [v[0] + l[0], v[1] + l[1], v[2] + l[2]]; this.body[i].ids.delete(i); } else this.touch(i); this.dropCol(i); }
    this.state[i] = S.GONE; this.writeTex(i); const vol = 8 * this.half[p] * this.half[p + 1] * this.half[p + 2];
    if (this.kind[i] !== K.FURN && this.kind[i] !== K.FRAME) { const y = this.pos[p + 1], t = Math.sqrt(Math.max(0, y) / 4.9); this.later.push([this.time + t, this.pos[p] + v[0] * t * .4, this.pos[p + 2] + v[2] * t * .4, vol * .95]); }
    this.on.pulver(i, v, vol, quiet);
  }
  // Wybuch
  explode(x, y, z, R, power = 1) {
    const p = this.pos, inner = R * .52, outer = R * 1.9, det = [], pul = []; let glass = 0;
    for (let i = 1; i < this.n; i++) {
      const s = this.state[i]; if (s === S.GONE) continue; const k = i * 3, h = this.half;
      let dx = p[k] - x, dy = p[k + 1] - y, dz = p[k + 2] - z; const cd = Math.hypot(dx, dy, dz); if (cd > R * 4.5) continue;
      const nx = Math.max(0, Math.abs(dx) - h[k] * .6), ny = Math.max(0, Math.abs(dy) - h[k + 1] * .6), nz = Math.max(0, Math.abs(dz) - h[k + 2] * .6), d = Math.hypot(nx, ny, nz), kind = this.kind[i];
      if (kind === K.GLASS) { if (d < R * 3.2 && this.rnd() < 1.25 - d / (R * 3.2)) { this.breakGlass(i); glass++; } continue; }
      const hard = HARD[kind], q = d * (.65 + .35 * hard) / power;
      if (q < inner && this.mass[i] < 9) pul.push(i); else if (q < R) det.push([i, dx / cd, dy / cd, dz / cd, 1 - q / R]);
      else if (s === S.LOOSE) { if (d < outer) { const f = (1 - d / outer) * 7 * power; this.body[i].setLinvel({ x: this.body[i].linvel().x + dx / cd * f, y: this.body[i].linvel().y + dy / cd * f + 1.5, z: this.body[i].linvel().z + dz / cd * f }, true); } }
      if (d < outer) this.addDmg(i, (1 - d / outer) * .95);
    }
    this.thawNear(x, y, z, outer + 1.2);
    for (const i of pul) this.pulverize(i, (p[i * 3] - x) * 3, 2.5, (p[i * 3 + 2] - z) * 3);
    for (const [i, a, b, c, f] of det) { if (this.state[i] === S.GONE) continue; const g = (4 + 9 * f) * power / Math.max(.8, Math.sqrt(this.mass[i])); if (this.state[i] === S.LOOSE) { this.body[i].setLinvel({ x: a * g, y: b * g + 2.5, z: c * g }, true); } else this.makeLoose(i, a * g, b * g + 2, c * g, 1.6); }
    const gy = y - (base(x, z) - this.craterAt(x, z)), near = 1 - gy / (R * .95); let dug = 0; if (near > .05 && Math.abs(x) < GRID.half - 3 && Math.abs(z) < GRID.half - 3) dug = this.carve(x, z, R * (.55 + .4 * near), near * power * .95, R * (1.5 + near)); const deep = near;
    for (const c of this.clusters) { const t = c.body.worldCom(), d = Math.hypot(t.x - x, t.y - y, t.z - z); if (d < 14) c.body.wakeUp(); }
    for (const o of this.props) o.blast && o.blast(x, y, z, R, power);
    for (const o of this.props) if (o.body && !o.dead) {
      const t = o.body.translation(); if (o.hl) { const r = o.body.rotation(), a = qrot([r.x, r.y, r.z, r.w], 1, 0, 0), s = clamp((x - t.x) * a[0] + (y - t.y) * a[1] + (z - t.z) * a[2], -o.hl, o.hl); t.x += a[0] * s; t.y += a[1] * s; t.z += a[2] * s; } const dx = t.x - x, dy = t.y + .4 - y, dz = t.z - z, d = Math.max(.1, Math.hypot(dx, dy, dz)), RR = R * 2.6; if (d > RR) continue;
      const f = (1 - d / RR) * power; if (o.fixed) { if (f > (o.hold ?? .3)) this.wake(o); else continue; }
      const g = f * (o.kick ?? 9), l = o.body.linvel(); o.body.setLinvel({ x: l.x + dx / d * g, y: l.y + Math.max(.25, dy / d) * g * .8, z: l.z + dz / d * g }, true); o.body.setAngvel({ x: (this.rnd() - .5) * g, y: (this.rnd() - .5) * g * .6, z: (this.rnd() - .5) * g }, true); o.onHit && o.onHit(f, x, y, z);
    }
    return { pul: pul.length, det: det.length, glass, dug, near: deep };
  }
  // Laser: nagrzewa wszystko wzdłuż promienia, przepala po kolei w głąb
  laser(o, d, len, dt, power = 1) {
    const P = this.pos, H = this.half, hits = []; let hot = 0;
    for (let i = 1; i < this.n; i++) {
      if (this.state[i] === S.GONE) continue; const k = i * 3, x = P[k] - o.x, y = P[k + 1] - o.y, z = P[k + 2] - o.z, t = x * d.x + y * d.y + z * d.z; if (t < .3 || t > len) continue;
      const rx = x - d.x * t, ry = y - d.y * t, rz = z - d.z * t, rr = Math.max(H[k], H[k + 1], H[k + 2]); if (rx * rx + ry * ry + rz * rz > (rr * 1.5 + .2) ** 2) continue;
      // dokładny test promień–skrzynka w układzie kawałka
      const q = i * 4, Q = [-this.quat[q], -this.quat[q + 1], -this.quat[q + 2], this.quat[q + 3]], a = qrot(Q, -x, -y, -z), b = qrot(Q, d.x, d.y, d.z); let t0 = 0, t1 = len, ok = true;
      for (let e = 0; e < 3; e++) { const h = H[k + e] + .06; if (Math.abs(b[e]) < 1e-6) { if (Math.abs(a[e]) > h) { ok = false; break; } } else { let u = (-h - a[e]) / b[e], v = (h - a[e]) / b[e]; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; } } }
      if (ok) hits.push([t0, i]);
    }
    hits.sort((a, b) => a[0] - b[0]); let e = 1; const cut = [];
    for (const [t, i] of hits) { // energia słabnie z każdą przeszkodą
      if (e < .12) return { t, cut, n: hits.length }; const need = this.kind[i] === K.GLASS ? .1 : .5 + Math.min(1.2, this.mass[i]) * .8; this.heat[i] += dt * 17 * power * e / need; this.dmg[i] = Math.min(1, Math.max(this.dmg[i], this.heat[i] * .9)); this.hot.add(i); this.writeTex(i);
      if (this.heat[i] >= 1) cut.push(i); else e *= .62;
    }
    for (const i of cut) { this.heat[i] = .9; const k = i * 3; this.on.cut?.(i); for (const j of this.nb[i]) if (this.state[j] !== S.GONE) { this.heat[j] = Math.max(this.heat[j], .45); this.dmg[j] = Math.min(1, this.dmg[j] + .25); this.hot.add(j); } if (this.kind[i] === K.GLASS) this.breakGlass(i); else if (this.rnd() < .55 || this.loose.size > this.maxLoose * .8) this.pulverize(i, 0, 0, 0); else this.makeLoose(i, (this.rnd() - .5) * 1.6, .3, (this.rnd() - .5) * 1.6, .5); }
    return { t: e < .12 ? hits[hits.length - 1][0] : null, cut, n: hits.length };
  }
  cool(dt) { for (const i of this.hot) { this.heat[i] -= dt * .32; if (this.heat[i] <= 0 || this.state[i] === S.GONE) { this.heat[i] = Math.max(0, this.heat[i]); if (this.heat[i] <= 0 || this.state[i] === S.GONE) this.hot.delete(i); } this.writeTex(i); } }
  wake(o) { if (!o.fixed) return; o.fixed = false; o.body.setBodyType(this.R.RigidBodyType.Dynamic, true); o.onWake && o.onWake(); }
  splitCluster(cl, px, py, pz) {
    const a = this.rnd() * 6.283, up = this.rnd() < .45, n = up ? [.2 * Math.cos(a), 1, .2 * Math.sin(a)] : [Math.cos(a), (this.rnd() - .5) * .5, Math.sin(a)], t = cl.body.translation(), P = this.pos;
    const cx = (px + t.x) / 2, cy = (py + t.y) / 2, cz = (pz + t.z) / 2, A = [], B = [];
    for (const i of cl.ids) { const k = i * 3; ((P[k] - cx) * n[0] + (P[k + 1] - cy) * n[1] + (P[k + 2] - cz) * n[2] > (this.rnd() - .5) * .6 ? A : B).push(i); }
    if (A.length < 5 || B.length < 5) return false; this.rebuild(cl, [...this.components(A), ...this.components(B)]); return true;
  }
  rebuild(cl, comps) { // rozdziel bryłę na podane grupy
    this.clusters.delete(cl); comps.sort((a, b) => b.length - a.length); const old = cl.body; let k = 0;
    for (const c of comps) {
      if (c.length >= 4 && k++ < 14) { const nc = this.makeCluster(c, old); nc.hits = 0; }
      else for (const i of c) { if (this.state[i] === S.GONE) continue; this.body[i] = cl; if (c.length < 4 && this.rnd() < .7) this.makeLoose(i, 0, 0, 0, .4); else this.pulverize(i, 0, 0, 0, true); }
    }
    this.world.removeRigidBody(old);
  }
  touchHeap(x, z, r) { const D = this.hd || (this.hd = [1e9, -1e9, 1e9, -1e9]); D[0] = Math.min(D[0], x - r); D[1] = Math.max(D[1], x + r); D[2] = Math.min(D[2], z - r); D[3] = Math.max(D[3], z + r); }
  addHeap(x, z, vol) {
    this.touchHeap(x, z, 1.8);
    const g = GRID, c = g.cell, m = Math.max(5, Math.round(2.6 / (c * c))); for (let k = 0; k < m; k++) { const i = Math.floor((x + (this.rnd() - .5) * 1.8 + g.half) / c), j = Math.floor((z + (this.rnd() - .5) * 1.8 + g.half) / c); if (i < 1 || j < 1 || i >= g.n - 1 || j >= g.n - 1) continue; this.heap[j * g.n + i] += vol / m / (c * c); }
    this.heapDirty = true; this.heapLive = this.time + 1.5;
  }
  // powierzchnia: teren minus lej plus gruz
  surf(x, z) { return base(x, z) - this.craterAt(x, z) + this.heapAt(x, z); }
  craterAt(x, z) { return this.samp(this.crater, x, z); }
  carve(x, z, R, depth, crackR = R * 2.1) { // wyrwa z podniesionym brzegiem i siatką pęknięć
    this.touchHeap(x, z, R * 1.6 + .5); const g = GRID, c = g.cell, M = Math.max(crackR, R * 1.5), u = (x + g.half) / c - .5, v = (z + g.half) / c - .5, r = Math.ceil(M / c); let dug = 0;
    for (let j = Math.max(1, Math.floor(v - r)); j <= Math.min(g.n - 2, v + r); j++) for (let i = Math.max(1, Math.floor(u - r)); i <= Math.min(g.n - 2, u + r); i++) {
      const dx = (i - u) * c, dz = (j - v) * c, a = Math.atan2(dz, dx), w = 1 + .16 * Math.sin(a * 3 + x) + .1 * Math.sin(a * 7 + z), d = Math.hypot(dx, dz) / w, k = j * g.n + i;
      if (d < crackR) this.crack[k] = Math.min(1, this.crack[k] + (1 - d / crackR) * 1.25);
      if (d < R) { const q = 1 - (d / R) ** 2, add = depth * q * (1 - Math.min(.8, this.crater[k] / 2.2)), h = Math.min(this.heap[k], add); this.heap[k] -= h; const n = Math.min(2.1, this.crater[k] + add - h); dug += n - this.crater[k]; this.crater[k] = n; }
      else if (d < R * 1.5 && depth > .25 && this.crater[k] < .05) this.crater[k] = Math.max(-.32, this.crater[k] - depth * .2 * Math.max(0, 1 - Math.abs(d / R - 1.15) / .4) * (.75 + this.rnd() * .4));
    }
    if (depth > .1) this.thawNear(x, base(x, z), z, R + 1);
    if (dug > 0 || depth > 0) { this.heapDirty = true; this.heapT = Math.min(this.heapT, this.time - .4); this.heapLive = Math.max(this.heapLive, this.time + .7); for (const b of this.blds) if (x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R && !b.dirty) { b.dirty = true; b.next = this.time + .16; } } this.craterV++; return dug * c * c;
  }
  heapAt(x, z) { return this.samp(this.heap, x, z); }
  samp(H, x, z) { const g = GRID, u = (x + g.half) / g.cell - .5, v = (z + g.half) / g.cell - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= g.n - 1 || j >= g.n - 1) return 0; const a = u - i, b = v - j, k = j * g.n + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + g.n] * (1 - a) + H[k + g.n + 1] * a) * b; }
  slump() {
    const g = GRID, n = g.n, H = this.heap, D = this.crater, T = g.cell * .62;
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i, h = H[k]; if (h < .05) continue; for (const o of [1, -1, n, -n]) { const d = H[k] - D[k] - H[k + o] + D[k + o]; if (d > T) { const m = Math.min(H[k], (d - T) * .25); H[k] -= m; H[k + o] += m; } } }
  }
  heapCollider() {
    const g = GRID, n = g.n; if (this.heapCol) this.world.removeCollider(this.heapCol, false);
    const h = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; h[i * n + j] = this.base[k] - this.crater[k] + (this.heap[k] > .03 ? this.heap[k] : 0); } // kolumnami: x to kolumny
    const w = (n - 1) * g.cell; this.heapCol = this.world.createCollider(this.R.ColliderDesc.heightfield(n - 1, n - 1, h, { x: w, y: 1, z: w }, this.R.HeightFieldFlags?.FIX_INTERNAL_EDGES).setFriction(1)); this.heapDirty = false; this.heapT = this.time;
    const D = this.hd; if (D) { const inn = t => t.x > D[0] && t.x < D[1] && t.z > D[2] && t.z < D[3]; for (const c of this.clusters) if (c.body.isSleeping() && inn(c.body.translation())) c.body.wakeUp(); for (const o of this.props) if (o.body && !o.dead && !o.fixed && o.body.isSleeping() && inn(o.body.translation())) o.body.wakeUp(); } this.hd = null;
  }
  step() {
    const w = this.world; this.time += w.timestep; this.cool(w.timestep);
    for (const c of this.clusters) { c.pv = c.body.linvel(); c.pw = c.body.angvel(); c.hits = 0; }
    w.step(this.eq); this.breaks = 0;
    // zgniatanie od siły kontaktu
    const ev = []; this.eq.drainContactForceEvents(e => ev.push([e.collider1(), e.collider2(), e.totalForceMagnitude() * w.timestep * 60])); this.eq.drainCollisionEvents(() => { });
    ev.sort((a, b) => b[2] - a[2]); const splits = new Map(); let budget = this.budget || 16;
    for (const [c1, c2, F] of ev) {
      if (budget <= 0) break;
      for (const [c, o] of [[c1, c2], [c2, c1]]) {
        const pr = this.byProp.get(c); if (pr && !pr.dead && this.time - (pr.lastHit || 0) > .12) { const f = Math.min(1, F / (pr.mass * 9.81 * 190)); if (f > .16) { pr.lastHit = this.time; const t = pr.body.translation(); if (pr.fixed) { if (f > (pr.hold ?? .3) * 1.4) this.wake(pr); } this.on.propHit?.(pr, f, t.x + (this.rnd() - .5) * 2, t.y + 1.4, t.z + (this.rnd() - .5)); } }
        const i = this.byCol.get(c); if (i === undefined) continue; const s = this.state[i], lim = this.mass[i] * 9.81 * HARD[this.kind[i]];
        if (s === S.CLUSTER && F > lim * 14) {
          const cl = this.body[i]; cl.hits++; budget--; this.breaks++; const k = i * 3; splits.set(cl, [this.pos[k], this.pos[k + 1], this.pos[k + 2], F]);
          this.on.hit(i, F); if (this.pos[k + 1] < 1.1 && this.rnd() < .5) this.carve(this.pos[k], this.pos[k + 2], .7, Math.min(.12, F / 9000), 1.7); if (this.rnd() < .5 || this.loose.size > this.maxLoose * .9) this.pulverize(i, (this.rnd() - .5) * 4, 1, (this.rnd() - .5) * 4); else this.makeLoose(i, (this.rnd() - .5) * 3, .5, (this.rnd() - .5) * 3, .6);
        } else if (s === S.STATIC && F > lim * 20 && (this.bld[this.byCol.get(o) ?? 0] === this.bld[i] || this.rnd() < .035)) { budget--; const k = i * 3; this.on.hit(i, F); if (this.rnd() < .5) this.pulverize(i, 0, 0, 0); else this.makeLoose(i, (this.rnd() - .5) * 2, 0, (this.rnd() - .5) * 2, .5); }
        else if (s === S.LOOSE) { if (F > lim * 150 && this.time - this.born[i] > .25) { budget--; this.pulverize(i, 0, 1, 0); } else if (F > this.mass[i] * 9.81 * 25) { this.on.hit(i, F); if (this.frozen[i]) this.thaw(i); } }
      }
    }
    for (const [cl, p] of splits) {
      if (!this.clusters.has(cl)) continue; const v = cl.body.linvel(), a = cl.body.angvel(), t = .82;
      cl.body.setLinvel({ x: v.x + (cl.pv.x - v.x) * t, y: v.y + (cl.pv.y - v.y) * t, z: v.z + (cl.pv.z - v.z) * t }, true); cl.body.setAngvel({ x: a.x + (cl.pw.x - a.x) * t, y: a.y + (cl.pw.y - a.y) * t, z: a.z + (cl.pw.z - a.z) * t }, true);
      cl.broke = (cl.broke || 0) + cl.hits;
      if (cl.ids.size < 6) { this.clusters.delete(cl); for (const i of [...cl.ids]) { this.body[i] = cl; this.makeLoose(i, 0, 0, 0, .3); } this.world.removeRigidBody(cl.body); continue; }
      const lim = Math.max(5, cl.n0 * (cl.n0 > 500 ? .045 : .09));
      if (cl.broke > lim && this.time - cl.born > .35) { cl.broke = 0; if (this.clusters.size < 16) this.splitCluster(cl, p[0], p[1], p[2]); else if ((cl.chk = (cl.chk || 0) + 1) % 2 === 0) { const c = this.components([...cl.ids]); if (c.length > 1) this.rebuild(cl, c); } }
    }
    // pozycje
    for (const c of this.clusters) {
      if (c.body.isSleeping()) continue; const t = c.body.translation(), r = c.body.rotation(), q = [r.x, r.y, r.z, r.w];
      for (const i of c.ids) { const k = i * 3, l = qrot(q, this.loc[k], this.loc[k + 1], this.loc[k + 2]); this.pos[k] = t.x + l[0]; this.pos[k + 1] = t.y + l[1]; this.pos[k + 2] = t.z + l[2]; this.quat.set(q, i * 4); this.writeTex(i); }
    }
    for (const i of this.loose) { if (this.frozen[i]) continue; const b = this.body[i]; if (b.isSleeping()) { if (this.time - this.born[i] > 2) this.freeze(i); continue; } if (this.time - this.born[i] > 2.5) { const v = b.linvel(), w = b.angvel(); if (v.x * v.x + v.y * v.y + v.z * v.z < .09 && w.x * w.x + w.y * w.y + w.z * w.z < .3) { if ((this.calm[i] += this.world.timestep) > .6) { this.freeze(i); continue; } } else this.calm[i] = Math.max(0, this.calm[i] - this.world.timestep * .5); } const t = b.translation(), r = b.rotation(), k = i * 3, q = i * 4; if (t.y < -2.6 || Math.abs(t.x) > 120 || Math.abs(t.z) > 120) { this.later.length; this.pulverize(i, 0, 0, 0, true); continue; } this.pos[k] = t.x; this.pos[k + 1] = t.y; this.pos[k + 2] = t.z; this.quat[q] = r.x; this.quat[q + 1] = r.y; this.quat[q + 2] = r.z; this.quat[q + 3] = r.w; this.writeTex(i); }
    // budynki, hałda
    for (const b of this.blds) if (b.dirty && this.time >= b.next) this.structure(b);
    if (this.later.length) this.later = this.later.filter(l => l[0] > this.time || (this.addHeap(l[1], l[2], l[3]), false));
    if (this.time < this.heapLive) this.slump(); if (this.heapDirty && this.time - this.heapT > .55) this.heapCollider();
  }
  reset() {
    for (const c of this.clusters) this.world.removeRigidBody(c.body); for (const i of this.loose) this.world.removeRigidBody(this.body[i]); this.clusters.clear(); this.loose.clear();
    for (let i = 1; i < this.n; i++) { const st = this.state[i], p = i * 3; if (st !== S.STATIC) { this.byCol.delete(this.collider[i]?.handle); this.collider[i] = null; this.body[i] = null; this.state[i] = S.STATIC; this.setCol(i, this.world.createCollider(this.makeDesc(i, .012).setTranslation(this.rest[p], this.rest[p + 1], this.rest[p + 2]))); } this.pos[p] = this.rest[p]; this.pos[p + 1] = this.rest[p + 1]; this.pos[p + 2] = this.rest[p + 2]; this.quat.set([0, 0, 0, 1], i * 4); this.dmg[i] = 0; this.frozen[i] = 0; this.writeTex(i); }
    this.heap.fill(0); this.crater.fill(0); this.crack.fill(0); this.heat.fill(0); this.hot.clear(); this.craterV++; this.later = []; this.heapCollider(); for (let i = 1; i < this.n; i++) this.writeTex(i); for (const b of this.blds) { b.dirty = false; b.cascade = 0; b.fallen = 0; b.done = false; }
  }
  ruin(b) { let m = 0; for (const i of b.ids) if (this.state[i] === S.STATIC) m += this.mass[i]; return clamp(1 - m / b.mass0, 0, 1); }
}
export function qrot(q, x, y, z) { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; }
