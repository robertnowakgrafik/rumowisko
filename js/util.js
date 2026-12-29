// Drobne narzędzia: losowość z ziarnem, szum, budowniczy geometrii.
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hash2(x, y) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
export function fbm(x, y, o = 4) { let a = .5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, y); n += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; }

// Warstwy tablicy tekstur
export const L = { stone: 0, brick: 1, concrete: 2, broken: 3, parquet: 4, plaster: 5, blocks: 6, rubble: 7, asphalt: 8, pavers: 9, cobble: 10, worn: 11, flat: 12, sign: 13, sign2: 14 };

// Zbiera trójkąty wszystkich kawałków w jedną geometrię (jedno wywołanie rysowania).
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.id = []; this.idx = []; this.v = 0; this.piece = 0; }
  // mat: {l: warstwa, t:[r,g,b] kolor liniowy 0..1, r: chropowatość, m: metal, e: świecenie 0..200, 255 = spoiny}
  face(pts, nor, mat, ao = 1, uvs) {
    const b = this.v, t = mat.t || [1, 1, 1];
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i]; this.p.push(q[0], q[1], q[2]); this.n.push(nor[0], nor[1], nor[2]);
      this.c.push(t[0], t[1], t[2], typeof ao === 'number' ? ao : ao[i]);
      this.m.push(mat.l || 0, (mat.r ?? 1) * 200, (mat.m || 0) * 255, mat.e || 0);
      if (uvs) this.uv.push(uvs[i][0], uvs[i][1]); else this.uv.push(0, 0);
      this.id.push(this.piece);
    }
    this.v += pts.length; return b;
  }
  quad(a, b, c, d, mat, ao = 1, uvs, nor) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let n = nor || [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(n[0], n[1], n[2]) || 1;
    const s = this.face([a, b, c, d], [n[0] / l, n[1] / l, n[2] / l], mat, ao, uvs); this.idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  // prostopadłościan; mats: materiał albo {px,nx,py,ny,pz,nz,all}; ao analogicznie
  box(x0, y0, z0, x1, y1, z1, mat, ao = 1, skip = '') {
    const M = k => mat.all ? (mat[k] || mat.all) : mat, A = k => typeof ao === 'object' ? (ao[k] ?? 1) : ao;
    if (!skip.includes('pz')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], M('pz'), A('pz'));
    if (!skip.includes('nz')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], M('nz'), A('nz'));
    if (!skip.includes('px')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], M('px'), A('px'));
    if (!skip.includes('nx')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], M('nx'), A('nx'));
    if (!skip.includes('py')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], M('py'), A('py'));
    if (!skip.includes('ny')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], M('ny'), A('ny'));
  }
  // walec/stożek między punktami a i b, wygładzone normalne
  cyl(a, b, r0, r1, n, mat, ao = 1, caps = true) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), w = d.map(x => x / l), t = Math.abs(w[1]) < .9 ? [0, 1, 0] : [1, 0, 0];
    let u = [w[1] * t[2] - w[2] * t[1], w[2] * t[0] - w[0] * t[2], w[0] * t[1] - w[1] * t[0]]; const ul = Math.hypot(...u); u = u.map(x => x / ul); const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], T = mat.t || [1, 1, 1], s0 = this.v;
    for (let i = 0; i <= n; i++) { const c = Math.cos(i / n * 6.28318), s = Math.sin(i / n * 6.28318), N = [0, 1, 2].map(k => u[k] * c + v[k] * s); for (const [P, r] of [[a, r0], [b, r1]]) { this.p.push(P[0] + N[0] * r, P[1] + N[1] * r, P[2] + N[2] * r); this.n.push(...N); this.c.push(T[0], T[1], T[2], ao); this.m.push(mat.l ?? 12, (mat.r ?? 1) * 200, (mat.m || 0) * 255, mat.e || 0); this.uv.push(0, 0); this.id.push(this.piece); } this.v += 2; }
    for (let i = 0; i < n; i++) { const k = s0 + i * 2; this.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    if (caps) for (const [P, r, sg] of [[a, r0, -1], [b, r1, 1]]) { if (r < .002) continue; const pts = []; for (let i = 0; i < n; i++) { const q = (sg > 0 ? i : n - i) / n * 6.28318, c = Math.cos(q), s = Math.sin(q); pts.push([0, 1, 2].map(k => P[k] + (u[k] * c + v[k] * s) * r)); } const s = this.face(pts, w.map(x => x * sg), mat, ao); for (let i = 1; i < n - 1; i++) this.idx.push(s, s + i, s + i + 1); }
  }
  // wygładza normalne między ściankami o podobnym kierunku (od wierzchołka s)
  smooth(s, ang = .8) {
    const M = new Map(), k = i => Math.round(this.p[i * 3] * 500) + ',' + Math.round(this.p[i * 3 + 1] * 500) + ',' + Math.round(this.p[i * 3 + 2] * 500), old = this.n.slice(s * 3);
    for (let i = s; i < this.v; i++) { const q = k(i); let a = M.get(q); if (!a) M.set(q, a = []); a.push(i); }
    for (const a of M.values()) for (const i of a) { let x = 0, y = 0, z = 0; const o = (i - s) * 3; for (const j of a) { const e = (j - s) * 3; if (old[o] * old[e] + old[o + 1] * old[e + 1] + old[o + 2] * old[e + 2] > ang) { x += old[e]; y += old[e + 1]; z += old[e + 2]; } } const l = Math.hypot(x, y, z) || 1; this.n[i * 3] = x / l; this.n[i * 3 + 1] = y / l; this.n[i * 3 + 2] = z / l; }
  }
  // wielokąt wypchnięty: poly w (u,v), map(u,v,w)->xyz, w0 tył, w1 przód
  prism(poly, map, w0, w1, mf, mb, ms, af = 1, ab = 1, as = .8) {
    const n = poly.length, F = poly.map(p => map(p[0], p[1], w1)), B = poly.map(p => map(p[0], p[1], w0));
    const o = map(0, 0, 0), d = map(0, 0, 1), nf = [d[0] - o[0], d[1] - o[1], d[2] - o[2]], nb = nf.map(x => -x);
    const tri = earcut(poly), ux = map(1, 0, 0), vx = map(0, 1, 0);
    const U = [ux[0] - o[0], ux[1] - o[1], ux[2] - o[2]], V = [vx[0] - o[0], vx[1] - o[1], vx[2] - o[2]];
    const hand = (U[1] * V[2] - U[2] * V[1]) * nf[0] + (U[2] * V[0] - U[0] * V[2]) * nf[1] + (U[0] * V[1] - U[1] * V[0]) * nf[2] > 0;
    let s = this.face(F, nf, mf, af); for (const t of tri) hand ? this.idx.push(s + t[0], s + t[1], s + t[2]) : this.idx.push(s + t[0], s + t[2], s + t[1]);
    if (mb) { s = this.face(B, nb, mb, ab); for (const t of tri) hand ? this.idx.push(s + t[0], s + t[2], s + t[1]) : this.idx.push(s + t[0], s + t[1], s + t[2]); }
    if (ms) for (let i = 0; i < n; i++) { const j = (i + 1) % n; hand ? this.quad(B[i], B[j], F[j], F[i], ms, as) : this.quad(B[j], B[i], F[i], F[j], ms, as); }
  }
}
// Proste przycinanie uszu (wielokąt przeciwnie do zegara, bez dziur)
function earcut(P) {
  const id = P.map((_, i) => i), out = []; let guard = 0;
  const ar = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  while (id.length > 3 && guard++ < 200) {
    let ok = false;
    for (let i = 0; i < id.length; i++) {
      const a = id[(i + id.length - 1) % id.length], b = id[i], c = id[(i + 1) % id.length];
      if (ar(a, b, c) < -1e-9) continue;
      let inside = false;
      for (const k of id) if (k !== a && k !== b && k !== c && ar(a, b, k) > 1e-9 && ar(b, c, k) > 1e-9 && ar(c, a, k) > 1e-9) { inside = true; break; }
      if (inside) continue; if (ar(a, b, c) > 1e-9) out.push([a, b, c]); id.splice(i, 1); ok = true; break;
    }
    if (!ok) break;
  }
  if (id.length === 3) out.push([id[0], id[1], id[2]]); return out;
}
// Prostokąt podzielony poszarpanymi, wspólnymi cięciami: w całości nie widać szwów, po rozpadzie krawędzie są nierówne.
export function shatter(u0, u1, v0, v1, nu, nv, rnd, seg = 2, jag = .13) {
  const du = (u1 - u0) / nu, dv = (v1 - v0) / nv, G = [];
  for (let j = 0; j <= nv; j++) { G[j] = []; for (let i = 0; i <= nu; i++) G[j][i] = [u0 + i * du + (i && i < nu ? (rnd() - .5) * du * .34 : 0), v0 + j * dv + (j && j < nv ? (rnd() - .5) * dv * .34 : 0)]; }
  const cut = (a, b, wob, ax) => { const r = [a]; for (let k = 1; k <= seg; k++) { const t = k / (seg + 1), q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; if (wob) q[ax] += (rnd() - .5) * 2 * jag * Math.min(1, Math.min(du, dv)); if (wob) r.push(q); } r.push(b); return r; };
  const H = [], V = [];
  for (let j = 0; j <= nv; j++) { H[j] = []; for (let i = 0; i < nu; i++) H[j][i] = cut(G[j][i], G[j][i + 1], j && j < nv, 1); }
  for (let j = 0; j < nv; j++) { V[j] = []; for (let i = 0; i <= nu; i++) V[j][i] = cut(G[j][i], G[j + 1][i], i && i < nu, 0); }
  const out = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const p = [...H[j][i].slice(0, -1), ...V[j][i + 1].slice(0, -1), ...H[j + 1][i].slice().reverse().slice(0, -1), ...V[j][i].slice().reverse().slice(0, -1)];
    out.push({ i, j, poly: p });
  }
  return out;
}
