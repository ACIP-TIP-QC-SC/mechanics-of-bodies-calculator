/* =====================================================================
 * STATICS · Equilibrium (physics only; runs in the browser and in Node)
 * Hibbeler, Engineering Mechanics: Statics, Chapters 3 and 5.
 *   particle   coplanar particle: two unknown magnitudes, or one magnitude and one angle (3.3)
 *   particle3d particle held by three cables in space (3.4)
 *   rigid      2D rigid body on pins, rollers, fixed supports, cables and links (5.1 to 5.4)
 *   rigid3d    rigid body in space on ball-and-socket joints, journal and thrust bearings, hinges,
 *              cables, smooth surfaces, links and fixed supports (5.5 to 5.7, Table 5-2)
 *   net        cords, springs, rings and pulleys with several joints (3.3, 3.4): see cablenet.js
 *   frame      frames, machines and compound beams (6.6): members joined by pins, each member a rigid
 *              body with three equations; the pin forces and support reactions are solved together
 * Particles and plane rigid bodies can also give the largest load: when every load is scaled by the
 * same factor, the factor that brings the most heavily loaded cable or support to its capacity.
 * Forces are in the chosen force unit `fu`, lengths in m or ft.
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('../shared/core.js');
  const Forces = root.Forces || require('./forces.js');
  const CableNet = root.CableNet || require('./cablenet.js');
  const Stack = () => root.BinStack || require('./stack.js');
  const Pul = () => root.Pulley || require('./pulley.js');
  const { fmt, fail, Steps, sumStr, linSolve } = Core;
  const DEG = Math.PI / 180;
  const { comp2, comp3 } = Forces;
  const { add, sub, mul, mag } = Forces.vec;

  function defaults() {
    return {
      mode: 'particle', fu: 'N', stack: (root.BinStack || require('./stack.js')).defaults(), pul: (root.Pulley || require('./pulley.js')).defaults(),
      pa: {
        known: [{ kind: 'mass', m: 60, by: 'polar', F: 100, ang: 270, Fx: 0, Fy: 0, dx: 4, dy: 3 }],
        how: 'two', u1: { name: 'BA', type: 'cable', ang: 150, k: 0 }, u2: { name: 'BC', type: 'cable', ang: 45, k: 0, P: 500 },
      },
      p3: {
        A: { x: 0, y: 0, z: 0 },
        known: [{ kind: 'mass', m: 100, by: 'comp', Fx: 0, Fy: 0, Fz: 0 }],
        cables: [{ name: 'AB', by: 'point', x: 1, y: 0, z: 0, al: 90, be: 90, ga: 0 }, { name: 'AC', by: 'angles', x: 0, y: 0, z: 1, al: 120, be: 135, ga: 60 }, { name: 'AD', by: 'point', x: -1, y: 2, z: 2, al: 90, be: 90, ga: 0 }],
      },
      rb: {
        outline: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: -2 }],
        supports: [{ type: 'pin', x: 0, y: 0, ang: 90 }, { type: 'roller', x: 6, y: -2, ang: 120 }],
        loads: [{ by: 'polar', F: 750, ang: 270, Fx: 0, Fy: 0, dx: 4, dy: 3, x: 3, y: 0 }],
        couples: [], dists: [],
      },
      r3: {
        members: [{ x1: -2, y1: 0, z1: 0, x2: 2, y2: -4, z2: 0 }, { x1: 2, y1: -4, z1: 0, x2: 2, y2: 4, z2: 0 }, { x1: 2, y1: 4, z1: 0, x2: -2, y2: 0, z2: 0 }],
        supports: [{ type: 'ball', name: 'A', x: -2, y: 0, z: 0, ax: 'z', bx: 0, by: 0, bz: 0 }, { type: 'cable', name: 'BD', x: 2, y: -4, z: 0, ax: 'z', bx: 0, by: 0, bz: 6 }, { type: 'cable', name: 'CD', x: 2, y: 4, z: 0, ax: 'z', bx: 0, by: 0, bz: 6 }],
        loads: [{ kind: 'force', m: 10, Fx: 0, Fy: 0, Fz: -150, x: 1, y: 0, z: 0 }],
        couples: [],
      },
      fm: {
        points: [{ name: 'A', x: 0, y: 0 }, { name: 'B', x: 1.5, y: 0 }, { name: 'C', x: 3, y: 0 }, { name: 'E', x: 3.3, y: 0 }, { name: 'G', x: 3, y: 0.3 }, { name: 'D', x: 0, y: 2 }],
        members: [{ name: 'AC', pts: 'A B C E G' }, { name: 'BD', pts: 'B D' }],
        supports: [{ at: 'A', type: 'pin', ang: 90, mem: '' }, { at: 'D', type: 'pin', ang: 90, mem: '' }],
        loads: [{ mem: '', at: 'G', by: 'comp', Fx: -6, Fy: 0, F: 6, ang: 180, dx: 4, dy: 3 }, { mem: '', at: 'C', by: 'comp', Fx: 0, Fy: -6, F: 6, ang: 270, dx: 4, dy: 3 }, { mem: '', at: 'E', by: 'comp', Fx: 0, Fy: -6, F: 6, ang: 270, dx: 4, dy: 3 }],
        couples: [], dists: [], sel: '',
      },
      cn: CableNet.defaults(),
      cap: { on: false, T: 500, sup: [] },
    };
  }
  const gOf = (U) => (U.id === 'US' ? 32.2 : 9.81);
  /** Weight m·g in the chosen force unit. */
  function weight(m, U, fu) { const Wbase = m * gOf(U); return U.id === 'US' ? Core.convert(Wbase, 'lb', fu) : Core.convert(Wbase, 'N', fu); }
  const ok = (text, out, S, geo, warn, cls) => ({ ok: true, err: [], warn: warn || [], status: { cls: cls || 'ok', text }, out, steps: S.list, geo });

  function solve(st, U) {
    const r = solve0(st, U);
    return r.ok && st.chk && st.chk.length ? checks(r, st, U) : r;
  }

  /**
   * Pin, bolt and plate stresses from any force in the results (U2 "support stresses"):
   *   pin     τ = R/(n·m·πd²/4) (m = 1 single shear, 2 double), d needed for τ_allow, bearing R/(d·t)
   *   bolts   a reaction taken by n anchor bolts in tension, σ = R/(n·πd²/4)
   *   plate   a reaction spread over a plate, σ_b = R/(b·L)
   */
  function checks(r, st, U) {
    const S = { list: r.steps }, out = r.out, F = st.fu, sl = U.id === 'US' ? 'in.' : 'mm', sU = U.stress;
    const toS = (Rf, area) => (U.id === 'US' ? Core.convert(Rf, F, 'kip') / area : Core.convert(Rf, F, 'N') / area);
    const rows = [], err = [];
    st.chk.forEach((ch, i) => {
      const o = out.find((x) => x.k === ch.k);
      if (!o) { err.push(`Check ${i + 1}: pick a force from the results.`); return; }
      const R = Math.abs(o.v), nm = ch.name || ch.k.replace(/^Resultant at |^Tension |^Force /, '').replace(/,.*$/, '').replace(/^(T|N|F)_/, '');
      const n = Math.max(1, Math.round(+ch.n || 1)), d = +ch.d;
      if (ch.what === 'pin') {
        const m = +ch.m === 2 ? 2 : 1, Ap = (n * m * Math.PI * d * d) / 4;
        if (d > 0) {
          const tau = toS(R, Ap); out.push({ k: `Shear stress in pin ${nm}`, v: tau, u: sU });
          rows.push([nm, `pin, ${m === 2 ? 'double' : 'single'} shear${n > 1 ? `, ${n} pins` : ''}`, `τ = R/(n·m·πd²/4) = ${fmt(R)}/(${n}·${m}·π(${fmt(d)})²/4)`, `${fmt(tau)} ${sU}`]);
          if (+ch.t > 0) { const sb = toS(R, n * d * ch.t); out.push({ k: `Bearing stress at ${nm}`, v: sb, u: sU }); rows.push([nm, 'bearing on the plate', `σ_b = R/(n·d·t) = ${fmt(R)}/(${n}·${fmt(d)}·${fmt(+ch.t)})`, `${fmt(sb)} ${sU}`]); }
        }
        if (+ch.tau > 0) {
          const tA = ch.FS > 0 ? ch.tau / ch.FS : +ch.tau, Rb = U.id === 'US' ? Core.convert(R, F, 'kip') : Core.convert(R, F, 'N');
          const dn = Math.sqrt((4 * Rb) / (n * m * Math.PI * tA));
          out.push({ k: `Required pin diameter at ${nm}`, v: dn, u: sl });
          rows.push([nm, 'pin size', `d = √(4R/(n·m·π·τ_allow))${ch.FS > 0 ? `, τ_allow = ${fmt(+ch.tau)}/${fmt(+ch.FS)}` : ''}`, `${fmt(dn)} ${sl}`]);
        }
      } else if (ch.what === 'rod') {
        // a cable, rod or link carrying the force: σ = R/A, δ = σL/E
        const A = d > 0 ? (Math.PI * d * d) / 4 : +ch.A;
        if (!(A > 0)) { err.push(`Check ${i + 1}: enter the diameter or the area.`); return; }
        const sg = toS(R, A); out.push({ k: `Stress in ${nm}`, v: sg, u: sU });
        rows.push([nm, d > 0 ? `rod or cable, d = ${fmt(d)} ${sl}` : `member, A = ${fmt(A)} ${sl}²`, `σ = R/A = ${fmt(R)}/${fmt(A)}`, `${fmt(sg)} ${sU}`]);
        if (+ch.E > 0 && +ch.Lm > 0) { const Lm = Core.convert(+ch.Lm, U.len, sl), del = (U.id === 'US' ? sg / +ch.E : sg / (+ch.E * 1000)) * Lm; out.push({ k: `Elongation of ${nm}`, v: del, u: sl }); rows.push([nm, 'elongation', `δ = σL/E = ${fmt(sg)}(${fmt(Lm)})/E`, `${fmt(del)} ${sl}`]); }
      } else if (ch.what === 'bolts') {
        if (!(d > 0)) { err.push(`Check ${i + 1}: enter the bolt diameter.`); return; }
        const sg = toS(R, (n * Math.PI * d * d) / 4); out.push({ k: `Tensile stress in bolts at ${nm}`, v: sg, u: sU });
        rows.push([nm, `${n} anchor bolt${n > 1 ? 's' : ''} in tension`, `σ = R/(n·πd²/4) = ${fmt(R)}/(${n}·π(${fmt(d)})²/4)`, `${fmt(sg)} ${sU}`]);
      } else {
        if (!(+ch.b > 0 && +ch.Lp > 0)) { err.push(`Check ${i + 1}: enter the plate size.`); return; }
        const sb = toS(R, ch.b * ch.Lp); out.push({ k: `Bearing stress under plate at ${nm}`, v: sb, u: sU });
        rows.push([nm, 'bearing plate', `σ_b = R/(b·L) = ${fmt(R)}/(${fmt(+ch.b)}·${fmt(+ch.Lp)})`, `${fmt(sb)} ${sU}`]);
      }
    });
    if (err.length) return fail(err);
    if (rows.length) S.list.push({ t: 'Pin, bolt and plate stresses', n: `R is the size of the force taken from the results above, in ${F}; dimensions in ${sl}${U.id === 'US' ? ' (kip/in² = ksi)' : ' (N/mm² = MPa)'}.`, table: { head: ['At', 'Part', 'Formula', 'Value'], rows } });
    return r;
  }

  function solve0(st, U) {
    const c = { F: st.fu, Lu: U.len, FL: `${st.fu}·${U.len}`, U };
    if (st.mode === 'rigid') return capWrap(rigid(st, c), st, c);
    if (st.mode === 'rigid3d') return capWrap(rigid3d(st, c), st, c);
    if (st.mode === 'particle3d') return capWrap(particle3d(st, c), st, c);
    if (st.mode === 'particle') return capWrap(particle(st, c), st, c);
    if (st.mode === 'frame') return frame(st, c);
    if (st.mode === 'net') return CableNet.solve(st.cn, c);
    if (st.mode === 'stack') return Stack().solve(st.stack || Stack().defaults(), c);
    if (st.mode === 'pulley') return Pul().solve(st.pul || Pul().defaults(), c);
    return particle(st, c);
  }

  /* ------------------------------------------------------------------ */
  /* Coplanar particle                                                  */
  /* ------------------------------------------------------------------ */
  function knowns2(list, c, err) {
    return list.map((k, i) => {
      if (k.kind === 'mass') {
        if (!(+k.m > 0)) { err.push(`Load ${i + 1}: the mass must be greater than zero.`); return null; }
        const W = weight(+k.m, c.U, c.F);
        return { name: `W${list.length > 1 ? i + 1 : ''}`, Fx: 0, Fy: -W, F: W, how: `W = mg = ${fmt(+k.m)}(${fmt(gOf(c.U))}) = ${fmt(W)} ${c.F}, downward` };
      }
      const r = comp2(k, `Load ${i + 1}`); if (r.err) { err.push(r.err); return null; }
      return Object.assign(r, { name: `P${i + 1}` });
    });
  }
  function particle(st, c) {
    const q = st.pa, { F, Lu } = c, err = [];
    const K = knowns2(q.known || [], c, err);
    const u1 = q.u1, u2 = q.u2;
    if (!isFinite(+u1.ang) || !isFinite(+u2.ang)) err.push('Enter the direction of each unknown force.');
    if (q.how === 'angle' && !(+u2.P > 0)) err.push(`F_${u2.name}: the known magnitude must be greater than zero.`);
    ['u1', 'u2'].forEach((k) => { const u = q[k]; if (u.type === 'spring' && !(+u.k > 0)) err.push(`F_${u.name}: the spring stiffness k must be greater than zero.`); });
    if (err.length) return fail(err);
    const S = Steps(), out = [];
    const Kx = K.reduce((s, k) => s + k.Fx, 0), Ky = K.reduce((s, k) => s + k.Fy, 0);
    const e1 = [Math.cos(u1.ang * DEG), Math.sin(u1.ang * DEG)], e2 = [Math.cos(u2.ang * DEG), Math.sin(u2.ang * DEG)];
    const nm1 = `F_${u1.name}`, nm2 = `F_${u2.name}`;
    S.add({ t: 'Free-body diagram of the particle', n: `The known loads are resolved into components. Each unknown ${q.how === 'angle' ? 'is' : 'force is'} drawn pulling away from the particle along its cable or spring, at its angle counterclockwise from +x.`,
      table: { head: ['Force', 'How', `F_x (${F})`, `F_y (${F})`], rows: K.map((k) => [k.name, k.how, fmt(k.Fx), fmt(k.Fy)]).concat([[nm1, `unknown, at ${fmt(+u1.ang)}°`, `${fmt(e1[0])} ${nm1}`, `${fmt(e1[1])} ${nm1}`], q.how === 'angle' ? [nm2, `${fmt(+u2.P)} ${F}, angle θ unknown`, `${fmt(+u2.P)} cos θ`, `${fmt(+u2.P)} sin θ`] : [nm2, `unknown, at ${fmt(+u2.ang)}°`, `${fmt(e2[0])} ${nm2}`, `${fmt(e2[1])} ${nm2}`]]) } });
    let T1, T2, th2 = +u2.ang, alt = null;
    const sx = sumStr(K.map((k) => ({ v: k.Fx, txt: fmt(Math.abs(k.Fx)) })).filter((t) => t.txt !== '0')), sy = sumStr(K.map((k) => ({ v: k.Fy, txt: fmt(Math.abs(k.Fy)) })).filter((t) => t.txt !== '0'));
    if (q.how === 'angle') {
      const P2 = +u2.P, Ku = Kx * e1[0] + Ky * e1[1], disc = Ku * Ku - (Kx * Kx + Ky * Ky) + P2 * P2;
      S.add({ t: 'Equations of equilibrium', f: '→+ ΣF_x = 0;  +↑ ΣF_y = 0', s: `${sx === '0' ? '' : sx + ' + '}${fmt(e1[0])} ${nm1} + ${fmt(P2)} cos θ = 0\n${sy === '0' ? '' : sy + ' + '}${fmt(e1[1])} ${nm1} + ${fmt(P2)} sin θ = 0`, n: 'Squaring and adding the two equations removes θ: (ΣK_x + T u_x)² + (ΣK_y + T u_y)² = P², a quadratic in the unknown magnitude.' });
      if (disc < -1e-12 * P2 * P2) return fail(`No angle works: a force of ${fmt(P2)} ${F} is too small to balance the other forces. It must be at least ${fmt(Math.sqrt(Math.max(0, Kx * Kx + Ky * Ky - Ku * Ku)))} ${F}.`);
      const r = Math.sqrt(Math.max(0, disc)), roots = [-Ku + r, -Ku - r].filter((t) => t >= -1e-9 * P2).map((t) => Math.max(0, t));
      if (!roots.length) return fail(`No solution keeps ${nm1} in tension. Check the directions.`);
      const sols = roots.map((T) => { const rr = [-(Kx + T * e1[0]), -(Ky + T * e1[1])]; return { T, th: ((Math.atan2(rr[1], rr[0]) / DEG) + 360) % 360, rr }; });
      if (sols.length > 1 && Math.abs(sols[0].T - sols[1].T) < 1e-9 * P2) sols.pop();
      const gap = (a) => Math.abs(((a - +u2.ang + 540) % 360) - 180);
      sols.sort((p1, p2) => gap(p1.th) - gap(p2.th));
      T1 = sols[0].T; T2 = P2; th2 = sols[0].th;
      S.add({ t: `Solve for ${nm1}`, f: `${nm1}² + 2(${fmt(Ku)}) ${nm1} + (${fmt(Kx * Kx + Ky * Ky)} − ${fmt(P2 * P2)}) = 0`, r: sols.length > 1 ? `${nm1} = ${fmt(sols[0].T)} ${F} or ${fmt(sols[1].T)} ${F}. Both balance the particle; the one whose angle is nearer the angle entered for ${nm2} (${fmt(+u2.ang)}°) is used, and the other is listed in the results.` : `${nm1} = ${fmt(T1)} ${F}` });
      S.add({ t: `Angle of ${nm2}`, f: 'θ = tan⁻¹ (F_y / F_x) of the force needed to close the force polygon', s: `F_x = ${fmt(sols[0].rr[0])}, F_y = ${fmt(sols[0].rr[1])}`, r: `θ = ${fmt(th2)}° counterclockwise from +x` });
      if (sols.length > 1) alt = { T1: sols[1].T, th: sols[1].th };
    } else {
      const det = e1[0] * e2[1] - e1[1] * e2[0];
      if (Math.abs(det) < 1e-9) return fail('The two unknown forces act along the same line, so they cannot balance a load across that line. Change one of the directions.');
      T1 = (-Kx * e2[1] + Ky * e2[0]) / det; T2 = (-e1[0] * Ky + e1[1] * Kx) / det;
      S.add({ t: 'Sum of forces along x', f: '→+ ΣF_x = 0', s: `${sx === '0' ? '' : sx + ' + '}(${fmt(e1[0])}) ${nm1} + (${fmt(e2[0])}) ${nm2} = 0` });
      S.add({ t: 'Sum of forces along y', f: '+↑ ΣF_y = 0', s: `${sy === '0' ? '' : sy + ' + '}(${fmt(e1[1])}) ${nm1} + (${fmt(e2[1])}) ${nm2} = 0` });
      S.add({ t: 'Solve the two equations', n: 'Solve one equation for one force and substitute into the other.', r: `${nm1} = ${fmt(T1)} ${F}, ${nm2} = ${fmt(T2)} ${F}` });
    }
    const bad = [[u1, T1, nm1], [u2, T2, nm2]].filter(([u, T]) => u.type === 'cable' && T < -1e-9 * Math.max(1, Math.abs(T1), Math.abs(T2)));
    if (bad.length) return fail(bad.map(([u, T, n]) => `${n} comes out as ${fmt(T)} ${F}: a cable cannot push, so the particle cannot be held in equilibrium this way. Change the cable directions.`));
    const rows = [[u1, T1, nm1], [u2, T2, nm2]];
    out.push({ k: `Force ${nm1}`, v: T1, u: F, hl: true }, { k: `Force ${nm2}`, v: T2, u: F, hl: true });
    if (q.how === 'angle') out.push({ k: `Angle of ${nm2} (↺ from +x)`, v: th2, u: '°', hl: true });
    if (alt) out.push({ k: `Second solution: ${nm1}`, v: alt.T1, u: F }, { k: `Second solution: angle of ${nm2}`, v: alt.th, u: '°' });
    rows.forEach(([u, T, n]) => { if (u.type === 'spring') { const s = T / +u.k; S.add({ t: `Stretch of spring ${u.name}`, f: 'F = k s', s: `${fmt(T)} = ${fmt(+u.k)} s`, r: `s = ${fmt(s)} ${Lu}${s < 0 ? ' (compressed)' : ''}` }); out.push({ k: `Stretch of spring ${u.name}`, v: s, u: Lu }); } });
    if (S.list.length < 4) S.add({ t: 'Check', n: 'Substitute the answers back into ΣF_y = 0.', r: `${fmt(Ky + T1 * e1[1] + T2 * Math.sin(th2 * DEG))} ≈ 0` });
    return ok('Particle in equilibrium', out, S, { kind: 'particle', c, K: K.map((k) => ({ name: k.name, v: [k.Fx, k.Fy], F: k.F })), U: [{ name: nm1, v: mul(e1.concat(0), T1).slice(0, 2), F: T1, type: u1.type }, { name: nm2, v: [T2 * Math.cos(th2 * DEG), T2 * Math.sin(th2 * DEG)], F: T2, type: u2.type }] });
  }

  /* ------------------------------------------------------------------ */
  /* Particle in space                                                  */
  /* ------------------------------------------------------------------ */
  function particle3d(st, c) {
    const q = st.p3, { F, Lu } = c, err = [], A = [+q.A.x || 0, +q.A.y || 0, +q.A.z || 0];
    const K = (q.known || []).map((k, i) => {
      if (k.kind === 'mass') { if (!(+k.m > 0)) { err.push(`Load ${i + 1}: the mass must be greater than zero.`); return null; } const W = weight(+k.m, c.U, F); return { name: 'W', v: [0, 0, -W], how: `W = mg = ${fmt(+k.m)}(${fmt(gOf(c.U))}) = ${fmt(W)} ${F}, along −z` }; }
      const r = comp3(k, `Load ${i + 1}`, Lu); if (r.err) { err.push(r.err); return null; } return { name: `P${i + 1}`, v: r.v, how: r.how };
    });
    const cab = (q.cables || []);
    if (cab.length !== 3) err.push('Exactly three cables are needed: three unknown forces for three equations.');
    const dirs = cab.map((cb) => {
      if (cb.by === 'angles') {
        const u = [+cb.al, +cb.be, +cb.ga].map((a) => Math.cos(a * DEG)), s2 = u[0] ** 2 + u[1] ** 2 + u[2] ** 2;
        if (Math.abs(s2 - 1) > 0.002) { err.push(`Cable ${cb.name}: cos²α + cos²β + cos²γ = ${fmt(s2)}, but it must equal 1.`); return null; }
        return { u: mul(u, 1 / Math.sqrt(s2)), how: `u = cos ${fmt(+cb.al)}° i + cos ${fmt(+cb.be)}° j + cos ${fmt(+cb.ga)}° k`, end: null };
      }
      const B = [+cb.x, +cb.y, +cb.z], r = sub(B, A), L = mag(r);
      if (!(L > 0)) { err.push(`Cable ${cb.name}: the anchor is at the particle.`); return null; }
      return { u: mul(r, 1 / L), how: `r = ${vs(r)} ${Lu}, |r| = ${fmt(L)} ${Lu}`, end: B };
    });
    if (err.length) return fail(err);
    const S = Steps(), out = [];
    S.add({ t: 'Each force as a Cartesian vector', n: 'Each cable pulls the particle toward its anchor, along the unit vector u. The tensions are the unknowns.', table: { head: ['Force', 'Direction', 'u_x', 'u_y', 'u_z'], rows: cab.map((cb, i) => [`F_${cb.name}`, dirs[i].how, fmt(dirs[i].u[0]), fmt(dirs[i].u[1]), fmt(dirs[i].u[2])]).concat(K.map((k) => [k.name, k.how, fmt(k.v[0]), fmt(k.v[1]), fmt(k.v[2])])) } });
    const Ks = K.reduce((s, k) => add(s, k.v), [0, 0, 0]);
    const Amat = [0, 1, 2].map((i) => dirs.map((d) => d.u[i])), b = Ks.map((v) => -v);
    ['x', 'y', 'z'].forEach((ax, i) => S.add({ t: `Sum of forces along ${ax}`, f: `ΣF_${ax} = 0`, s: `${cab.map((cb, j) => `(${fmt(Amat[i][j])}) F_${cb.name}`).join(' + ')} ${Ks[i] < 0 ? '−' : '+'} ${fmt(Math.abs(Ks[i]))} = 0` }));
    const sol = linSolve(Amat, b);
    if (!sol.x) return fail('The three cables lie in one plane (or two are parallel), so they cannot hold a load out of that plane. Move one anchor.');
    const T = sol.x;
    S.add({ t: 'Solve the three equations together', r: cab.map((cb, i) => `F_${cb.name} = ${fmt(T[i])} ${F}`).join(', ') });
    const neg = cab.filter((cb, i) => T[i] < -1e-9 * Math.max(...T.map(Math.abs)));
    if (neg.length) return fail(neg.map((cb) => `Cable ${cb.name} would need to push (${fmt(T[cab.indexOf(cb)])} ${F}). A cable can only pull, so these cables cannot hold the load in this position.`));
    cab.forEach((cb, i) => out.push({ k: `Tension F_${cb.name}`, v: T[i], u: F, hl: true }));
    out.push({ k: 'Load at the particle (magnitude)', v: mag(Ks), u: F });
    if (q.ae && q.ae.use) {
      // cable stresses and elongations, then the displacement of the particle from −u_i·Δ = δ_i
      const U = c.U, sl = U.id === 'US' ? 'in.' : 'mm', AU = U.id === 'US' ? 'in²' : 'mm²';
      const rows = [], Jm = [], dl = [];
      for (let i = 0; i < cab.length; i++) {
        const cb = cab[i], d = dirs[i]; if (!d.end) return fail(`Cable ${cb.name}: give its anchor point to find its stretch.`);
        const Lc = mag(sub(d.end, A)), Ar = +cb.d > 0 ? (Math.PI * cb.d * cb.d) / 4 : +cb.A > 0 ? +cb.A : +q.ae.A, E = +cb.E > 0 ? +cb.E : +q.ae.E;
        if (!(Ar > 0 && E > 0)) return fail('Enter the cable areas (or diameters) and E.');
        const sg = U.id === 'US' ? Core.convert(T[i], F, 'kip') / Ar : Core.convert(T[i], F, 'N') / Ar, eps = U.id === 'US' ? sg / E : sg / (E * 1000), del = eps * Core.convert(Lc, Lu, sl);
        rows.push([cb.name, fmt(Ar), fmt(sg), fmt(eps), fmt(Core.convert(Lc, Lu, sl)), fmt(del)]);
        out.push({ k: `Stress in cable ${cb.name}`, v: sg, u: U.stress }, { k: `Elongation of cable ${cb.name}`, v: del, u: sl });
        Jm.push(d.u.map((v) => -v)); dl.push(del);
      }
      S.add({ t: 'Cable stresses and elongations', f: 'σ = T/A;  ε = σ/E;  δ = εL', table: { head: ['Cable', `A (${AU})`, `σ (${U.stress})`, 'ε', `L (${sl})`, `δ (${sl})`], rows } });
      const ds = linSolve(Jm, dl);
      if (ds.x) {
        S.add({ t: 'Displacement of the particle', n: 'Each cable gets longer by the part of the particle\'s displacement Δ along the cable, away from its anchor: −u_i · Δ = δ_i (small displacements).', f: '−u_i · Δ = δ_i', r: `Δ = (${ds.x.map((v) => fmt(v)).join(', ')}) ${sl}` });
        ['x', 'y', 'z'].forEach((ax, i) => out.push({ k: `Displacement of the particle, ${ax}`, v: ds.x[i], u: sl }));
        out.push({ k: 'Displacement of the particle, horizontal', v: Math.hypot(ds.x[0], ds.x[1]), u: sl }, { k: 'Displacement of the particle, vertical', v: ds.x[2], u: sl });
      }
    }
    return ok('Particle in equilibrium', out, S, { kind: 'particle3d', c, A, K: K.map((k) => ({ name: k.name, v: k.v })), cables: cab.map((cb, i) => ({ name: cb.name, u: dirs[i].u, end: dirs[i].end, T: T[i] })) });
  }
  const vs = (a) => `{${a.map((v, i) => (i === 0 ? fmt(v) : (v < 0 ? ' − ' : ' + ') + fmt(Math.abs(v))) + 'ijk'[i]).join('')}}`;

  /* ------------------------------------------------------------------ */
  /* Rigid body in two dimensions                                       */
  /* ------------------------------------------------------------------ */
  const LET = 'ABCDEFGH';
  /** Unknown reactions of each support, Hibbeler Table 5-1. ang is the direction of a roller's normal force, or of a cable or link. */
  function unknowns(sups, err) {
    const U = [];
    sups.forEach((sp, i) => {
      const L = sp.name || LET[i], p = [+sp.x, +sp.y];
      if (!isFinite(p[0]) || !isFinite(p[1])) { err.push(`Support ${L}: enter its position.`); return; }
      const a = (+sp.ang || 0) * DEG, d = [Math.cos(a), Math.sin(a)];
      if (sp.type === 'pin') U.push({ name: `${L}_x`, sup: i, p, d: [1, 0] }, { name: `${L}_y`, sup: i, p, d: [0, 1] });
      else if (sp.type === 'fixed') U.push({ name: `${L}_x`, sup: i, p, d: [1, 0] }, { name: `${L}_y`, sup: i, p, d: [0, 1] }, { name: `M_${L}`, sup: i, p, m: true });
      else if (sp.type === 'roller') U.push({ name: `N_${L}`, sup: i, p, d, push: true });
      else if (sp.type === 'cable') U.push({ name: `T_${L}`, sup: i, p, d, pull: true });
      else U.push({ name: `F_${L}`, sup: i, p, d });
    });
    return U;
  }
  const crossz = (r, d) => r[0] * d[1] - r[1] * d[0];
  /** Coefficients of one unknown in ΣFx, ΣFy and ΣM about point c. */
  const coef = (u, eq) => (eq.kind === 'x' ? (u.m ? 0 : u.d[0]) : eq.kind === 'y' ? (u.m ? 0 : u.d[1]) : u.m ? 1 : crossz([u.p[0] - eq.c[0], u.p[1] - eq.c[1]], u.d));

  function rigid(st, c) {
    const q = st.rb, { F, Lu, FL } = c, err = [];
    const sups = q.supports || [];
    if (!sups.length) err.push('Add at least one support.');
    const unk = unknowns(sups, err);
    const loads = (q.loads || []).map((f, i) => { const r = comp2(f, `Force ${i + 1}`); if (r.err) { err.push(r.err); return null; } if (!isFinite(+f.x) || !isFinite(+f.y)) err.push(`Force ${i + 1}: enter where it acts.`); return Object.assign(r, { p: [+f.x, +f.y], name: `P${i + 1}` }); });
    const cps = (q.couples || []).map((m) => (m.dir === 'ccw' ? 1 : -1) * Math.abs(+m.M || 0));
    (q.dists || []).forEach((d, i) => { if (!(+d.x2 > +d.x1)) err.push(`Distributed load ${i + 1}: x₂ must be greater than x₁.`); });
    if (err.length) return fail(err);
    // distributed loads (vertical, along a horizontal line) become their resultants
    (q.dists || []).forEach((d, i) => {
      const L = d.x2 - d.x1, w1 = +d.w1, w2 = +d.w2, R = ((w1 + w2) / 2) * L;
      if (!R) return;
      const xb = d.x1 + (w1 + 2 * w2 === 0 ? L / 2 : (L * (w1 + 2 * w2)) / (3 * (w1 + w2)));
      loads.push({ Fx: 0, Fy: -R, F: Math.abs(R), p: [xb, +d.y || 0], name: `R${i + 1}`, how: `resultant of the distributed load: ½(${fmt(w1)} + ${fmt(w2)})(${fmt(L)}) = ${fmt(R)} ${F} at x = ${fmt(xb)} ${Lu}`, dist: true });
    });
    const S = Steps(), out = [], n = unk.length;
    S.add({ t: 'Free-body diagram and unknowns', n: 'Each support is replaced by the reactions it can give (Hibbeler Table 5-1): a roller gives one force normal to its surface, a pin two components, a fixed support two components and a couple, a cable a pull along the cable, and a link a force along the link. Reactions are assumed positive in the directions shown; a negative answer means the opposite direction.',
      table: { head: ['Unknown', 'Acts at', 'Direction'], rows: unk.map((u) => [u.name, `(${fmt(u.p[0])}, ${fmt(u.p[1])}) ${Lu}`, u.m ? '↺ couple' : `${fmt(((Math.atan2(u.d[1], u.d[0]) / DEG) + 360) % 360)}° from +x`]) } });
    if (loads.some((l) => l.dist)) S.add({ t: 'Distributed loads', n: 'Each distributed load is replaced by its resultant, acting through the centroid of its load diagram.', table: { head: ['Load', 'Resultant'], rows: loads.filter((l) => l.dist).map((l) => [l.name, l.how]) } });
    // equilibrium equations: A x = b for the unknown vector
    const Kx = loads.reduce((s, l) => s + l.Fx, 0), Ky = loads.reduce((s, l) => s + l.Fy, 0);
    const Mk = (cpt) => loads.reduce((s, l) => s + crossz([l.p[0] - cpt[0], l.p[1] - cpt[1]], [l.Fx, l.Fy]), 0) + cps.reduce((s, v) => s + v, 0);
    const O = [0, 0];
    const Arows = [unk.map((u) => coef(u, { kind: 'x' })), unk.map((u) => coef(u, { kind: 'y' })), unk.map((u) => coef(u, { kind: 'm', c: O }))], brows = [-Kx, -Ky, -Mk(O)];
    const scale = Math.max(1, ...loads.map((l) => l.F), ...cps.map(Math.abs));
    const sol = linSolve(Arows, brows);
    // determinacy
    let det;
    if (sol.rank < n) det = { cls: 'err', text: n > 3 ? 'Statically indeterminate' : 'Improperly constrained' };
    else if (!sol.consistent) det = { cls: 'err', text: 'Partially constrained' };
    else det = n < 3 ? { cls: 'warn', text: 'Partially constrained' } : { cls: 'ok', text: 'Statically determinate' };
    if (n > 3) {
      S.add({ t: 'Determinacy', r: `${n} unknown reactions but only 3 equations of equilibrium` });
      return Object.assign(fail(`Statically indeterminate: there are ${n} unknown reactions and only 3 equilibrium equations. Remove a support (or change a pin to a roller) to make the body determinate.`), { det });
    }
    if (sol.rank < n) {
      const par = unk.filter((u) => !u.m).every((u, i, a) => Math.abs(crossz(u.d, a[0].d)) < 1e-9);
      return Object.assign(fail(`Improperly constrained: the ${n} reactions ${par ? 'are all parallel' : 'all pass through one point'}, so they cannot resist ${par ? 'a force across their direction' : 'a moment about that point'}. The equations of equilibrium cannot be satisfied for every load. Change the direction or position of a support.`), { det });
    }
    if (!sol.consistent) return Object.assign(fail(`Partially constrained: with only ${n} reaction${n === 1 ? '' : 's'} the body cannot resist these loads, so it would move. Add a support.`), { det });
    const x = sol.x.map((v) => (Math.abs(v) < 1e-9 * scale ? 0 : v));
    // book-style order: equations that each bring in one new unknown, moments first
    const cands = [];
    sups.forEach((sp) => cands.push([+sp.x, +sp.y]));
    for (let i = 0; i < unk.length; i++) for (let j = i + 1; j < unk.length; j++) {
      const a = unk[i], b = unk[j]; if (a.m || b.m) continue;
      const den = crossz(a.d, b.d); if (Math.abs(den) < 1e-9) continue;
      const t = crossz([b.p[0] - a.p[0], b.p[1] - a.p[1]], b.d) / den; cands.push([a.p[0] + a.d[0] * t, a.p[1] + a.d[1] * t]);
    }
    const eqs = cands.map((cp) => ({ kind: 'm', c: cp })).concat([{ kind: 'x' }, { kind: 'y' }]);
    const solved = new Set(), used = [];
    let guard = 0;
    while (solved.size < n && guard++ < 10) {
      const pick = eqs.find((e) => !used.includes(e) && unk.filter((u, i) => !solved.has(i) && Math.abs(coef(u, e)) > 1e-9).length === 1);
      if (!pick) break;
      used.push(pick);
      const i = unk.findIndex((u, k) => !solved.has(k) && Math.abs(coef(u, pick)) > 1e-9);
      const terms = unk.map((u, k) => ({ u, k, a: coef(u, pick) })).filter((t) => Math.abs(t.a) > 1e-9);
      const kv = pick.kind === 'x' ? Kx : pick.kind === 'y' ? Ky : Mk(pick.c);
      const lhs = terms.map((t) => (t.k === i ? `(${fmt(t.a)}) ${t.u.name}` : `(${fmt(t.a)})(${fmt(x[t.k])})`)).join(' + ');
      const where = pick.kind === 'm' ? (sups.findIndex((sp) => Math.abs(sp.x - pick.c[0]) < 1e-9 && Math.abs(sp.y - pick.c[1]) < 1e-9)) : -1;
      S.add({ t: pick.kind === 'x' ? 'Sum of forces along x' : pick.kind === 'y' ? 'Sum of forces along y' : `Moments about ${where >= 0 ? 'point ' + (sups[where].name || LET[where]) : `(${fmt(pick.c[0])}, ${fmt(pick.c[1])}) ${Lu}, where the lines of two unknowns meet`}`,
        f: pick.kind === 'x' ? '→+ ΣF_x = 0' : pick.kind === 'y' ? '+↑ ΣF_y = 0' : '↺+ ΣM = 0',
        n: pick.kind === 'm' ? 'This point removes every unknown except one from the equation.' : undefined,
        s: `${lhs}${Math.abs(kv) > 1e-12 * scale ? (kv < 0 ? ' − ' : ' + ') + fmt(Math.abs(kv)) : ''} = 0`, r: `${unk[i].name} = ${fmt(x[i])} ${unk[i].m ? FL : F}` });
      solved.add(i);
    }
    if (solved.size < n) S.add({ t: 'Solve the equations together', f: '→+ ΣF_x = 0;  +↑ ΣF_y = 0;  ↺+ ΣM_O = 0', n: 'No single equation isolates one unknown here, so the three equations are solved simultaneously.', r: unk.map((u, i) => `${u.name} = ${fmt(x[i])} ${u.m ? FL : F}`).join(', ') });
    // check with a moment about another point
    const chk = [cands[0][0] + 1.234, cands[0][1] - 0.567], res = unk.reduce((s, u, i) => s + coef(u, { kind: 'm', c: chk }) * x[i], 0) + Mk(chk);
    S.add({ t: 'Check', n: 'Moments about any other point must also add to zero.', r: `ΣM = ${fmt(Math.abs(res) < 1e-9 * scale * 10 ? 0 : res)} ≈ 0` });
    const warn = [];
    unk.forEach((u, i) => {
      if (u.pull && x[i] < -1e-9 * scale) warn.push(`${u.name} comes out negative: the cable would have to push, so it would go slack. A cable cannot hold this body in this position.`);
      if (u.push && x[i] < -1e-9 * scale) warn.push(`${u.name} comes out negative: a roller can only push, so the body would lift off at ${u.name.slice(2)}.`);
    });
    if (n < 3) warn.push('Partially constrained: these supports hold the body only because the loads happen to have no component they cannot resist.');
    const tf = unk.filter((u) => !u.m).length;
    if (n === 2 && tf === 2 && !loads.length && cps.length === 0) warn.push('No loads: every reaction is zero.');
    unk.forEach((u, i) => out.push({ k: `${u.name}${u.m ? ' (↺ positive)' : ''}`, v: x[i], u: u.m ? FL : F, hl: true }));
    // resultant reaction at pins
    sups.forEach((sp, j) => { if (sp.type === 'pin' || sp.type === 'fixed') { const Lj = sp.name || LET[j], ix = unk.findIndex((u) => u.name === `${Lj}_x`), iy = ix + 1; out.push({ k: `Resultant at ${Lj}, F_${Lj}`, v: Math.hypot(x[ix], x[iy]), u: F }); } });
    // two-force and three-force member notes
    const nForcesPts = new Set(loads.map((l) => l.p.join(',')).concat(sups.map((sp) => `${sp.x},${sp.y}`)));
    if (!cps.length && nForcesPts.size === 2 && sups.length + loads.length >= 2) S.add({ t: 'Two-force member', n: 'Forces act at only two points and there is no couple, so the two resultant forces must be equal, opposite and collinear, along the line joining those points.' });
    else if (!cps.length && nForcesPts.size === 3 && sups.every((sp) => sp.type !== 'fixed')) S.add({ t: 'Three-force member', n: 'Forces act at only three points and there is no couple, so their lines of action meet at one point (or are parallel).' });
    return ok(det.text, out, S, { kind: 'rigid', c, outline: (q.outline || []).map((p) => [+p.x, +p.y]), sups: sups.map((sp, i) => ({ type: sp.type, p: [+sp.x, +sp.y], ang: +sp.ang || 0, L: sp.name || LET[i] })), unk: unk.map((u, i) => ({ name: u.name, p: u.p, d: u.d, m: !!u.m, v: x[i], type: u.sup != null && sups[u.sup] ? sups[u.sup].type : '' })), loads: loads.map((l) => ({ p: l.p, v: [l.Fx, l.Fy], F: l.F, dist: !!l.dist, name: l.name })), dists: (q.dists || []).map((d) => ({ x1: +d.x1, x2: +d.x2, y: +d.y || 0, w1: +d.w1, w2: +d.w2 })), couples: (q.couples || []).map((m, i) => ({ M: cps[i], p: [+m.x || 0, +m.y || 0] })) }, warn, det.cls === 'warn' ? 'warn' : 'ok');
  }


  /* ------------------------------------------------------------------ */
  /* Rigid body in three dimensions                                     */
  /* ------------------------------------------------------------------ */
  const AXI = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const perp = (ax) => ['x', 'y', 'z'].filter((k) => k !== ax);
  const S3 = {
    ball: 'ball-and-socket joint', cable: 'cable', smooth: 'smooth surface or roller', link: 'short link or strut', journal: 'journal bearing (forces only)', journalM: 'journal bearing with couple moments',
    thrust: 'thrust bearing, hinge or pin (forces only)', thrustM: 'thrust bearing, hinge or pin with couple moments', collar: 'collar on a square rod', fixed: 'fixed support',
  };

  /* ------------------------------------------------------------------ */
  /* Frames, machines and compound beams (6.6)                          */
  /* ------------------------------------------------------------------ */
  /**
   * N, V and M at a point of a member: the free body runs from the member's first point to the cut. On the cut face
   * of that part, N is along the member's tangent (tension +), V along its right-hand normal (Hibbeler: down on the
   * right face of a horizontal member) and M counterclockwise. A circular member uses the tangent of its arc.
   */
  function cutAt(q, P, idx, Mb, unk, S, out, c) {
    const ct = q.cut; if (!ct || !ct.on) return null;
    const k = Mb.findIndex((m) => m.name === ct.mem); if (k < 0) return { err: ['Cut: pick the member.'] };
    const m = Mb[k], pi = idx[ct.at], ci = m.pts.indexOf(pi);
    if (ci <= 0 || ci >= m.pts.length - 1) return { err: ['Cut: pick a point of the member between its first and last points.'] };
    const C0 = [P[pi].x, P[pi].y];
    const at = (p) => m.pts.slice(0, ci).some((j) => Math.hypot(P[j].x - p[0], P[j].y - p[1]) < 1e-9 * (1 + Math.hypot(p[0], p[1])));
    let Fx = 0, Fy = 0, Mo = 0;
    const rows = [];
    m.loads.forEach((l) => { if (l.dist || !at(l.p)) return; Fx += l.Fx; Fy += l.Fy; Mo += crossz([l.p[0] - C0[0], l.p[1] - C0[1]], [l.Fx, l.Fy]); rows.push([l.name || 'load', fmt(l.Fx), fmt(l.Fy)]); });
    m.cps.forEach((cp) => { Mo += cp; });
    if (m.loads.some((l) => l.dist)) S.add({ t: 'Note on the cut', n: 'Distributed loads on the cut member are not split at the cut; put them on separate members.' });
    unk.forEach((u) => { const sg = u.on.reduce((s2, [mk, g]) => s2 + (mk === k ? g : 0), 0); if (!sg || !at(u.p)) return; if (u.m) { Mo += sg * u.v; rows.push([u.name, '–', `M = ${fmt(sg * u.v)}`]); return; } const fx = sg * u.v * u.d[0], fy = sg * u.v * u.d[1]; Fx += fx; Fy += fy; Mo += crossz([u.p[0] - C0[0], u.p[1] - C0[1]], [fx, fy]); rows.push([u.name, fmt(fx), fmt(fy)]); });
    let t;
    if (m.arc) { const r = [C0[0] - m.arc[0], C0[1] - m.arc[1]], nx = P[m.pts[ci + 1]]; t = [-r[1], r[0]]; const L = Math.hypot(t[0], t[1]); t = [t[0] / L, t[1] / L]; if (t[0] * (nx.x - C0[0]) + t[1] * (nx.y - C0[1]) < 0) t = [-t[0], -t[1]]; }
    else { const a = P[m.pts[ci - 1]], b = P[m.pts[ci + 1]], L = Math.hypot(b.x - a.x, b.y - a.y); t = [(b.x - a.x) / L, (b.y - a.y) / L]; }
    const nR = [t[1], -t[0]], N = -(Fx * t[0] + Fy * t[1]), V = -(Fx * nR[0] + Fy * nR[1]), M = -Mo;
    S.add({ t: `Internal loadings at ${P[pi].name} on ${m.name}`, n: `Free-body diagram of ${m.name} from ${P[m.pts[0]].name} to the cut at ${P[pi].name} (a load exactly at the cut is left on the other part). On the cut face, N acts along the member (tension +), V along the right-hand normal of the tangent (down on the right face of a horizontal member) and M counterclockwise (Hibbeler's convention).${m.arc ? ' The member is a circular arc, so the tangent is perpendicular to the radius to the cut.' : ''}`,
      f: 'ΣF_t = 0, ΣF_n = 0, ΣM_cut = 0', table: { head: ['Force on the part', `F_x (${c.F})`, `F_y (${c.F})`], rows }, r: `N = ${fmt(N)} ${c.F};  V = ${fmt(V)} ${c.F};  M = ${fmt(M)} ${c.FL}` });
    out.push({ k: 'Normal force at the cut N', v: N, u: c.F, hl: true }, { k: 'Shear at the cut V', v: V, u: c.F, hl: true }, { k: 'Bending moment at the cut M', v: M, u: c.FL, hl: true });
    const sc = ct.sec || {}, us = c.U.id === 'US', sl = us ? 'in.' : 'mm', sU = us ? 'ksi' : 'MPa';
    let A = 0, I = 0, cc = 0, tf = 0, nm = '';
    if (sc.kind === 'tube' && +sc.do > 0 && +sc.t > 0) { const di = sc.do - 2 * sc.t; A = (Math.PI / 4) * (sc.do ** 2 - di ** 2); I = (Math.PI / 64) * (sc.do ** 4 - di ** 4); cc = sc.do / 2; tf = 2; nm = `tube ${fmt(+sc.do)} × ${fmt(+sc.t)}`; }
    else if (sc.kind === 'solid' && +sc.d > 0) { A = (Math.PI / 4) * sc.d ** 2; I = (Math.PI / 64) * sc.d ** 4; cc = sc.d / 2; tf = 4 / 3; nm = `solid round ${fmt(+sc.d)}`; }
    else if (sc.kind === 'rect' && +sc.b > 0 && +sc.h > 0) { A = sc.b * sc.h; I = (sc.b * sc.h ** 3) / 12; cc = sc.h / 2; tf = 1.5; nm = `rectangle ${fmt(+sc.b)} × ${fmt(+sc.h)}`; }
    if (A > 0) {
      const Nf = Core.convert(N, c.F, us ? 'kip' : 'N'), Vf = Core.convert(V, c.F, us ? 'kip' : 'N'), Mf = Core.convert(M, c.FL, us ? 'kip·in.' : 'N·mm');
      const sa = Nf / A, sb = (Math.abs(Mf) * cc) / I, tv = (tf * Math.abs(Vf)) / A;
      S.add({ t: 'Stresses at the cut', n: `Section: ${nm} ${sl}; A = ${fmt(A)} ${sl}², I = ${fmt(I)} ${sl}⁴.`, f: `σ = N/A;  σ_b = Mc/I;  τ = ${tf === 2 ? '2V/A (thin tube)' : tf === 1.5 ? '1.5V/A' : '4V/(3A)'}`, r: `σ = ${fmt(sa)} ${sU};  σ_b = ${fmt(sb)} ${sU};  τ = ${fmt(tv)} ${sU};  largest normal stress |N/A| + Mc/I = ${fmt(Math.abs(sa) + sb)} ${sU}` });
      out.push({ k: 'Axial stress at the cut', v: sa, u: sU }, { k: 'Bending stress at the cut', v: sb, u: sU }, { k: 'Shear stress at the cut', v: tv, u: sU }, { k: 'Largest normal stress at the cut', v: Math.abs(sa) + sb, u: sU });
    }
    return { pt: pi, k, N, V, M, t };
  }

  function frame(st, c) {
    const q = st.fm, { F, Lu, FL } = c, err = [], idx = {};
    const P = (q.points || []).map((p, i) => {
      const name = String(p.name || '').trim() || LET[i];
      if (idx[name] !== undefined) err.push(`Two points are named ${name}.`);
      idx[name] = i;
      if (!isFinite(+p.x) || !isFinite(+p.y)) err.push(`Point ${name}: enter its coordinates.`);
      return { name, x: +p.x, y: +p.y, rest: p.rest === '' || p.rest === undefined || p.rest === null ? null : +p.rest };
    });
    const Mb = (q.members || []).map((m, i) => {
      const nm = String(m.name || '').trim() || `M${i + 1}`, pts = String(m.pts || '').trim().split(/[\s,]+/).filter(Boolean);
      const ix = pts.map((t) => { if (idx[t] === undefined) err.push(`Member ${nm}: there is no point ${t}.`); return idx[t]; });
      if (pts.length < 2) err.push(`Member ${nm}: list at least two of its points.`);
      return { name: nm, pts: ix, loads: [], cps: [], arc: m.arc === true || m.arc === 'true' ? [+m.cx, +m.cy] : null };
    });
    if (Mb.length < 1) err.push('Add the members.');
    if (err.length) return fail([...new Set(err)]);
    const memOf = (ptName, memName, what) => {
      const pi = idx[ptName]; if (pi === undefined) { err.push(`${what}: there is no point ${ptName}.`); return null; }
      if (memName) { const k = Mb.findIndex((m) => m.name === memName); if (k < 0) { err.push(`${what}: there is no member ${memName}.`); return null; } if (!Mb[k].pts.includes(pi)) { err.push(`${what}: point ${ptName} is not on member ${memName}.`); return null; } return k; }
      const k = Mb.findIndex((m) => m.pts.includes(pi)); if (k < 0) { err.push(`${what}: point ${ptName} is not on any member.`); return null; } return k;
    };
    // unknowns: support reactions, then the pin forces at points shared by two or more members
    const sups = (q.supports || []).map((sp, i) => ({ name: sp.at, type: sp.type, mu: +sp.mu || 0, x: P[idx[sp.at]] ? P[idx[sp.at]].x : NaN, y: P[idx[sp.at]] ? P[idx[sp.at]].y : NaN, ang: sp.ang, mem: memOf(sp.at, sp.mem, `Support ${i + 1}`) }));
    if (!sups.length) err.push('Add the supports.');
    // a rough support takes a normal force and a friction force (like a pin), with |F| ≤ μN
    const unk = unknowns(sups.map((sp) => (sp.type === 'rough' ? Object.assign({}, sp, { type: 'pin' }) : sp)), err);
    unk.forEach((u) => { u.on = [[sups[u.sup].mem, 1]]; u.kind = 'support'; });
    const pins = [];
    P.forEach((p, i) => {
      const ms = Mb.map((m, k) => k).filter((k) => Mb[k].pts.includes(i));
      if (ms.length < 2) return;
      pins.push({ pt: i, ms });
      if (p.rest !== null && isFinite(p.rest) && ms.length === 2) {
        // one member only rests on the other (smooth): the force there acts along the normal
        const a = p.rest * DEG;
        unk.push({ name: `${p.name}_n`, p: [p.x, p.y], d: [Math.cos(a), Math.sin(a)], on: [[ms[1], 1], [ms[0], -1]], kind: 'pin', pin: i, mk: ms[1], m0: ms[0], rest: true });
        return;
      }
      ms.slice(1).forEach((k) => {
        const tag = ms.length > 2 ? ` (on ${Mb[k].name})` : '';
        [['x', [1, 0]], ['y', [0, 1]]].forEach(([a, d]) => unk.push({ name: `${p.name}_${a}${tag}`, p: [p.x, p.y], d, on: [[k, 1], [ms[0], -1]], kind: 'pin', pin: i, mk: k, m0: ms[0] }));
      });
    });
    (q.loads || []).forEach((f, i) => {
      const k = memOf(f.at, f.mem, `Load ${i + 1}`); if (k === null) return;
      const r = comp2(f, `Load ${i + 1}`); if (r.err) { err.push(r.err); return; }
      const p = P[idx[f.at]]; Mb[k].loads.push({ Fx: r.Fx, Fy: r.Fy, F: r.F, p: [p.x, p.y], at: f.at, name: `P${i + 1}` });
    });
    (q.couples || []).forEach((m, i) => {
      const k = Mb.findIndex((b) => b.name === m.mem); if (k < 0) { err.push(`Couple ${i + 1}: pick its member.`); return; }
      Mb[k].cps.push((m.dir === 'ccw' ? 1 : -1) * Math.abs(+m.M || 0));
    });
    const dists = [];
    (q.dists || []).forEach((d, i) => {
      const k = Mb.findIndex((b) => b.name === d.mem); if (k < 0) { err.push(`Distributed load ${i + 1}: pick its member.`); return; }
      const a = P[idx[d.from]], b = P[idx[d.to]]; if (!a || !b) { err.push(`Distributed load ${i + 1}: pick the points where it starts and ends.`); return; }
      const dir = d.dir || 'vertical';
      // pressure helper: w = p × coefficient × spacing (a negative coefficient is suction)
      let w1 = +d.w1, w2 = +d.w2, how0 = '';
      const cf = d.coef === undefined || d.coef === '' ? 1 : +d.coef;
      if (+d.p) { w1 = w2 = +d.p * cf * (+d.spacing || 1); how0 = `w = p × c × s = ${fmt(+d.p)} × ${fmt(cf)} × ${fmt(+d.spacing || 1)} = ${fmt(w1)} ${F}/${Lu}; `; }
      if (dir === 'vertical') {
        const L = Math.abs(b.x - a.x); if (!(L > 0)) { err.push(`Distributed load ${i + 1}: its two points must be at different x (the load is vertical, per horizontal length).`); return; }
        const R = ((w1 + w2) / 2) * L, x1 = Math.min(a.x, b.x), wl = a.x < b.x ? w1 : w2, wr = a.x < b.x ? w2 : w1;
        const xb = x1 + (wl + wr === 0 ? L / 2 : (L * (wl + 2 * wr)) / (3 * (wl + wr))), t = (xb - a.x) / (b.x - a.x), yb = a.y + t * (b.y - a.y);
        if (R) Mb[k].loads.push({ Fx: 0, Fy: -R, F: Math.abs(R), p: [xb, yb], name: `R${i + 1}`, dist: true, how: `${how0}½(${fmt(w1)} + ${fmt(w2)})(${fmt(L)}) = ${fmt(R)} ${F} at x = ${fmt(xb)} ${Lu}` });
        dists.push({ k, a: [a.x, a.y], b: [b.x, b.y], w1, w2 });
        return;
      }
      // along the member (normal or at an angle), or horizontal per vertical length
      const Ls = Math.hypot(b.x - a.x, b.y - a.y);
      if (!(Ls > 0)) { err.push(`Distributed load ${i + 1}: its two points are the same.`); return; }
      const t = [(b.x - a.x) / Ls, (b.y - a.y) / Ls];
      let len = Ls, u;
      if (dir === 'normal') { const sg = d.side === 'left' ? -1 : 1; u = [sg * t[1], -sg * t[0]]; }
      else if (dir === 'horizontal') { len = Math.abs(b.y - a.y); u = [1, 0]; if (!(len > 0)) { err.push(`Distributed load ${i + 1}: a horizontal load per height needs points at different heights.`); return; } }
      else { const an = (+d.ang || 0) * DEG; u = [Math.cos(an), Math.sin(an)]; }
      const R = ((w1 + w2) / 2) * len, fr = w1 + w2 === 0 ? 0.5 : (w1 + 2 * w2) / (3 * (w1 + w2)), pc = [a.x + fr * (b.x - a.x), a.y + fr * (b.y - a.y)];
      if (R) Mb[k].loads.push({ Fx: R * u[0], Fy: R * u[1], F: Math.abs(R), p: pc, name: `R${i + 1}`, dist: true, how: `${how0}½(${fmt(w1)} + ${fmt(w2)})(${fmt(len)}) = ${fmt(R)} ${F}${dir === 'normal' ? ' normal to the member' : dir === 'horizontal' ? ' horizontal (per vertical length)' : ` at ${fmt(+d.ang || 0)}°`}: R_x = ${fmt(R * u[0])}, R_y = ${fmt(R * u[1])} at (${fmt(pc[0])}, ${fmt(pc[1])})` });
      dists.push({ k, a: [a.x, a.y], b: [b.x, b.y], w1, w2, u });
    });
    if (err.length) return fail([...new Set(err)]);
    const nm = Mb.length, n = unk.length, S = Steps(), out = [], warn = [];
    // two-force members: two points, no loads or couples on them, and no support at an end
    Mb.forEach((m) => { m.two = m.pts.length === 2 && !m.loads.length && !m.cps.length && !sups.some((sp) => sp.mem === Mb.indexOf(m) && sp.type === 'fixed'); });
    S.add({ t: 'Members and connections', n: 'The frame is taken apart into its members. Where two members share a point they are joined by a pin, which pushes on one member with components (P_x, P_y) and on the other with the equal and opposite components (Newton\'s third law). A member with only two pins and no load on it is a two-force member: its two forces act along the line joining the pins.',
      table: { head: ['Member', 'Points', 'Note'], rows: Mb.map((m) => [m.name, m.pts.map((i) => P[i].name).join(', '), m.two ? 'two-force member' : `${m.loads.length} load${m.loads.length === 1 ? '' : 's'}${m.cps.length ? `, ${m.cps.length} couple${m.cps.length > 1 ? 's' : ''}` : ''}`]) } });
    if (Mb.some((m) => m.loads.some((l) => l.dist))) S.add({ t: 'Distributed loads', n: 'Each is replaced by its resultant on the member it acts on.', table: { head: ['Member', 'Load', 'Resultant'], rows: [].concat(...Mb.map((m) => m.loads.filter((l) => l.dist).map((l) => [m.name, l.name, l.how]))) } });
    S.add({ t: 'Unknowns and equations', f: 'unknowns = 3 × (number of members)', s: `${n} unknowns (${unk.filter((u) => u.kind === 'support').length} support reactions and ${unk.filter((u) => u.kind === 'pin').length} pin components);  3 × ${nm} = ${3 * nm} equations` });
    const rough = sups.map((sp, i) => i).filter((i) => sups[i].type === 'rough');
    if (n > 3 * nm && !(n === 3 * nm + 1 && rough.length)) return fail(`Statically indeterminate: ${n} unknowns but only ${3 * nm} equations (three for each member). Remove a support or change a pin support to a roller.`);
    if (n < 3 * nm) return fail(`The frame can move: only ${n} unknowns for ${3 * nm} equations. It needs more supports, or the members are joined so that they form a mechanism.`);
    const A = [], b = [];
    Mb.forEach((m, k) => {
      const O = [P[m.pts[0]].x, P[m.pts[0]].y];
      [{ kind: 'x' }, { kind: 'y' }, { kind: 'm', c: O }].forEach((eq) => {
        A.push(unk.map((u) => u.on.reduce((s2, [mk, sg]) => s2 + (mk === k ? sg * coef(u, eq) : 0), 0)));
        const kv = eq.kind === 'x' ? m.loads.reduce((s2, l) => s2 + l.Fx, 0) : eq.kind === 'y' ? m.loads.reduce((s2, l) => s2 + l.Fy, 0) : m.loads.reduce((s2, l) => s2 + crossz([l.p[0] - O[0], l.p[1] - O[1]], [l.Fx, l.Fy]), 0) + m.cps.reduce((s2, v) => s2 + v, 0);
        b.push(-kv);
      });
    });
    let sol = linSolve(A, b), slip = null;
    if (n === 3 * nm + 1 && rough.length) {
      // one more unknown than equations: friction at one rough support is at its limit F = μN; keep the choice that the others can carry
      const fx = (i) => unk.findIndex((u) => u.sup === i && u.kind === 'support' && u.d && u.d[0] === 1), fy = (i) => unk.findIndex((u) => u.sup === i && u.kind === 'support' && u.d && u.d[1] === 1);
      sol = null;
      // friction resists the feet spreading: try it pointing toward the other rough supports first
      const inward = (i) => { const o = rough.filter((k2) => k2 !== i), xm = o.length ? o.reduce((a2, k2) => a2 + sups[k2].x, 0) / o.length : sups[i].x; return xm >= sups[i].x ? [1, -1] : [-1, 1]; };
      for (const i of rough) for (const sg of inward(i)) {
        if (sol) break;
        const row = unk.map((u, j) => (j === fx(i) ? 1 : j === fy(i) ? -sg * sups[i].mu : 0)), r = linSolve(A.concat([row]), b.concat([0]));
        if (!r.x || r.rank < n) continue;
        const okF = rough.every((k) => { const X = r.x[fx(k)], Y = r.x[fy(k)]; return Y >= -1e-9 && Math.abs(X) <= sups[k].mu * Y * (1 + 1e-9) + 1e-9; });
        if (okF) { sol = r; slip = { i, sg }; }
      }
      if (!sol) return fail('The rough supports cannot hold the frame: friction would have to be larger than μN everywhere.');
    }
    if (sol.rank < n || !sol.x) return fail('The supports and pins are arranged so that the frame (or one of its members) can still move: for example, three pins in a line, or supports whose reactions are all parallel. Change a support or a connection.');
    const scale = Math.max(1, ...[].concat(...Mb.map((m) => m.loads.map((l) => l.F))));
    const x = sol.x.map((v) => (Math.abs(v) < 1e-9 * scale ? 0 : v));
    unk.forEach((u, i) => (u.v = x[i]));
    // book-style steps: each member's free-body diagram with its three equations
    const order = Mb.map((m, k) => k).sort((a, b2) => (Mb[b2].two ? 1 : 0) - (Mb[a].two ? 1 : 0));
    order.forEach((k) => {
      const m = Mb[k], O = P[m.pts[0]], on = unk.map((u, i) => ({ u, i, sg: u.on.reduce((s2, [mk, sg]) => s2 + (mk === k ? sg : 0), 0) })).filter((t) => t.sg);
      const eqTxt = (eq, lbl) => {
        const terms = on.map((t) => ({ t, a: t.sg * coef(t.u, eq) })).filter((z) => Math.abs(z.a) > 1e-12).map((z) => `(${fmt(z.a)}) ${z.t.u.name}`);
        const kv = eq.kind === 'x' ? m.loads.reduce((s2, l) => s2 + l.Fx, 0) : eq.kind === 'y' ? m.loads.reduce((s2, l) => s2 + l.Fy, 0) : m.loads.reduce((s2, l) => s2 + crossz([l.p[0] - eq.c[0], l.p[1] - eq.c[1]], [l.Fx, l.Fy]), 0) + m.cps.reduce((s2, v) => s2 + v, 0);
        let s2 = terms.join(' + ') || '0'; if (Math.abs(kv) > 1e-12 * scale) s2 += kv < 0 ? ` − ${fmt(-kv)}` : ` + ${fmt(kv)}`;
        return `${lbl}: ${s2} = 0`;
      };
      S.add({ t: `Member ${m.name}${m.two ? ' (two-force member)' : ''}`, f: `→+ ΣF_x = 0;  +↑ ΣF_y = 0;  ↺+ ΣM_${O.name} = 0`,
        n: `Free-body diagram of ${m.name}: ${on.map((t) => (t.sg < 0 ? `−${t.u.name}` : t.u.name)).join(', ')}${m.loads.length ? ` and ${m.loads.length} load${m.loads.length > 1 ? 's' : ''}` : ''}. A pin force drawn on the other member acts here with the opposite sign.`,
        s: [eqTxt({ kind: 'x' }, 'ΣF_x'), eqTxt({ kind: 'y' }, 'ΣF_y'), eqTxt({ kind: 'm', c: [O.x, O.y] }, `ΣM_${O.name}`)].join(';   '),
        r: on.map((t) => `${t.u.name} = ${fmt(t.u.v)} ${t.u.m ? FL : F}`).join(';  '), mem: k });
    });
    S.add({ t: 'Solving', n: `The ${3 * nm} equations are solved together for the ${n} unknowns (a negative value means the component acts opposite to the direction assumed: +x or +y on the member named, or along the support's direction).` });
    if (slip) {
      const sp = sups[slip.i];
      S.add({ t: 'Friction at the rough supports', n: `There is one unknown more than the equations. Slip impends first where friction reaches μN: at ${sp.name}, F = μN; the friction at the other rough support${rough.length > 2 ? 's' : ''} is then less than its limit.`, f: 'F = μN at the support that slips', table: { head: ['Support', 'N', 'F', 'μN'], rows: rough.map((i) => { const X = unk.find((u) => u.sup === i && u.kind === 'support' && u.d && u.d[0] === 1).v, Y = unk.find((u) => u.sup === i && u.kind === 'support' && u.d && u.d[1] === 1).v; return [sups[i].name, fmt(Y), fmt(Math.abs(X)), fmt(sups[i].mu * Y)]; }) }, r: `slip impends at ${sp.name}` });
      out.push({ k: 'Support where slip impends', v: sp.name, u: '' });
    }
    unk.filter((u) => u.kind === 'support').forEach((u) => out.push({ k: u.name, v: u.v, u: u.m ? FL : F, hl: true }));
    sups.forEach((sp, i) => { const xs = unk.filter((u) => u.sup === i && u.kind === 'support' && !u.m && u.d); if (xs.length === 2) out.push({ k: `Resultant at ${sp.name}`, v: Math.hypot(xs[0].v, xs[1].v), u: F }); });
    // internal loadings at a cut through a member (curved members too)
    const cutInfo = cutAt(q, P, idx, Mb, unk, S, out, c);
    if (cutInfo && cutInfo.err) return fail(cutInfo.err);

    pins.forEach((pn) => pn.ms.slice(1).forEach((k) => {
      const ux = unk.find((u) => u.kind === 'pin' && u.pin === pn.pt && u.mk === k && u.d[0] === 1), uy = unk.find((u) => u.kind === 'pin' && u.pin === pn.pt && u.mk === k && u.d[1] === 1);
      if (!ux) { const un = unk.find((u) => u.kind === 'pin' && u.pin === pn.pt && u.rest); if (un) out.push({ k: `Pin ${P[pn.pt].name}: resultant`, v: Math.abs(un.v), u: F, hl: true }); return; }
      out.push({ k: `${ux.name} on ${Mb[k].name}`, v: ux.v, u: F, hl: true }, { k: `${uy.name} on ${Mb[k].name}`, v: uy.v, u: F, hl: true }, { k: `Pin ${P[pn.pt].name}: resultant${pn.ms.length > 2 ? ` on ${Mb[k].name}` : ''}`, v: Math.hypot(ux.v, uy.v), u: F });
    }));
    unk.forEach((u) => { if (u.kind === 'support' && sups[u.sup].type === 'roller' && u.v < -1e-9 * scale) warn.push(`${u.name} comes out negative: a roller or rocker can only push, so the frame would lift off at ${sups[u.sup].name} unless it is held down.`); });
    return ok(`Frame solved: ${nm} member${nm > 1 ? 's' : ''}, ${n} unknowns`, out, S, { kind: 'frame', c, P, Mb, unk, sups, pins, dists, cut: cutInfo }, warn, warn.length ? 'warn' : 'ok');
  }
  function unknowns3(sups, err) {
    const U = [];
    sups.forEach((sp, i) => {
      const L = sp.name || LET[i], p = [+sp.x, +sp.y, +sp.z], ax = sp.ax || 'z';
      if (p.some((v) => !isFinite(v))) { err.push(`Support ${L}: enter its position.`); return; }
      const F = (k) => U.push({ name: `${L}_${k}`, sup: i, p, d: AXI[k] }), Mo = (k) => U.push({ name: `(M_${L})_${k}`, sup: i, p, d: AXI[k], m: true });
      const t = sp.type;
      if (t === 'cable' || t === 'link' || t === 'smooth') {
        const r = t === 'smooth' ? [+sp.bx, +sp.by, +sp.bz] : sub([+sp.bx, +sp.by, +sp.bz], p), Lr = mag(r);
        if (!(Lr > 0)) { err.push(`Support ${L}: ${t === 'smooth' ? 'enter the direction of the push (its components)' : 'the other end must be a different point'}.`); return; }
        U.push({ name: `${t === 'cable' ? 'T' : t === 'smooth' ? 'N' : 'F'}_${L}`, sup: i, p, d: mul(r, 1 / Lr), pull: t === 'cable', push: t === 'smooth', end: t === 'smooth' ? null : [+sp.bx, +sp.by, +sp.bz] });
      } else if (t === 'ball' || t === 'thrust') ['x', 'y', 'z'].forEach(F);
      else if (t === 'journal') perp(ax).forEach(F);
      else if (t === 'journalM') { perp(ax).forEach(F); perp(ax).forEach(Mo); }
      else if (t === 'thrustM') { ['x', 'y', 'z'].forEach(F); perp(ax).forEach(Mo); }
      else if (t === 'collar') { perp(ax).forEach(F); ['x', 'y', 'z'].forEach(Mo); }
      else { ['x', 'y', 'z'].forEach(F); ['x', 'y', 'z'].forEach(Mo); }
    });
    return U;
  }
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function rigid3d(st, c) {
    const q = st.r3, { F, Lu, FL } = c, err = [];
    const sups = q.supports || [];
    if (!sups.length) err.push('Add at least one support.');
    const unk = unknowns3(sups, err);
    const loads = (q.loads || []).map((l, i) => {
      const p = [+l.x, +l.y, +l.z]; if (p.some((v) => !isFinite(v))) err.push(`Load ${i + 1}: enter where it acts.`);
      if (l.kind === 'mass') { if (!(+l.m > 0)) { err.push(`Load ${i + 1}: the mass must be greater than zero.`); return null; } const W = weight(+l.m, c.U, F); return { name: `W${i + 1}`, v: [0, 0, -W], p, how: `W = mg = ${fmt(+l.m)}(${fmt(gOf(c.U))}) = ${fmt(W)} ${F}, along −z` }; }
      const v = [+l.Fx, +l.Fy, +l.Fz]; if (v.some((x) => !isFinite(x))) { err.push(`Load ${i + 1}: enter its three components.`); return null; }
      return { name: `F${i + 1}`, v, p, how: `F = ${vs(v)} ${F}` };
    });
    const cps = (q.couples || []).map((m, i) => { const v = [+m.Mx, +m.My, +m.Mz]; if (v.some((x) => !isFinite(x))) err.push(`Couple ${i + 1}: enter its three components.`); return v; });
    if (err.length) return fail(err);
    const n = unk.length, S = Steps(), out = [];
    const P0 = unk.length ? unk[0].p : [0, 0, 0];
    S.add({ t: 'Free-body diagram and unknowns', n: 'Each support is replaced by the reactions it can give (Hibbeler Table 5-2): a ball-and-socket joint or a thrust bearing, hinge or pin gives three force components; a journal bearing gives the two force components across its shaft (and two couple moments if it is not aligned with other bearings); a cable pulls along the cable, a smooth surface pushes along its normal, and a fixed support gives three forces and three couple moments. Each unknown is assumed positive along +x, +y, +z or along its cable; a negative answer means the opposite sense.',
      table: { head: ['Unknown', 'Support', 'Acts at', 'Along'], rows: unk.map((u) => [u.name, S3[sups[u.sup].type], `(${u.p.map(fmt).join(', ')}) ${Lu}`, `${u.m ? 'couple about ' : ''}${vs(u.d.map((v) => +v.toFixed(4)))}`]) } });
    const Ks = loads.reduce((sm, l) => add(sm, l.v), [0, 0, 0]);
    const Mk = (cpt) => add(loads.reduce((sm, l) => add(sm, cross3(sub(l.p, cpt), l.v)), [0, 0, 0]), cps.reduce((sm, v) => add(sm, v), [0, 0, 0]));
    if (loads.length || cps.length) S.add({ t: 'Loads as Cartesian vectors', n: `Moments of the loads are taken about the point (${P0.map(fmt).join(', ')}) ${Lu}, where the first support is, so that its reactions drop out of the moment equations: M = r × F.`,
      table: { head: ['Load', 'Vector', 'Acts at', `r × F (${FL})`], rows: loads.map((l) => [l.name, l.how, `(${l.p.map(fmt).join(', ')})`, vs(cross3(sub(l.p, P0), l.v))]).concat(cps.map((v, i) => [`M${i + 1}`, `couple ${vs(v)} ${FL}`, '—', vs(v)])) } });
    const col = (u, P) => (u.m ? [0, 0, 0].concat(u.d) : u.d.concat(cross3(sub(u.p, P), u.d)));
    const A = [0, 1, 2, 3, 4, 5].map((k) => unk.map((u) => col(u, P0)[k])), Mo = Mk(P0), b = [-Ks[0], -Ks[1], -Ks[2], -Mo[0], -Mo[1], -Mo[2]];
    const scale = Math.max(1, ...loads.map((l) => mag(l.v)), ...cps.map(mag));
    const eqn = (k) => { const terms = unk.map((u, j) => ({ a: A[k][j], n: u.name })).filter((t) => Math.abs(t.a) > 1e-9); const kv = -b[k]; return `${terms.length ? terms.map((t, j) => `${j ? (t.a < 0 ? ' − ' : ' + ') : t.a < 0 ? '−' : ''}${Math.abs(Math.abs(t.a) - 1) < 1e-12 ? '' : fmt(Math.abs(t.a))} ${t.n}`).join('') : '0'}${Math.abs(kv) > 1e-12 * scale ? (kv < 0 ? ' − ' : ' + ') + fmt(Math.abs(kv)) : ''} = 0`; };
    ['x', 'y', 'z'].forEach((ax, k) => S.add({ t: `Sum of forces along ${ax}`, f: `ΣF_${ax} = 0`, s: eqn(k) }));
    ['x', 'y', 'z'].forEach((ax, k) => S.add({ t: `Sum of moments about the ${ax} axis through (${P0.map(fmt).join(', ')})`, f: `ΣM_${ax} = 0`, s: eqn(k + 3) }));
    if (n > 6) return Object.assign(fail(`Statically indeterminate: there are ${n} unknown reactions and only 6 equilibrium equations. Use bearings that give forces only, or remove a support.`), { det: { cls: 'err', text: 'Statically indeterminate' } });
    const sol = linSolve(A, b);
    if (sol.rank < n) return Object.assign(fail('Improperly constrained: the supports cannot fix the body, because some of their reactions are parallel or all pass through one axis (the equations cannot be solved for every unknown). Change a support or its direction.'), { det: { cls: 'err', text: 'Improperly constrained' } });
    if (!sol.consistent) return Object.assign(fail(`Partially constrained: with only ${n} reactions the body cannot resist these loads (one of the six equations cannot be satisfied), so it would move. Add a support or a couple-moment reaction.`), { det: { cls: 'err', text: 'Partially constrained' } });
    const x = sol.x.map((v) => (Math.abs(v) < 1e-9 * scale ? 0 : v));
    S.add({ t: `Solve the ${n < 6 ? `${n} independent` : 'six'} equations together`, n: n < 6 ? `Only ${n} of the six equations are independent here; the other is satisfied by the loads as given.` : undefined, r: unk.map((u, i) => `${u.name} = ${fmt(x[i])} ${u.m ? FL : F}`).join(', ') });
    const chk = [P0[0] + 1.37, P0[1] - 0.61, P0[2] + 0.89], rc = add(unk.reduce((sm, u, i) => add(sm, u.m ? mul(u.d, x[i]) : cross3(sub(u.p, chk), mul(u.d, x[i]))), [0, 0, 0]), Mk(chk));
    S.add({ t: 'Check', n: 'Moments about any other point must also add to zero.', r: `ΣM = ${vs(rc.map((v) => (Math.abs(v) < 1e-8 * scale * 10 ? 0 : v)))} ≈ 0` });
    const warn = [];
    unk.forEach((u, i) => {
      if (u.pull && x[i] < -1e-9 * scale) warn.push(`${u.name} comes out negative: the cable would have to push, so it would go slack.`);
      if (u.push && x[i] < -1e-9 * scale) warn.push(`${u.name} comes out negative: a smooth surface can only push, so the body would lift off there.`);
    });
    if (n < 6) warn.push(`Only ${n} reactions: the body is held for these loads, but a load along the free direction would move it.`);
    unk.forEach((u, i) => out.push({ k: u.name, v: x[i], u: u.m ? FL : F, hl: true }));
    sups.forEach((sp, j) => { const L = sp.name || LET[j], fs = unk.map((u, i) => [u, x[i]]).filter(([u]) => u.sup === j && !u.m && !u.pull && !u.push && !/^F_/.test(u.name)); if (fs.length > 1) out.push({ k: `Resultant force at ${L}`, v: Math.hypot(...fs.map((t) => t[1])), u: F }); });
    return ok(n === 6 ? 'Statically determinate' : 'Solved (partially constrained)', out, S, { kind: 'rigid3d', c, members: (q.members || []).map((m) => [[+m.x1, +m.y1, +m.z1], [+m.x2, +m.y2, +m.z2]]), sups: sups.map((sp, i) => ({ type: sp.type, p: [+sp.x, +sp.y, +sp.z], L: sp.name || LET[i], ax: sp.ax })), unk: unk.map((u, i) => ({ name: u.name, p: u.p, d: u.d, m: !!u.m, v: x[i], end: u.end })), loads: loads.map((l) => ({ name: l.name, p: l.p, v: l.v })), couples: cps }, warn, n === 6 ? 'ok' : 'warn');
  }

  /* ------------------------------------------------------------------ */
  /* Largest load from cable or support capacities                      */
  /* ------------------------------------------------------------------ */
  /** All loads scale with one factor λ; each unknown force scales with it, so λ = min(capacity / |force|). */
  function capWrap(r, st, c) {
    const cp = st.cap; if (!r.ok || !cp || !cp.on) return r;
    const { F } = c, g = r.geo, items = [];
    if (g.kind === 'particle') g.U.forEach((u, i) => items.push({ name: u.name, f: Math.abs(u.F), cap: +cp.T }));
    else if (g.kind === 'particle3d') g.cables.forEach((cb) => items.push({ name: `F_${cb.name}`, f: Math.abs(cb.T), cap: +cp.T }));
    else {
      const list = g.kind === 'rigid' ? g.sups : g.sups;
      list.forEach((sp, j) => {
        const capj = cp.sup && +cp.sup[j] > 0 ? +cp.sup[j] : +cp.T; if (!(capj > 0)) return;
        const fs = g.unk.filter((u) => !u.m && (g.kind === 'rigid' ? u.p[0] === sp.p[0] && u.p[1] === sp.p[1] : u.p.every((v, k) => v === sp.p[k])) && u.name.indexOf(sp.L) >= 0);
        if (!fs.length) return;
        items.push({ name: fs.length > 1 ? `resultant at ${sp.L}` : fs[0].name, f: Math.hypot(...fs.map((u) => u.v)), cap: capj });
      });
    }
    const S = { list: r.steps };
    const used = items.filter((it) => it.cap > 0 && it.f > 1e-12);
    if (!(+cp.T > 0) && !used.length) return Object.assign(fail('Enter the largest force a cable or support can carry.'));
    if (!used.length) return r;
    const lam = Math.min(...used.map((it) => it.cap / it.f)), gov = used.find((it) => it.cap / it.f === lam);
    r.steps.push({ t: 'Largest load', f: 'λ = smallest of (capacity / force) over the members', n: 'Equilibrium is linear: if every load is multiplied by λ, every reaction is multiplied by λ too. The member that reaches its capacity first sets λ.',
      table: { head: ['Member', `Force for the loads entered (${F})`, `Capacity (${F})`, 'Capacity / force'], rows: used.map((it) => [it.name, fmt(it.f), fmt(it.cap), fmt(it.cap / it.f)]) }, r: `λ = ${fmt(lam)}, set by ${gov.name}` });
    r.out.unshift({ k: 'Load factor λ (largest load = λ × loads entered)', v: lam, u: '', hl: true }, { k: `${gov.name} at the largest load (its capacity)`, v: gov.cap, u: F });
    const W = g.kind === 'particle' || g.kind === 'particle3d' ? g.K.reduce((s, k) => s + Math.hypot(...k.v), 0) : (g.loads || []).reduce((s, l) => s + (l.F != null ? l.F : Math.hypot(...l.v)), 0);
    if (W > 0) r.out.splice(1, 0, { k: 'Largest total load (λ × sum of load magnitudes)', v: lam * W, u: F, hl: true });
    r.warn = (r.warn || []).concat([`Every load entered is scaled by λ = ${fmt(lam)}; the results below the load factor are for the loads as entered.`]);
    r.status = { cls: 'ok', text: `Largest load: λ = ${fmt(lam)} (${gov.name} at capacity)` };
    return r;
  }

  /* ------------------------------------------------------------------ */
  /* Units                                                              */
  /* ------------------------------------------------------------------ */
  const LEN = new Set(['x', 'y', 'z', 'x1', 'x2', 'y1', 'y2', 'z1', 'z2', 'bx', 'by', 'bz']), FOR = new Set(['F', 'Fx', 'Fy', 'Fz', 'P', 'T']), MOM = new Set(['M', 'Mx', 'My', 'Mz']), DIS = new Set(['w1', 'w2', 'k']);
  function convertState(st, from, to) {
    if (from === to) return st;
    const { convert, twin, tidy, UNITS } = Core;
    const l0 = UNITS[from].len, l1 = UNITS[to].len, f0 = st.fu, f1 = twin(st.fu, to);
    const kL = convert(1, l0, l1), kF = convert(1, f0, f1), kM = convert(1, from === 'SI' ? 'kg' : 'slug', to === 'SI' ? 'kg' : 'slug');
    const walk = (o) => {
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach((k) => {
        const v = o[k];
        if (typeof v === 'number') {
          if (LEN.has(k)) o[k] = tidy(v * kL, 8); else if (FOR.has(k)) o[k] = tidy(v * kF, 8);
          else if (MOM.has(k)) o[k] = tidy(v * kF * kL, 8); else if (DIS.has(k)) o[k] = tidy((v * kF) / kL, 8); else if (k === 'm') o[k] = tidy(v * kM, 8);
        } else walk(v);
      });
    };
    ['pa', 'p3', 'rb', 'r3', 'fm'].forEach((k) => walk(st[k]));
    // sections and stresses (lengths in mm / in., areas in mm² / in², E in GPa / ksi, stresses in MPa / ksi)
    const sl0 = from === 'SI' ? 'mm' : 'in.', sl1 = to === 'SI' ? 'mm' : 'in.', E0 = from === 'SI' ? 'GPa' : 'ksi', E1 = to === 'SI' ? 'GPa' : 'ksi', s0 = from === 'SI' ? 'MPa' : 'ksi', s1 = to === 'SI' ? 'MPa' : 'ksi';
    const cs = (o, keys, a, b) => keys.forEach((k) => { if (o && typeof o[k] === 'number') o[k] = tidy(convert(o[k], a, b), 8); });
    if (st.p3 && st.p3.ae) { cs(st.p3.ae, ['E'], E0, E1); cs(st.p3.ae, ['A'], sl0 + '²', sl1 + '²'); (st.p3.cables || []).forEach((cb) => { cs(cb, ['d'], sl0, sl1); cs(cb, ['A'], sl0 + '²', sl1 + '²'); cs(cb, ['E'], E0, E1); }); }
    if (st.fm) { (st.fm.dists || []).forEach((d) => { if (typeof d.p === 'number') d.p = tidy(convert(d.p, `${f0}/${l0}²`, `${f1}/${l1}²`), 8); if (typeof d.spacing === 'number') d.spacing = tidy(d.spacing * kL, 8); }); (st.fm.members || []).forEach((m) => { ['cx', 'cy'].forEach((k2) => { if (typeof m[k2] === 'number') m[k2] = tidy(m[k2] * kL, 8); }); }); if (st.fm.cut && st.fm.cut.sec) cs(st.fm.cut.sec, ['do', 't', 'd', 'b', 'h'], sl0, sl1); }
    (st.chk || []).forEach((ch) => { cs(ch, ['d', 't', 'b', 'Lp'], sl0, sl1); cs(ch, ['A'], sl0 + '²', sl1 + '²'); cs(ch, ['tau'], s0, s1); cs(ch, ['E'], E0, E1); cs(ch, ['Lm'], UNITS[from].len, UNITS[to].len); });
    if (st.cn) CableNet.convertState(st.cn, kL, kF, kM);
    if (st.pul) Pul().convertState(st.pul, kF);
    if (st.stack) { Stack().convertState(st.stack, from, to); (st.stack.items || []).forEach((it) => { it.W = tidy(+it.W * kF, 8); }); }
    if (st.cap) { if (typeof st.cap.T === 'number') st.cap.T = tidy(st.cap.T * kF, 8); st.cap.sup = (st.cap.sup || []).map((v) => (v === '' || v == null ? v : tidy(+v * kF, 8))); }
    st.fu = f1;
    return st;
  }

  const Equil = { defaults, solve, convertState, unknowns };
  root.Equil = Equil;
  if (typeof module !== 'undefined' && module.exports) module.exports = Equil;
})(typeof window !== 'undefined' ? window : globalThis);
