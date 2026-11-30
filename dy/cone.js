/* =====================================================================
 * DYNAMICS · Conical pendulum (physics only; browser + Node)
 *   A bob of weight W on a string of length L moves on a horizontal circle,
 *   the string at θ from the vertical. With n toward the centre and b up:
 *     ΣF_b = 0:  T cos θ = W          ΣF_n = mv²/r:  T sin θ = mv²/r,  r = L sin θ
 *   so T = W/cos θ, v = √(gL sin θ tan θ), and for a given speed sin θ tan θ = v²/(gL).
 * The Particle Kinetics module (dy/pkin.js) hands the scene 'cone' to this file.
 * ===================================================================== */
(function (root) {
  'use strict';
  const Core = root.Core || require('../shared/core.js');
  const DY = root.DY || require('./dycore.js');
  const { fmt, fail, Steps } = Core;
  const D2R = Math.PI / 180;
  const SCENES = ['cone'];
  const defaults = () => ({ qL: 0.45, qby: 'W', qW: 600, qgiven: 'th', qth: 30, qv: 2.5, qTall: 0 });
  /* qW is a weight (force) when qby = 'W', otherwise a mass (weight in lb in U.S. units). */
  function convert(st, from, to) {
    DY.convertObj(st, { qL: 'L', qv: 'V', qTall: 'F' }, from, to);
    DY.convertObj(st, { qW: st.qby === 'W' ? 'F' : 'M' }, from, to);
    return st;
  }

  function solve(st, u) {
    const S = Steps(), out = [], warn = [], g = u.g, L = +st.qL, Tall = +st.qTall || 0;
    if (!(L > 0)) return fail('Enter the length of the string L.');
    if (!(+st.qW > 0)) return fail(`Enter the ${st.qby === 'W' ? 'weight' : u.us ? 'weight' : 'mass'} of the bob.`);
    const byW = st.qby === 'W' || u.us, W = byW ? +st.qW : +st.qW * g, m = W / g;
    let th;
    S.add({ t: 'Free-body diagram', n: `The bob moves on a horizontal circle of radius r = L sin θ. n points toward the centre and b straight up. Forces: the weight W = ${fmt(W)} ${u.F} and the string tension T along the string.`, f: '(+↑ b) ΣF_b = 0:  T cos θ − W = 0;   (+→ n) ΣF_n = m v²/r:  T sin θ = m v²/(L sin θ)' });
    if (st.qgiven === 'v') {
      const v = +st.qv; if (!(v > 0)) return fail('Enter the speed of the bob v.');
      const q = (v * v) / (g * L);
      // sin θ tan θ = q has one root in (0, 90°): solve with bisection
      let a = 0, b = Math.PI / 2 - 1e-12;
      for (let i = 0; i < 200; i++) { const c = (a + b) / 2; if (Math.sin(c) * Math.tan(c) < q) a = c; else b = c; }
      th = (a + b) / 2;
      S.add({ t: 'Angle of the string from the speed', n: 'Divide the two equations: tan θ = v²/(g r) with r = L sin θ.', f: 'sin θ tan θ = v²/(gL)', s: `sin θ tan θ = ${fmt(v)}²/(${fmt(g)} × ${fmt(L)}) = ${fmt(q)}`, r: `θ = ${fmt(th / D2R)}°` });
    } else {
      th = +st.qth * D2R;
      if (!(th > 0 && th < Math.PI / 2)) return fail('The angle θ must be between 0° and 90°.');
    }
    const c = Math.cos(th), s = Math.sin(th), T = W / c, r = L * s, h = L * c, v = Math.sqrt(g * L * s * Math.tan(th)), Fn = (m * v * v) / r, w = v / r, P = (2 * Math.PI) / w;
    S.add({ t: 'Tension in the string', f: 'ΣF_b = 0:  T = W / cos θ', s: `T = ${fmt(W)} / cos ${fmt(th / D2R)}°`, r: `T = ${fmt(T)} ${u.F}` });
    S.add({ t: 'Speed, period and the centripetal force', f: 'v = √(gL sin θ tan θ);  ω = v/r;  period = 2π/ω;  F_n = T sin θ = m v²/r', s: `r = ${fmt(L)} sin ${fmt(th / D2R)}° = ${fmt(r)} ${u.L}`, r: `v = ${fmt(v)} ${u.V}, ω = ${fmt(w)} rad/s, period = ${fmt(P)} s, F_n = ${fmt(Fn)} ${u.F}` });
    out.push({ k: 'Angle of the string θ', v: th / D2R, u: '°', hl: st.qgiven === 'v' }, { k: 'Tension in the string T', v: T, u: u.F, hl: true }, { k: 'Speed of the bob v', v, u: u.V, hl: st.qgiven !== 'v' },
      { k: 'Centrifugal (centripetal) force m v²/r', v: Fn, u: u.F, hl: true }, { k: 'Radius of the circle r', v: r, u: u.L }, { k: 'Height of the cone L cos θ', v: h, u: u.L }, { k: 'Angular speed ω', v: w, u: 'rad/s' }, { k: 'Period of one turn', v: P, u: 's' });
    if (Tall > 0) {
      const Wmax = Tall * c;
      S.add({ t: 'Largest weight for the allowable tension', n: 'At the same angle the tension is proportional to the weight.', f: 'T = W / cos θ ≤ T_allow  ⇒  W_max = T_allow cos θ', s: `W_max = ${fmt(Tall)} cos ${fmt(th / D2R)}°`, r: `W_max = ${fmt(Wmax)} ${u.F}` });
      out.push({ k: 'Largest bob weight W_max', v: Wmax, u: u.F, hl: true });
      if (T > Tall) warn.push(`The tension ${fmt(T)} ${u.F} is more than the allowable ${fmt(Tall)} ${u.F}.`);
    }
    return DY.result(`θ = ${fmt(th / D2R)}°, T = ${fmt(T)} ${u.F}, v = ${fmt(v)} ${u.V}`, warn.length ? 'warn' : 'ok', out, S, { scene: 'cone', u, L, th, r, h, T, W, m, v, Fn, w, P, span: [0, P] }, warn);
  }

  const Cone = { SCENES, defaults, convert, solve };
  root.ConePend = Cone;
  if (typeof module !== 'undefined' && module.exports) module.exports = Cone;
})(typeof window !== 'undefined' ? window : globalThis);
