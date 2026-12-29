// Generator budynków z kawałków. Każdy kawałek ma własną siatkę, masę i sąsiadów.
import { L, shatter, rng, lerp } from './util.js';
import { K } from './sim.js';
const T = .36; // grubość ściany
const shade = (t, k) => t.map(x => x * k);

export function building(sim, geo, o) {
  const rnd = rng(o.seed || 1), b = { name: o.name, capK: o.cap, title: o.title, ids: [], y: [], h: o.floors.map(f => f), members: o.floors.map(() => []), x0: o.x0, z0: o.z0, x1: o.x0 + o.w, z1: o.z0 + o.d };
  const bi = sim.blds.push(b) - 1; let y = o.base ?? .14; for (const h of o.floors) { b.y.push(y); y += h; } const top = y, fi = o.fine ?? 0, N1 = [1, 1.3, 1.6][fi]; b.top = top;
  const { x0, z0, x1, z1 } = b, S = o.style, seg = o.seg ?? 2;
  const matW = { l: S.layer, t: S.tint, r: 1 }, matB = { l: L.broken, t: [.62, .56, .48], r: 1 }, core = S.core || { l: L.brick, t: [.8, .62, .52], r: 1 };
  const mk = (c, h, kind, floor, dens, color, mat = 0) => { const i = sim.addPiece({ c, h, kind, b: bi, floor, dens, color, mat }); b.ids.push(i); return i; };
  const set = i => { geo.piece = i; };
  const face = {
    S: { len: o.w, map: (u, v, w) => [x0 + u, v, z1 + w] }, N: { len: o.w, map: (u, v, w) => [x1 - u, v, z0 - w] },
    W: { len: o.d, map: (u, v, w) => [x0 - w, v, z0 + u] }, E: { len: o.d, map: (u, v, w) => [x1 + w, v, z1 - u] },
  };
  const bbox = (map, u0, u1, v0, v1, w0, w1) => { const a = map(u0, v0, w0), c = map(u1, v1, w1); return [[(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], [Math.abs(a[0] - c[0]) / 2, Math.abs(a[1] - c[1]) / 2, Math.abs(a[2] - c[2]) / 2]]; };
  const ext = P => { let a = 1e9, c = -1e9, d = 1e9, e = -1e9; for (const p of P) { a = Math.min(a, p[0]); c = Math.max(c, p[0]); d = Math.min(d, p[1]); e = Math.max(e, p[1]); } return [a, c, d, e]; };
  const colOf = m => [m.t[0] * .62, m.t[1] * .56, m.t[2] * .48];
  // prostopadłościan na ścianie w układzie (u,v,w)
  const wbox = (map, u0, u1, v0, v1, w0, w1, m, ao = 1, skipBack = true) => {
    const a = map(u0, v0, w0), c = map(u1, v1, w1), lo = [0, 1, 2].map(k => Math.min(a[k], c[k])), hi = [0, 1, 2].map(k => Math.max(a[k], c[k]));
    const n0 = map(0, 0, 0), n1 = map(0, 0, 1), d = [n1[0] - n0[0], n1[2] - n0[2]]; const sk = skipBack ? (d[0] > .5 ? 'nx' : d[0] < -.5 ? 'px' : d[1] > .5 ? 'nz' : 'pz') : '';
    geo.box(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], m, typeof ao === 'number' ? { px: ao, nx: ao, pz: ao, nz: ao, py: 1, ny: ao * .55 } : ao, sk);
  };
  const inner = s => { const a = S.rooms || [[.8, .62, .4], [.42, .55, .5], [.78, .42, .34], [.5, .56, .72], [.85, .78, .6]]; return a[Math.floor(rnd() * a.length + s) % a.length]; };
  const wallPiece = (map, poly, kind, s, m, tintIn, w0 = -T, w1 = 0) => {
    const e = ext(poly), bb = bbox(map, e[0], e[1], e[2], e[3], w0, w1), i = mk(bb[0], bb[1], kind, s, 2, colOf(m), m.l === L.brick ? 1 : 0); set(i);
    geo.prism(poly, map, w0, w1, m, { l: L.plaster, t: tintIn, r: 1 }, core, 1, .3, .75); return i;
  };
  // ---------- ściana frontowa z oknami ----------
  const front = (key) => {
    const { len, map } = face[key], side = key === 'W' || key === 'E', nb = Math.max(1, Math.round(len / S.bay)), B = len / nb, p = S.pier ?? .52;
    for (let s = 0; s < o.floors.length; s++) {
      const Y = b.y[s], h = o.floors[s], g = s === 0, last = s === o.floors.length - 1, m = g ? { ...matW, l: S.gl ?? S.layer, t: S.gt || S.tint, e: S.joints ? 255 : 0 } : matW;
      const NP = g => (g ? [4, 5, 7] : [3, 4, 5])[fi]; const sill = Y + (g ? S.gsill ?? .45 : S.sill ?? .82), head = Y + h - (g ? .95 : S.head ?? .62), tin = inner(s);
      for (let k = 0; k < nb; k++) {
        const U = k * B, V = U + B, topRow = [];
        const cl = u => side ? Math.min(len - T, Math.max(T, u)) : u;
        for (const [a, c, lft] of [[U, U + p, 1], [V - p, V, 0]]) {
          const ua = cl(a), uc = cl(c), ids = [];
          if (uc - ua > .08) for (const q of shatter(ua, uc, Y, Y + h, 1, NP(g), rnd, seg, .16)) {
            const i = wallPiece(map, q.poly, K.PIER, s, m, tin); ids.push(i); const e = ext(q.poly);
            // pilaster
            if (S.pilaster) { const ins = .1, pa = lft ? a : a + ins, pc = lft ? c - ins : c; if (pc - pa > .1) { geo.prism(q.poly.map(z => [z[0] < (ua + uc) / 2 ? pa : pc, z[1]]).filter((z, n, A) => n === 0 || Math.abs(z[0] - A[n - 1][0]) + Math.abs(z[1] - A[n - 1][1]) > .01), map, 0, S.pilaster, m, null, m, 1, 1, .85); } }
            if (q.j === NP(g) - 1) topRow.push([i, a, c]);
          }
          if (ids.length) { const w = map((a + c) / 2, 0, -T / 2); b.members[s].push({ ids, x: w[0], z: w[2], a: (uc - ua) * T }); }
        }
        const ia = U + p, ic = V - p;
        const NW = [2, 3, 4][fi]; const door = g && ((S.door && S.door[key] === k)); const sl = door ? Y : sill;
        if (!door) for (const q of shatter(ia, ic, Y, sl, NW, 1, rnd, seg, .1)) {
          const i = wallPiece(map, q.poly, K.WALL, s, g ? { ...m, e: 0 } : matW, tin); const [ea, ec] = ext(q.poly);
          if (!g && S.panel) { const mu = q.i === NW - 1 ? ec - .12 : ec, ma = q.i ? ea : ea + .12; wbox(map, ma, mu, Y + .16, sl - .14, 0, .045, { ...matW, t: S.panel }); wbox(map, q.i ? ma : ma + .1, q.i === NW - 1 ? mu - .1 : mu, Y + .26, sl - .24, .045, .075, { ...matW, t: shade(S.panel, 1.15) }); }
        }
        for (const q of shatter(ia, ic, head, Y + h, NW, 1, rnd, seg, .1)) { const i = wallPiece(map, q.poly, K.WALL, s, g ? { ...m, e: 0 } : matW, tin); const e = ext(q.poly); topRow.push([i, lerp(ia, ic, q.i / NW), lerp(ia, ic, (q.i + 1) / NW)]); }
        // okno: rama, obramienie, parapet
        const F = { l: L.flat, t: S.frame, r: .55 }, ft = .07, W = ic - ia, nm = g ? (door ? 2 : 3) : S.sash || 3, lt = { ...matW, t: shade(S.tint, 1.1) }, l2 = { ...matW, t: shade(S.tint, 1.12) }, frs = [];
        for (let q = 0; q < nm; q++) {
          const p0 = ia + W * q / nm, p1 = ia + W * (q + 1) / nm, bb = bbox(map, p0, p1, sl, head, -.26, .04), fr = mk(bb[0], bb[1], K.FRAME, s, .12, S.frame, 3); set(fr); frs.push(fr); const e0 = q === 0, e1 = q === nm - 1;
          wbox(map, p0, p0 + (e0 ? ft : ft / 2), sl, head, -.24, -.12, F, .7, false); wbox(map, p1 - (e1 ? ft : ft / 2), p1, sl, head, -.24, -.12, F, .7, false);
          for (const v of [sl, lerp(sl, head, g ? .78 : .68), head - ft]) wbox(map, p0, p1, v, v + ft, -.24, -.12, F, .7, false);
          if (!g) { wbox(map, e0 ? p0 - .1 : p0, e1 ? p1 + .1 : p1, sl - .09, sl, -.05, .15, l2); if (S.surround) { if (e0) wbox(map, ia - .1, ia, sl, head, 0, .07, lt); if (e1) wbox(map, ic, ic + .1, sl, head, 0, .07, lt); wbox(map, e0 ? p0 - .14 : p0, e1 ? p1 + .14 : p1, head, head + .14, 0, .1, l2); } }
        }
        // zasłony i roleta za szybą
        const cur = { l: L.plaster, t: rnd() < .5 ? [.75, .62, .45] : [.62, .3, .25], r: 1 }; if (!g && rnd() < .8) { set(frs[0]); wbox(map, ia + .06, ia + W * .2, sl, head, -.32, -.28, cur, .5, false); set(frs[nm - 1]); wbox(map, ic - W * .2, ic - .06, sl, head, -.32, -.28, cur, .5, false); }
        const lit = rnd() < (g ? .6 : .12), blind = !g && rnd() < .4 ? rnd() * .6 : 0;
        for (let q = 0; q < nm; q++) {
          const a = ia + W * q / nm, c = ia + W * (q + 1) / nm, gb = bbox(map, a, c, sl, head, -.2, -.17); set(mk(gb[0], gb[1], K.GLASS, s, 1, [.7, .85, .9], 4)); const wob = [(rnd() - .5) * .035, (rnd() - .5) * .035], n0 = map(0, 0, 0), n1 = map(wob[0], wob[1], 1), n = [n1[0] - n0[0], n1[1] - n0[1], n1[2] - n0[2]], hv = lerp(sl, head, 1 - blind);
          const gm = { l: L.flat, t: [.055, .066, .072], r: .045, m: .0, e: lit ? (g ? 15 : 24) : 0 }; geo.quad(map(a, sl, -.18), map(c, sl, -.18), map(c, hv, -.18), map(a, hv, -.18), gm, 1, null, n);
          if (blind) geo.quad(map(a, hv, -.18), map(c, hv, -.18), map(c, head, -.18), map(a, head, -.18), { l: L.flat, t: [.42, .39, .33], r: .12, m: 0 }, 1, null, n);
        }
        // gzymsy
        const band = (v0, v1, d, m2, ao = 1) => { for (const [i, a, c] of topRow) { set(i); wbox(map, a, c, v0, v1, 0, d, m2, ao); } };
        const lite = { ...matW, t: shade(S.tint, 1.1) };
        if (g) { band(Y + h - .34, Y + h - .1, .22, lite); band(Y + h - .1, Y + h + .0, .32, lite); }
        else if (!last) { band(Y + h - .16, Y + h, .13, lite); band(Y + h - .24, Y + h - .16, .07, matW); }
        else if (S.modern) { band(Y + h - .1, Y + h + .5, .3, lite); }
        else {
          band(Y + h - .42, Y + h - .3, .16, matW); band(Y + h - .12, Y + h + .04, .62, lite); band(Y + h + .04, Y + h + .14, .72, lite);
          for (const [i, a, c] of topRow) { set(i); const n = Math.max(1, Math.round((c - a) / .3)); for (let q = 0; q < n; q++) { const u = a + (c - a) * (q + .5) / n; wbox(map, u - .07, u + .07, Y + h - .3, Y + h - .12, 0, .5, matW, .7); } }
          // attyka
          for (const q of shatter(U, V, top, top + .85, [2, 3, 4][fi], 1, rnd, seg, .1)) {
            if (side && (V <= T || U >= len - T)) continue; const poly = q.poly.map(z => [cl(z[0]), z[1]]), i = wallPiece(map, poly, K.DECO, s + 1, matW, [.6, .56, .5]); const e = ext(poly);
            wbox(map, e[0], e[1], top + .78, top + .92, -T - .06, .1, lite, 1, false); wbox(map, e[0] + .1, e[1] - .1, top + .2, top + .62, 0, .05, { ...matW, t: shade(S.tint, 1.05) });
          }
        }
        // szyld sklepowy
        if (g && S.fascia && S.fascia[key] && S.fascia[key][k]) {
          const [uv, em] = S.fascia[key][k], f0 = head + .02, f1 = Y + h - .36, sb = bbox(map, U + .04, V - .04, f0, f1, .02, .2), i = mk(sb[0], sb[1], K.DECO, s, .3, [.3, .2, .15], 3); set(i);
          wbox(map, U + .0, V - .0, f0, f1, 0, .18, S.signBody, 1, false); const q = [map(U, f0, .185), map(V, f0, .185), map(V, f1, .185), map(U, f1, .185)]; geo.quad(...q, { l: uv[4] || L.sign, t: [1, 1, 1], r: .45, e: em || 0 }, 1, [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
        }
        if (g && S.canopy && S.canopy[key]) { const cb = bbox(map, U, V, head + .5, head + .72, .02, S.canopy.d), i = mk(cb[0], cb[1], K.DECO, s, .5, [.6, .6, .56], 2); set(i); wbox(map, U, V, head + .5, head + .72, 0, S.canopy.d, S.canopy.m, { all: 1, px: .9, nx: .9, pz: 1, nz: 1, py: 1, ny: .7 }); for (let q = 0; q < 3; q++) { const c0 = map(lerp(U, V, (q + .3) / 3), head + .497, S.canopy.d * .35), c1 = map(lerp(U, V, (q + .7) / 3), head + .497, S.canopy.d * .65); geo.box(Math.min(c0[0], c1[0]), head + .485, Math.min(c0[2], c1[2]), Math.max(c0[0], c1[0]), head + .5, Math.max(c0[2], c1[2]), { l: L.flat, t: [1, .8, .5], r: .5, e: 60 }); } }
        if (g && S.awning && S.awning[key] && !door) { // markiza w pasy
          const ab = bbox(map, U + .1, V - .1, head - .55, head - .02, .02, 1.05), i = mk(ab[0], ab[1], K.DECO, s, .06, S.awning.a, 3); set(i); const n = 10;
          for (let q = 0; q < n; q++) { const a = lerp(U + .1, V - .1, q / n), c = lerp(U + .1, V - .1, (q + 1) / n), am = { l: L.plaster, t: q % 2 ? S.awning.a : S.awning.b, r: 1 }; const P = [map(a, head - .5, 1.05), map(c, head - .5, 1.05), map(c, head - .02, .02), map(a, head - .02, .02)]; geo.quad(...P, am); geo.quad(P[3], P[2], P[1], P[0], am, .5); geo.quad(map(a, head - .72, 1.05), map(c, head - .72, 1.05), P[1], P[0], am); geo.quad(P[0], P[1], map(c, head - .72, 1.05), map(a, head - .72, 1.05), am, .6); }
        }
      }
    }
  };
  // ---------- ściana szczytowa (cegła) ----------
  const back = (key) => {
    const { len, map } = face[key], side = key === 'W' || key === 'E', a = side ? T : 0, c = side ? len - T : len, nu = Math.round((c - a) / 1.55 * N1), m = { l: L.brick, t: S.back || [1, .92, .86], r: 1 };
    for (let s = 0; s < o.floors.length; s++) {
      const Y = b.y[s], h = o.floors[s], nv = Math.round(h / 1.2 * N1), cols = Array.from({ length: nu }, () => []), tin = inner(s);
      for (const q of shatter(a, c, Y, Y + h, nu, nv, rnd, seg, .16)) cols[q.i].push(wallPiece(map, q.poly, K.WALL, s, m, tin));
      cols.forEach((ids, i) => { const w = map(a + (i + .5) * (c - a) / nu, 0, -T / 2); b.members[s].push({ ids, x: w[0], z: w[2], a: (c - a) / nu * T * .62 }); });
    }
    for (const q of shatter(a, c, top, top + .7, nu, 1, rnd, seg, .1)) wallPiece(map, q.poly, K.DECO, o.floors.length, m, [.6, .56, .5]);
  };
  for (const k of ['S', 'N', 'W', 'E']) (o.faces[k] === 'front' ? front : back)(k);
  // ---------- stropy, słupy, ścianki, meble ----------
  const ix0 = x0 + T, ix1 = x1 - T, iz0 = z0 + T, iz1 = z1 - T, IW = ix1 - ix0, ID = iz1 - iz0, st = .26;
  for (let s = 1; s <= o.floors.length; s++) {
    const Y = s < o.floors.length ? b.y[s] : top, roof = s === o.floors.length, nx = Math.round(IW / 1.7 * [1, 1.25, 1.5][fi]), nz = Math.round(ID / 1.7 * [1, 1.25, 1.5][fi]), map = (u, v, w) => [ix0 + u, Y + w, iz1 - v];
    for (const q of shatter(0, IW, 0, ID, nx, nz, rnd, seg, .18)) {
      const e = ext(q.poly), a = map(e[0], e[2], -st), c = map(e[1], e[3], 0), i = mk([(a[0] + c[0]) / 2, Y - st / 2, (a[2] + c[2]) / 2], [(e[1] - e[0]) / 2 + (0), st / 2, (e[3] - e[2]) / 2], roof ? K.ROOF : K.SLAB, s, 2.1, [.5, .48, .43], 2); set(i);
      geo.prism(q.poly, map, -st, 0, roof ? { l: L.asphalt, t: [1.25, 1.2, 1.15], r: 1 } : { l: L.parquet, t: S.floor || [1, .9, .8], r: 1 }, { l: L.plaster, t: [.85, .8, .72], r: 1 }, { l: L.concrete, t: [1, .97, .95], r: 1 }, roof ? 1 : .32, .3, .8);
    }
  }
  const cx = Math.max(2, Math.round(IW / 5.4)), cz = Math.max(2, Math.round(ID / 5.4));
  for (let s = 0; s < o.floors.length; s++) {
    const Y = b.y[s], H = o.floors[s] - st, tin = inner(s + 1), cw = .24;
    for (let i = 1; i < cx; i++) for (let j = 1; j < cz; j++) {
      const X = ix0 + IW * i / cx, Z = iz0 + ID * j / cz, ids = [], map = (u, v, w) => [X + u, v, Z + w];
      for (const q of shatter(-cw, cw, Y, Y + H, 1, 3 + fi, rnd, seg, .12)) { const e = ext(q.poly), n = mk([X, (e[2] + e[3]) / 2, Z], [cw, (e[3] - e[2]) / 2, cw], K.PIER, s, 2.4, [.52, .5, .46], 2); set(n); const cm = { l: L.concrete, t: [1.1, 1.07, 1.05], r: 1 }; geo.prism(q.poly, map, -cw, cw, cm, cm, { l: L.concrete, t: [1, .97, .95], r: 1 }, .4, .4, .4); ids.push(n); }
      b.members[s].push({ ids, x: X, z: Z, a: .42 });
    }
    // ścianki działowe
    const part = (ax, at, a, c) => {
      const n = Math.max(1, Math.round((c - a) / 1.75 * N1)), map = ax === 'x' ? (u, v, w) => [u, v, at + w] : (u, v, w) => [at - w, v, u], skip = Math.floor(rnd() * n), tb = inner(s + 2), pm = { l: L.plaster, t: tin, r: 1 };
      for (const q of shatter(a, c, Y, Y + H, n, 2 + (fi > 1), rnd, 1, .14)) { if (q.i === skip && q.j === 0 || fi > 1 && q.i === skip && q.j === 1) continue; const e = ext(q.poly), A = map(e[0], e[2], -.07), C = map(e[1], e[3], .07), i = mk([(A[0] + C[0]) / 2, (A[1] + C[1]) / 2, (A[2] + C[2]) / 2], [Math.abs(A[0] - C[0]) / 2, Math.abs(A[1] - C[1]) / 2, Math.abs(A[2] - C[2]) / 2], K.PART, s, 1.1, shade(tin, .8), 1); set(i); geo.prism(q.poly, map, -.07, .07, pm, { ...pm, t: tb }, { l: L.brick, t: [.9, .75, .68], r: 1 }, .34, .34, .6); }
    };
    const zc = iz0 + ID * Math.floor(cz / 2 + .01) / cz; if (ID > 7) { part('x', zc, ix0, ix1); }
    for (let i = 1; i < cx; i++) { const X = ix0 + IW * i / cx; if (s > 0 || i % 2) { part('z', X, zc + .1, iz1); if (o.floors.length > 2) part('z', X, iz0, zc - .1); } }
    // meble
    const furn = (cx, cz, w, h, d, m, y = 0) => { const i = mk([cx, Y + y + h / 2, cz], [w / 2, h / 2, d / 2], K.FURN, s, .35, m.t.map(x => x * .6), 3); set(i); return (x0, y0, z0, x1, y1, z1, mm = m) => geo.box(cx + x0, Y + y + y0, cz + z0, cx + x1, Y + y + y1, cz + z1, mm, .5); };
    const wood = { l: L.flat, t: [.2, .1, .05], r: .5 }, sheet = { l: L.plaster, t: [.95, .93, .9], r: 1 };
    if (!o.noFurn) for (let i = 0; i < cx; i++) for (const zz of [1, 0]) {
      if (rnd() < .15) continue; const X = ix0 + IW * (i + .5) / cx, Z = zz ? (zc + iz1) / 2 : (iz0 + zc) / 2;
      if (s === 0) { const f = furn(X, Z, 2.2, 1.05, .6, wood); f(-1.1, 0, -.3, 1.1, .95, .3); f(-1.15, .95, -.35, 1.15, 1.05, .35, { l: L.stone, t: [.8, .78, .75], r: .3 }); }
      else { const q = [[.55, .12, .1], [.12, .25, .4], [.1, .32, .22]][Math.floor(rnd() * 3)]; const f = furn(X - 1, Z, 1.5, .9, 2, wood); f(-.75, .1, -1, .75, .35, 1); f(-.72, .35, -.95, .72, .55, .95, sheet); f(-.75, .4, -.3, .75, .6, 1, { l: L.plaster, t: q, r: 1 }); f(-.75, .1, -1, .75, .9, -.92); for (const half of [0, 1]) { const c = furn(X + 1.1, Z - .6, 1, .95, .55, wood, half * .95); c(-.5, 0, -.27, .5, .95, .27); c(-.46, half ? 0 : .08, .27, -.02, half ? .87 : .95, .29, { l: L.flat, t: [.27, .14, .07], r: .4 }); c(.02, half ? 0 : .08, .27, .46, half ? .87 : .95, .29, { l: L.flat, t: [.27, .14, .07], r: .4 }); } }
    }
  }
  // ---------- dach: kominy, klimatyzatory, napis ----------
  for (const [fx, fz] of o.chimneys || []) for (let k = 0; k < 3; k++) { const X = lerp(ix0, ix1, fx), Z = lerp(iz0, iz1, fz), i = mk([X, top + .35 + k * .7, Z], [.7, .35, .35], K.DECO, o.floors.length, 1.8, [.5, .25, .18], 1); set(i); geo.box(X - .7, top + k * .7, Z - .35, X + .7, top + k * .7 + .7, Z + .35, { l: L.brick, t: [1, .9, .85], r: 1 }); if (k === 2) { geo.box(X - .78, top + 2.0, Z - .43, X + .78, top + 2.16, Z + .43, { l: L.concrete, t: [1, 1, 1], r: 1 }); for (const q of [-.35, .35]) geo.box(X + q - .13, top + 2.16, Z - .13, X + q + .13, top + 2.5, Z + .13, { l: L.flat, t: [.4, .16, .08], r: .9 }); } }
  for (const [fx, fz] of o.units || []) { const X = lerp(ix0, ix1, fx), Z = lerp(iz0, iz1, fz), i = mk([X, top + .5, Z], [.8, .5, .6], K.FURN, o.floors.length, .5, [.5, .52, .52], 3); set(i); geo.box(X - .8, top + .1, Z - .6, X + .8, top + 1, Z + .6, { l: L.flat, t: [.42, .44, .44], r: .5 }); geo.box(X - .55, top + 1, Z - .42, X + .55, top + 1.04, Z + .42, { l: L.flat, t: [.05, .05, .05], r: .7 }); }
  for (const g of o.letters || []) { // litery na stelażu
    const { map } = face[g.face], n = g.uv.length, lb = S.modern ? 0 : .85; for (let k = 0; k < n; k++) {
      const a = g.u + k * g.w * 1.06, bb = bbox(map, a, a + g.w, top + lb, top + lb + .25 + g.h, -.32, -.08), i = mk(bb[0], bb[1], K.DECO, o.floors.length, .25, [.8, .5, .1], 3); set(i);
      const st2 = { l: L.flat, t: [.06, .06, .06], r: .6 }; for (const q of [.2, .8]) wbox(map, a + g.w * q - .03, a + g.w * q + .03, top + lb - .05, top + lb + .3, -.24, -.17, st2, 1, false); wbox(map, a - .02, a + g.w * 1.06, top + lb + .15, top + lb + .21, -.3, -.24, st2, 1, false);
      const uv = g.uv[k], y0 = top + lb + .25, y1 = y0 + g.h, F = [map(a, y0, -.1), map(a + g.w, y0, -.1), map(a + g.w, y1, -.1), map(a, y1, -.1)]; const m = { l: uv[4] || L.sign, t: [1, 1, 1], r: .4, e: g.e || 90 }, q = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
      geo.quad(...F, m, 1, q); const Bk = [map(a + g.w, y0, -.2), map(a, y0, -.2), map(a, y1, -.2), map(a + g.w, y1, -.2)]; geo.quad(...Bk, { ...m, e: 0, t: [.25, .25, .25] }, 1, [q[1], q[0], q[3], q[2]]);
    }
  }
  for (const g of o.plates || []) { // zegary, plakaty: płyta na ścianie
    const { map } = face[g.face], bb = bbox(map, g.u0, g.u1, g.v0, g.v1, .02, g.d || .12), i = mk(bb[0], bb[1], K.DECO, g.floor, .4, [.5, .48, .4], 3); set(i); const d = g.d || .12, u = g.uv, m = { l: u[4] || L.sign, t: [1, 1, 1], r: .5, e: g.e || 0 };
    wbox(map, g.u0, g.u1, g.v0, g.v1, 0, d, { l: L.flat, t: g.body || [.03, .04, .04], r: .5 }); geo.quad(map(g.u0 + .04, g.v0 + .04, d + .004), map(g.u1 - .04, g.v0 + .04, d + .004), map(g.u1 - .04, g.v1 - .04, d + .004), map(g.u0 + .04, g.v1 - .04, d + .004), m, 1, [[u[0], u[1]], [u[2], u[1]], [u[2], u[3]], [u[0], u[3]]]);
  }
  if (o.spire) { // hełm wieży z warstw po cztery kawałki
    const g = o.spire, X0 = (x0 + x1) / 2, Z0 = (z0 + z1) / 2, n = g.n, y0 = top + .1, R0 = o.w / 2 + .25, prof = t => R0 * (1 - t) ** (g.pow || .8) * (t > .55 && t < .7 ? .92 : 1) + .06;
    for (let k = 0; k < n; k++) { const a = k / n, c = (k + 1) / n, ra = prof(a), rc = k === n - 1 ? .05 : prof(c), ya = y0 + a * g.h, yc = y0 + c * g.h, m = { l: L.flat, t: g.t.map(x => x * (.85 + rnd() * .3)), r: .62, m: 0 };
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const i = mk([X0 + sx * ra / 2, (ya + yc) / 2, Z0 + sz * ra / 2], [ra / 2, (yc - ya) / 2, ra / 2], K.DECO, o.floors.length, .5, g.t, 3); set(i); const A = [[0, 0], [sx * ra, 0], [sx * ra, sz * ra], [0, sz * ra]].map(p => [X0 + p[0], ya, Z0 + p[1]]), C = [[0, 0], [sx * rc, 0], [sx * rc, sz * rc], [0, sz * rc]].map(p => [X0 + p[0], yc, Z0 + p[1]]); const f = (a, b, c2, d) => { sx * sz > 0 ? geo.quad(b, a, d, c2, m) : geo.quad(a, b, c2, d, m); }; for (let q = 0; q < 4; q++) f(A[q], A[(q + 1) % 4], C[(q + 1) % 4], C[q]); f(C[0], C[1], C[2], C[3]); f(A[3], A[2], A[1], A[0]); } }
    const i = mk([X0, y0 + g.h + .5, Z0], [.07, .55, .07], K.DECO, o.floors.length, 1, [.7, .5, .1], 3); set(i); geo.cyl([X0, y0 + g.h - .05, Z0], [X0, y0 + g.h + 1, Z0], .05, .015, 8, { l: L.flat, t: [.75, .5, .12], r: .25, m: .9 }); geo.cyl([X0, y0 + g.h + .25, Z0], [X0, y0 + g.h + .55, Z0], .15, .15, 10, { l: L.flat, t: [.75, .5, .12], r: .25, m: .9 });
  }
  if (o.blade) { // pionowy szyld prostopadły do ściany
    const g = o.blade, { map } = face[g.face], n = 4, H = (g.v1 - g.v0) / n; for (let k = 0; k < n; k++) {
      const v = g.v0 + k * H, bb = bbox(map, g.u - .11, g.u + .11, v, v + H, .02, g.out), i = mk(bb[0], bb[1], K.DECO, g.floor + Math.floor(k * 1.0 * H / 3.4), .3, [.1, .3, .3], 3); set(i);
      wbox(map, g.u - .11, g.u + .11, v, v + H, .3, g.out, { l: L.flat, t: g.body, r: .4 }, 1, false); wbox(map, g.u - .03, g.u + .03, v + H * .5, v + H * .5 + .06, 0, .3, { l: L.flat, t: [.05, .05, .05], r: .6 }, 1, false);
      const a = g.uv, y0 = lerp(a[1], a[3], k / n), y1 = lerp(a[1], a[3], (k + 1) / n), m = { l: a[4] || L.sign, t: [1, 1, 1], r: .35, e: 30 };
      for (const sd of [1, -1]) { const u = g.u + sd * .115, P = [map(u, v, sd > 0 ? g.out : .3), map(u, v, sd > 0 ? .3 : g.out), map(u, v + H, sd > 0 ? .3 : g.out), map(u, v + H, sd > 0 ? g.out : .3)]; const nn0 = map(0, 0, 0), nn1 = map(sd, 0, 0); const hand = g.face === 'S' || g.face === 'W' ? 1 : 1; const uv = [[a[0], y0], [a[2], y0], [a[2], y1], [a[0], y1]]; const no = [nn1[0] - nn0[0], 0, nn1[2] - nn0[2]]; geo.two = 1; geo.quad(P[0], P[1], P[2], P[3], m, 1, uv, no); const f = geo.idx.length; geo.idx.push(geo.idx[f - 6], geo.idx[f - 4], geo.idx[f - 5], geo.idx[f - 3], geo.idx[f - 1], geo.idx[f - 2]); }
    }
  }
  b.doors = []; for (const k of ['S', 'N', 'W', 'E']) if (o.faces[k] === 'front') { const { len, map } = face[k], nb = Math.max(1, Math.round(len / S.bay)), d = S.door?.[k]; if (d !== undefined) { const p = map((d + .5) * len / nb, 0, .9); b.doors.push([p[0], p[2]]); } }
  geo.piece = 0; return b;
}
