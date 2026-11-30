/* =====================================================================
 * MECHANICS OF DEFORMABLE BODIES · Combined Loadings, a post, pole or shaft
 * (physics only; browser + Node)
 *   A straight member fixed at its base (z = 0) and running along z to its
 *   free end at z = H. Loads: vertical (axial) forces with eccentricities,
 *   lateral point forces (with an arm that twists the member), lateral line
 *   loads (uniform or trapezoidal, e.g. wind on a pole), couples, and the
 *   self weight. At a section z0 the internal loadings N, V, M and T come
 *   from the part above it; then the stresses on a round, tubular,
 *   rectangular, box or typed section.
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('../shared/core.js');
  const MD = root.MD || require('./mdcore.js');
  const { fmt, fail, Steps } = Core;
  const { toBase: B, fromBase: D } = MD;

  function defaults() {
    return { H: 12, z0: 0, sec: { kind: 'tube', d: 150, do: 364, t: 31, b: 300, h: 400, A: 0, Ix: 0, Iy: 0, Sx: 0, Sy: 0, dd: 0 }, selfW: 0.28,
      P: [], lat: [{ kind: 'trap', dir: 'x', w1: 1.44, w2: 2.88, z1: 0, z2: 12 }], F: [], M: [] };
  }

  /** Section properties in base units; c is the distance to the farthest fibre for each axis. */
  function props(sc, u) {
    const m = (v) => B(+v, u.S), k = sc.kind;
    if (k === 'solid' || k === 'tube') {
      const R0 = m(k === 'solid' ? sc.d : sc.do) / 2, r0 = k === 'tube' ? R0 - m(sc.t) : 0;
      if (!(R0 > 0) || r0 < 0) return { err: 'Enter the diameter (and the wall).' };
      const A = Math.PI * (R0 * R0 - r0 * r0), I = (Math.PI / 4) * (R0 ** 4 - r0 ** 4);
      return { round: true, A, Ix: I, Iy: I, J: 2 * I, cx: R0, cy: R0, R0, r0, tauV: (V) => (4 * V / (3 * Math.PI)) * (R0 * R0 + R0 * r0 + r0 * r0) / (R0 ** 4 - r0 ** 4), name: k === 'solid' ? `solid round, d = ${fmt(+sc.d)}` : `tube ${fmt(+sc.do)} × ${fmt(+sc.t)}` };
    }
    if (k === 'rect' || k === 'box') {
      const b = m(sc.b), h = m(sc.h), t = k === 'box' ? m(sc.t) : 0, bi = Math.max(0, b - 2 * t), hi = Math.max(0, h - 2 * t);
      if (!(b > 0 && h > 0) || (k === 'box' && !(t > 0 && bi > 0 && hi > 0))) return { err: 'Enter the outside sizes (and the wall).' };
      const A = b * h - bi * hi, Ix = (b * h ** 3 - bi * hi ** 3) / 12, Iy = (h * b ** 3 - hi * bi ** 3) / 12;
      // shear at the neutral axis: VQ/(It)
      const Q = (b * h * h) / 8 - (bi * hi * hi) / 8;
      return { A, Ix, Iy, cx: h / 2, cy: b / 2, tauV: (V) => (V * Q) / (Ix * (b - bi)), name: k === 'box' ? `box ${fmt(+sc.b)} × ${fmt(+sc.h)} × ${fmt(+sc.t)}` : `rectangle ${fmt(+sc.b)} × ${fmt(+sc.h)}` };
    }
    // typed (rolled shape or a section from a table): A, I_x, I_y and the depths (or S)
    const A = B(+sc.A, u.A), Ix = +sc.Ix > 0 ? B(+sc.Ix, u.I) : 0, Iy = +sc.Iy > 0 ? B(+sc.Iy, u.I) : 0, Sx = +sc.Sx > 0 ? B(+sc.Sx, u.Q) : 0, Sy = +sc.Sy > 0 ? B(+sc.Sy, u.Q) : 0, d = +sc.dd > 0 ? m(sc.dd) : 0;
    if (!(A > 0) || !((Ix > 0 && d > 0) || Sx > 0)) return { err: 'Enter A and I_x with the depth d, or the section moduli.' };
    const IX = Ix || 0, cx = Sx > 0 ? (IX ? IX / Sx : 1) : d / 2;
    return { A, Ix: IX || Sx * cx, Iy: Iy || (Sy > 0 ? Sy : 0), cx, cy: Sy > 0 && Iy ? Iy / Sy : 1, Sx: Sx || (IX / (d / 2)), Sy: Sy || 0, typed: true, name: 'typed section' };
  }

  function solve(q, u) {
    const S = Steps(), out = [], F = u.F, FL = u.FL, ST = u.ST, H = +q.H, z0 = +q.z0 || 0;
    if (!(H > 0)) return fail('Enter the height (length) of the member.');
    if (!(z0 >= 0 && z0 < H)) return fail('The section must be between the base and the top.');
    const P = props(q.sec || {}, u);
    if (P.err) return fail(P.err);
    // internal loadings at z0 from everything above it (forces in the display force unit, moments in F·L)
    let N = 0, Vx = 0, Vy = 0, Mx = 0, My = 0, T = 0; const rows = [];
    (q.P || []).forEach((p, i) => { if (!(+p.z >= z0 || p.z === undefined || p.z === '')) return; const Pv = +p.P, ex = +p.ex || 0, ey = +p.ey || 0; N += Pv; My += Pv * D(B(ex, u.S), u.L); Mx += Pv * D(B(ey, u.S), u.L); rows.push([`P${i + 1} (down)`, `N += ${fmt(Pv)}`, ex || ey ? `M = P e: ${fmt(Pv * D(B(Math.hypot(ex, ey), u.S), u.L))}` : '']); });
    if (+q.selfW > 0) { const W = +q.selfW * (H - z0); N += W; rows.push(['Self weight', `N += w(H − z) = ${fmt(+q.selfW)}(${fmt(H - z0)}) = ${fmt(W)}`, '']); }
    (q.lat || []).forEach((l, i) => {
      const a = Math.max(z0, +l.z1 || 0), b = Math.min(H, +l.z2 > 0 ? +l.z2 : H); if (!(b > a)) return;
      const z1 = +l.z1 || 0, z2 = +l.z2 > 0 ? +l.z2 : H, w = (z) => (+l.w1 || 0) + ((+l.w2 || 0) - (+l.w1 || 0)) * (z - z1) / (z2 - z1 || 1), wa = w(a), wb = w(b);
      const R = ((wa + wb) / 2) * (b - a), zc = wa + wb === 0 ? (a + b) / 2 : a + ((b - a) * (wa + 2 * wb)) / (3 * (wa + wb)), arm = zc - z0;
      if (l.dir === 'y') { Vy += R; Mx += R * arm; } else { Vx += R; My += R * arm; }
      rows.push([`Line load ${i + 1} (${l.dir || 'x'})`, `V += ½(${fmt(wa)} + ${fmt(wb)})(${fmt(b - a)}) = ${fmt(R)}`, `M += ${fmt(R)}(${fmt(arm)}) = ${fmt(R * arm)}`]);
    });
    (q.F || []).forEach((f, i) => {
      const z = +f.z; if (!(z >= z0)) return; const Fv = +f.F, arm = +f.arm || 0, lever = z - z0;
      if (f.dir === 'z') { N += Fv; const e = arm; My += Fv * e; rows.push([`F${i + 1} along the member`, `N += ${fmt(Fv)}`, `M = F × arm = ${fmt(Fv * e)}`]); return; }
      if (f.dir === 'y') { Vy += Fv; Mx += Fv * lever; } else { Vx += Fv; My += Fv * lever; }
      T += Fv * arm;
      rows.push([`F${i + 1} (${f.dir || 'x'})`, `V += ${fmt(Fv)}`, `M += ${fmt(Fv)}(${fmt(lever)}) = ${fmt(Fv * lever)}${arm ? `;  T += ${fmt(Fv)}(${fmt(arm)}) = ${fmt(Fv * arm)}` : ''}`]);
    });
    (q.M || []).forEach((c2, i) => { const z = c2.z === undefined || c2.z === '' ? 0 : +c2.z; if (!(z >= z0)) return; Mx += +c2.Mx || 0; My += +c2.My || 0; T += +c2.T || 0; rows.push([`Couple ${i + 1}`, '', `M_x += ${fmt(+c2.Mx || 0)}, M_y += ${fmt(+c2.My || 0)}${+c2.T ? `, T += ${fmt(+c2.T)}` : ''}`]); });
    const V = Math.hypot(Vx, Vy), M = Math.hypot(Mx, My);
    S.add({ t: `Internal loadings at z = ${fmt(z0)} ${u.L}`, n: 'The part of the member above the section is a free body: its loads give the axial force N (compression +), the shears, the bending moments and the torque on the cut.', table: { head: ['Load', 'Force', 'Moment'], rows }, r: `N = ${fmt(N)} ${F};  V = ${fmt(V)} ${F};  M = √(M_x² + M_y²) = ${fmt(M)} ${FL};  T = ${fmt(T)} ${FL}` });
    out.push({ k: 'Axial force N (compression +)', v: N, u: F }, { k: 'Shear V', v: V, u: F, hl: true }, { k: 'Bending moment M', v: M, u: FL, hl: true }, { k: 'Torque T', v: T, u: FL });
    // stresses
    const Nb = B(N, F), Vb = B(V, F), Mxb = B(Mx, FL), Myb = B(My, FL), Mb = B(M, FL), Tb = B(Math.abs(T), FL);
    let sa = -Nb / P.A, sb, tc = null, smaxT, smaxC;
    if (P.round) { sb = (Mb * P.cx) / P.Ix; smaxT = sa + sb; smaxC = sa - sb; tc = (Tb * P.R0) / P.J; }
    else if (P.typed) { const bx = Math.abs(Mxb) / P.Sx, by = P.Sy ? Math.abs(Myb) / P.Sy : 0; sb = bx + by; smaxT = sa + sb; smaxC = sa - sb; }
    else { const bx = (Math.abs(Mxb) * P.cx) / P.Ix, by = (Math.abs(Myb) * P.cy) / P.Iy; sb = bx + by; smaxT = sa + sb; smaxC = sa - sb; }
    S.add({ t: 'Normal stresses', n: `Section: ${P.name} (${u.S}); A = ${fmt(D(P.A, u.A))} ${u.A}, I_x = ${fmt(D(P.Ix, u.I))} ${u.I}.${P.round ? ' On a round section the resultant moment bends it about one axis, so σ = Mc/I with M = √(M_x² + M_y²).' : ' On a rectangular or box section the two moments add at a corner.'}`,
      f: P.round ? 'σ = −N/A ± Mc/I' : 'σ = −N/A ± M_x c/I_x ± M_y c/I_y', r: `−N/A = ${fmt(D(sa, ST))} ${ST};  bending ±${fmt(D(sb, ST))} ${ST};  largest tension ${fmt(D(smaxT, ST))}, largest compression ${fmt(D(smaxC, ST))} ${ST}` });
    out.push({ k: 'Axial stress N/A', v: D(Math.abs(sa), ST), u: ST }, { k: 'Bending stress Mc/I', v: D(sb, ST), u: ST, hl: true }, { k: 'Largest tensile stress', v: D(smaxT, ST), u: ST, hl: true }, { k: 'Largest compressive stress', v: D(-smaxC, ST), u: ST, hl: true });
    if (P.tauV && Vb > 0) { const tv = P.tauV(Vb); S.add({ t: 'Transverse shear stress', f: P.round ? 'τ = VQ/(It) = (4V/3π)(R² + Rr + r²)/(R⁴ − r⁴) at the neutral axis' : 'τ = VQ/(It) at the neutral axis', r: `τ = ${fmt(D(tv, ST))} ${ST}` }); out.push({ k: 'Transverse shear stress', v: D(tv, ST), u: ST, hl: true }); }
    if (tc !== null && Tb > 0) { S.add({ t: 'Torsional shear stress', f: 'τ = Tc/J', r: `τ = ${fmt(D(tc, ST))} ${ST}` }); out.push({ k: 'Torsional shear stress', v: D(tc, ST), u: ST, hl: true }); }
    S.add({ t: 'Radius of gyration', f: 'r = √(I/A)', r: `r_x = ${fmt(D(Math.sqrt(P.Ix / P.A), u.S))} ${u.S}${P.Iy ? `, r_y = ${fmt(D(Math.sqrt(P.Iy / P.A), u.S))} ${u.S}` : ''}` });
    out.push({ k: 'Radius of gyration r_x', v: D(Math.sqrt(P.Ix / P.A), u.S), u: u.S });
    if (P.Iy) out.push({ k: 'Radius of gyration r_y', v: D(Math.sqrt(P.Iy / P.A), u.S), u: u.S });
    return MD.result(`M = ${fmt(M)} ${FL}, σ from ${fmt(D(smaxC, ST))} to ${fmt(D(smaxT, ST))} ${ST}`, 'ok', out, S, { kind: 'post', u, H, z0, N, V, M, T, P: q, smaxT, smaxC });
  }
  const KIND = { H: 'L', z0: 'L', selfW: 'W' };
  function convertState(q, from, to, fu) {
    const cv = (o, k) => MD.convertObj(o, k, from, to, fu);
    cv(q, KIND); cv(q.sec, { d: 'S', do: 'S', t: 'S', b: 'S', h: 'S', A: 'A', Ix: 'I', Iy: 'I', Sx: 'Q', Sy: 'Q', dd: 'S' });
    (q.P || []).forEach((p) => cv(p, { P: 'F', ex: 'S', ey: 'S', z: 'L' }));
    (q.lat || []).forEach((l) => cv(l, { w1: 'W', w2: 'W', z1: 'L', z2: 'L' }));
    (q.F || []).forEach((f) => cv(f, { F: 'F', z: 'L', arm: 'L' }));
    (q.M || []).forEach((c2) => cv(c2, { Mx: 'FL', My: 'FL', T: 'FL', z: 'L' }));
  }
  const CombPost = { defaults, solve, convertState, props };
  root.CombPost = CombPost;
  if (typeof module !== 'undefined' && module.exports) module.exports = CombPost;
})(typeof window !== 'undefined' ? window : globalThis);
