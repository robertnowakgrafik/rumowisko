// Rozpad przedmiotów (auta, tramwaj, drzewa, latarnie) na części:
// trójkąty siatki dzielimy na kawałki i przydzielamy do najbliższego "ziarna".
import * as THREE from '../lib/three.module.js';

export function carSeeds(h) { // koła, maska, klapa, dach, drzwi, zderzaki, podłoga
  const L = h[0], W = h[2]; return [[-L * .66, .3, W], [-L * .66, .3, -W], [L * .6, .3, W], [L * .6, .3, -W], [-L * .55, .88, 0], [L * .72, .9, 0], [.1, 1.42, .3], [.25, 1.42, -.4], [-L * .12, .7, W], [-L * .12, .7, -W], [L * .24, .7, W], [L * .24, .7, -W], [-L, .45, .3], [L, .45, -.2], [-.3, .3, 0], [L * .4, .32, .1], [-L * .28, 1.15, .5], [-L * .28, 1.15, -.5]];
}
export function randSeeds(box, n, r) { const s = box.getSize(new THREE.Vector3()), out = []; for (let i = 0; i < n; i++) out.push([box.min.x + r() * s.x, box.min.y + (i + r()) / n * s.y, box.min.z + r() * s.z]); return out; }

export function shatterObject(root, seeds, maxE, r) {
  const list = []; root.traverse(m => { if (m.isMesh && m.geometry.index && !m.userData.skip) list.push(m); });
  const parts = seeds.map(() => ({ src: new Map(), area: 0, box: new THREE.Box3() })), v = new THREE.Vector3();
  for (const m of list) {
    const A = Object.entries(m.geometry.attributes).map(([k, a]) => ({ k, a, n: a.itemSize })), pos = A.findIndex(x => x.k === 'position'), nor = A.findIndex(x => x.k === 'normal'), col = A.findIndex(x => x.k === 'aCol'), I = m.geometry.index.array, shell = col >= 0, off = []; let w = 0; for (const a of A) { off.push(w); w += a.n; } const op = off[pos], on = nor >= 0 ? off[nor] : -1; m.updateMatrix();
    const get = i => { const o = new Float32Array(w); A.forEach((a, q) => { for (let e = 0; e < a.n; e++) o[off[q] + e] = a.a.array[i * a.n + e]; }); if (m !== root && m.parent === root) { v.set(o[op], o[op + 1], o[op + 2]).applyMatrix4(m.matrix); o[op] = v.x; o[op + 1] = v.y; o[op + 2] = v.z; if (on >= 0) { const s = 1; v.set(o[on], o[on + 1], o[on + 2]).applyQuaternion(m.quaternion); o[on] = v.x * s; o[on + 1] = v.y; o[on + 2] = v.z; } } return o; };
    const mid = (a, b) => { const o = new Float32Array(w); for (let e = 0; e < w; e++) o[e] = (a[e] + b[e]) / 2; return o; }, len = (a, b) => Math.hypot(a[op] - b[op], a[op + 1] - b[op + 1], a[op + 2] - b[op + 2]);
    const put = (a, b, c, d) => {
      const l1 = len(a, b), l2 = len(b, c), l3 = len(c, a), mx = Math.max(l1, l2, l3); if (shell && mx > maxE && d < 7) { if (mx === l1) { const q = mid(a, b); put(a, q, c, d + 1); put(q, b, c, d + 1); } else if (mx === l2) { const q = mid(b, c); put(a, b, q, d + 1); put(a, q, c, d + 1); } else { const q = mid(c, a); put(a, b, q, d + 1); put(q, b, c, d + 1); } return; }
      const x = (a[op] + b[op] + c[op]) / 3, y = (a[op + 1] + b[op + 1] + c[op + 1]) / 3, z = (a[op + 2] + b[op + 2] + c[op + 2]) / 3; let best = 0, bd = 1e9; for (let s = 0; s < seeds.length; s++) { const S = seeds[s], q = (x - S[0]) ** 2 + (y - S[1]) ** 2 + (z - S[2]) ** 2; if (q < bd) { bd = q; best = s; } }
      const P = parts[best]; let T = P.src.get(m); if (!T) P.src.set(m, T = { A, w, off, shell, col, nor, tri: [] }); T.tri.push(a, b, c); P.area += l1 * l2 * .5; for (const q of [a, b, c]) P.box.expandByPoint(v.set(q[op], q[op + 1], q[op + 2]));
    };
    for (let i = 0; i < I.length; i += 3) put(get(I[i]), get(I[i + 1]), get(I[i + 2]), 0);
  }
  const tot = parts.reduce((s, p) => s + p.area, 0) || 1, out = [];
  for (const p of parts) {
    if (!p.area || p.box.isEmpty()) continue; const c = p.box.getCenter(new THREE.Vector3()), h = p.box.getSize(new THREE.Vector3()).multiplyScalar(.5), g = new THREE.Group();
    for (const [m, T] of p.src) {
      const n = T.tri.length, dbl = T.shell ? 2 : 1, G = new THREE.BufferGeometry();
      T.A.forEach((a, q) => { const arr = new a.a.array.constructor(n * dbl * a.n); for (let i = 0; i < n; i++) for (let e = 0; e < a.n; e++) { let x = T.tri[i][T.off[q] + e]; if (a.k === 'position') x -= e === 0 ? c.x : e === 1 ? c.y : c.z; arr[i * a.n + e] = x; if (dbl === 2) { const o = i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i; arr[(n + o) * a.n + e] = q === T.nor ? -x : q === T.col && e < 3 ? x * .3 : x; } } G.setAttribute(a.k, new THREE.BufferAttribute(arr, a.n, a.a.normalized)); });
      G.computeBoundingSphere(); const M = new THREE.Mesh(G, m.material); M.customDepthMaterial = m.customDepthMaterial; M.castShadow = M.receiveShadow = true; g.add(M);
    }
    out.push({ mesh: g, c, h, share: p.area / tot });
  }
  return out;
}
