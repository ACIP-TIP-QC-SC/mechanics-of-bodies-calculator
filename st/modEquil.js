/* =====================================================================
 * STATICS · Equilibrium (inputs, free-body diagrams, presets)
 * Physics: st/equil.js.
 * ===================================================================== */
(function (root) {
  'use strict';
  const { Core, UI, Charts, Equil } = root;
  const { fmt, tidy } = Core;
  const { svgEl: s, COL } = UI;
  const T = Charts.text;
  const DEG = Math.PI / 180;
  const RCOL = COL.react, LCOL = COL.load, PCOL = '#0f8a7e', MCOLS = ['#b9c2cb', '#c9d8e8', '#d8cbb5', '#cfe0cf', '#e3cfe0', '#e8dcc0', '#cbd5e1', '#d5e8e4'], KCOL = { pin: '#cfe8d8', roller: '#cfe8d8', fixed: '#d5dbe1', cable: '#e2cdef', link: '#f9dcc0' };

  const M = { id: 'equil', title: 'Equilibrium', defaults: Equil.defaults, units: 'SI' };
  const S = () => M.state;
  const mode = () => S().mode;

  /* ------------------------------------------------------------------ */
  /* Inputs                                                             */
  /* ------------------------------------------------------------------ */
  const BY2 = [['polar', 'Magnitude and angle'], ['comp', 'Components'], ['slope', 'Magnitude and slope']];
  function force2(it, F, Lu, withPoint) {
    const f = [];
    if (it.by === 'comp') f.push({ key: 'Fx', label: 'F_x (→ +)', unit: F }, { key: 'Fy', label: 'F_y (↑ +)', unit: F });
    else if (it.by === 'slope') f.push({ key: 'F', label: 'Magnitude F', unit: F, wide: true }, { key: 'dx', label: 'Run (→ +)', unit: '' }, { key: 'dy', label: 'Rise (↑ +)', unit: '' });
    else f.push({ key: 'F', label: 'Magnitude F', unit: F }, { key: 'ang', label: 'Angle ↺ from +x', unit: '°' });
    if (withPoint) f.push({ key: 'x', label: 'Acts at x', unit: Lu }, { key: 'y', label: 'Acts at y', unit: Lu });
    return f;
  }
  const massU = () => (M.units === 'US' ? 'slug' : 'kg');
  const newLoad = (o) => Object.assign({ kind: 'force', m: 10, by: 'polar', F: 10, ang: 270, Fx: 0, Fy: -10, Fz: 0, dx: 4, dy: 3, x: 0, y: 0 }, o);

  function unknownCard(sec, C, u, label, how, F, Lu) {
    C.note(sec, label);
    C.select(sec, { label: 'Name', get: () => u.name, set: (v) => (u.name = v), options: ['AB', 'AC', 'AD', 'BA', 'BC', 'BD', 'CA', 'CB', 'CD'].map((n) => [n, n]) });
    C.seg(sec, { label: 'Kind', get: () => u.type, set: (v) => (u.type = v), options: [['cable', 'Cable or cord'], ['spring', 'Spring']] });
    if (how === 'angle') C.num(sec, { label: 'Known magnitude', get: () => u.P, set: (v) => (u.P = v), unit: F });
    C.num(sec, { label: how === 'angle' ? 'Angle, first guess (↺ from +x)' : 'Direction (↺ from +x)', get: () => u.ang, set: (v) => (u.ang = v), unit: '°' });
    if (u.type === 'spring') C.num(sec, { label: 'Stiffness k', get: () => u.k, set: (v) => (u.k = v), unit: `${F}/${Lu}` });
  }

  M.controls = function (c, C) {
    const st = S(), U = Core.UNITS[M.units], Lu = U.len, F = st.fu, FL = `${F}·${Lu}`;
    let sec = C.section(c, 'Problem');
    C.select(sec, { label: 'Type of problem', get: () => st.mode, set: (v) => (st.mode = v), options: [['particle', 'Particle in a plane'], ['particle3d', 'Particle held by three cables in space'], ['rigid', 'Rigid body in a plane (supports and reactions)'], ['rigid3d', 'Rigid body in space (bearings, ball joints, cables)'], ['frame', 'Frames, machines and compound beams'], ['net', 'Cords, springs, rings and pulleys (several joints)'], ['stack', 'Cylinders or spheres stacked in a bin'], ['pulley', 'System of pulleys and ropes']] });
    C.seg(sec, { label: 'Force unit', get: () => st.fu, set: (v) => (st.fu = v), options: U.forces.map((f) => [f, f]) });
    if (st.mode === 'stack') { stackControls(c, C, st); return; }
    if (st.mode === 'pulley') { pulleyControls(c, C, st); return; }
    if (st.mode === 'particle') {
      const q = st.pa;
      sec = C.section(c, 'Known loads on the particle');
      C.list(sec, { items: q.known, max: 4, min: 1, color: () => '#f6c9c2', title: (it, i) => (it.kind === 'mass' ? `Load ${i + 1}: weight` : `Load ${i + 1}: force`),
        fields: (it) => [{ key: 'kind', label: 'Kind', options: [['mass', `Weight of a mass (${massU()})`], ['force', 'Force']], wide: it.kind === 'mass' }].concat(it.kind === 'mass' ? [{ key: 'm', label: 'Mass m', unit: massU(), wide: true }] : [{ key: 'by', label: 'Given as', options: BY2 }].concat(force2(it, F, Lu, false))),
        add: [['Weight', () => newLoad({ kind: 'mass' })], ['Force', () => newLoad({ kind: 'force' })]] });
      sec = C.section(c, 'Unknowns');
      C.select(sec, { label: 'What is unknown', get: () => q.how, set: (v) => (q.how = v), options: [['two', 'Two force magnitudes (directions known)'], ['angle', 'One magnitude and one angle']] });
      unknownCard(sec, C, q.u1, 'First unknown force: its direction is known.', 'two', F, Lu);
      unknownCard(sec, C, q.u2, q.how === 'angle' ? 'Second force: its magnitude is known and its angle is found.' : 'Second unknown force: its direction is known.', q.how, F, Lu);
    } else if (st.mode === 'particle3d') {
      const q = st.p3;
      sec = C.section(c, 'Particle A');
      ['x', 'y', 'z'].forEach((k) => C.num(sec, { label: `A ${k}`, get: () => q.A[k], set: (v) => (q.A[k] = v), unit: Lu }));
      sec = C.section(c, 'Loads on the particle');
      C.note(sec, 'z points up, so a weight acts along −z.');
      C.list(sec, { items: q.known, max: 3, min: 1, color: () => '#f6c9c2', title: (it, i) => (it.kind === 'mass' ? `Load ${i + 1}: weight` : `Load ${i + 1}: force`),
        fields: (it) => [{ key: 'kind', label: 'Kind', options: [['mass', `Weight of a mass (${massU()})`], ['force', 'Force (components)']], wide: true }].concat(it.kind === 'mass' ? [{ key: 'm', label: 'Mass m', unit: massU(), wide: true }] : [{ key: 'Fx', label: 'F_x', unit: F }, { key: 'Fy', label: 'F_y', unit: F }, { key: 'Fz', label: 'F_z', unit: F, wide: true }]),
        add: [['Force', () => newLoad({ kind: 'force', by: 'comp', Fx: 0, Fy: 0, Fz: -10 })]] });
      sec = C.section(c, 'Cables');
      C.note(sec, 'Each cable pulls the particle toward its anchor point, or along the direction angles you give.');
      C.list(sec, { items: q.cables, max: 3, min: 3, color: () => '#e2cdef', title: (it) => `Cable ${it.name}`,
        fields: (it) => [{ key: 'by', label: 'Direction from', options: [['point', 'Anchor point'], ['angles', 'Direction angles']], wide: true }].concat(it.by === 'angles' ? [{ key: 'al', label: 'α', unit: '°' }, { key: 'be', label: 'β', unit: '°' }, { key: 'ga', label: 'γ', unit: '°', wide: true }] : [{ key: 'x', label: 'Anchor x', unit: Lu }, { key: 'y', label: 'Anchor y', unit: Lu }, { key: 'z', label: 'Anchor z', unit: Lu, wide: true }])
          .concat(q.ae && q.ae.use ? [{ key: 'd', label: 'Diameter d (0 = default A)', unit: M.units === 'US' ? 'in.' : 'mm', wide: true }] : []) });
      if (!q.ae) q.ae = { use: false, E: 200, A: 100 };
      sec = C.section(c, 'Cable stresses and stretch');
      C.toggle(sec, { label: 'Find the cable stresses, elongations and the particle\'s displacement', get: () => !!q.ae.use, set: (v) => (q.ae.use = v) });
      if (q.ae.use) { C.num(sec, { label: 'Modulus E', get: () => q.ae.E, set: (v) => (q.ae.E = v), unit: U.modulus }); C.num(sec, { label: 'Area A (cables without a diameter)', get: () => q.ae.A, set: (v) => (q.ae.A = v), unit: M.units === 'US' ? 'in²' : 'mm²' }); }
    } else if (st.mode === 'net') {
      const q = st.cn, d3 = q.dim === '3d', pn = () => q.points.map((p) => [p.name, p.name]);
      C.seg(sec, { label: 'Layout', get: () => q.dim, set: (v) => (q.dim = v), options: [['2d', 'In a plane'], ['3d', 'In space (z up)']] });
      C.seg(sec, { label: 'Find', get: () => q.task, set: (v) => (q.task = v), options: [['forces', 'Forces in the members'], ['place', 'Where the rings hang (sag)']] });
      sec = C.section(c, 'Points');
      C.list(sec, { items: q.points, max: 10, min: 2, color: (it) => (it.kind === 'ring' ? '#cfe8d8' : '#d5dbe1'), title: (it) => `${it.kind === 'ring' ? 'Ring' : 'Fixed point'} ${it.name}`,
        fields: () => [{ key: 'name', label: 'Name', text: true }, { key: 'kind', label: 'Kind', options: [['fixed', 'Fixed (anchor or pulley)'], ['ring', 'Free ring or knot']] }, { key: 'x', label: 'x', unit: Lu }, { key: 'y', label: 'y', unit: Lu }].concat(d3 ? [{ key: 'z', label: 'z (up)', unit: Lu, wide: true }] : []),
        add: [['Point', () => ({ name: 'ABCDEFGHIJ'.split('').find((n) => !q.points.some((p) => p.name === n)) || 'P', x: 0, y: 0, z: 0, kind: 'fixed' })]] });
      if (q.task === 'place') C.note(sec, 'Give each ring a first guess near where it hangs (below its supports); the calculator moves it to the equilibrium position.');
      sec = C.section(c, 'Members');
      C.list(sec, { items: q.members, max: 10, min: 1, color: (it) => ({ cord: '#e2cdef', spring: '#d6e4f3', known: '#f6c9c2', free: '#f9dcc0' }[it.type] || '#e2cdef'), title: (it) => `${{ cord: 'Cord', spring: 'Spring', known: 'Cord, known tension', free: 'Cord, direction unknown' }[it.type] || 'Member'} ${it.a}${it.type === 'free' ? '' : it.b}`,
        fields: (it) => [{ key: 'type', label: 'Kind', options: [['cord', 'Cord (tension unknown)'], ['spring', 'Spring'], ['known', 'Cord with a known tension (over a pulley)'], ['free', 'Cord in an unknown direction']], wide: true }, { key: 'a', label: it.type === 'free' ? 'From ring' : 'From', options: pn() }].concat(it.type === 'free' ? [] : [{ key: 'b', label: 'To', options: pn() }])
          .concat(it.type === 'spring' ? [{ key: 'k', label: 'k (0 if unknown)', unit: `${F}/${Lu}` }, { key: 'L0', label: 'Unstretched L₀', unit: Lu }] : it.type === 'known' ? [{ key: 'T', label: 'Tension T (= hanging weight)', unit: F, wide: true }] : []),
        add: [['Member', () => ({ a: q.points[q.points.length - 1].name, b: q.points[0].name, type: 'cord', k: 0, L0: 0, T: 10 })]] });
      C.note(sec, 'A cord over a small pulley to a hanging weight W has tension T = W on both sides. A spring needs k to find its stretch, or L₀ to find k; to find where rings hang, give a spring both.');
      sec = C.section(c, 'Loads on the rings');
      C.list(sec, { items: q.loads, max: 6, color: () => '#f6c9c2', title: (it, i) => `Load ${i + 1} at ${it.at}`,
        fields: (it) => [{ key: 'at', label: 'Ring', options: q.points.filter((p) => p.kind === 'ring').map((p) => [p.name, p.name]) }, { key: 'by', label: 'Given as', options: [['mass', 'Mass'], ['weight', 'Weight'], ['force', 'Force components']] }]
          .concat(it.by === 'mass' ? [{ key: 'm', label: 'Mass', unit: massU() }] : it.by === 'weight' ? [{ key: 'W', label: 'Weight', unit: F }] : [{ key: 'Fx', label: 'F_x', unit: F }, { key: 'Fy', label: 'F_y', unit: F }].concat(d3 ? [{ key: 'Fz', label: 'F_z (up +)', unit: F }] : [])),
        add: [['Load', () => ({ at: (q.points.find((p) => p.kind === 'ring') || q.points[0]).name, by: 'weight', m: 10, W: 10, Fx: 0, Fy: 0, Fz: 0 })]] });
      if (q.task === 'forces') {
        sec = C.section(c, 'Largest load');
        C.toggle(sec, { label: 'Find the largest load so that no cord exceeds a tension', get: () => !!q.capOn, set: (v) => (q.capOn = v) });
        if (q.capOn) C.num(sec, { label: 'Largest tension a cord can carry', get: () => q.capT, set: (v) => (q.capT = v), unit: F });
      }
    } else if (st.mode === 'frame') {
      const q = st.fm, pn = () => q.points.map((p) => [p.name, p.name]), mn = () => [['', 'Found from the point']].concat(q.members.map((m) => [m.name, m.name])), mn1 = () => q.members.map((m) => [m.name, m.name]);
      sec = C.section(c, 'Points');
      C.note(sec, 'Name every pin, support, load point and corner. A point listed on two or more members is a pin joining them.');
      C.list(sec, { items: q.points, max: 16, min: 2, title: (it) => `Point ${it.name}`, fields: () => [{ key: 'name', label: 'Name', text: true, wide: true }, { key: 'x', label: 'x', unit: Lu }, { key: 'y', label: 'y', unit: Lu }, { key: 'rest', label: 'Only rests here: normal at (blank = pin)', unit: '°', text: true, wide: true }],
        add: [['Point', () => { const used = new Set(q.points.map((p) => p.name)); const n = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((x) => !used.has(x)) || 'Z'; const l = q.points[q.points.length - 1]; return { name: n, x: tidy(l.x + 1), y: l.y }; }]] });
      sec = C.section(c, 'Members');
      C.note(sec, 'List each member\'s points in order along it (for example "A B C"); the member is drawn through them.');
      C.list(sec, { items: q.members, max: 8, min: 1, color: () => '#d6e4f3', title: (it) => `Member ${it.name}${it.arc === true || it.arc === 'true' ? ' (circular arc)' : ''}`, fields: (it) => [{ key: 'name', label: 'Name', text: true }, { key: 'pts', label: 'Points in order', text: true }, { key: 'arc', label: 'Shape', options: [['', 'Straight pieces'], ['true', 'Circular arc']], onset: (o) => { o.arc = o.arc === 'true'; if (o.arc && o.cx === undefined) { o.cx = 0; o.cy = 0; } } }].concat(it.arc === true || it.arc === 'true' ? [{ key: 'cx', label: 'Centre x', unit: Lu }, { key: 'cy', label: 'Centre y', unit: Lu }] : []),
        add: [['Member', () => ({ name: 'M' + (q.members.length + 1), pts: q.points.slice(0, 2).map((p) => p.name).join(' ') })]] });
      sec = C.section(c, 'Supports');
      C.list(sec, { items: q.supports, max: 4, color: (it) => KCOL[it.type], title: (it) => `${{ pin: 'Pin', roller: 'Roller', fixed: 'Fixed' }[it.type] || 'Support'} at ${it.at}`,
        fields: (it) => [{ key: 'at', label: 'Point', options: pn() }, { key: 'type', label: 'Type', options: [['pin', 'Pin'], ['roller', 'Roller or rocker'], ['fixed', 'Fixed'], ['rough', 'Rough floor (friction μ)']], onset: (o) => { if (o.type === 'rough' && !(o.mu > 0)) o.mu = 0.25; } }].concat(it.type === 'roller' ? [{ key: 'ang', label: 'Push direction', unit: '°' }] : [], it.type === 'rough' ? [{ key: 'mu', label: 'μ' }] : [], [{ key: 'mem', label: 'On member', options: mn() }]),
        add: [['Pin', () => ({ at: q.points[0].name, type: 'pin', ang: 90, mem: '' })], ['Roller', () => ({ at: q.points[0].name, type: 'roller', ang: 90, mem: '' })], ['Fixed', () => ({ at: q.points[0].name, type: 'fixed', ang: 90, mem: '' })]] });
      sec = C.section(c, 'Loads');
      C.list(sec, { items: q.loads, max: 8, color: () => '#f6c9c2', title: (it, i) => `Force ${i + 1} at ${it.at}`, fields: (it) => [{ key: 'at', label: 'Point', options: pn() }, { key: 'mem', label: 'On member', options: mn() }, { key: 'by', label: 'Given as', options: BY2, wide: true }].concat(force2(it, F, Lu, false)),
        add: [['Force', () => newLoad({ by: 'polar', F: 10, ang: 270, at: q.points[0].name, mem: '' })]] });
      C.list(sec, { items: q.couples, max: 3, color: () => '#e2cdef', title: (it, i) => `Couple ${i + 1}`, fields: () => [{ key: 'mem', label: 'On member', options: mn1() }, { key: 'M', label: 'Moment M', unit: FL }, { key: 'dir', label: 'Direction', options: [['cw', 'Clockwise ↻'], ['ccw', 'Counterclockwise ↺']] }],
        add: [['Couple', () => ({ mem: q.members[0].name, M: 10, dir: 'cw' })]] });
      C.list(sec, { items: q.dists, max: 6, color: () => '#f9dcc0', title: (it, i) => `Distributed load ${i + 1} (${{ vertical: 'downward', normal: 'normal to the member', horizontal: 'horizontal', angle: 'at an angle' }[it.dir || 'vertical']})`,
        fields: (it) => [{ key: 'mem', label: 'On member', options: mn1() }, { key: 'dir', label: 'Acts', options: [['vertical', 'Down, per horizontal length'], ['normal', 'Normal to the member (pressure)'], ['horizontal', 'Horizontally, per height'], ['angle', 'At an angle, per length']] }, { key: 'from', label: 'From point', options: pn() }, { key: 'to', label: 'To point', options: pn() }]
          .concat(it.dir === 'normal' ? [{ key: 'side', label: 'Pushes toward', options: [['right', 'Right of from → to'], ['left', 'Left of from → to']] }] : [], it.dir === 'angle' ? [{ key: 'ang', label: 'Direction ↺ from +x', unit: '°' }] : [])
          .concat([{ key: 'p', label: 'Pressure p (0 = give w)', unit: `${F}/${Lu}²` }], +it.p ? [{ key: 'coef', label: 'Coefficient (− = suction)' }, { key: 'spacing', label: 'Frame spacing', unit: Lu }] : [{ key: 'w1', label: 'w at the first point', unit: `${F}/${Lu}` }, { key: 'w2', label: 'w at the second point', unit: `${F}/${Lu}` }]),
        add: [['Distributed', () => ({ mem: q.members[0].name, dir: 'vertical', from: q.points[0].name, to: q.points[1].name, w1: 5, w2: 5, p: 0, coef: 1, spacing: 1, side: 'right', ang: 0 })], ['Wind pressure', () => ({ mem: q.members[0].name, dir: 'normal', from: q.points[0].name, to: q.points[1].name, w1: 0, w2: 0, p: 1, coef: 0.8, spacing: 6, side: 'right', ang: 0 })]] });
      sec = C.section(c, 'Internal loadings at a cut');
      if (!q.cut) q.cut = { on: false, mem: q.members[0].name, at: '', sec: { kind: 'none', do: 200, t: 10, d: 50, b: 100, h: 200 } };
      const ct = q.cut;
      C.toggle(sec, { label: 'Cut a member at one of its points (N, V, M; curved members too)', get: () => !!ct.on, set: (v) => (ct.on = v) });
      if (ct.on) {
        const mm = q.members.find((m) => m.name === ct.mem) || q.members[0];
        C.select(sec, { label: 'Member', get: () => ct.mem, set: (v) => (ct.mem = v), options: mn1() });
        C.select(sec, { label: 'At point (not an end)', get: () => ct.at, set: (v) => (ct.at = v), options: [['', 'Pick a point']].concat(String(mm.pts || '').trim().split(/[\s,]+/).slice(1, -1).map((t) => [t, t])) });
        const sl = M.units === 'US' ? 'in.' : 'mm';
        C.select(sec, { label: 'Section for the stresses', get: () => ct.sec.kind, set: (v) => (ct.sec.kind = v), options: [['none', 'None'], ['tube', 'Round tube'], ['solid', 'Solid round'], ['rect', 'Rectangle']] });
        if (ct.sec.kind === 'tube') { C.num(sec, { label: 'Outside diameter', get: () => ct.sec.do, set: (v) => (ct.sec.do = v), unit: sl }); C.num(sec, { label: 'Wall t', get: () => ct.sec.t, set: (v) => (ct.sec.t = v), unit: sl }); }
        if (ct.sec.kind === 'solid') C.num(sec, { label: 'Diameter', get: () => ct.sec.d, set: (v) => (ct.sec.d = v), unit: sl });
        if (ct.sec.kind === 'rect') { C.num(sec, { label: 'Width b', get: () => ct.sec.b, set: (v) => (ct.sec.b = v), unit: sl }); C.num(sec, { label: 'Depth h', get: () => ct.sec.h, set: (v) => (ct.sec.h = v), unit: sl }); }
      }
    } else if (st.mode === 'rigid3d') {
      const q = st.r3, ST = [['ball', 'Ball-and-socket joint'], ['thrust', 'Thrust bearing, hinge or pin (3 forces)'], ['thrustM', 'Thrust bearing or hinge with couple moments'], ['journal', 'Journal bearing (2 forces)'], ['journalM', 'Journal bearing with couple moments'], ['collar', 'Collar on a square rod'], ['cable', 'Cable to an anchor point'], ['link', 'Short link or strut to a point'], ['smooth', 'Smooth surface or roller (push direction)'], ['fixed', 'Fixed support']];
      sec = C.section(c, 'Body (lines for the picture)');
      C.note(sec, 'z points up. The lines only draw the body; forces act where you place them.');
      C.list(sec, { items: q.members, max: 8, min: 1, title: (it, i) => `Line ${i + 1}`, fields: () => [{ key: 'x1', label: 'From x', unit: Lu }, { key: 'y1', label: 'From y', unit: Lu }, { key: 'z1', label: 'From z', unit: Lu, wide: true }, { key: 'x2', label: 'To x', unit: Lu }, { key: 'y2', label: 'To y', unit: Lu }, { key: 'z2', label: 'To z', unit: Lu, wide: true }], add: [['Line', () => { const l = q.members[q.members.length - 1]; return { x1: l.x2, y1: l.y2, z1: l.z2, x2: tidy(l.x2 + 1), y2: l.y2, z2: l.z2 }; }]] });
      sec = C.section(c, 'Supports');
      C.note(sec, 'Bearings and hinges: the axis is the direction of the shaft or hinge pin. Use the "forces only" kinds when the book says the bearings are properly aligned.');
      C.list(sec, { items: q.supports, max: 5, color: (it) => (it.type === 'cable' ? '#e2cdef' : it.type === 'fixed' ? '#d5dbe1' : '#cfe8d8'), title: (it, i) => `Support ${it.name || 'ABCDE'[i]}`,
        fields: (it) => [{ key: 'type', label: 'Type', options: ST, wide: true }, { key: 'name', label: 'Name', options: ['A', 'B', 'C', 'D', 'E', 'AB', 'AC', 'BC', 'BD', 'CD', 'CE', 'DE'].map((n) => [n, n]), wide: true }, { key: 'x', label: 'x', unit: Lu }, { key: 'y', label: 'y', unit: Lu }, { key: 'z', label: 'z', unit: Lu, wide: true }]
          .concat(['journal', 'journalM', 'thrustM', 'collar'].includes(it.type) ? [{ key: 'ax', label: 'Axis of the shaft', options: [['x', 'x'], ['y', 'y'], ['z', 'z']], wide: true }] : [])
          .concat(it.type === 'cable' || it.type === 'link' ? [{ key: 'bx', label: 'Other end x', unit: Lu }, { key: 'by', label: 'Other end y', unit: Lu }, { key: 'bz', label: 'Other end z', unit: Lu, wide: true }] : it.type === 'smooth' ? [{ key: 'bx', label: 'Push direction x', unit: '' }, { key: 'by', label: 'Push direction y', unit: '' }, { key: 'bz', label: 'Push direction z', unit: '', wide: true }] : []),
        add: [['Ball joint', () => ({ type: 'ball', name: 'A', x: 0, y: 0, z: 0, ax: 'z', bx: 0, by: 0, bz: 1 })], ['Bearing', () => ({ type: 'journal', name: 'B', x: 0, y: 0, z: 0, ax: 'x', bx: 0, by: 0, bz: 1 })], ['Cable', () => ({ type: 'cable', name: 'CD', x: 0, y: 0, z: 0, ax: 'z', bx: 0, by: 0, bz: 1 })]] });
      sec = C.section(c, 'Loads');
      C.list(sec, { items: q.loads, max: 5, color: () => '#f6c9c2', title: (it, i) => (it.kind === 'mass' ? `Load ${i + 1}: weight` : `Load ${i + 1}: force`),
        fields: (it) => [{ key: 'kind', label: 'Kind', options: [['mass', `Weight of a mass (${massU()})`], ['force', 'Force (components)']], wide: true }].concat(it.kind === 'mass' ? [{ key: 'm', label: 'Mass m', unit: massU(), wide: true }] : [{ key: 'Fx', label: 'F_x', unit: F }, { key: 'Fy', label: 'F_y', unit: F }, { key: 'Fz', label: 'F_z', unit: F, wide: true }]).concat([{ key: 'x', label: 'At x', unit: Lu }, { key: 'y', label: 'At y', unit: Lu }, { key: 'z', label: 'At z', unit: Lu, wide: true }]),
        add: [['Force', () => ({ kind: 'force', m: 10, Fx: 0, Fy: 0, Fz: -100, x: 0, y: 0, z: 0 })], ['Weight', () => ({ kind: 'mass', m: 10, Fx: 0, Fy: 0, Fz: 0, x: 0, y: 0, z: 0 })]] });
      C.list(sec, { items: q.couples, max: 3, color: () => '#e2cdef', title: (it, i) => `Couple ${i + 1}`, fields: () => [{ key: 'Mx', label: 'M_x', unit: FL }, { key: 'My', label: 'M_y', unit: FL }, { key: 'Mz', label: 'M_z', unit: FL, wide: true }], add: [['Couple', () => ({ Mx: 0, My: 0, Mz: 10 })]] });
    } else {
      const q = st.rb;
      sec = C.section(c, 'Body outline');
      C.note(sec, 'The points are joined in order to draw the body. They only affect the picture; forces act where you place them.');
      C.list(sec, { items: q.outline, max: 8, min: 2, title: (it, i) => `Point ${i + 1}`, fields: () => [{ key: 'x', label: 'x', unit: Lu }, { key: 'y', label: 'y', unit: Lu }], add: [['Point', () => { const l = q.outline[q.outline.length - 1]; return { x: tidy(l.x + 1), y: l.y }; }]] });
      sec = C.section(c, 'Supports');
      C.note(sec, 'The angle of a roller is the direction of the force it pushes with (90° = up). The angle of a cable or link is the direction it pulls the body.');
      C.list(sec, { items: q.supports, max: 4, color: (it) => KCOL[it.type], title: (it, i) => `Support ${'ABCD'[i]}`,
        fields: (it) => [{ key: 'type', label: 'Type', options: [['pin', 'Pin'], ['roller', 'Roller (smooth surface)'], ['fixed', 'Fixed'], ['cable', 'Cable'], ['link', 'Short link']], onset: (sp) => { if (sp.type === 'roller' || sp.type === 'cable' || sp.type === 'link') sp.ang = sp.ang || 90; } }, { key: 'x', label: 'x', unit: Lu }, { key: 'y', label: 'y', unit: Lu }].concat(it.type === 'pin' || it.type === 'fixed' ? [] : [{ key: 'ang', label: it.type === 'roller' ? 'Push direction' : 'Pull direction', unit: '°' }]),
        add: [['Pin', () => ({ type: 'pin', x: 0, y: 0, ang: 90 })], ['Roller', () => ({ type: 'roller', x: 0, y: 0, ang: 90 })], ['Fixed', () => ({ type: 'fixed', x: 0, y: 0, ang: 0 })], ['Cable', () => ({ type: 'cable', x: 0, y: 0, ang: 90 })]] });
      sec = C.section(c, 'Loads');
      C.list(sec, { items: q.loads, max: 6, color: () => '#f6c9c2', title: (it, i) => `Force ${i + 1}`, fields: (it) => [{ key: 'by', label: 'Given as', options: BY2, wide: true }].concat(force2(it, F, Lu, true)), add: [['Force', () => newLoad({ by: 'polar', F: 10, ang: 270 })]] });
      C.list(sec, { items: q.couples, max: 3, color: () => '#e2cdef', title: (it, i) => `Couple ${i + 1}`, fields: () => [{ key: 'M', label: 'Moment M', unit: FL }, { key: 'dir', label: 'Direction', options: [['cw', 'Clockwise ↻'], ['ccw', 'Counterclockwise ↺']] }, { key: 'x', label: 'Drawn at x', unit: Lu }, { key: 'y', label: 'Drawn at y', unit: Lu }], add: [['Couple', () => ({ M: 10, dir: 'cw', x: 0, y: 0 })]] });
      C.list(sec, { items: q.dists, max: 3, color: () => '#f9dcc0', title: (it, i) => `Distributed load ${i + 1} (downward)`, fields: () => [{ key: 'x1', label: 'From x₁', unit: Lu }, { key: 'x2', label: 'To x₂', unit: Lu }, { key: 'w1', label: 'w₁', unit: `${F}/${Lu}` }, { key: 'w2', label: 'w₂', unit: `${F}/${Lu}` }, { key: 'y', label: 'Along the line y', unit: Lu, wide: true }], add: [['Distributed', () => ({ x1: 0, x2: 2, y: 0, w1: 5, w2: 5 })]] });
    }
  };

  /* Pulleys and ropes */
  function pulleyControls(c, C, st) {
    const q = st.pul || (st.pul = root.Pulley.defaults()), F = st.fu;
    let sec = C.section(c, 'Ropes');
    C.text(sec, { label: 'Rope names (one tension each)', get: () => q.ropes, set: (v) => (q.ropes = v) });
    sec = C.section(c, 'Pulleys and weights');
    C.note(sec, 'For each body list the rope strands that act on it as rope:strands, positive pulling up, negative pulling down: "1:2 2:-1" is two strands of rope 1 up and one of rope 2 down. A weight can hang from a pulley\'s axle instead (give the pulley).');
    C.list(sec, { items: q.bodies, max: 10, min: 1, color: (it) => (it.kind === 'weight' ? '#f6c9c2' : it.fixed === true || it.fixed === 'true' ? '#d5dbe1' : '#dfe6ea'), title: (it) => `${it.kind === 'weight' ? 'Weight' : (it.fixed === true || it.fixed === 'true') ? 'Fixed pulley' : 'Movable pulley'} ${it.name}`,
      fields: (it) => [{ key: 'name', label: 'Name', text: true }, { key: 'kind', label: 'Body', options: [['pulley', 'Pulley'], ['weight', 'Weight']] }]
        .concat(it.kind === 'pulley' ? [{ key: 'fixed', label: 'Hung from', options: [['', 'Ropes (movable)'], ['true', 'The ceiling (fixed)']], onset: (o) => (o.fixed = o.fixed === 'true') }] : [{ key: 'on', label: 'Hangs from the axle of (blank = a rope)', text: true }],
          [{ key: 'W', label: 'Weight', unit: F }, { key: 'unk', label: 'Weight is', options: [['', 'Known'], ['true', 'Unknown (find it)']], onset: (o) => (o.unk = o.unk === 'true') }, { key: 'pulls', label: 'Rope strands (rope:n)', text: true, wide: true }]),
      add: [['Pulley', () => ({ name: `P${q.bodies.length + 1}`, kind: 'pulley', fixed: false, W: 0, unk: false, pulls: '' })], ['Weight', () => ({ name: `W${q.bodies.length + 1}`, kind: 'weight', fixed: false, W: 100, unk: false, pulls: '', on: '' })]] });
  }
  function drawPulley(svg, g, opt) {
    const F = g.c.F, n = g.B.length, D = UI.Draw2D(svg, { xmin: -0.8, xmax: n - 0.2, ymin: -3.4, ymax: 0.9 }, { pad: 30 });
    D.poly([[-0.8, 0.6], [n - 0.2, 0.6], [n - 0.2, 0.8], [-0.8, 0.8]], { fill: 'url(#hatch)', stroke: 'none' }); D.line([-0.8, 0.6], [n - 0.2, 0.6], { stroke: '#1d2733', sw: 2 });
    const pos = {}; g.B.forEach((b, i) => { pos[b.name] = [i + 0.1, b.fixed ? 0 : b.kind === 'weight' ? -2.4 : -1.2]; });
    g.B.forEach((b) => { if (b.on && pos[b.on]) pos[b.name] = [pos[b.on][0], pos[b.on][1] - 1]; });
    g.B.forEach((b) => {
      const P = pos[b.name];
      if (b.fixed) D.line(P, [P[0], 0.6], { stroke: '#1d2733', sw: 2 });
      b.pulls.forEach((p, k) => { const m = Math.abs(p.n), up = p.n > 0; for (let j = 0; j < m; j++) { const dx = (j - (m - 1) / 2) * 0.18 + k * 0.05, a = [P[0] + dx, P[1] + (up ? 0.22 : -0.22)], e = [P[0] + dx, P[1] + (up ? 0.75 : -0.6)]; D.line(a, e, { stroke: '#1d2733', sw: 1.6 }); } D.text([P[0] + 0.25, P[1] + (up ? 0.5 : -0.45) + k * 0.18], opt.showP ? `T_${p.r} = ${fmt(g.T[p.r])} ${F}` : `T_${p.r}`, { size: 11, color: RCOL, weight: 700 }); });
      if (b.kind === 'weight') { D.poly([[P[0] - 0.25, P[1] - 0.2], [P[0] + 0.25, P[1] - 0.2], [P[0] + 0.25, P[1] + 0.2], [P[0] - 0.25, P[1] + 0.2]], { fill: '#d9b58a', stroke: '#8a6a3f', sw: 1.4 }); if (b.on && pos[b.on]) D.line([P[0], P[1] + 0.2], [pos[b.on][0], pos[b.on][1] - 0.22], { stroke: '#1d2733', sw: 1.6 }); }
      else D.circle(P, 0.22, { fill: '#dfe6ea', stroke: '#4a5661', sw: 1.6 });
      const W = b.unk ? g.Wu[b.name] : b.W;
      D.text([P[0] - 0.3, P[1] - (b.kind === 'weight' ? 0.42 : 0.35)], `${b.name}${W ? (opt.showP ? ` (${fmt(W)} ${F})` : '') : ''}`, { size: 12, weight: 800, color: b.unk ? LCOL : '#1d2733' });
    });
  }
  /* Cylinders in a bin */
  function stackControls(c, C, st) {
    const q = st.stack || (st.stack = root.BinStack.defaults()), sl = M.units === 'US' ? 'in.' : 'mm', F = st.fu;
    let sec = C.section(c, 'Bin');
    C.num(sec, { label: 'Width of the bin', get: () => q.width, set: (v) => (q.width = v), unit: sl });
    C.select(sec, { label: 'Layout', get: () => q.layout, set: (v) => (q.layout = v), options: [['zigzag', 'Zig-zag: each rests on the one below, against the opposite wall'], ['triangle', 'Triangle: two on the floor (1, 2), one on top (3)'], ['custom', 'Centres typed in']] });
    sec = C.section(c, 'Cylinders (numbered from the bottom)');
    C.list(sec, { items: q.items, max: 6, min: 1, color: () => '#dfe6ea', title: (it, i) => `Cylinder ${i + 1}`, fields: () => [{ key: 'D', label: 'Diameter D', unit: sl }, { key: 'W', label: 'Weight W', unit: F }], add: [['Cylinder', () => ({ D: q.items.length ? q.items[q.items.length - 1].D : 500, W: q.items.length ? q.items[q.items.length - 1].W : 400 })]] });
    if (q.layout === 'custom') {
      while ((q.pos || (q.pos = [])).length < q.items.length) q.pos.push({ x: 0, y: 0 });
      q.pos.length = q.items.length;
      C.list(sec, { items: q.pos, max: 6, min: 1, color: () => '#e3ecf6', title: (it, i) => `Centre of cylinder ${i + 1}`, fields: () => [{ key: 'x', label: 'x from the left wall', unit: sl }, { key: 'y', label: 'y above the floor', unit: sl }] });
    }
    const r = root.App && root.App.res, g = r && r.ok && r.geo && r.geo.kind === 'stack' ? r.geo : null;
    if (g) {
      sec = C.section(c, 'Contact letters (as in the figure)');
      const items = g.C.map((k) => ({ key: k.key, name: k.name, what: k.what }));
      const sync = () => { q.names = {}; items.forEach((o) => { if (o.name) q.names[o.key] = o.name; }); };
      const listApp = { update: () => { sync(); root.App.update(); }, rebuild: () => { sync(); root.App.rebuild(true); } };
      UI.Controls(listApp).list(sec, { items, color: () => '#cfe8d8', title: (it) => it.what, fields: () => [{ key: 'name', label: 'Letter', text: true, wide: true }] });
    }
    sec = C.section(c, 'Rough contact (optional)');
    C.num(sec, { label: 'Coefficient of friction μ (0 = smooth)', get: () => q.mu, set: (v) => (q.mu = v), unit: '' });
    if (+q.mu > 0) C.text(sec, { label: 'At contact (letter)', get: () => q.muAt, set: (v) => (q.muAt = v) });
  }
  function drawStack(svg, g, opt) {
    const F = g.c.F, W = g.B, Hb = Math.max(g.H * 1.08, g.B * 0.6);
    const D = UI.Draw2D(svg, { xmin: -0.12 * W, xmax: 1.12 * W, ymin: -0.08 * Hb, ymax: Hb * 1.05 }, { pad: 36 });
    const sel = S().stack.sel;
    // bin: floor and walls (black), hatched outside
    D.poly([[-0.06 * W, -0.05 * Hb], [0, -0.05 * Hb], [0, Hb], [-0.06 * W, Hb]], { fill: 'url(#hatch)', stroke: 'none' });
    D.poly([[W, -0.05 * Hb], [1.06 * W, -0.05 * Hb], [1.06 * W, Hb], [W, Hb]], { fill: 'url(#hatch)', stroke: 'none' });
    D.poly([[-0.06 * W, -0.05 * Hb], [1.06 * W, -0.05 * Hb], [1.06 * W, 0], [-0.06 * W, 0]], { fill: 'url(#hatch)', stroke: 'none' });
    D.pline([[0, Hb], [0, 0], [W, 0], [W, Hb]], { stroke: '#1d2733', sw: 2.2 });
    g.it.forEach((c, i) => {
      const dim = sel && +sel !== i + 1;
      D.circle(g.P[i], c.r, { fill: dim ? '#f1f3f5' : '#dfe6ea', stroke: '#4a5661', sw: 1.6 });
      D.text(g.P[i], String(i + 1), { anchor: 'middle', size: 13, weight: 800, color: '#1d2733' });
      if (!dim) D.arrow([g.P[i][0], g.P[i][1] - c.r * 0.15], [g.P[i][0], g.P[i][1] - c.r * 0.7], { color: LCOL, w: 2.2, label: opt.showP ? `${fmt(c.W)} ${F}` : 'W' });
    });
    const Nm = Math.max(...g.C.map((k) => Math.abs(k.N)), 1e-300), Lr = Math.min(...g.it.map((c) => c.r)) * 0.9;
    g.C.forEach((k) => {
      const show = !sel || +sel === k.i + 1 || +sel === k.j + 1;
      D.dot(k.pt, '#1d2733', null, { r: 3 });
      D.text([k.pt[0] + Lr * 0.12, k.pt[1] + Lr * 0.12], k.name, { size: 12, weight: 800, color: '#1d2733' });
      if (!show || !(k.N > 0)) return;
      // the push on the selected cylinder (or on cylinder i), drawn into it
      const onJ = sel && +sel === k.j + 1, u = onJ ? [-k.u[0], -k.u[1]] : k.u, L = Lr * (0.35 + 0.5 * k.N / Nm);
      D.arrow([k.pt[0] - u[0] * L, k.pt[1] - u[1] * L], k.pt, { color: RCOL, w: 2.2, label: opt.showP ? `${fmt(k.N)} ${F}` : null });
    });
    if (S().stack.ang !== false) g.C.filter((k) => k.j !== undefined && k.N > 0).forEach((k) => D.text([k.pt[0] + Lr * 0.12, k.pt[1] - Lr * 0.22], `${fmt(k.ang)}°`, { size: 10.5, color: '#4a5661' }));
  }

  /* Pin, bolt and plate stresses from any force in the results (all problem types except cord networks). */
  const ctlControls = M.controls;
  M.controls = function (c, C) {
    ctlControls(c, C);
    const st = S(); if (st.mode === 'net') return;
    if (!st.chk) st.chk = [];
    const U = Core.UNITS[M.units], sl = M.units === 'US' ? 'in.' : 'mm', F = st.fu;
    const sec = C.section(c, 'Pin, bolt and plate stresses');
    let ks = [];
    try { const r0 = Equil.solve(Object.assign({}, st, { chk: [] }), U); if (r0.ok) ks = r0.out.filter((o) => o.u === F).map((o) => [o.k, o.k]); } catch (e) { ks = []; }
    C.list(sec, { items: st.chk, max: 6, color: () => '#e3ecf6', title: (it, i) => `Check ${i + 1}: ${{ pin: 'pin in shear', bolts: 'anchor bolts in tension', plate: 'bearing plate', rod: 'member stress and stretch' }[it.what]}`,
      fields: (it) => [{ key: 'k', label: 'Force', options: ks.some((k) => k[0] === it.k) ? ks : [[it.k, it.k || 'Pick a force']].concat(ks), wide: true }, { key: 'what', label: 'Part', options: [['pin', 'Pin in shear'], ['bolts', 'Anchor bolts'], ['plate', 'Bearing plate'], ['rod', 'Member, rod or cable (σ, δ)']], wide: true }]
        .concat(it.what === 'pin' ? [{ key: 'd', label: 'Pin d', unit: sl }, { key: 'm', label: 'Shear', options: [['1', 'Single'], ['2', 'Double']] }, { key: 'n', label: 'Number of pins n' }, { key: 't', label: 'Plate t (bearing)', unit: sl }, { key: 'tau', label: 'τ allowable (0 = skip)', unit: U.stress }, { key: 'FS', label: 'Factor of safety (0 = none)' }]
          : it.what === 'rod' ? [{ key: 'd', label: 'Diameter d (0 = use A)', unit: sl }, { key: 'A', label: 'Area A', unit: sl + '²' }, { key: 'E', label: 'E (0 = skip δ)', unit: U.modulus }, { key: 'Lm', label: 'Length', unit: U.len }]
          : it.what === 'bolts' ? [{ key: 'd', label: 'Bolt d', unit: sl }, { key: 'n', label: 'Number of bolts n' }]
            : [{ key: 'b', label: 'Plate b', unit: sl }, { key: 'Lp', label: 'Plate L', unit: sl }]),
      add: [['Check', () => ({ k: ks[0] ? ks[0][0] : '', what: 'pin', d: 20, m: '1', n: 1, t: 0, tau: 0, FS: 0, b: 100, Lp: 100 })]] });
  };

  M.compute = (U) => Equil.solve(S(), U);
  M.onUnits = (from, to) => Equil.convertState(S(), from, to);
  M.toggle = 'Values on the diagram';
  M.cap2D = () => ({ particle: 'Free-body diagram and force polygon', particle3d: 'Top and front views', rigid: 'Free-body diagram', rigid3d: 'Top and front views', frame: S().fm.sel ? `Free-body diagram of member ${S().fm.sel}` : 'The frame and its support reactions', net: S().cn.dim === '3d' ? 'Top and front views' : 'Cords, springs and rings', stack: 'Cylinders in the bin and the contact forces', pulley: 'Pulleys, ropes and weights (schematic)' }[mode()]);
  M.cap3D = '3D view';
  M.hint = () => ({
    pulley: 'Each rope has one tension (frictionless pulleys); each line is one strand. Weights are boxes; fixed pulleys hang from the ceiling.',
    stack: 'Weights are red; contact forces are green, along the line of centres or normal to the wall or floor. Pick a cylinder under Diagram options to see its own free-body diagram.',
    particle: 'Left: the free-body diagram of the particle. Right: the forces drawn tip to tail; in equilibrium the polygon closes.',
    particle3d: 'Cables are drawn from the particle to their anchors. Use the 3D view to see the arrangement in space.',
    rigid3d: 'Reactions are drawn green in the direction they actually act; couple moments are double-headed arrows along their axis. Use the 3D view to see the body in space.',
    frame: 'Green arrows are support reactions, drawn the way they act. Pick a member under Diagram options to see its own free-body diagram with the pin forces (teal) the other members put on it.',
    rigid: 'Reactions are drawn green in the direction they actually act (a negative answer flips the arrow). Loads are red.',
    net: 'Hatched squares are fixed points, circles at fixed points are small pulleys, small rings are free joints. Member forces are written beside each member (green: found, red: known). When the rings\' positions are found, the dashed outline shows where they were first placed.',
  }[mode()]);
  M.diagram = function (c, C) {
    if (mode() === 'stack') {
      const q = S().stack;
      C.select(c, { label: 'Free-body diagram of', get: () => q.sel || '', set: (v) => (q.sel = v), options: [['', 'Every contact']].concat(q.items.map((x, i) => [String(i + 1), `Cylinder ${i + 1}`])) });
      C.toggle(c, { label: 'Show the angles of the lines of centres', get: () => q.ang !== false, set: (v) => (q.ang = v) });
      return;
    }
    if (mode() !== 'frame') return;
    const q = S().fm;
    C.select(c, { label: 'Free-body diagram of', get: () => q.sel || '', set: (v) => (q.sel = v), options: [['', 'The whole frame']].concat(q.members.map((m) => [m.name, `Member ${m.name}`])) });
  };
  M.legend = () => (mode() === 'pulley' ? [[LCOL, 'Weights'], [RCOL, 'Rope tensions']] : mode() === 'stack' ? [[LCOL, 'Weights'], [RCOL, 'Contact forces']] : mode() === 'frame' ? [[LCOL, 'Loads'], [RCOL, 'Support reactions'], [PCOL, 'Pin forces'], [COL.couple, 'Couples']] : mode() === 'rigid' || mode() === 'rigid3d' ? [[LCOL, 'Loads'], [RCOL, 'Reactions'], [COL.couple, 'Couples']] : [[LCOL, 'Known loads'], [RCOL, 'Forces found'], ['#5a6b75', 'Cables', 'ln']]);
  M.anim = null;

  /* ------------------------------------------------------------------ */
  /* 2D drawing helpers                                                 */
  /* ------------------------------------------------------------------ */
  function arrowPx(g, x1, y1, x2, y2, color, w, hs) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L; hs = hs || 10;
    s('line', { x1, y1, x2: x2 - ux * hs * 0.8, y2: y2 - uy * hs * 0.8, stroke: color, 'stroke-width': w || 2.4, 'stroke-linecap': 'round' }, g);
    const px = -uy, py = ux;
    s('polygon', { points: `${x2},${y2} ${x2 - ux * hs + px * hs * 0.42},${y2 - uy * hs + py * hs * 0.42} ${x2 - ux * hs - px * hs * 0.42},${y2 - uy * hs - py * hs * 0.42}`, fill: color }, g);
  }
  function arcArrow(g, cx, cy, r, a0, a1, color, w) {
    const pts = [], n = 28;
    for (let i = 0; i <= n; i++) { const a = (a0 + ((a1 - a0) * i) / n) * DEG; pts.push([cx + r * Math.cos(a), cy - r * Math.sin(a)]); }
    s('polyline', { points: pts.slice(0, n).map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '), fill: 'none', stroke: color, 'stroke-width': w || 2.2 }, g);
    const e = pts[n], q = pts[n - 3], L = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1, ux = (e[0] - q[0]) / L, uy = (e[1] - q[1]) / L, hs = 9, px = -uy, py = ux;
    s('polygon', { points: `${e[0]},${e[1]} ${e[0] - ux * hs + px * hs * 0.45},${e[1] - uy * hs + py * hs * 0.45} ${e[0] - ux * hs - px * hs * 0.45},${e[1] - uy * hs - py * hs * 0.45}`, fill: color }, g);
  }
  const hatch = (svg) => { const d = s('defs', {}, svg), p = s('pattern', { id: 'hatchE', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, d); s('rect', { width: 7, height: 7, fill: '#dfe4e8' }, p); s('line', { x1: 0, y1: 0, x2: 0, y2: 7, stroke: '#7f8c8d', 'stroke-width': 1.6 }, p); };

  /* -------- particle in a plane -------- */
  function zig(g, x1, y1, x2, y2, color) {
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, px = -uy, py = ux, n = Math.max(8, Math.min(24, Math.round(L / 9))), pts = [[x1, y1]];
    for (let i = 1; i < n; i++) { const t = 0.15 + (0.7 * i) / n, sg = i % 2 ? 1 : -1; pts.push([x1 + ux * L * t + px * 7 * sg, y1 + uy * L * t + py * 7 * sg]); }
    pts.push([x2, y2]);
    s('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: color, 'stroke-width': 1.8 }, g);
  }
  function drawParticle(svg, g, opt) {
    const { W, H } = Charts.clear(svg); hatch(svg);
    const F = g.c.F, all = g.K.concat(g.U), Fmax = Math.max(...all.map((f) => f.F), 1e-300);
    const stack = W < 600, pw = stack ? W : W * 0.56, ph = stack ? H * 0.56 : H;
    const cx = pw / 2, cy = ph * (stack ? 0.54 : 0.5), R = Math.min(pw, ph) * (stack ? 0.3 : 0.36);
    const g0 = s('g', {}, svg);
    T(g0, 12, 20, 'Free-body diagram', { color: '#5a6b75', size: 12, weight: 700 });
    // cables or springs to the supports (beyond the arrows)
    g.U.forEach((u) => {
      const m = Math.hypot(...u.v) || 1, ux = u.v[0] / m, uy = -u.v[1] / m, ex = cx + ux * R * 1.25, ey = cy + uy * R * 1.25;
      if (u.type === 'spring') zig(g0, cx + ux * R * 0.95, cy + uy * R * 0.95, ex, ey, '#5a6b75'); else s('line', { x1: cx, y1: cy, x2: ex, y2: ey, stroke: '#9aa5ad', 'stroke-width': 1.3, 'stroke-dasharray': '5 4' }, g0);
      s('rect', { x: ex - 9, y: ey - 9, width: 18, height: 18, fill: 'url(#hatchE)', stroke: '#6b7785' }, g0);
    });
    const draw = (f, color) => {
      if (!(f.F > 0)) return;
      const len = R * (0.35 + 0.55 * (f.F / Fmax)), ux = f.v[0] / f.F, uy = -f.v[1] / f.F;
      arrowPx(g0, cx, cy, cx + ux * len, cy + uy * len, color, 2.8, 12);
      // label beside the shaft (clear of the support boxes), kept inside the panel
      const txt = opt.showP ? `${f.name} = ${fmt(f.F)} ${F}` : f.name, tw = txt.length * 6.8;
      // the side of the shaft away from the other forces
      const oth = all.filter((o) => o !== f && o.F > 0).reduce((a, o) => [a[0] + o.v[0] / o.F, a[1] - o.v[1] / o.F], [0, 0]);
      let nx = -uy, ny = ux; if (nx * oth[0] + ny * oth[1] > 0 || (Math.abs(nx * oth[0] + ny * oth[1]) < 1e-6 && ny > 0)) { nx = -nx; ny = -ny; }
      const anchor = nx > 0.3 ? 'start' : nx < -0.3 ? 'end' : 'middle';
      let lx = cx + ux * len * 0.62 + nx * 10, ly = cy + uy * len * 0.62 + ny * 10 + (ny > 0.3 ? 10 : 0);
      const left = anchor === 'start' ? lx : anchor === 'end' ? lx - tw : lx - tw / 2;
      lx += Math.max(0, 6 - left) - Math.max(0, left + tw - (pw - 6));
      T(g0, lx, ly, txt, { anchor, color, size: 12, weight: 700 });
    };
    g.K.forEach((k) => draw(k, LCOL)); g.U.forEach((u) => draw(u, RCOL));
    s('circle', { cx, cy, r: 6, fill: '#1d2733' }, g0);
    // force polygon
    const ox = stack ? 0 : pw, oy = stack ? ph : 0, qw = stack ? W : W - pw, qh = stack ? H - ph : H;
    const g1 = s('g', {}, svg);
    s('line', { x1: ox + (stack ? 10 : 0), y1: oy + (stack ? 0 : 10), x2: stack ? W - 10 : ox, y2: stack ? oy : H - 10, stroke: '#e1e7ea' }, g1);
    T(g1, ox + 12, oy + 20, 'Force polygon (closes in equilibrium)', { color: '#5a6b75', size: 12, weight: 700 });
    const pts = [[0, 0]]; all.forEach((f) => { const l = pts[pts.length - 1]; pts.push([l[0] + f.v[0], l[1] + f.v[1]]); });
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), bw = Math.max(...xs) - Math.min(...xs) || 1, bh = Math.max(...ys) - Math.min(...ys) || 1;
    const sc = Math.min((qw - 70) / bw, (qh - 70) / bh), X = (x) => ox + qw / 2 + (x - (Math.max(...xs) + Math.min(...xs)) / 2) * sc, Y = (y) => oy + 20 + (qh - 20) / 2 - (y - (Math.max(...ys) + Math.min(...ys)) / 2) * sc;
    // labels go on the outside of the polygon, beside the middle of each side
    const gx = pts.slice(1).reduce((a, p) => a + X(p[0]), 0) / (pts.length - 1), gy = pts.slice(1).reduce((a, p) => a + Y(p[1]), 0) / (pts.length - 1);
    all.forEach((f, i) => {
      const a = pts[i], b = pts[i + 1]; if (!(f.F > 0)) return;
      const col = i < g.K.length ? LCOL : RCOL, x1 = X(a[0]), y1 = Y(a[1]), x2 = X(b[0]), y2 = Y(b[1]), Ls = Math.hypot(x2 - x1, y2 - y1) || 1;
      arrowPx(g1, x1, y1, x2, y2, col, 2.2, 9);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; let nx = -(y2 - y1) / Ls, ny = (x2 - x1) / Ls;
      if (nx * (mx - gx) + ny * (my - gy) < 0) { nx = -nx; ny = -ny; }
      T(g1, mx + nx * 9, my + ny * 9 + 4, f.name, { anchor: nx > 0.35 ? 'start' : nx < -0.35 ? 'end' : 'middle', color: col, size: 11.5, weight: 700 });
    });
  }

  /* -------- rigid body -------- */
  function drawRigid(svg, g, opt) {
    const SW = svg.getBoundingClientRect().width || 600;
    const Tc = (gg, x, y, txt, anchor, color) => { const tw = txt.length * 6.8, l = anchor === 'start' ? x : anchor === 'end' ? x - tw : x - tw / 2; x += Math.max(0, 6 - l) - Math.max(0, l + tw - (SW - 6)); T(gg, x, y, txt, { anchor, color, size: 12, weight: 700 }); };
    const { F, Lu, FL } = g.c;
    const geom = g.outline.concat(g.sups.map((sp) => sp.p), g.loads.map((l) => l.p), g.couples.map((m) => m.p));
    const xs = geom.map((p) => p[0]), ys = geom.map((p) => p[1]), e = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-9);
    const b = { xmin: Math.min(...xs) - e * 0.3, xmax: Math.max(...xs) + e * 0.3, ymin: Math.min(...ys) - e * 0.32, ymax: Math.max(...ys) + e * 0.32 };
    const D = UI.Draw2D(svg, b, { pad: 46 }); hatch(svg);
    const g0 = D.root, P = (p) => [D.X(p[0]), D.Y(p[1])];
    // distributed loads first, behind the body
    const wmax = Math.max(...g.dists.map((d) => Math.max(Math.abs(d.w1), Math.abs(d.w2))), 1e-300);
    g.dists.forEach((d) => {
      const y0 = D.Y(d.y) - 7, h = (w) => 10 + 34 * (Math.abs(w) / wmax), xa = D.X(d.x1), xb = D.X(d.x2);
      s('polygon', { points: `${xa},${y0} ${xa},${y0 - h(d.w1)} ${xb},${y0 - h(d.w2)} ${xb},${y0}`, fill: LCOL, 'fill-opacity': 0.13, stroke: LCOL, 'stroke-width': 1.2 }, g0);
      const n = Math.max(2, Math.round((xb - xa) / 20));
      for (let i = 0; i <= n; i++) { const x = xa + ((xb - xa) * i) / n, hh = h(d.w1) + ((h(d.w2) - h(d.w1)) * i) / n; if (hh > 12) arrowPx(g0, x, y0 - hh, x, y0, LCOL, 1.2, 6); }
      if (opt.showP) T(g0, (xa + xb) / 2, y0 - Math.max(h(d.w1), h(d.w2)) - 6, d.w1 === d.w2 ? `${fmt(d.w1)} ${F}/${Lu}` : `${fmt(d.w1)} to ${fmt(d.w2)} ${F}/${Lu}`, { anchor: 'middle', color: LCOL, size: 11.5 });
    });
    // body
    const op = g.outline.map(P);
    s('polyline', { points: op.map((p) => p.join(',')).join(' '), fill: 'none', stroke: '#4a5661', 'stroke-width': 15, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g0);
    s('polyline', { points: op.map((p) => p.join(',')).join(' '), fill: 'none', stroke: COL.body, 'stroke-width': 12, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g0);
    // supports
    g.sups.forEach((sp) => {
      const [x, y] = P(sp.p), a = sp.ang * DEG, n = [Math.cos(a), -Math.sin(a)], t = [-n[1], n[0]];
      const at = (dn, dt) => [x + n[0] * dn + t[0] * dt, y + n[1] * dn + t[1] * dt];
      const poly = (pts, fill) => s('polygon', { points: pts.map((p) => p.join(',')).join(' '), fill, stroke: COL.support, 'stroke-width': 1.4 }, g0);
      const ground = (dn) => { poly([at(-dn, -16), at(-dn, 16), at(-dn - 6, 16), at(-dn - 6, -16)], 'url(#hatchE)'); };
      if (sp.type === 'pin') { s('polygon', { points: `${x},${y + 6} ${x - 11},${y + 26} ${x + 11},${y + 26}`, fill: '#e8eef1', stroke: COL.support, 'stroke-width': 1.5 }, g0); s('rect', { x: x - 16, y: y + 26, width: 32, height: 6, fill: 'url(#hatchE)' }, g0); s('circle', { cx: x, cy: y, r: 4, fill: '#fff', stroke: '#1d2733', 'stroke-width': 1.5 }, g0); }
      else if (sp.type === 'roller') { const c = at(-15, 0); s('circle', { cx: c[0], cy: c[1], r: 8, fill: '#e8eef1', stroke: COL.support, 'stroke-width': 1.5 }, g0); ground(23); }
      else if (sp.type === 'fixed') { poly([at(-6, -26), at(-6, 26), at(-20, 26), at(-20, -26)], 'url(#hatchE)'); }
      else if (sp.type === 'cable') { const e2 = at(Math.max(e * 0.22 * D.sc, 150), 0); s('line', { x1: x, y1: y, x2: e2[0], y2: e2[1], stroke: '#9aa5ad', 'stroke-width': 1.4, 'stroke-dasharray': '5 4' }, g0); s('rect', { x: e2[0] - 8, y: e2[1] - 8, width: 16, height: 16, fill: 'url(#hatchE)', stroke: COL.support }, g0); }
      else { const e2 = at(40, 0); s('line', { x1: x, y1: y, x2: e2[0], y2: e2[1], stroke: '#6b7785', 'stroke-width': 6, 'stroke-linecap': 'round' }, g0); [[x, y], e2].forEach((p) => s('circle', { cx: p[0], cy: p[1], r: 3.5, fill: '#fff', stroke: '#1d2733' }, g0)); poly([at(46, -14), at(46, 14), at(52, 14), at(52, -14)], 'url(#hatchE)'); }
      const lp = sp.type === 'fixed' ? at(-13, 40) : at(-34, 18);
      T(g0, lp[0], lp[1] + 4, sp.L, { anchor: 'middle', color: '#1d2733', size: 13, weight: 800 });
    });
    // loads
    const Fmax = Math.max(...g.loads.map((l) => l.F), ...g.unk.filter((u) => !u.m).map((u) => Math.abs(u.v)), 1e-300), len = (f) => 30 + 40 * (f / Fmax);
    g.loads.forEach((l) => { if (!(l.F > 0) || l.dist) return; const [x, y] = P(l.p), ux = l.v[0] / l.F, uy = -l.v[1] / l.F, L = len(l.F); arrowPx(g0, x - ux * (L + 8), y - uy * (L + 8), x - ux * 7, y - uy * 7, LCOL, 2.8, 12); if (opt.showP) T(g0, x - ux * (L + 14), y - uy * (L + 14) + (uy > 0 ? -2 : 12), `${fmt(l.F)} ${F}`, { anchor: 'middle', color: LCOL, size: 12, weight: 700 }); });
    g.couples.forEach((m) => { const [x, y] = P(m.p), ccw = m.M > 0; arcArrow(g0, x, y, 20, ccw ? -40 : 220, ccw ? 220 : -40, COL.couple, 2.3); if (opt.showP) T(g0, x, y - 28, `${fmt(Math.abs(m.M))} ${FL}`, { anchor: 'middle', color: COL.couple, size: 12 }); });
    // reactions, drawn in the direction they act
    const offs = {};
    g.unk.forEach((u) => {
      const [x, y] = P(u.p), key = u.p.join(',');
      if (u.m) { if (Math.abs(u.v) > 0) { const ccw = u.v > 0; arcArrow(g0, x, y, 32, ccw ? 110 : 250, ccw ? 250 : 110, RCOL, 2.4); if (opt.showP) T(g0, x - 38, y - 30, `${u.name} = ${fmt(Math.abs(u.v))} ${FL}`, { anchor: 'end', color: RCOL, size: 12, weight: 700 }); } return; }
      if (!(Math.abs(u.v) > 0)) return;
      const sg = Math.sign(u.v), ux = u.d[0] * sg, uy = -u.d[1] * sg, L = len(Math.abs(u.v)), gap = 30 + (offs[key] || 0) * 0;
      offs[key] = (offs[key] || 0) + 1;
      // a cable pulls: draw it leaving the point along the cable; other reactions push toward the point
      const pull = u.type === 'cable';
      const tx = pull ? x + ux * 10 : x - ux * (gap + L), ty = pull ? y + uy * 10 : y - uy * (gap + L);
      const hx = tx + ux * L, hy = ty + uy * L;
      arrowPx(g0, tx, ty, hx, hy, RCOL, 2.8, 12);
      if (opt.showP) {
        const txt = `${u.name} = ${fmt(Math.abs(u.v))} ${F}`;
        if (Math.abs(ux) > 0.8) Tc(g0, (tx + hx) / 2, (ty + hy) / 2 - 8, txt, 'middle', RCOL);
        else if (pull) {
          // beside the shaft, on the side away from the body
          const bx = op.reduce((a, q) => a + q[0], 0) / op.length, by = op.reduce((a, q) => a + q[1], 0) / op.length, mx = (tx + hx) / 2, my = (ty + hy) / 2;
          let nx = -uy, ny = ux; if (nx * (mx - bx) + ny * (my - by) < 0) { nx = -nx; ny = -ny; }
          Tc(g0, mx + nx * 10, my + ny * 10 + 4, txt, nx > 0.3 ? 'start' : nx < -0.3 ? 'end' : 'middle', RCOL);
        }
        else {
          // past the free end of the arrow, on the far side
          const sg2 = pull ? 1 : -1, ex = (pull ? hx : tx) + sg2 * ux * 8, ey = (pull ? hy : ty) + sg2 * uy * 8, dx = sg2 * ux;
          Tc(g0, ex, ey + (sg2 * uy > 0.3 ? 12 : sg2 * uy < -0.3 ? -2 : 4), txt, dx > 0.25 ? 'start' : dx < -0.25 ? 'end' : 'middle', RCOL);
        }
      }
    });
    // axes
    const SH = svg.getBoundingClientRect().height || 400, busy = geom.map(P).concat(g.unk.map((u) => P(u.p)));
    const corners = [[24, SH - 24], [SW - 70, SH - 24], [24, 64], [SW - 70, 64]];
    const far = (c) => Math.min(...busy.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])));
    const [ox, oy] = corners.reduce((a, c) => (far(c) > far(a) + 1 ? c : a));
    arrowPx(g0, ox, oy, ox + 34, oy, COL.axis, 1.4, 7); arrowPx(g0, ox, oy, ox, oy - 34, COL.axis, 1.4, 7);
    T(g0, ox + 38, oy + 4, 'x', { color: COL.axis, size: 11 }); T(g0, ox - 3, oy - 38, 'y', { color: COL.axis, size: 11 });
  }


  /* -------- frames and machines -------- */
  function drawFrame(svg, g, opt) {
    const { F, Lu, FL } = g.c, sel = S().fm.sel, ks = sel ? g.Mb.findIndex((m) => m.name === sel) : -1;
    const xs = g.P.map((p) => p.x), ys = g.P.map((p) => p.y), e = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-9);
    const D = UI.Draw2D(svg, { xmin: Math.min(...xs) - e * 0.3, xmax: Math.max(...xs) + e * 0.3, ymin: Math.min(...ys) - e * 0.32, ymax: Math.max(...ys) + e * 0.32 }, { pad: 46 }); hatch(svg);
    const g0 = D.root, Pp = (i) => [D.X(g.P[i].x), D.Y(g.P[i].y)], Pxy = (p) => [D.X(p[0]), D.Y(p[1])];
    const show = (k) => ks < 0 || k === ks;
    // distributed loads
    const wmax = Math.max(...g.dists.map((d) => Math.max(Math.abs(d.w1), Math.abs(d.w2))), 1e-300);
    g.dists.forEach((d) => {
      if (!show(d.k)) return;
      if (d.u) {
        // a load acting along u (normal to the member, horizontal or at an angle): arrows pointing in that direction, drawn on the side they come from
        const a = Pxy(d.a), b = Pxy(d.b), su = [d.u[0], -d.u[1]], n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 22)), sgn = (d.w1 + d.w2) >= 0 ? 1 : -1, us = [su[0] * sgn, su[1] * sgn];
        for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, hh = 26; arrowPx(g0, x - us[0] * (hh + 8), y - us[1] * (hh + 8), x - us[0] * 8, y - us[1] * 8, LCOL, 1.2, 6); }
        if (opt.showP) T(g0, (a[0] + b[0]) / 2 - us[0] * 46, (a[1] + b[1]) / 2 - us[1] * 46 + 4, `${fmt(Math.abs(d.w1))}${d.w1 !== d.w2 ? ` to ${fmt(Math.abs(d.w2))}` : ''} ${F}/${Lu}`, { anchor: 'middle', color: LCOL, size: 11 });
        return;
      }
      const a = Pxy(d.a), b = Pxy(d.b), h = (w) => 10 + 30 * (Math.abs(w) / wmax);
      s('polygon', { points: `${a[0]},${a[1] - 8} ${a[0]},${a[1] - 8 - h(d.w1)} ${b[0]},${b[1] - 8 - h(d.w2)} ${b[0]},${b[1] - 8}`, fill: LCOL, 'fill-opacity': 0.13, stroke: LCOL, 'stroke-width': 1.2 }, g0);
      const n = Math.max(2, Math.round(Math.abs(b[0] - a[0]) / 22));
      for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - 8, hh = h(d.w1) + (h(d.w2) - h(d.w1)) * t; if (hh > 12) arrowPx(g0, x, y - hh, x, y, LCOL, 1.2, 6); }
      if (opt.showP) T(g0, (a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 14 - Math.max(h(d.w1), h(d.w2)), d.w1 === d.w2 ? `${fmt(d.w1)} ${F}/${Lu}` : `${fmt(d.w1)} to ${fmt(d.w2)} ${F}/${Lu}`, { anchor: 'middle', color: LCOL, size: 11.5 });
    });
    // members
    g.Mb.forEach((m, k) => {
      let pts = m.pts.map(Pp);
      if (m.arc) {
        // a circular member: follow its arc between consecutive points
        pts = [];
        for (let i = 0; i + 1 < m.pts.length; i++) {
          const a = g.P[m.pts[i]], b = g.P[m.pts[i + 1]], R = Math.hypot(a.x - m.arc[0], a.y - m.arc[1]);
          let t0 = Math.atan2(a.y - m.arc[1], a.x - m.arc[0]), t1 = Math.atan2(b.y - m.arc[1], b.x - m.arc[0]); if (t1 - t0 > Math.PI) t1 -= 2 * Math.PI; if (t0 - t1 > Math.PI) t1 += 2 * Math.PI;
          for (let j = 0; j <= 16; j++) { const t = t0 + ((t1 - t0) * j) / 16; pts.push(Pxy([m.arc[0] + R * Math.cos(t), m.arc[1] + R * Math.sin(t)])); }
        }
      }
      const str = pts.map((p) => p.join(',')).join(' '), op = show(k) ? 1 : 0.22;
      s('polyline', { points: str, fill: 'none', stroke: '#4a5661', 'stroke-width': 14, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: op }, g0);
      s('polyline', { points: str, fill: 'none', stroke: MCOLS[k % MCOLS.length], 'stroke-width': 11, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: op }, g0);
    });
    // the cut and its internal loadings
    if (g.cut && g.cut.t) {
      const p = g.P[g.cut.pt], [x, y] = Pxy([p.x, p.y]), nx = -g.cut.t[1], ny = g.cut.t[0];
      s('line', { x1: x - nx * 22, y1: y + ny * 22, x2: x + nx * 22, y2: y - ny * 22, stroke: COL.accent, 'stroke-width': 2.4, 'stroke-dasharray': '5 3' }, g0);
      if (opt.showP) T(g0, x + 14, y - 26, `N = ${fmt(g.cut.N)}, V = ${fmt(g.cut.V)} ${F}; M = ${fmt(g.cut.M)} ${FL}`, { anchor: 'start', color: COL.accent, size: 11.5, weight: 700 });
    }
    // supports
    g.sups.forEach((sp, i) => {
      if (!show(sp.mem)) return;
      const [x, y] = Pxy([sp.x, sp.y]), a = (+sp.ang || 90) * DEG, n = [Math.cos(a), -Math.sin(a)], t = [-n[1], n[0]], at = (dn, dt) => [x + n[0] * dn + t[0] * dt, y + n[1] * dn + t[1] * dt];
      const poly = (pts, fill) => s('polygon', { points: pts.map((p) => p.join(',')).join(' '), fill, stroke: COL.support, 'stroke-width': 1.4 }, g0);
      if (sp.type === 'pin' || sp.type === 'rough') { s('polygon', { points: `${x},${y + 6} ${x - 11},${y + 26} ${x + 11},${y + 26}`, fill: '#e8eef1', stroke: COL.support, 'stroke-width': 1.5 }, g0); s('rect', { x: x - 16, y: y + 26, width: 32, height: 6, fill: 'url(#hatchE)' }, g0); if (sp.type === 'rough') s('line', { x1: x - 18, y1: y + 26, x2: x + 18, y2: y + 26, stroke: '#1d2733', 'stroke-width': 2.2, 'stroke-dasharray': '2 2' }, g0); }
      else if (sp.type === 'roller') { const c = at(-15, 0); s('circle', { cx: c[0], cy: c[1], r: 8, fill: '#e8eef1', stroke: COL.support, 'stroke-width': 1.5 }, g0); poly([at(-23, -16), at(-23, 16), at(-29, 16), at(-29, -16)], 'url(#hatchE)'); }
      else {
        // fixed: a wall on the side away from the rest of the frame
        const cx = xs.reduce((a2, v) => a2 + v, 0) / xs.length, side = sp.x <= cx ? -1 : 1;
        s('rect', { x: side < 0 ? x - 14 : x + 6, y: y - 26, width: 8, height: 52, fill: 'url(#hatchE)', stroke: COL.support }, g0);
      }
    });
    // points: pins are open circles
    const pinSet = new Set(g.pins.map((pn) => pn.pt)), cx = D.X(xs.reduce((a2, v) => a2 + v, 0) / xs.length), cy = D.Y(ys.reduce((a2, v) => a2 + v, 0) / ys.length);
    g.P.forEach((p, i) => {
      const onShown = g.Mb.some((m, k) => show(k) && m.pts.includes(i)); if (!onShown) return;
      const [x, y] = Pp(i); let dx = x - cx, dy = y - cy; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      s('circle', { cx: x, cy: y, r: pinSet.has(i) ? 5.5 : 3, fill: pinSet.has(i) ? '#fff' : '#1d2733', stroke: '#1d2733', 'stroke-width': 1.6 }, g0);
      T(g0, x + dx * 14 + (Math.abs(dx) < 0.3 ? 8 : 0), y + dy * 14 + 4, p.name, { anchor: dx < -0.3 ? 'end' : 'start', color: '#1d2733', size: 12.5, weight: 800 });
    });
    // forces
    const loads = [].concat(...g.Mb.map((m, k) => (show(k) ? m.loads.filter((l) => !l.dist).map((l) => l) : [])));
    const pinF = []; if (ks >= 0) g.unk.forEach((u) => { if (u.kind !== 'pin') return; const sg = u.on.reduce((a2, [mk, s2]) => a2 + (mk === ks ? s2 : 0), 0); if (sg && Math.abs(u.v) > 0) pinF.push({ p: u.p, v: [u.d[0] * u.v * sg, u.d[1] * u.v * sg], name: u.name }); });
    const Fmax = Math.max(...loads.map((l) => l.F), ...g.unk.filter((u) => !u.m).map((u) => Math.abs(u.v)), 1e-300), len = (f) => 28 + 36 * (f / Fmax);
    const arrowAt = (p, v, col, txt, off) => {
      const Fm = Math.hypot(...v); if (!(Fm > 0)) return; const [x, y] = Pxy(p), ux = v[0] / Fm, uy = -v[1] / Fm, L = len(Fm), gap = 8 + (off || 0);
      arrowPx(g0, x - ux * (L + gap), y - uy * (L + gap), x - ux * gap, y - uy * gap, col, 2.6, 11);
      if (txt) {
        const SW = svg.getBoundingClientRect().width || 600, anchor = ux > 0.3 ? 'end' : ux < -0.3 ? 'start' : 'middle', tw = txt.length * 6.6;
        let lx = x - ux * (L + gap + 8); const l = anchor === 'start' ? lx : anchor === 'end' ? lx - tw : lx - tw / 2; lx += Math.max(0, 6 - l) - Math.max(0, l + tw - (SW - 6));
        T(g0, lx, y - uy * (L + gap + 8) + (uy > 0.3 ? -2 : uy < -0.3 ? 12 : 4), txt, { anchor, color: col, size: 11.5, weight: 700 });
      }
    };
    loads.forEach((l) => arrowAt(l.p, [l.Fx, l.Fy], LCOL, opt.showP ? `${fmt(l.F)} ${F}` : l.name));
    g.unk.forEach((u) => {
      if (u.kind !== 'support' || !show(g.sups[u.sup].mem) || !(Math.abs(u.v) > 0)) return;
      if (u.m) { const [x, y] = Pxy(u.p), ccw = u.v > 0; arcArrow(g0, x, y, 30, ccw ? 110 : 250, ccw ? 250 : 110, RCOL, 2.4); if (opt.showP) T(g0, x, y - 38, `${u.name} = ${fmt(Math.abs(u.v))} ${FL}`, { anchor: 'middle', color: RCOL, size: 11.5, weight: 700 }); return; }
      arrowAt(u.p, [u.d[0] * u.v, u.d[1] * u.v], RCOL, opt.showP ? `${u.name} = ${fmt(Math.abs(u.v))} ${F}` : u.name, 22);
    });
    pinF.forEach((f) => arrowAt(f.p, f.v, PCOL, opt.showP ? `${f.name} = ${fmt(Math.hypot(...f.v))} ${F}` : f.name, 4));
    if (ks >= 0) g.Mb[ks].cps.forEach((M0, i) => { const pc = g.Mb[ks].pts.map((j) => [g.P[j].x, g.P[j].y]), mid = pc[Math.floor(pc.length / 2)], [x, y] = Pxy(mid), ccw = M0 > 0; arcArrow(g0, x, y, 20, ccw ? -40 : 220, ccw ? 220 : -40, COL.couple, 2.3); if (opt.showP) T(g0, x, y - 26, `${fmt(Math.abs(M0))} ${FL}`, { anchor: 'middle', color: COL.couple, size: 11.5 }); });
    else g.Mb.forEach((m) => m.cps.forEach((M0) => { const pc = m.pts.map((j) => [g.P[j].x, g.P[j].y]), mid = pc[Math.floor(pc.length / 2)], [x, y] = Pxy(mid), ccw = M0 > 0; arcArrow(g0, x, y, 20, ccw ? -40 : 220, ccw ? 220 : -40, COL.couple, 2.3); if (opt.showP) T(g0, x, y - 26, `${fmt(Math.abs(M0))} ${FL}`, { anchor: 'middle', color: COL.couple, size: 11.5 }); }));
    // member names
    g.Mb.forEach((m, k) => { if (!show(k)) return; const a = Pp(m.pts[0]), b = Pp(m.pts[Math.min(1, m.pts.length - 1)]); T(g0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 12, m.name, { anchor: 'middle', color: '#5a6b75', size: 11, weight: 700 }); });
  }

  /* -------- cords, springs, rings and pulleys -------- */
  /** Draws the network in a plane given 2D coordinates of each point (P2), used for the 2D layout and for each view in 3D. */
  function netPanel(g0, D, g, P2, opt, ghost, flat) {
    const F = g.c.F, pts = g.pts, pulley = new Set(), placed = [];
    // labels are nudged down until they clear the ones already placed (members seen end-on in a view overlap)
    const put = (x, y, txt, o) => {
      const w = txt.length * 6.6, l = (a) => (o.anchor === 'start' ? a : o.anchor === 'end' ? a - w : a - w / 2);
      for (let k = 0; k < 8 && placed.some((r) => Math.abs(r.y - y) < 13 && l(x) < r.x + r.w && l(x) + w > r.x); k++) y += 14;
      placed.push({ x: l(x), y, w }); T(g0, x, y, txt, o);
    };
    g.mem.forEach((m) => { if (m.type === 'known') [m.a, m.b].forEach((j) => { if (j != null && pts[j].fix) pulley.add(j); }); });
    const X = (j) => [D.X(P2[j][0]), D.Y(P2[j][1])];
    if (ghost) ghost.forEach((p, j) => { if (!pts[j].fix) { const q = [D.X(p[0]), D.Y(p[1])]; s('circle', { cx: q[0], cy: q[1], r: 6, fill: 'none', stroke: '#9aa5ad', 'stroke-dasharray': '3 2' }, g0); } });
    const span = Math.hypot(D.X(1) - D.X(0), 0) || 1;
    g.mem.forEach((m) => {
      const a = X(m.a);
      let b;
      if (m.type === 'free') { const v = m.v ? [m.v[0], m.v[1]] : [0, 1], L = Math.hypot(...v) || 1; b = [a[0] + (v[0] / L) * 90, a[1] - (v[1] / L) * 90]; }
      else b = X(m.b);
      const known = m.type === 'known', col = known ? '#7a3b33' : '#2c3e50';
      if (m.type === 'spring') zig(g0, a[0], a[1], b[0], b[1], '#2c3e50');
      else s('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: col, 'stroke-width': 2, 'stroke-dasharray': m.type === 'free' ? '6 4' : null }, g0);
      if (m.type === 'free') s('rect', { x: b[0] - 8, y: b[1] - 8, width: 16, height: 16, fill: 'url(#hatchE)', stroke: '#6b7785' }, g0);
      // a known tension usually comes from a weight hanging from the pulley at the fixed end
      if (known && !flat) { const j = pts[m.b] && pts[m.b].fix ? m.b : pts[m.a].fix ? m.a : null; if (j != null) { const p = X(j), h = 34 + 18 * Math.min(2, (m.F || 0) / (Math.max(...g.mem.map((x) => Math.abs(x.F || 0))) || 1)); s('line', { x1: p[0] + 10, y1: p[1], x2: p[0] + 10, y2: p[1] + h, stroke: col, 'stroke-width': 2 }, g0); s('rect', { x: p[0] + 2, y: p[1] + h, width: 16, height: 14, fill: '#d9b58a', stroke: '#8a6a3f' }, g0); } }
      const tl = m.type !== 'free' && !pts[m.a].fix && pts[m.b].fix ? 0.62 : m.type !== 'free' && pts[m.a].fix && !pts[m.b].fix ? 0.38 : 0.5, mx = a[0] + (b[0] - a[0]) * tl, my = a[1] + (b[1] - a[1]) * tl, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; if (ny > 0) { nx = -nx; ny = -ny; }
      const txt = opt.showP && Number.isFinite(m.F) ? `${m.name} = ${fmt(Math.abs(m.F))} ${F}` : m.name;
      put(mx + nx * 10, my + ny * 10, txt, { anchor: nx > 0.3 ? 'start' : nx < -0.3 ? 'end' : 'middle', color: known ? LCOL : RCOL, size: 11.5, weight: 700 });
    });
    pts.forEach((p, j) => {
      const q = X(j);
      if (p.fix) { if (pulley.has(j)) { s('circle', { cx: q[0], cy: q[1], r: 10, fill: '#dfe5ea', stroke: '#4a5661', 'stroke-width': 1.6 }, g0); s('circle', { cx: q[0], cy: q[1], r: 2.5, fill: '#4a5661' }, g0); } else s('rect', { x: q[0] - 8, y: q[1] - 8, width: 16, height: 16, fill: 'url(#hatchE)', stroke: '#6b7785' }, g0); }
      else s('circle', { cx: q[0], cy: q[1], r: 5.5, fill: '#fff', stroke: '#1d2733', 'stroke-width': 2.2 }, g0);
      T(g0, q[0] - 12, q[1] - 10, p.name, { anchor: 'end', color: '#1d2733', size: 12.5, weight: 800 });
    });
    g.loads.forEach((l) => {
      const q = X(l.at), v = [l.v[0], l.v[1]], m = Math.hypot(...v); if (!(m > 0)) return;
      const ux = v[0] / m, uy = -v[1] / m;
      arrowPx(g0, q[0] + ux * 8, q[1] + uy * 8, q[0] + ux * 52, q[1] + uy * 52, LCOL, 2.4, 10);
      put(q[0] + ux * 58 + (Math.abs(ux) > 0.3 ? 0 : 6), q[1] + uy * 58 + (uy > 0.3 ? 8 : 0), opt.showP ? `${l.name} = ${fmt(m)} ${F}` : l.name, { anchor: ux < -0.3 ? 'end' : 'start', color: LCOL, size: 11.5, weight: 700 });
    });
    return span;
  }
  function netBounds(P2, extra) {
    const xs = P2.map((p) => p[0]), ys = P2.map((p) => p[1]), e = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-9);
    return { xmin: Math.min(...xs) - e * 0.15, xmax: Math.max(...xs) + e * 0.15, ymin: Math.min(...ys) - e * (extra || 0.3), ymax: Math.max(...ys) + e * 0.15 };
  }
  function drawNet(svg, g, opt) {
    hatch(svg);
    const P2 = g.pts.map((p) => p.p), all = g.X0 ? P2.concat(g.X0) : P2;
    const D = UI.Draw2D(svg, netBounds(all), { pad: 58 });
    netPanel(D.root, D, g, P2, opt, g.X0);
  }
  function drawNet3views(svg, g, opt) {
    const { W, H } = Charts.clear(svg); hatch(svg);
    const views = [['Top view (x, y)', (p) => [p[0], p[1]]], ['Front view (x, z)', (p) => [p[0], p[2]]]], wide = W > 640;
    views.forEach(([name, f], k) => {
      const box = wide ? { x: (W / 2) * k, y: 0, w: W / 2, h: H } : { x: 0, y: (H / 2) * k, w: W, h: H / 2 };
      const gg = s('g', { transform: `translate(${box.x},${box.y})` }, svg);
      const sub = s('svg', { x: 0, y: 0, width: box.w, height: box.h, overflow: 'visible' }, gg);
      Object.defineProperty(sub, 'clientWidth', { value: box.w }); Object.defineProperty(sub, 'clientHeight', { value: box.h });
      const P2 = g.pts.map((p) => f(p.p)), G2 = g.X0 ? g.X0.map(f) : null;
      const D = UI.Draw2D(sub, netBounds(G2 ? P2.concat(G2) : P2, 0.35), { pad: 50 });
      const gv = Object.assign({}, g, { loads: g.loads.map((l) => Object.assign({}, l, { v: f(l.v) })), mem: g.mem.map((m) => Object.assign({}, m, { v: m.v ? f(m.v) : null })) });
      netPanel(D.root, D, gv, P2, opt, G2, true);
      T(gg, 12, 20, name, { color: '#5a6b75', size: 12, weight: 700 });
    });
  }

  M.draw2D = function (svg, res, U, opt) {
    const g = res.geo;
    if (g.kind === 'frame') return drawFrame(svg, g, opt);
    if (g.kind === 'stack') return drawStack(svg, g, opt);
    if (g.kind === 'pulley') return drawPulley(svg, g, opt);
    if (g.kind === 'particle') return drawParticle(svg, g, opt);
    if (g.kind === 'cablenet') return g.d3 ? drawNet3views(svg, g, opt) : drawNet(svg, g, opt);
    if (g.kind === 'rigid') return drawRigid(svg, g, opt);
    if (g.kind === 'rigid3d') {
      const F = g.c.F, pts = g.members.flat().concat(g.sups.map((x) => x.p), g.loads.map((l) => l.p)), e = Math.max(...[0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]))), 1e-9);
      const fm = Math.max(...g.loads.map((l) => Math.hypot(...l.v)), ...g.unk.filter((u) => !u.m).map((u) => Math.abs(u.v)), 1e-300), its = [];
      g.members.forEach(([a, b]) => its.push({ a, b, kind: 'line', color: '#4a5661', w: 4 }));
      g.unk.forEach((u) => { if (u.end) its.push({ a: u.p, b: u.end, kind: 'line', color: '#9aa5ad', w: 1.3, dash: '5 4' }); });
      g.loads.forEach((l) => { const m = Math.hypot(...l.v); if (!(m > 0)) return; const k = (e * (0.2 + 0.25 * m / fm)) / m; its.push({ a: l.p.map((x, i) => x - l.v[i] * k), b: l.p, color: LCOL, w: 2.6, label: opt.showP ? `${fmt(m)} ${F}` : l.name }); });
      g.unk.forEach((u) => { if (u.m || !(Math.abs(u.v) > 0)) return; const sg = Math.sign(u.v), L = e * (0.15 + 0.25 * Math.abs(u.v) / fm); its.push({ a: u.p.map((x, i) => x - u.d[i] * sg * L), b: u.p, color: RCOL, w: 2.4, label: opt.showP ? `${u.name} = ${fmt(Math.abs(u.v))} ${F}` : u.name }); });
      g.sups.forEach((x) => its.push({ a: x.p, kind: 'dot', color: '#1d2733', label: x.L }));
      return Charts.twoViews(svg, its);
    }
    // particle in space: top and front views
    const F = g.c.F, items = [], A = g.A, ext = Math.max(...g.cables.filter((c) => c.end).map((c) => Math.hypot(c.end[0] - A[0], c.end[1] - A[1], c.end[2] - A[2])), 1);
    const Tm = Math.max(...g.cables.map((c) => c.T), 1e-300);
    g.cables.forEach((c) => {
      const end = c.end || A.map((v, i) => v + c.u[i] * ext);
      items.push({ a: A, b: end, kind: 'line', color: '#9aa5ad', w: 1.3, dash: '5 4' });
      items.push({ a: A, b: A.map((v, i) => v + c.u[i] * ext * (0.3 + 0.4 * c.T / Tm)), color: RCOL, w: 2.8, label: opt.showP ? `F_${c.name} = ${fmt(c.T)} ${F}` : `F_${c.name}` });
      if (c.end) items.push({ a: c.end, kind: 'dot', color: '#5a6b75', label: c.name[1] });
    });
    g.K.forEach((k) => { const m = Math.hypot(...k.v) || 1; items.push({ a: A, b: A.map((v, i) => v + (k.v[i] / m) * ext * 0.6), color: LCOL, w: 2.8, label: opt.showP ? `${k.name} = ${fmt(m)} ${F}` : k.name }); });
    items.push({ a: A, kind: 'dot', color: '#1d2733', label: 'A' });
    Charts.twoViews(svg, items);
  };

  /* ------------------------------------------------------------------ */
  /* 3D views (book z up is drawn as view y)                            */
  /* ------------------------------------------------------------------ */
  const V = (p) => [p[0], p[2], -p[1]];
  function arrow3(v, a, b, color, lw) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (!(L > 0)) return;
    v.line([a, b], color, lw || 2.4);
    const u = d.map((x) => x / L), hs = Math.min(L * 0.3, v._hs || L * 0.15), n = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const c = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]], base = b.map((x, i) => x - u[i] * hs);
    [1, -1].forEach((sg) => v.line([b, base.map((x, i) => x + c[i] * sg * hs * 0.4)], color, lw || 2.4));
  }
  M.draw3D = function (v, res, U, opt) {
    const g = res.geo, F = g.c.F, lab = (n, x, u) => (opt.showP ? `${n} = ${fmt(x)} ${u}` : n);
    if (g.kind === 'pulley') {
      g.B.forEach((b, i) => { const x = i * 2, y = b.fixed ? 0 : b.kind === 'weight' ? -4 : -2; if (b.kind === 'weight') v.box(x - 0.4, y - 0.4, -0.4, x + 0.4, y + 0.4, 0.4, '#d9b58a', 1, '#8a6a3f'); else { const m = 24; for (let k = 0; k < m; k++) { const a = (2 * Math.PI * k) / m, a2 = (2 * Math.PI * (k + 1)) / m; v.face([[x + 0.4 * Math.cos(a), y + 0.4 * Math.sin(a), -0.15], [x + 0.4 * Math.cos(a2), y + 0.4 * Math.sin(a2), -0.15], [x + 0.4 * Math.cos(a2), y + 0.4 * Math.sin(a2), 0.15], [x + 0.4 * Math.cos(a), y + 0.4 * Math.sin(a), 0.15]], '#dfe6ea', 1, '#4a5661', 0.6, 0, [Math.cos(a), Math.sin(a), 0]); } } v.line([[x, y + 0.4, 0], [x, 1.5, 0]], '#1d2733', 2); v.label([x, y - 0.7, 0], b.name, '#1d2733'); });
      v.box(-1, 1.5, -0.6, g.B.length * 2 - 1, 1.8, 0.6, '#cfd8de', 1, '#4a5661');
      v.autoBounds(); return;
    }
    if (g.kind === 'stack') {
      // cylinders as prisms of a few faces, the bin as two walls and a floor
      const sc = 10 / g.B, dep = 3, cyl = (P, r, col) => { const m = 28; for (let i = 0; i < m; i++) { const a = (2 * Math.PI * i) / m, b2 = (2 * Math.PI * (i + 1)) / m, p = (t, z) => [(P[0] + r * Math.cos(t)) * sc, (P[1] + r * Math.sin(t)) * sc, z]; v.face([p(a, -dep), p(b2, -dep), p(b2, dep), p(a, dep)], col, 1, '#4a5661', 0.6, 0, [Math.cos((a + b2) / 2), Math.sin((a + b2) / 2), 0]); } const cap = (z, s2) => { const pts = []; for (let i = 0; i < m; i++) { const t = (2 * Math.PI * i) / m; pts.push([(P[0] + r * Math.cos(t)) * sc, (P[1] + r * Math.sin(t)) * sc, z]); } v.face(pts, col, 1, '#4a5661', 1, 0, [0, 0, s2]); }; cap(dep, 1); cap(-dep, -1); };
      v.box(-0.4, 0, -dep - 0.5, 0, g.H * sc * 1.05, dep + 0.5, '#cfd8de', 0.5, '#4a5661'); v.box(g.B * sc, 0, -dep - 0.5, g.B * sc + 0.4, g.H * sc * 1.05, dep + 0.5, '#cfd8de', 0.5, '#4a5661'); v.box(-0.4, -0.4, -dep - 0.5, g.B * sc + 0.4, 0, dep + 0.5, '#cfd8de', 1, '#4a5661');
      g.it.forEach((c, i) => { cyl(g.P[i], c.r, '#dfe6ea'); v.label([g.P[i][0] * sc, g.P[i][1] * sc, dep + 0.2], String(i + 1), '#1d2733'); });
      g.C.forEach((k) => v.label([k.pt[0] * sc, k.pt[1] * sc, dep + 0.4], opt.showP ? `${k.name} = ${fmt(k.N)} ${F}` : k.name, RCOL));
      v.autoBounds(); return;
    }
    if (g.kind === 'particle3d') {
      const A = g.A, ext = Math.max(...g.cables.filter((c) => c.end).map((c) => Math.hypot(c.end[0] - A[0], c.end[1] - A[1], c.end[2] - A[2])), 1); v._hs = ext * 0.07;
      g.cables.forEach((c) => {
        const end = c.end || A.map((x, i) => x + c.u[i] * ext);
        v.line([V(A), V(end)], '#2c3e50', 2.4);
        if (c.end) { const e = V(end), h = ext * 0.05; v.box(e[0] - h, e[1] - h, e[2] - h, e[0] + h, e[1] + h, e[2] + h, '#8d98a3', 1, '#4a5661'); }
        const mid = A.map((x, i) => x + c.u[i] * ext * 0.45); arrow3(v, V(A), V(mid), RCOL, 3); v.label(V(mid), lab(`F_${c.name}`, c.T, F), RCOL);
      });
      const W = g.K.find((k) => k.name === 'W'), a = V(A), h = ext * 0.14;
      if (W) { v.line([a, [a[0], a[1] - ext * 0.35, a[2]]], '#2c3e50', 2); v.box(a[0] - h, a[1] - ext * 0.35 - 2 * h, a[2] - h, a[0] + h, a[1] - ext * 0.35, a[2] + h, '#d9b58a', 1, '#8a6a3f'); v.label([a[0] + h, a[1] - ext * 0.35 - h, a[2] + h], lab('W', -W.v[2], F), LCOL); }
      g.K.filter((k) => k.name !== 'W').forEach((k) => { const m = Math.hypot(...k.v) || 1, tip = A.map((x, i) => x + (k.v[i] / m) * ext * 0.5); arrow3(v, V(A), V(tip), LCOL, 2.6); v.label(V(tip), lab(k.name, m, F), LCOL); });
      const L = ext * 0.5; [[[L, 0, 0], 'x'], [[0, L, 0], 'y'], [[0, 0, L], 'z']].forEach(([p, n]) => { arrow3(v, V(A), V(A.map((x, i) => x + p[i])), COL.axis, 1.3); v.label(V(A.map((x, i) => x + p[i] * 1.08)), n, COL.axis); });
      v.label(a, 'A', '#1d2733');
      v.autoBounds(); return;
    }
    if (g.kind === 'cablenet') {
      const P3 = g.pts.map((p) => (g.d3 ? p.p : [p.p[0], 0, p.p[1]])), all = P3.concat(g.X0 ? g.X0.map((p) => (g.d3 ? p : [p[0], 0, p[1]])) : []);
      const e = Math.max(...[0, 1, 2].map((k) => Math.max(...all.map((p) => p[k])) - Math.min(...all.map((p) => p[k]))), 1e-9), h = e * 0.025; v._hs = e * 0.04;
      const up = (p) => (g.d3 ? p : [p[0], 0, p[1]]);
      g.mem.forEach((m) => {
        const a = P3[m.a], b = m.type === 'free' ? a.map((x, i) => x + (up(m.v || [0, 1, 0])[i] / (Math.hypot(...(m.v || [0, 1])) || 1)) * e * 0.4) : P3[m.b];
        v.line([V(a), V(b)], m.type === 'known' ? '#7a3b33' : m.type === 'spring' ? '#2e5f80' : '#2c3e50', m.type === 'spring' ? 3.2 : 2.2);
        const mid = a.map((x, i) => (x + b[i]) / 2); v.label(V(mid), opt.showP && Number.isFinite(m.F) ? `${m.name} = ${fmt(Math.abs(m.F))} ${F}` : m.name, m.type === 'known' ? LCOL : RCOL);
      });
      g.pts.forEach((p, j) => { const q = V(P3[j]), k = p.fix ? h * 1.4 : h; v.box(q[0] - k, q[1] - k, q[2] - k, q[0] + k, q[1] + k, q[2] + k, p.fix ? '#8d98a3' : '#ffffff', 1, '#1d2733'); v.label([q[0] + k * 2, q[1] + k * 2, q[2]], p.name, '#1d2733'); });
      g.loads.forEach((l) => { const vv = up(l.v), m = Math.hypot(...vv); if (!(m > 0)) return; const a = P3[l.at], tip = a.map((x, i) => x + (vv[i] / m) * e * 0.25); arrow3(v, V(a), V(tip), LCOL, 2.6); v.label(V(tip), lab(l.name, m, F), LCOL); });
      v.autoBounds(); return;
    }
    if (g.kind === 'frame') {
      const xs = g.P.map((p) => p.x), ys = g.P.map((p) => p.y), e = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-9), z = e * 0.04, th = e * 0.018;
      v._hs = e * 0.035;
      g.Mb.forEach((m, k) => { for (let i = 0; i + 1 < m.pts.length; i++) { const a = g.P[m.pts[i]], b = g.P[m.pts[i + 1]], L = Math.hypot(b.x - a.x, b.y - a.y); if (!(L > 0)) continue; const n = [-(b.y - a.y) / L * th, (b.x - a.x) / L * th], dz = (k % 2) * z * 2.2; v.extrude([[a.x + n[0], a.y + n[1]], [b.x + n[0], b.y + n[1]], [b.x - n[0], b.y - n[1]], [a.x - n[0], a.y - n[1]]], -z + dz, z + dz, MCOLS[k % MCOLS.length], 1, '#4a5661'); } });
      g.pins.forEach((pn) => { const p = g.P[pn.pt]; v.line([[p.x, p.y, -z * 1.5], [p.x, p.y, z * 4]], '#1d2733', 3); v.label([p.x, p.y + th * 3, z * 4], p.name, '#1d2733'); });
      const all = [].concat(...g.Mb.map((m) => m.loads)), Fmax = Math.max(...all.map((l) => l.F), ...g.unk.filter((u) => !u.m).map((u) => Math.abs(u.v)), 1e-300), kk = (e * 0.3) / Fmax;
      all.forEach((l) => { if (!(l.F > 0)) return; const tip = [l.p[0], l.p[1], z * 1.3], tail = [tip[0] - l.Fx * kk, tip[1] - l.Fy * kk, tip[2]]; arrow3(v, tail, tip, LCOL, 2.6); if (opt.showP) v.label(tail, `${fmt(l.F)} ${F}`, LCOL); });
      g.unk.forEach((u) => { if (u.kind !== 'support' || u.m || !(Math.abs(u.v) > 0)) return; const sg = Math.sign(u.v), tip = [u.p[0] - u.d[0] * sg * e * 0.03, u.p[1] - u.d[1] * sg * e * 0.03, z * 1.3], tail = [tip[0] - u.d[0] * sg * Math.abs(u.v) * kk, tip[1] - u.d[1] * sg * Math.abs(u.v) * kk, tip[2]]; arrow3(v, tail, tip, RCOL, 2.6); v.label(tail, lab(u.name, Math.abs(u.v), F), RCOL); });
      g.sups.forEach((sp) => { const h = e * 0.03; v.box(sp.x - h, sp.y - h * 2.2, -z * 2, sp.x + h, sp.y - th, z * 2, sp.type === 'fixed' ? '#7f8c8d' : '#cfe8d8', 1, '#1e7a45'); });
      v.autoBounds(); return;
    }
    if (g.kind === 'rigid3d') {
      const pts = g.members.flat().concat(g.sups.map((x) => x.p), g.loads.map((l) => l.p)), e = Math.max(...[0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]))), 1e-9);
      const fm = Math.max(...g.loads.map((l) => Math.hypot(...l.v)), ...g.unk.filter((u) => !u.m).map((u) => Math.abs(u.v)), 1e-300); v._hs = e * 0.035;
      g.members.forEach(([a, b]) => { v.line([V(a), V(b)], '#4a5661', 7); v.line([V(a), V(b)], '#b9c2cb', 4); });
      g.unk.forEach((u) => { if (u.end) { v.line([V(u.p), V(u.end)], '#2c3e50', 1.8); const h = e * 0.025, q = V(u.end); v.box(q[0] - h, q[1] - h, q[2] - h, q[0] + h, q[1] + h, q[2] + h, '#8d98a3', 1, '#4a5661'); } });
      g.sups.forEach((x) => { const h = e * 0.03, q = V(x.p); if (x.type !== 'cable' && x.type !== 'link') v.box(q[0] - h, q[1] - h, q[2] - h, q[0] + h, q[1] + h, q[2] + h, x.type === 'fixed' ? '#7f8c8d' : '#cfe8d8', 1, '#1e7a45'); v.label([q[0] + h, q[1] + h * 2, q[2]], x.L, '#1d2733'); });
      g.loads.forEach((l) => { const m = Math.hypot(...l.v); if (!(m > 0)) return; const k = (e * (0.2 + 0.25 * m / fm)) / m, tail = l.p.map((x, i) => x - l.v[i] * k); arrow3(v, V(tail), V(l.p), LCOL, 2.8); v.label(V(tail), lab(l.name, m, F), LCOL); });
      g.unk.forEach((u) => {
        if (!(Math.abs(u.v) > 0)) return;
        const sg = Math.sign(u.v), L = u.m ? e * 0.3 : e * (0.15 + 0.25 * Math.abs(u.v) / fm);
        if (u.m) { const tip = u.p.map((x, i) => x + u.d[i] * sg * L), mid = u.p.map((x, i) => x + u.d[i] * sg * L * 0.82); arrow3(v, V(u.p), V(tip), COL.couple, 2.4); arrow3(v, V(u.p), V(mid), COL.couple, 2.4); v.label(V(tip), lab(u.name, Math.abs(u.v), g.c.FL), COL.couple); return; }
        const tail = u.p.map((x, i) => x - u.d[i] * sg * L); arrow3(v, V(tail), V(u.p), RCOL, 2.6); v.label(V(tail), lab(u.name, Math.abs(u.v), F), RCOL);
      });
      const L0 = e * 0.25; [[[L0, 0, 0], 'x'], [[0, L0, 0], 'y'], [[0, 0, L0], 'z']].forEach(([p, n]) => { arrow3(v, V([0, 0, 0]), V(p), COL.axis, 1.3); v.label(V(p.map((x) => x * 1.1)), n, COL.axis); });
      v.autoBounds(); return;
    }
    if (g.kind === 'particle') {
      const all = g.K.concat(g.U), Fm = Math.max(...all.map((f) => f.F), 1e-300), R = 1; v._hs = 0.1;
      v.box(-0.05, -0.05, -0.05, 0.05, 0.05, 0.05, '#1d2733', 1, null);
      g.U.forEach((u) => { const m = Math.hypot(...u.v) || 1, e = [u.v[0] / m * 1.3, u.v[1] / m * 1.3, 0]; v.line([[0, 0, 0], e], u.type === 'spring' ? '#5a6b75' : '#2c3e50', 1.6, [5, 4]); v.box(e[0] - 0.06, e[1] - 0.06, -0.15, e[0] + 0.06, e[1] + 0.06, 0.15, '#8d98a3', 1, '#4a5661'); });
      const draw = (f, col) => { if (!(f.F > 0)) return; const k = (R * (0.35 + 0.55 * f.F / Fm)) / f.F, tip = [f.v[0] * k, f.v[1] * k, 0]; arrow3(v, [0, 0, 0], tip, col, 3); v.label(tip, lab(f.name, f.F, F), col); };
      g.K.forEach((k) => draw(k, LCOL)); g.U.forEach((u) => draw(u, RCOL));
      v.autoBounds(); return;
    }
    // rigid body: extrude the outline
    const geom = g.outline.concat(g.sups.map((sp) => sp.p)), xs = geom.map((p) => p[0]), ys = geom.map((p) => p[1]), e = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-9), th = e * 0.02, z = e * 0.06;
    v._hs = e * 0.04;
    for (let i = 0; i + 1 < g.outline.length; i++) {
      const a = g.outline[i], b = g.outline[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(L > 0)) continue;
      const n = [-(b[1] - a[1]) / L * th, (b[0] - a[0]) / L * th];
      v.extrude([[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]], -z, z, '#b9c2cb', 1, '#4a5661');
    }
    const Fmax = Math.max(...g.loads.map((l) => l.F), ...g.unk.filter((u) => !u.m).map((u) => Math.abs(u.v)), 1e-300), k = (e * 0.3) / Fmax;
    g.loads.forEach((l) => { if (!(l.F > 0)) return; const tip = [l.p[0], l.p[1], z * 1.2], tail = [tip[0] - l.v[0] * k, tip[1] - l.v[1] * k, tip[2]]; arrow3(v, tail, tip, LCOL, 2.8); if (opt.showP) v.label(tail, `${fmt(l.F)} ${F}`, LCOL); });
    g.unk.forEach((u) => {
      if (u.m || !(Math.abs(u.v) > 0)) return;
      const sg = Math.sign(u.v), tip = [u.p[0] - u.d[0] * sg * e * 0.04, u.p[1] - u.d[1] * sg * e * 0.04, z * 1.2], tail = [tip[0] - u.d[0] * sg * Math.abs(u.v) * k, tip[1] - u.d[1] * sg * Math.abs(u.v) * k, tip[2]];
      arrow3(v, tail, tip, RCOL, 2.8); v.label(tail, lab(u.name, Math.abs(u.v), F), RCOL);
    });
    g.unk.filter((u) => u.m && u.v).forEach((u) => { arrow3(v, [u.p[0], u.p[1], 0], [u.p[0], u.p[1], Math.sign(u.v) * e * 0.3], RCOL, 2.6); v.label([u.p[0], u.p[1], Math.sign(u.v) * e * 0.33], lab(u.name, Math.abs(u.v), g.c.FL), RCOL); });
    g.sups.forEach((sp) => v.label([sp.p[0], sp.p[1], -z * 1.5], sp.L, '#1d2733'));
    v.autoBounds();
  };

  /* ------------------------------------------------------------------ */
  /* Presets                                                            */
  /* ------------------------------------------------------------------ */
  const ld = (F, ang, x, y) => newLoad({ by: 'polar', F, ang, x, y });
  const U1 = (name, ang, o) => Object.assign({ name, type: 'cable', ang, k: 0, P: 0 }, o);
  const FP = (s2) => s2.split(' ').map((t) => { const [name, x, y] = t.split(','); return { name, x: +x, y: +y }; });
  const FL1 = (at, Fx, Fy, mem) => ({ mem: mem || '', at, by: 'comp', Fx, Fy, F: Math.hypot(Fx, Fy), ang: 270, dx: 4, dy: 3 });
  const NP = (str) => str.split(' ').map((t) => { const [name, x, y, z, k] = t.split(','); return { name, x: +x, y: +y, z: +z, kind: k === 'r' ? 'ring' : 'fixed' }; });
  const NM = (a, b, type, o) => Object.assign({ a, b, type, k: 0, L0: 0, T: 0 }, o || {});
  const NET = (fu, o) => ({ mode: 'net', fu, cn: Object.assign({ dim: '2d', task: 'forces', capOn: false, capT: 100 }, o) });
  const MA = Math.atan2(8, 12) * 180 / Math.PI;
  const PT = (str) => str.split(' ').map((t) => { const [name, x, y] = t.split(','); return { name, x: +x, y: +y }; });
  const WP = (mem, from, to, coef, p, spacing) => ({ mem, from, to, dir: 'normal', side: 'right', p, coef, spacing, w1: 0, w2: 0, ang: 0 });
  const PL = (at, F, ang) => ({ mem: '', at, by: 'polar', F, ang, Fx: 0, Fy: 0, dx: 4, dy: 3 });
  const FR = (o) => ({ mode: 'frame', fu: o.fu || 'kN', fm: Object.assign({ points: [], members: [], supports: [], loads: [], couples: [], dists: [], sel: '' }, o) });
  M.presets = [
    { name: 'Test: CE Ref 6 Apr 2025 #4, pulley system (Figure 1), W1 = 500 N, weightless pulleys: W2 = 125 N', units: 'SI', state: { mode: 'pulley', fu: 'N', pul: { ropes: '1 2', bodies: [{ name: 'A', kind: 'pulley', fixed: true, W: 0, unk: false, pulls: '2:-2' }, { name: 'B', kind: 'pulley', fixed: false, W: 0, unk: false, pulls: '2:1 1:-2' }, { name: 'C', kind: 'pulley', fixed: false, W: 0, unk: false, pulls: '2:1 1:2' }, { name: 'W1', kind: 'weight', fixed: false, W: 500, unk: false, pulls: '', on: 'C' }, { name: 'W2', kind: 'weight', fixed: false, W: 100, unk: true, pulls: '1:1', on: '' }] } },
      expect: [{ k: 'Weight W2 needed', v: 125 }] },
    { name: 'Test: CE Ref 6 Apr 2025 #5, the same with W1 = 750 N and 50-N pulleys: tension between A and B 425 N', units: 'SI', state: { mode: 'pulley', fu: 'N', pul: { ropes: '1 2', bodies: [{ name: 'A', kind: 'pulley', fixed: true, W: 50, unk: false, pulls: '2:-2' }, { name: 'B', kind: 'pulley', fixed: false, W: 50, unk: false, pulls: '2:1 1:-2' }, { name: 'C', kind: 'pulley', fixed: false, W: 50, unk: false, pulls: '2:1 1:2' }, { name: 'W1', kind: 'weight', fixed: false, W: 750, unk: false, pulls: '', on: 'C' }, { name: 'W2', kind: 'weight', fixed: false, W: 100, unk: true, pulls: '1:1', on: '' }] } },
      expect: [{ k: 'Tension in rope 2', v: 425 }] },
    { name: 'Test: CE Ref 6 Apr 2025 #6, pulley system (Figure 2), W = 900 N: tension in rope 4 (the loop over A) 225 N', units: 'SI', state: { mode: 'pulley', fu: 'N', pul: { ropes: '1 34', bodies: [{ name: 'A', kind: 'pulley', fixed: false, W: 0, unk: false, pulls: '34:2 1:-1' }, { name: 'B', kind: 'pulley', fixed: false, W: 0, unk: false, pulls: '1:2' }, { name: 'W', kind: 'weight', fixed: false, W: 900, unk: false, pulls: '', on: 'B' }] } },
      expect: [{ k: 'Tension in rope 34', v: 225 }, { k: 'Tension in rope 1', v: 450 }] },
    { name: 'Test: CE Ref 4 May 2015 #14–16, gable frame under wind 1.44 kPa, coefficients 0.8, −0.1, −0.2, −0.4, frames 6 m apart (A_y 27.756 down, B_y 16.092, total 64.8 kN)', units: 'SI', state: FR({ points: PT('A,0,0 C,0,6 D,4.5,9 E,9,6 B,9,0'), members: [{ name: 'F', pts: 'A C D E B' }], supports: [{ at: 'A', type: 'pin', ang: 90, mem: '' }, { at: 'B', type: 'roller', ang: 90, mem: '' }], dists: [WP('F', 'A', 'C', 0.8, 1.44, 6), WP('F', 'C', 'D', -0.1, 1.44, 6), WP('F', 'D', 'E', -0.2, 1.44, 6), WP('F', 'E', 'B', -0.4, 1.44, 6)] }),
      expect: [{ k: 'A_y', v: -27.756 }, { k: 'N_B', v: 16.092 }, { k: 'A_x', v: -64.8 }] },
    { name: 'Test: CE Ref 4 May 2016 #19–21, three-hinged gable frame under wind (A_v 20.16 down, B_h 12.672, A_h 35.712 kN)', units: 'SI', state: FR({ points: PT('A,0,0 C,0,4 D,6,6 E,12,4 B,12,0'), members: [{ name: 'L', pts: 'A C D' }, { name: 'R', pts: 'D E B' }], supports: [{ at: 'A', type: 'pin', ang: 90, mem: '' }, { at: 'B', type: 'pin', ang: 90, mem: '' }], dists: [WP('L', 'A', 'C', 0.8, 1.44, 6), WP('L', 'C', 'D', -0.1, 1.44, 6), WP('R', 'D', 'E', -0.5, 1.44, 6), WP('R', 'E', 'B', -0.4, 1.44, 6)] }),
      expect: [{ k: 'A_y', v: -20.16 }, { k: 'B_x', v: -12.672 }, { k: 'A_x', v: -35.712 }] },
    { name: 'Test: CE Ref 4 Nov 2017 #13–15, three-hinged frame, 1.44 kPa windward and 0.9 kPa suction leeward (vertical 9.72 + 9.72, lateral 84.24, C_H 9.72 kN)', units: 'SI', state: FR({ points: PT('A,0,0 G,0,3 C,6,6 H,12,3 B,12,0'), members: [{ name: 'L', pts: 'A G C' }, { name: 'R', pts: 'C H B' }], supports: [{ at: 'A', type: 'pin', ang: 90, mem: '' }, { at: 'B', type: 'pin', ang: 90, mem: '' }], dists: [WP('L', 'A', 'G', 1, 1.44, 6), WP('L', 'G', 'C', 1, 1.44, 6), WP('R', 'C', 'H', -1, 0.9, 6), WP('R', 'H', 'B', -1, 0.9, 6)] }),
      expect: [{ k: 'A_y', v: 9.72 }, { k: 'B_y', v: 9.72 }, { k: 'C_x on R', v: 9.72 }] },
    { name: 'Test: CE Ref 5 May 2022 #1–3, portable seat on a rough floor, W = 2300 N, μ = 0.25 (R_D 862.5, cable 4168.75, R_E 1453.6 N; slip at C)', units: 'SI', state: FR({ fu: 'N', points: PT('A,0,0.8 S,0.3,0.8 D,0.8,0.8 B,0.4,0.4 G,0.6,0.2 C,0.8,0 F,0.2,0.2 E,0,0').map((pp) => (pp.name === 'D' ? Object.assign(pp, { rest: 90 }) : pp)), members: [{ name: 'AD', pts: 'A S D' }, { name: 'AC', pts: 'A B G C' }, { name: 'DE', pts: 'D B F E' }, { name: 'FG', pts: 'F G' }], supports: [{ at: 'C', type: 'rough', mu: 0.25, ang: 90, mem: '' }, { at: 'E', type: 'rough', mu: 0.25, ang: 90, mem: '' }], loads: [{ mem: '', at: 'S', by: 'comp', Fx: 0, Fy: -2300, F: 2300, ang: 270, dx: 4, dy: 3 }] }),
      expect: [{ k: 'Pin D: resultant', v: 862.5 }, { k: 'Pin F: resultant', v: 4168.75 }, { k: 'Resultant at E', v: 1453.6 }] },
    { name: 'Test: CE Ref 5 Nov 2021 #13–15, semicircular arch, radius 2 m, three radial loads: moment at P1 0.457 kN·m', units: 'SI', state: FR({ points: [{ name: 'A', x: -2, y: 0 }, { name: 'C', x: -1.7320508, y: 1 }, { name: 'D', x: 0, y: 2 }, { name: 'E', x: 1.4142136, y: 1.4142136 }, { name: 'B', x: 2, y: 0 }], members: [{ name: 'AB', pts: 'A C D E B', arc: true, cx: 0, cy: 0 }], supports: [{ at: 'A', type: 'roller', ang: 90, mem: '' }, { at: 'B', type: 'pin', ang: 90, mem: '' }], loads: [PL('C', 2.7, -30), PL('D', 1.35, 270), PL('E', 1, 225)], cut: { on: true, mem: 'AB', at: 'C', sec: { kind: 'none' } } }),
      expect: [{ k: 'B_x', v: -1.631 }, { k: 'N_A', v: 1.704 }, { k: 'Bending moment at the cut M', v: 0.457 }] },
    { name: 'Test: CE Ref 5 May 2022 #28–30, semicircular arc, radius 2.5 m, three radial loads (R_A 2.152 kN, moment at E 1.372 kN·m)', units: 'SI', state: FR({ points: [{ name: 'A', x: -2.5, y: 0 }, { name: 'C', x: -2.1650635, y: 1.25 }, { name: 'D', x: 0, y: 2.5 }, { name: 'E', x: 1.767767, y: 1.767767 }, { name: 'B', x: 2.5, y: 0 }], members: [{ name: 'AB', pts: 'A C D E B', arc: true, cx: 0, cy: 0 }], supports: [{ at: 'A', type: 'pin', ang: 90, mem: '' }, { at: 'B', type: 'roller', ang: 90, mem: '' }], loads: [PL('C', 2.2, -30), PL('D', 1.8, 270), PL('E', 1.2, 225)], cut: { on: true, mem: 'AB', at: 'E', sec: { kind: 'none' } } }),
      expect: [{ k: 'Resultant at A', v: 2.152 }, { k: 'Bending moment at the cut M', v: 1.372 }] },
    { name: 'Test: CE Ref 6 Apr 2025 #16–18, quarter-circle pipe cantilever (the book says semicircular), R = 0.8 m, 200 × 11 pipe, P = 20 kN, cut at 30° (V 10 kN, 2.65 and 7.33 MPa)', units: 'SI', state: FR({ points: [{ name: 'A', x: 0, y: 0.8 }, { name: 'C', x: 0.69282, y: 0.4 }, { name: 'B', x: 0.8, y: 0 }], members: [{ name: 'AB', pts: 'A C B', arc: true, cx: 0, cy: 0 }], supports: [{ at: 'A', type: 'fixed', ang: 90, mem: '' }], loads: [PL('B', 20, 270)], cut: { on: true, mem: 'AB', at: 'C', sec: { kind: 'tube', do: 200, t: 11, d: 50, b: 100, h: 200 } } }),
      expect: [{ k: 'Shear at the cut V', v: 10 }, { k: 'Axial stress at the cut', v: 2.65 }, { k: 'Bending stress at the cut', v: 7.33 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #7–9, three 500-mm cylinders (400 N) in an 800-mm bin: R_F 1200, R_A 500, friction at E 0.15 × 600 = 90 N', units: 'SI', state: ((o) => ({ mode: 'stack', fu: 'N', stack: Object.assign({ width: 800, layout: 'zigzag', items: [], pos: [], names: {}, mu: 0, muAt: '', sel: '' }, o) }))({ width: 800, layout: 'zigzag', items: [{ D: 500, W: 400 }, { D: 500, W: 400 }, { D: 500, W: 400 }], names: { '1-floor': 'F', '1-left': 'E', '1-2': 'B', '2-right': 'D', '2-3': 'A', '3-left': 'C' }, mu: 0.15, muAt: 'E' }),
      expect: [{ k: 'Reaction at F', v: 1200 }, { k: 'Reaction at A', v: 500 }, { k: 'Reaction at B', v: 1000 }, { k: 'Friction force at E', v: 90 }] },
    { name: 'Test: CE Ref 4 Nov 2016 #10–12, three 0.6-m cylinders (800 N) in a 1.2-m bin, triangular stack: R_A 461.88, R_D 230.94, R_G 1200 N', units: 'SI', state: ((o) => ({ mode: 'stack', fu: 'N', stack: Object.assign({ width: 800, layout: 'zigzag', items: [], pos: [], names: {}, mu: 0, muAt: '', sel: '' }, o) }))({ width: 1200, layout: 'triangle', items: [{ D: 600, W: 800 }, { D: 600, W: 800 }, { D: 600, W: 800 }], names: { '1-floor': 'F', '1-left': 'D', '1-2': 'C', '1-3': 'A', '2-floor': 'G', '2-right': 'E', '2-3': 'B' } }),
      expect: [{ k: 'Reaction at A', v: 461.88 }, { k: 'Reaction at D', v: 230.94 }, { k: 'Reaction at G', v: 1200 }, { k: 'Reaction at C', v: 0 }] },
    { name: 'Test: CE Ref 4 Nov 2017 #1–3, zig-zag stack, D = 0.5 m, W = 400 N, 0.8-m bin: R_A 500, R_E 600, R_F 1200 N', units: 'SI', state: ((o) => ({ mode: 'stack', fu: 'N', stack: Object.assign({ width: 800, layout: 'zigzag', items: [], pos: [], names: {}, mu: 0, muAt: '', sel: '' }, o) }))({ width: 800, layout: 'zigzag', items: [{ D: 500, W: 400 }, { D: 500, W: 400 }, { D: 500, W: 400 }], names: { '1-floor': 'F', '1-left': 'E', '1-2': 'C', '2-right': 'D', '2-3': 'A', '3-left': 'B' } }),
      expect: [{ k: 'Reaction at A', v: 500 }, { k: 'Reaction at E', v: 600 }, { k: 'Reaction at F', v: 1200 }] },
    { name: 'Test: CE Ref 4 Nov 2017 #4–6, triangular stack, D = 500 mm, W = 400 N, 1-m bin: R_B 230.94, R_E 115.47, R_F 600 N', units: 'SI', state: ((o) => ({ mode: 'stack', fu: 'N', stack: Object.assign({ width: 800, layout: 'zigzag', items: [], pos: [], names: {}, mu: 0, muAt: '', sel: '' }, o) }))({ width: 1000, layout: 'triangle', items: [{ D: 500, W: 400 }, { D: 500, W: 400 }, { D: 500, W: 400 }], names: { '1-floor': 'F', '1-left': 'D', '1-2': 'C', '1-3': 'A', '2-floor': 'G', '2-right': 'E', '2-3': 'B' } }),
      expect: [{ k: 'Reaction at B', v: 230.94 }, { k: 'Reaction at E', v: 115.47 }, { k: 'Reaction at F', v: 600 }] },
    { name: 'Test: CE Ref 5 Nov 2021 #4–6, triangular stack, D = 800 mm, W = 1500 N, 1.6-m bin: R_B 866.03, R_D 0, R_F 2250 N', units: 'SI', state: ((o) => ({ mode: 'stack', fu: 'N', stack: Object.assign({ width: 800, layout: 'zigzag', items: [], pos: [], names: {}, mu: 0, muAt: '', sel: '' }, o) }))({ width: 1600, layout: 'triangle', items: [{ D: 800, W: 1500 }, { D: 800, W: 1500 }, { D: 800, W: 1500 }], names: { '1-floor': 'G', '1-left': 'C', '1-2': 'D', '1-3': 'B', '2-floor': 'F', '2-right': 'E', '2-3': 'A' } }),
      expect: [{ k: 'Reaction at B', v: 866.03 }, { k: 'Reaction at D', v: 0 }, { k: 'Reaction at F', v: 2250 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #7, flagpole with a guy cable AF (12-mm cable): σ_AF = 104.2 MPa', units: 'SI', state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 0, y: 20 }], supports: [{ name: 'E', type: 'pin', x: 0, y: 0, ang: 90 }, { name: 'AF', type: 'cable', x: 0, y: 12, ang: 225 }], loads: [{ by: 'polar', F: 5, ang: 0, x: 0, y: 20, Fx: 0, Fy: 0 }], couples: [], dists: [] }, chk: [{ k: 'T_AF', what: 'rod', d: 12, A: 0, E: 200, Lm: 16.97056 }] },
      expect: [{ k: 'T_AF', v: 11.785 }, { k: 'Stress in AF', v: 104.2 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #8, the same cable at σ = 220 MPa: elongation 18.67 mm (Solve for the load)', units: 'SI', state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 0, y: 20 }], supports: [{ name: 'E', type: 'pin', x: 0, y: 0, ang: 90 }, { name: 'AF', type: 'cable', x: 0, y: 12, ang: 225 }], loads: [{ by: 'polar', F: 5, ang: 0, x: 0, y: 20, Fx: 0, Fy: 0 }], couples: [], dists: [] }, chk: [{ k: 'T_AF', what: 'rod', d: 12, A: 0, E: 200, Lm: 16.97056 }], goal: { on: true, input: 'rb.loads.0.F', targets: [{ k: 'Stress in AF', op: '=', v: 220, u: 'MPa' }] } },
      expect: [{ k: 'Elongation of AF', v: 18.67 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #19–20, hoisting beam on two 22-mm anchor bolts and a 150 × 200 plate, W = 80 kN (263 MPa, 9.33 MPa)', units: 'SI', state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 3.5, y: 0 }], supports: [{ name: 'A', type: 'roller', x: 0, y: 0, ang: 270 }, { name: 'B', type: 'pin', x: 1, y: 0, ang: 90 }], loads: [{ by: 'polar', F: 80, ang: 270, x: 3.5, y: 0, Fx: 0, Fy: 0 }], couples: [], dists: [] }, chk: [{ k: 'N_A', what: 'bolts', d: 22, n: 2 }, { k: 'Resultant at B, F_B', what: 'plate', b: 150, Lp: 200 }] },
      expect: [{ k: 'Tensile stress in bolts at A', v: 263 }, { k: 'Bearing stress under plate at B', v: 9.33 }] },
    { name: 'Test: CE Ref 6 Nov 2024 #21, the same beam with bolts allowed 145 MPa: max W 44.095 kN', units: 'SI', state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 3.5, y: 0 }], supports: [{ name: 'A', type: 'roller', x: 0, y: 0, ang: 270 }, { name: 'B', type: 'pin', x: 1, y: 0, ang: 90 }], loads: [{ by: 'polar', F: 80, ang: 270, x: 3.5, y: 0, Fx: 0, Fy: 0 }], couples: [], dists: [] }, chk: [{ k: 'N_A', what: 'bolts', d: 22, n: 2 }], goal: { on: true, input: 'rb.loads.0.F', targets: [{ k: 'Tensile stress in bolts at A', op: '<=', v: 145, u: 'MPa' }] } },
      expect: [{ k: 'Solved input Load 1, force F', v: 44.095 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #10–11, mast hinged at B with cable AC, W = 36 kN (R_B 60.374, T_AC 32.45 kN)', units: 'SI', state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 4, y: 8 }], supports: [{ name: 'B', type: 'pin', x: 0, y: 0, ang: 90 }, { name: 'AC', type: 'cable', x: 4, y: 8, ang: 180 + MA }], loads: [{ by: 'polar', F: 36, ang: 270, x: 4, y: 8, Fx: 0, Fy: 0 }], couples: [], dists: [] } },
      expect: [{ k: 'Resultant at B, F_B', v: 60.374 }, { k: 'T_AC', v: 32.45 }] },
    { name: 'Test: CE Ref 6 Nov 2025 #12, the same mast weighing 8 kN, cable allowed 50 kN: max W 51.47 kN (book key C, 51.1, is a misprint)', units: 'SI', state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 4, y: 8 }], supports: [{ name: 'B', type: 'pin', x: 0, y: 0, ang: 90 }, { name: 'AC', type: 'cable', x: 4, y: 8, ang: 180 + MA }], loads: [{ by: 'polar', F: 36, ang: 270, x: 4, y: 8, Fx: 0, Fy: 0 }, { by: 'polar', F: 8, ang: 270, x: 2, y: 4, Fx: 0, Fy: 0 }], couples: [], dists: [] }, goal: { on: true, input: 'rb.loads.0.F', targets: [{ k: 'T_AC', op: '<=', v: 50, u: 'kN' }] } },
      expect: [{ k: 'Solved input Load 1, force F', v: 51.47 }] },
    { name: 'Test: particle on three cables with cable stresses, stretch and the particle\'s displacement', units: 'SI', state: { mode: 'particle3d', fu: 'kN', p3: { A: { x: 0, y: 0, z: 0 }, known: [{ kind: 'force', by: 'comp', Fx: 0, Fy: 0, Fz: -30 }], ae: { use: true, E: 200, A: 100 }, cables: [{ name: 'AB', by: 'point', x: 2, y: 0, z: 2, d: 10 }, { name: 'AC', by: 'point', x: -1, y: 1.5, z: 2 }, { name: 'AD', by: 'point', x: -1, y: -1.5, z: 2 }] } },
      expect: [{ k: 'Tension F_AB', v: 14.142 }, { k: 'Stress in cable AB', v: 180.06 }] },
    { name: 'Test: rigid body with a pin in double shear, anchor bolts and a bearing plate', units: 'SI', state: { mode: 'rigid', fu: 'kN', chk: [{ k: 'Resultant at A, F_A', what: 'pin', d: 20, m: '2', n: 1, t: 10, tau: 100, FS: 0 }, { k: 'N_B', what: 'bolts', d: 20, n: 4 }] },
      expect: [{ k: 'Shear stress in pin A', v: 623.48 }, { k: 'Required pin diameter at A', v: 49.939 }, { k: 'Tensile stress in bolts at B', v: 426.69 }] },
    { name: 'Test: Prob. 3-9, block on two springs: unstretched lengths', units: 'SI', state: NET('N', { points: NP('C,-0.6,0,0 B,0.4,0,0 A,0,-0.5,0,r'), members: [NM('A', 'B', 'spring', { k: 1200 }), NM('A', 'C', 'spring', { k: 1500 })], loads: [{ at: 'A', by: 'mass', m: 30, W: 0, Fx: 0, Fy: 0, Fz: 0 }] }),
      expect: [{ k: 'F_AB', v: 226.1 }, { k: 'F_AC', v: 183.9 }, { k: 'Unstretched length of AB', v: 0.4519 }, { k: 'Unstretched length of AC', v: 0.6584 }] },
    { name: 'Test: Prob. 3-10, stiffness of spring DB to hold a 40 kg crate', units: 'SI', state: NET('N', { points: NP('D,0,0,0,r B,3,2,0 C,-2,2,0'), members: [NM('D', 'B', 'spring', { L0: 2 }), NM('D', 'C', 'cord')], loads: [{ at: 'D', by: 'mass', m: 40, W: 0, Fx: 0, Fy: 0, Fz: 0 }] }),
      expect: [{ k: 'Stiffness of DB', v: 176.2 }, { k: 'F_DC', v: 332.96 }] },
    { name: 'Test: Prob. 3-14, stretch of three springs holding a 2 kg block', units: 'SI', state: NET('N', { points: NP('A,0,0,0,r B,-4,3,0 C,3,3,0 D,0,-1,0,r'), members: [NM('A', 'B', 'spring', { k: 30 }), NM('A', 'C', 'spring', { k: 20 }), NM('A', 'D', 'spring', { k: 40 })], loads: [{ at: 'D', by: 'mass', m: 2, W: 0, Fx: 0, Fy: 0, Fz: 0 }] }),
      expect: [{ k: 'Stretch of AB', v: 0.467 }, { k: 'Stretch of AC', v: 0.7928 }, { k: 'Stretch of AD', v: 0.4905 }] },
    { name: 'Test: Prob. 3-33, sag of the ring with 5 lb blocks over two pulleys and 8 lb hanging', units: 'US', state: NET('lb', { task: 'place', points: NP('B,-4,0,0 C,4,0,0 A,0,-1,0,r'), members: [NM('A', 'B', 'known', { T: 5 }), NM('A', 'C', 'known', { T: 5 })], loads: [{ at: 'A', by: 'weight', m: 0, W: 8, Fx: 0, Fy: 0, Fz: 0 }] }),
      expect: [{ k: 'Ring A: sag below its highest support', v: 5.333 }] },
    { name: 'Test: Prob. 3-67, sag of a 15 lb ball held by three 10 lb balls over pulleys (in.)', units: 'US', state: NET('lb', { dim: '3d', task: 'place', points: NP('B,0,11.547,0 C,10,-5.7735,0 D,-10,-5.7735,0 A,0,0,-3,r'), members: [NM('A', 'B', 'known', { T: 10 }), NM('A', 'C', 'known', { T: 10 }), NM('A', 'D', 'known', { T: 10 })], loads: [{ at: 'A', by: 'weight', m: 0, W: 15, Fx: 0, Fy: 0, Fz: 0 }] }),
      expect: [{ k: 'Ring A: sag below its highest support', v: 6.667 }] },
    { name: 'Two knots B and C: the direction of cord C is found, and the largest load for 20 lb cords', units: 'US', state: NET('lb', { capOn: true, capT: 20, points: NP('D,-3,4,0 B,-1,2,0,r C,3,2,0,r'), members: [NM('B', 'D', 'cord'), NM('B', 'C', 'cord'), NM('C', '', 'free')], loads: [{ at: 'B', by: 'weight', m: 0, W: 10, Fx: 0, Fy: 0, Fz: 0 }, { at: 'C', by: 'weight', m: 0, W: 15, Fx: 0, Fy: 0, Fz: 0 }] }) },
    { name: 'Test: Prob. 6-66, frame with a two-force member BD (A_x = 24 kN, A_y = 12 kN, D_x = 18 kN, D_y = 24 kN)', units: 'SI', state: { mode: 'frame', fu: 'kN' },
      expect: [{ k: 'A_x', v: 24 }, { k: 'A_y', v: -12 }, { k: 'D_x', v: -18 }, { k: 'D_y', v: 24 }, { k: 'Pin B: resultant', v: 30 }] },
    { name: 'Test: Prob. 6-78, compound beam with a hinge at D (N_A = 3 kN, B_y = 18 kN, N_C = 3 kN)', units: 'SI', state: { mode: 'frame', fu: 'kN', fm: { points: FP('A,0,0 B,6,0 D,9,0 C,12,0'), members: [{ name: 'ABD', pts: 'A B D' }, { name: 'DC', pts: 'D C' }], supports: [{ at: 'A', type: 'roller', ang: 90, mem: '' }, { at: 'B', type: 'pin', ang: 90, mem: '' }, { at: 'C', type: 'roller', ang: 90, mem: '' }], loads: [], couples: [], dists: [{ mem: 'ABD', from: 'A', to: 'D', w1: 2, w2: 2 }, { mem: 'DC', from: 'D', to: 'C', w1: 2, w2: 2 }], sel: '' } },
      expect: [{ k: 'N_A', v: 3 }, { k: 'B_y', v: 18 }, { k: 'N_C', v: 3 }, { k: 'D_y on DC', v: 3 }] },
    { name: 'Test: Prob. 6-82, compound beam fixed at E with pins at C and D (B_y = 1.34 kip, A_y = 1.02 kip, M_E = 1.20 kip·ft)', units: 'US', state: { mode: 'frame', fu: 'lb', fm: { points: FP('P,-5,0 A,0,0 B,10,0 C,15,0 Q,19,0 D,25,0 E,30,0'), members: [{ name: 'ABC', pts: 'P A B C' }, { name: 'CD', pts: 'C Q D' }, { name: 'DE', pts: 'D E' }], supports: [{ at: 'A', type: 'roller', ang: 90, mem: '' }, { at: 'B', type: 'roller', ang: 90, mem: '' }, { at: 'E', type: 'fixed', ang: 90, mem: '' }], loads: [FL1('P', 0, -800), FL1('B', 0, -1200), FL1('Q', 0, -600, 'CD')], couples: [], dists: [], sel: '' } },
      expect: [{ k: 'N_B', v: 1340 }, { k: 'N_A', v: 1020 }, { k: 'E_y', v: 240 }, { k: 'M_E', v: -1200 }] },
    { name: 'A-frame: two legs pinned at the top with a crossbar, load on one leg', units: 'SI', state: { mode: 'frame', fu: 'N', fm: { points: FP('A,0,0 B,1,1.5 C,2,3 D,3,1.5 E,4,0 F,1.5,2.25'), members: [{ name: 'ABC', pts: 'A B F C' }, { name: 'CDE', pts: 'C D E' }, { name: 'BD', pts: 'B D' }], supports: [{ at: 'A', type: 'pin', ang: 90, mem: '' }, { at: 'E', type: 'roller', ang: 90, mem: '' }], loads: [FL1('F', 0, -400)], couples: [], dists: [], sel: 'ABC' } } },
    { name: 'Test: 60 kg cylinder on cables at 30° and 45°, T_BA = 430.9 N, T_BC = 527.7 N', units: 'SI',
      state: { mode: 'particle', fu: 'N', pa: { known: [newLoad({ kind: 'mass', m: 60 })], how: 'two', u1: U1('BA', 150), u2: U1('BC', 45) } },
      expect: [{ k: 'Force F_BA', v: 430.9 }, { k: 'Force F_BC', v: 527.7 }] },
    { name: 'Test: same cylinder with F_BC = 527.7 N known, its angle = 45.0°', units: 'SI',
      state: { mode: 'particle', fu: 'N', pa: { known: [newLoad({ kind: 'mass', m: 60 })], how: 'angle', u1: U1('BA', 150), u2: U1('BC', 30, { P: 527.7 }) } },
      expect: [{ k: 'Angle of F_BC (↺ from +x)', v: 45 }, { k: 'Force F_BA', v: 430.9 }] },
    { name: 'Lamp held by a cord and a spring (k = 500 N/m): find the stretch', units: 'SI',
      state: { mode: 'particle', fu: 'N', pa: { known: [newLoad({ kind: 'mass', m: 8 })], how: 'two', u1: U1('AB', 120), u2: U1('AC', 0, { type: 'spring', k: 500 }) } } },
    { name: 'Ring pulled by a known force and two cables', units: 'US',
      state: { mode: 'particle', fu: 'lb', pa: { known: [newLoad({ kind: 'force', by: 'slope', F: 250, dx: 3, dy: -4 })], how: 'two', u1: U1('AB', 180), u2: U1('AC', 110) } } },
    { name: 'Test: 100 kg crate on three cords, F_AB = 693.7 N, F_AC = 812.7 N, F_AD = 862.0 N', units: 'SI',
      state: { mode: 'particle3d', fu: 'N', p3: { A: { x: 0, y: 0, z: 0 }, known: [newLoad({ kind: 'mass', m: 100 })], cables: [{ name: 'AB', by: 'point', x: 1, y: 0, z: 0, al: 90, be: 90, ga: 0 }, { name: 'AC', by: 'angles', x: 0, y: 0, z: 1, al: 120, be: 135, ga: 60 }, { name: 'AD', by: 'point', x: -1, y: 2, z: 2, al: 90, be: 90, ga: 0 }] } },
      expect: [{ k: 'Tension F_AB', v: 693.7 }, { k: 'Tension F_AC', v: 812.7 }, { k: 'Tension F_AD', v: 862.0 }] },
    { name: 'Load hung from three anchors on a ceiling', units: 'US',
      state: { mode: 'particle3d', fu: 'lb', p3: { A: { x: 0, y: 0, z: 0 }, known: [newLoad({ kind: 'force', by: 'comp', Fx: 0, Fy: 0, Fz: -150 })], cables: [{ name: 'AB', by: 'point', x: -3, y: -2, z: 6, al: 90, be: 90, ga: 0 }, { name: 'AC', by: 'point', x: 3, y: -2, z: 6, al: 90, be: 90, ga: 0 }, { name: 'AD', by: 'point', x: 0, y: 4, z: 6, al: 90, be: 90, ga: 0 }] } } },
    { name: 'Test: member pinned at A, smooth roller at B on a 30° surface, N_B = 536.2 lb, A_x = 268.1 lb, A_y = 285.6 lb', units: 'US',
      state: { mode: 'rigid', fu: 'lb', rb: { outline: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: -2 }], supports: [{ type: 'pin', x: 0, y: 0, ang: 90 }, { type: 'roller', x: 6, y: -2, ang: 120 }], loads: [ld(750, 270, 3, 0)], couples: [], dists: [] } },
      expect: [{ k: 'N_B', v: 536.2 }, { k: 'A_x', v: 268.1 }, { k: 'A_y', v: 285.6 }] },
    { name: 'Simply supported beam with a point load and a partial uniform load', units: 'SI',
      state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 8, y: 0 }], supports: [{ type: 'pin', x: 0, y: 0, ang: 90 }, { type: 'roller', x: 8, y: 0, ang: 90 }], loads: [ld(12, 270, 2, 0)], couples: [], dists: [{ x1: 4, x2: 8, y: 0, w1: 3, w2: 3 }] } } },
    { name: 'Test: cantilever with 10 kN at the tip and a 5 kN·m couple, M_A = 25 kN·m', units: 'SI',
      state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 3, y: 0 }], supports: [{ type: 'fixed', x: 0, y: 0, ang: 0 }], loads: [ld(10, 270, 3, 0)], couples: [{ M: 5, dir: 'ccw', x: 1.5, y: 0 }], dists: [] } },
      expect: [{ k: 'M_A (↺ positive)', v: 25 }, { k: 'A_y', v: 10 }] },
    { name: 'Test: beam held by a pin and a cable at 45°, T_B = 7.071 kN', units: 'SI',
      state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 4, y: 0 }], supports: [{ type: 'pin', x: 0, y: 0, ang: 90 }, { type: 'cable', x: 4, y: 0, ang: 135 }], loads: [ld(10, 270, 2, 0)], couples: [], dists: [] } },
      expect: [{ k: 'T_B', v: 7.071 }, { k: 'A_x', v: 5 }] },
    { name: 'L-shaped bracket on a pin and a short link', units: 'US',
      state: { mode: 'rigid', fu: 'lb', rb: { outline: [{ x: 0, y: 0 }, { x: 0, y: 3 }, { x: 4, y: 3 }], supports: [{ type: 'pin', x: 0, y: 0, ang: 90 }, { type: 'link', x: 4, y: 3, ang: 60 }], loads: [ld(200, 270, 2, 3), ld(80, 180, 0, 1.5)], couples: [], dists: [] } } },
    { name: 'Test: Prob. 5-23, largest w when the roller at A carries 4 kN and the pin at B 8 kN (w = 3 kN/m entered)', units: 'SI',
      state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: -6.598076, y: 1.5 }, { x: -4, y: 0 }, { x: 0, y: 0 }], supports: [{ type: 'roller', name: 'A', x: -6.598076, y: 1.5, ang: 60 }, { type: 'pin', name: 'B', x: 0, y: 0, ang: 90 }], loads: [], couples: [], dists: [{ x1: -4, x2: 0, y: 0, w1: 3, w2: 3 }] }, cap: { on: true, T: 0, sup: [4, 8] } },
      expect: [{ k: 'Load factor λ (largest load = λ × loads entered)', v: 0.8910 }, { k: 'N_A', v: 3.713 }, { k: 'B_y', v: 8.7846 }] },
    { name: 'Test: Prob. 5-73, triangular plate on a ball joint and two cables, T_BD = T_CD = 70.2 lb', units: 'US',
      state: { mode: 'rigid3d', fu: 'lb' },
      expect: [{ k: 'T_BD', v: 70.16 }, { k: 'T_CD', v: 70.16 }, { k: 'A_x', v: 37.5 }, { k: 'A_z', v: 37.5 }] },
    { name: 'Test: Prob. 5-70, 100 lb door on two hinges, B_y = −37.5 lb, A_z = 100 lb', units: 'US',
      state: { mode: 'rigid3d', fu: 'lb', r3: { members: [{ x1: 0, y1: 0, z1: 0, x2: 0, y2: 0, z2: 48 }, { x1: 0, y1: 0, z1: 48, x2: 0, y2: 36, z2: 48 }, { x1: 0, y1: 36, z1: 48, x2: 0, y2: 36, z2: 0 }, { x1: 0, y1: 36, z1: 0, x2: 0, y2: 0, z2: 0 }], supports: [{ type: 'thrust', name: 'A', x: 0, y: 0, z: 0, ax: 'z', bx: 0, by: 0, bz: 0 }, { type: 'journal', name: 'B', x: 0, y: 0, z: 48, ax: 'z', bx: 0, by: 0, bz: 0 }], loads: [{ kind: 'force', m: 10, Fx: 0, Fy: 0, Fz: -100, x: 0, y: 18, z: 24 }], couples: [] } },
      expect: [{ k: 'B_y', v: -37.5 }, { k: 'A_y', v: 37.5 }, { k: 'A_z', v: 100 }] },
    { name: 'Shaft on a thrust bearing and a journal bearing with a 3D load and a couple', units: 'SI',
      state: { mode: 'rigid3d', fu: 'N', r3: { members: [{ x1: 0, y1: 0, z1: 0, x2: 2, y2: 0, z2: 0 }, { x1: 1.2, y1: 0, z1: 0, x2: 1.2, y2: 0.5, z2: 0 }], supports: [{ type: 'thrust', name: 'A', x: 0, y: 0, z: 0, ax: 'x', bx: 0, by: 0, bz: 0 }, { type: 'journal', name: 'B', x: 2, y: 0, z: 0, ax: 'x', bx: 0, by: 0, bz: 0 }, { type: 'cable', name: 'CD', x: 1.2, y: 0.5, z: 0, ax: 'z', bx: 1.2, by: 0.5, bz: 1.5 }], loads: [{ kind: 'force', m: 10, Fx: 100, Fy: 0, Fz: -300, x: 1.2, y: -0.4, z: 0 }], couples: [] } } },
    { name: 'Test: largest weight when no cable carries more than 600 N (60 kg entered)', units: 'SI',
      state: { mode: 'particle', fu: 'N', pa: { known: [newLoad({ kind: 'mass', m: 60 })], how: 'two', u1: U1('BA', 150), u2: U1('BC', 45) }, cap: { on: true, T: 600, sup: [] } },
      expect: [{ k: 'Load factor λ (largest load = λ × loads entered)', v: 1.13696 }] },
    { name: 'Not valid: beam on three rollers with a horizontal load (improperly constrained)', units: 'SI', fails: true,
      state: { mode: 'rigid', fu: 'kN', rb: { outline: [{ x: 0, y: 0 }, { x: 8, y: 0 }], supports: [{ type: 'roller', x: 0, y: 0, ang: 90 }, { type: 'roller', x: 4, y: 0, ang: 90 }, { type: 'roller', x: 8, y: 0, ang: 90 }], loads: [ld(5, 0, 4, 0)], couples: [], dists: [] } } },
  ];

  M.goalInputs = (st) => root.Goal.auto(st);
  root.SEquil = M;
})(window);
