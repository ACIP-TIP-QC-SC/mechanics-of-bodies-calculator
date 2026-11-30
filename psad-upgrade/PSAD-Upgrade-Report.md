# PSAD Upgrade Report

The upgrades U1–U23 from the PSAD upgrade handoff are built. This report covers the commits, each upgrade's status, every new Test preset with its book and computed values, the misprints found in the books, and the places where the plan was changed.

**Branch:** `claude/cool-dirac-ses1xp`. This branch holds the work, not `main` (see "Changes to the plan").

**Tests at the last commit:**

- `node tests/run.js`: 1,297 passed, 0 failed
- `node tests/presets.spec.js`: 1,761 preset checks, 0 failed, for the full sweep of the Statics, Mechanics of Deformable Bodies and Dynamics pages. That run came before the last three presets were added. Their two modules were swept again afterwards, also with 0 failures.

## 1. Commits

Commits are listed oldest first. Each message ends with the session trailer.

| Commit | What |
|---|---|
| 076b7b4 | Solve for (goal seek) in every main module; truss member sections, stresses and tension-only cables; pin, bolt and plate stresses and cable stretch in Equilibrium (U1, U2, U3) |
| 4e6b093 | Beam Deflection: extremes, zero shear and inflection points, degree of indeterminacy, spring, post and girder supports, internal hinges, EI from a measured deflection, I from a section shape, allowed deflection L/n (U13) |
| 75466e8 | Beam Stresses: typed rolled shapes, trapezoid and typed parts, composite sections, radius of curvature, capacity mode, self weight, tributary and earth loads, indeterminate supports (U14) |
| 468e2dc | Internal Forces: moving loads and influence lines, footing on a soil reaction, lifting points, loads from a shear or moment diagram; topic links (U7, U8, U9, U10) |
| b84c0f4 | Book test cases for the finished upgrades; member stress check in Equilibrium; Solve for keeps a uniform load uniform |
| 4de23d3 | Book test cases for footings, piles, moving loads, shear diagrams and deflection; footing with its right end or soil pressure given; equal peaks report the first one |
| 177284b | Equilibrium: cylinders or spheres stacked in a bin (U6) |
| 49bafaf | The stacked-cylinder solver is renamed BinStack so it does not clash with the dynamics stacked-blocks solver |
| 2b7bc85 | Trusses: pressure on a chord turned into joint loads (U4). Frames: wind pressure, loads per height or at an angle, rough supports, members that rest on another, arc members, N, V and M at a cut (U5) |
| 3af800a | Space pipe: uniform loads, wind on a sign, arc pieces, round-section stresses (U11). Cables: the load for a given sag and allowable tension, stress from the cable size, the load position for equal tensions (U12) |
| 19d82a5 | Friction: a bar on two surfaces with both limits, two blocks joined by a rod in a bowl, a tank's liquid weight, the load a vehicle can drag (U20) |
| 2a779af | Fixes the smooth-ladder check in the friction tests |
| 3fba76d | Equilibrium: systems of pulleys and ropes (U22). Force Systems: length along a line, a line's extents (U23) |
| 892dda6 | Torsion: a force on an arm, one size for the whole shaft, twist in degrees; Solve for reads each limit as an upper or lower bound (U19) |
| 45fb769 | Stress transformation: the state of stress from a Mohr's circle figure (U16) |
| 24c5c4f | Combined Loadings: pole, post or shaft with loads, box and typed sections for off-centre loads, vessels with liquid, supports, inverse pressure, bursting force and bolts (U15) |
| f7c1e4c | Simple Stress: inclined plane, two members at a joint, splices, pipe column and base plate, tension test, notched timber joint (U17) |
| 9c5d38d | Buckling: built-up columns of plates and channels, tubes with a fixed wall (U18) |
| 25c55f7 | Particle Kinetics: the force for a given acceleration, and the conical pendulum (U21) |
| 5595abc | Book test cases: the hoist position for a resultant at midspan (U23), w from the reactions or from the moment where the shear is zero (U13 + U1) |

## 2. Status of each upgrade

All 23 upgrades are **done**. None is partial.

| Id | Status | Where it lives |
|---|---|---|
| U1 Goal seek ("Solve for") | Done | `shared/goal.js`. The panel in `shared/app.js` is on every main module. It uses secant, then a bracket scan and Brent's method. It reads each limit as an upper or lower bound from the slope. If an output does not change with the chosen input, it reports that and stops. Targets convert when the units are switched. |
| U2 Member sections and stresses | Done | Trusses: σ, ε and δ for each member, and joint displacements. Equilibrium: pin, bolt, plate and rod checks, and cable stretch for a particle on three cables. |
| U3 Tension-only members | Done | Trusses: cables are found by iteration (`pickCables`), with a template option. |
| U4 Roof pressure to joint loads | Done | Trusses: pressure on a chord (p × spacing, normal or vertical) becomes joint loads. |
| U5 Frames | Done | Equilibrium › frames: normal, horizontal and angled member loads with the pressure helper; smooth rests; rough supports; arc members; N, V and M at a cut with stresses. |
| U6 Stacked cylinders | Done | Equilibrium › new mode `stack` (`st/stack.js`, global `BinStack`). |
| U7 Moving loads and influence lines | Done | Internal Forces › `move`: wheels, uniform, lane, typed influence line, impact and dead load. |
| U8 Beam on a soil reaction | Done | Internal Forces › `soil`: find L, the right end or none; the soil pressure can be given. |
| U9 Lifting points | Done | Internal Forces › `lift`. |
| U10 Loads from V or M diagrams | Done | Internal Forces › `reverse`. |
| U11 Space pipe | Done | Internal Forces › pipe3d: uniform loads, sign panels, arc pieces, stresses on a round section. |
| U12 Cables | Done | Internal Forces › cableU (`given: 'sagT'`, stress from the diameter) and cableP (`findX`). |
| U13 Deflection | Done | Beam Deflection: spring, post and girder supports, hinges, extremes, indeterminacy count (both exam conventions), EI from a measured deflection, L/n. |
| U14 Beam stresses | Done | Beam Stresses: typed shapes, trapezoid and typed parts, composite sections, curvature radius, capacity mode, load helpers, indeterminate supports. |
| U15 Combined loadings | Done | Combined Loadings: mode `post` (`md/combpost.js`), box and typed eccentric sections, vessel liquid, supports, inverse pressure, bursting force, bolts. |
| U16 Mohr from a figure | Done | Stress Transformation: `ps.from: 'circle'` (two points, centre and radius, or labelled distances). |
| U17 Simple stress | Done | Simple Stress: modes ip, brk, spl, pipe, tt and notch (`md/stress2.js`). |
| U18 Built-up columns | Done | Buckling: section source `built` (plates, channels and other shapes, with mirror copies, by the parallel-axis theorem, drawn beside the columns); tube with a fixed wall (`tubet`). Cover-plate t and the smallest tube D come from Solve for. |
| U19 Torsion inverse | Done | Torsion: P on an arm or a couple, one size, twist in degrees; fixed-fixed shafts then sizing. |
| U20 Friction | Done | Friction: `bar` (ladder or beam, both limits, a force, a weight or a position), `bowl` (U20d), the liquid helper (U20c), the towed load (U20e). |
| U21 Particle kinetics | Done | Particle Kinetics: block method "Force for a given a" (U21a); new scene "Conical pendulum" (`dy/cone.js`, `dy/modCone.js`, U21b) with Play sending the bob round. |
| U22 Pulley systems | Done | Equilibrium › new mode `pulley` (`st/pulley.js`). |
| U23 Small statics items | Done | Force Systems: length along a line and a line's extents. Rx = 0 as a Solve for target. The hoist position for a resultant at a point, via Solve for. |

Every new mode or task has:

- worked steps (at least three)
- outputs
- a 2D and a 3D diagram with Diagram options
- unit conversion, checked by a unit round trip in the preset sweep
- a topic link in the root `index.html` `INFO`

Tier 2 (T1–T4) and O1 (purlins) were not built, as the handoff says.

## 3. Test presets: book values against computed values

The 158 Test presets added in this round are listed below.

- **Presets named "CE Ref …"** carry the book values from Appendix B.
- **The other presets** carry textbook or hand-worked values.

Every value is within the 0.5 % limit; the largest difference is **0.234 %**. Values with differences above 0.1 % come from rounding in the worked solution; the misprints are listed in section 4. "Solved input …" rows are the input found by Solve for. A Computed value with no unit printed is in the unit of the input, which is the unit the preset is in.

### Force Systems (3)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 6 Apr 2025 #15, cable force with F_x = 24, F_y = 18, F_z = 16 kN along a 6.8-m cable: pole height 3.2 m | Magnitude F | 34 | 34 kN | 0.00 % |
|  | Line extent along z (height) | 3.2 | 3.2 m | 0.00 % |
| CE Ref 5 Nov 2021 #1, eyebolt: 600 N at 150°, 240 N at α, 460 N along x; α for a resultant along y = 75.61° (Solve for with F_R x = 0) | Solved input Force 2, angle | 75.61 | 75.6173 | 0.01 % |
| CE Ref 4 Nov 2016 #31, loads 300, 300, 200 kN at 3, 8, 10 m and a 500 kN hoist: x of the hoist for the resultant at midspan = 5 m (Solve for) | Solved input Force 4, position x | 5 | 5 | 0.00 % |
|  | Resultant force F_R | 1300 | 1300 kN | 0.00 % |

### Equilibrium (23)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 6 Apr 2025 #4, pulley system (Figure 1), W1 = 500 N, weightless pulleys: W2 = 125 N | Weight W2 needed | 125 | 125 N | 0.00 % |
| CE Ref 6 Apr 2025 #5, the same with W1 = 750 N and 50-N pulleys: tension between A and B 425 N | Tension in rope 2 | 425 | 425 N | 0.00 % |
| CE Ref 6 Apr 2025 #6, pulley system (Figure 2), W = 900 N: tension in rope 4 (the loop over A) 225 N | Tension in rope 34 | 225 | 225 N | 0.00 % |
|  | Tension in rope 1 | 450 | 450 N | 0.00 % |
| CE Ref 4 May 2015 #14–16, gable frame under wind 1.44 kPa, coefficients 0.8, −0.1, −0.2, −0.4, frames 6 m apart (A_y 27.756 down, B_y 16.092, total 64.8 kN) | A_y | -27.756 | -27.756 kN | 0.00 % |
|  | N_B | 16.092 | 16.092 kN | 0.00 % |
|  | A_x | -64.8 | -64.8 kN | 0.00 % |
| CE Ref 4 May 2016 #19–21, three-hinged gable frame under wind (A_v 20.16 down, B_h 12.672, A_h 35.712 kN) | A_y | -20.16 | -20.16 kN | 0.00 % |
|  | B_x | -12.672 | -12.672 kN | 0.00 % |
|  | A_x | -35.712 | -35.712 kN | 0.00 % |
| CE Ref 4 Nov 2017 #13–15, three-hinged frame, 1.44 kPa windward and 0.9 kPa suction leeward (vertical 9.72 + 9.72, lateral 84.24, C_H 9.72 kN) | A_y | 9.72 | 9.72 kN | 0.00 % |
|  | B_y | 9.72 | 9.72 kN | 0.00 % |
|  | C_x on R | 9.72 | 9.72 kN | 0.00 % |
| CE Ref 5 May 2022 #1–3, portable seat on a rough floor, W = 2300 N, μ = 0.25 (R_D 862.5, cable 4168.75, R_E 1453.6 N; slip at C) | Pin D: resultant | 862.5 | 862.5 N | 0.00 % |
|  | Pin F: resultant | 4168.75 | 4168.75 N | 0.00 % |
|  | Resultant at E | 1453.6 | 1453.58 N | 0.00 % |
| CE Ref 5 Nov 2021 #13–15, semicircular arch, radius 2 m, three radial loads: moment at P1 0.457 kN·m | B_x | -1.631 | -1.63116 kN | 0.01 % |
|  | N_A | 1.704 | 1.70355 kN | 0.03 % |
|  | Bending moment at the cut M | 0.457 | 0.456466 kN·m | 0.12 % |
| CE Ref 5 May 2022 #28–30, semicircular arc, radius 2.5 m, three radial loads (R_A 2.152 kN, moment at E 1.372 kN·m) | Resultant at A | 2.152 | 2.15164 kN | 0.02 % |
|  | Bending moment at the cut M | 1.372 | 1.3724 kN·m | 0.03 % |
| CE Ref 6 Apr 2025 #16–18, quarter-circle pipe cantilever (the book says semicircular), R = 0.8 m, 200 × 11 pipe, P = 20 kN, cut at 30° (V 10 kN, 2.65 and 7.33 MPa) | Shear at the cut V | 10 | 10 kN | 0.00 % |
|  | Axial stress at the cut | 2.65 | 2.65189 MPa | 0.07 % |
|  | Bending stress at the cut | 7.33 | 7.3255 MPa | 0.06 % |
| CE Ref 6 Nov 2025 #7–9, three 500-mm cylinders (400 N) in an 800-mm bin: R_F 1200, R_A 500, friction at E 0.15 × 600 = 90 N | Reaction at F | 1200 | 1200 N | 0.00 % |
|  | Reaction at A | 500 | 500 N | 0.00 % |
|  | Reaction at B | 1000 | 1000 N | 0.00 % |
|  | Friction force at E | 90 | 90 N | 0.00 % |
| CE Ref 4 Nov 2016 #10–12, three 0.6-m cylinders (800 N) in a 1.2-m bin, triangular stack: R_A 461.88, R_D 230.94, R_G 1200 N | Reaction at A | 461.88 | 461.88 N | 0.00 % |
|  | Reaction at D | 230.94 | 230.94 N | 0.00 % |
|  | Reaction at G | 1200 | 1200 N | 0.00 % |
|  | Reaction at C | 0 | 0 N | 0.00 % |
| CE Ref 4 Nov 2017 #1–3, zig-zag stack, D = 0.5 m, W = 400 N, 0.8-m bin: R_A 500, R_E 600, R_F 1200 N | Reaction at A | 500 | 500 N | 0.00 % |
|  | Reaction at E | 600 | 600 N | 0.00 % |
|  | Reaction at F | 1200 | 1200 N | 0.00 % |
| CE Ref 4 Nov 2017 #4–6, triangular stack, D = 500 mm, W = 400 N, 1-m bin: R_B 230.94, R_E 115.47, R_F 600 N | Reaction at B | 230.94 | 230.94 N | 0.00 % |
|  | Reaction at E | 115.47 | 115.47 N | 0.00 % |
|  | Reaction at F | 600 | 600 N | 0.00 % |
| CE Ref 5 Nov 2021 #4–6, triangular stack, D = 800 mm, W = 1500 N, 1.6-m bin: R_B 866.03, R_D 0, R_F 2250 N | Reaction at B | 866.03 | 866.025 N | 0.00 % |
|  | Reaction at D | 0 | 0 N | 0.00 % |
|  | Reaction at F | 2250 | 2250 N | 0.00 % |
| CE Ref 6 Nov 2024 #7, flagpole with a guy cable AF (12-mm cable): σ_AF = 104.2 MPa | T_AF | 11.785 | 11.7851 kN | 0.00 % |
|  | Stress in AF | 104.2 | 104.203 MPa | 0.00 % |
| CE Ref 6 Nov 2024 #8, the same cable at σ = 220 MPa: elongation 18.67 mm (Solve for the load) | Elongation of AF | 18.67 | 18.6676 mm | 0.01 % |
| CE Ref 6 Nov 2024 #19–20, hoisting beam on two 22-mm anchor bolts and a 150 × 200 plate, W = 80 kN (263 MPa, 9.33 MPa) | Tensile stress in bolts at A | 263 | 263.066 MPa | 0.03 % |
|  | Bearing stress under plate at B | 9.33 | 9.33333 MPa | 0.04 % |
| CE Ref 6 Nov 2024 #21, the same beam with bolts allowed 145 MPa: max W 44.095 kN | Solved input Load 1, force F | 44.095 | 44.0954 | 0.00 % |
| CE Ref 6 Nov 2025 #10–11, mast hinged at B with cable AC, W = 36 kN (R_B 60.374, T_AC 32.45 kN) | Resultant at B, F_B | 60.374 | 60.3738 kN | 0.00 % |
|  | T_AC | 32.45 | 32.45 kN | 0.00 % |
| CE Ref 6 Nov 2025 #12, the same mast weighing 8 kN, cable allowed 50 kN: max W 51.47 kN (book key C, 51.1, is a misprint) | Solved input Load 1, force F | 51.47 | 51.47 | 0.00 % |
| particle on three cables with cable stresses, stretch and the particle's displacement | Tension F_AB | 14.142 | 14.1421 kN | 0.00 % |
|  | Stress in cable AB | 180.06 | 180.063 MPa | 0.00 % |
| rigid body with a pin in double shear, anchor bolts and a bearing plate | Shear stress in pin A | 623.48 | 623.483 MPa | 0.00 % |
|  | Required pin diameter at A | 49.939 | 49.9393 mm | 0.00 % |
|  | Tensile stress in bolts at B | 426.69 | 426.699 MPa | 0.00 % |

### Trusses (8)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 5 May 2019 #10–12, canopy truss under a normal wind pressure of 2.88 kPa, trusses 4 m apart (R_D = R_G = 28.8 kN, EF 9.6 kN C) | Resultant at D | 28.8 | 28.8 kN | 0.00 % |
|  | N_G | 28.8 | 28.8 kN | 0.00 % |
|  | F_EF | 9.6 | 9.6 kN (C) | 0.00 % |
| CE Ref 6 Nov 2024 #4–6, trapezoidal frame with crossed cables, two pins (A_y 15.14, AC 15.61 C, BD 10.31 C; AD goes slack) | A_y | 15.14 | 15.1429 kN | 0.02 % |
|  | F_AC | 15.61 | 15.6089 kN (C) | 0.01 % |
|  | F_BD | 10.31 | 10.3078 kN (C) | 0.02 % |
|  | F_AD | 0 | 0 kN (slack) | 0.00 % |
| CE Ref 6 Nov 2025 #13–15, flat truss with cable diagonals (σ_DI 178.25, σ_DH 81.02 MPa; max P for 163 MPa: 128.02 kN, enter the load as −P) | Solved input Load 1, Fy | -128.02 | -128.02 | 0.00 % |
|  | σ_DH | -74.087 | -74.0856 MPa | 0.00 % |
| CE Ref 6 Nov 2025 #13–14, the same truss with P = 140 kN (σ_DI 178.25 MPa, σ_DH 81.02 MPa) | σ_DI | 178.25 | 178.254 MPa | 0.00 % |
|  | σ_DH | -81.02 | -81.0185 MPa | 0.00 % |
|  | F_CH | 0 | 0 kN (slack) | 0.00 % |
| CE Ref 4 Nov 2018 #7–9, truss with two cable braces in the centre panel, W = 33 kN (CD 16.5 C, CF 13.75 T, BD 27.5 C) | F_CD | 16.5 | 16.5 kN (C) | 0.00 % |
|  | F_CF | 13.75 | 13.75 kN (T) | 0.00 % |
|  | F_DB | 27.5 | 27.5 kN (C) | 0.00 % |
|  | F_DE | 0 | 0 kN (slack) | 0.00 % |
| CE Ref 4 May 2018 #13–15, king-post footbridge, cable 113 mm² (max person 1264.91 N for T = 2 kN; cable stretch 0.504 mm in all, 0.252 per half) | Solved input Load 1, Fy | -1264.91 | -1264.91 | 0.00 % |
|  | δ_AD | 0.2519 | 0.251863 mm | 0.01 % |
| two-panel truss with crossed cable diagonals, load at B (BD and CE in use, F = 5√2 kN) | F_BD | 7.0711 | 7.07107 kN (T) | 0.00 % |
|  | F_AE | 0 | 0 kN (slack) | 0.00 % |
| Book Example 6.1 with member sections (BA a 20-mm rod, others 1000 mm²; σ, ε, δ) | σ_BC | -707.107 | -707.107 MPa | 0.00 % |
|  | Largest tensile stress | 1591.55 | 1591.55 MPa (BA) | 0.00 % |
|  | δ_CA | 5 | 5 mm | 0.00 % |

### Internal Forces (37)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 4 May 2015 #8, 50 kN on a level 20-m cable with 1.5 m sag: equal tensions at x = 10 m | Load position for equal tensions | 10 | 10 m | 0.00 % |
| CE Ref 4 May 2017 #14, 60-m pipeline cable, 6.5 kN/m, sag 3 m, 75-mm cable: 225 MPa at T_max | Maximum tension T_max | 994.3 | 994.309 kN | 0.00 % |
|  | Stress at T_max | 225 | 225.065 MPa | 0.03 % |
| CE Ref 4 May 2017 #15, the same cable, sag 2 m, allowable 2000 kN: additional load 2.311 kN/m | Load w₀ for the sag and T_max | 8.811 | 8.81091 kN/m | 0.00 % |
|  | Additional load over the w₀ given | 2.311 | 2.31091 kN/m | 0.00 % |
| CE Ref 4 Nov 2017 #11–12, 7 kN/m, sag 3 m, 75-mm cable: 237.67 MPa at mid-length; allowable 2000 kN: additional 6.074 kN/m | Additional load over the w₀ given | 6.074 | 6.07441 kN/m | 0.01 % |
| CE Ref 4 Nov 2017 #11, stress at mid-length 237.67 MPa (T = F_H) | Stress at the lowest point (mid-length) | 237.67 | 237.671 MPa | 0.00 % |
| CE Ref 4 Nov 2015 #20–22, sign 2.4 × 1 m on an 8-m pole, wind 1.6 kPa (M 30.72, T 6.144 (printed 6.104), V 3.84 kN) | Resultant bending moment M | 30.72 | 30.72 kN·m | 0.00 % |
|  | T_z (torque) | -6.144 | -6.144 kN·m | 0.00 % |
|  | Resultant shear V | 3.84 | 3.84 kN | 0.00 % |
| CE Ref 4 May 2017 #16–18, bar fixed at A, 1.2 m with 8 kN/m, 0.3-m arm with 40 kN (M 53.76, T 12, V 49.6) | Resultant bending moment M | 53.76 | 53.76 kN·m | 0.00 % |
|  | T_x (torque) | 12 | 12 kN·m | 0.00 % |
|  | Resultant shear V | 49.6 | 49.6 kN | 0.00 % |
| CE Ref 4 Nov 2016 #28–30, bar 2.5 m with 8 kN/m and a 0.3-m arm with 40 kN (M 125, T 12, V 60) | Resultant bending moment M | 125 | 125 kN·m | 0.00 % |
|  | T_x (torque) | 12 | 12 kN·m | 0.00 % |
|  | Resultant shear V | 60 | 60 kN | 0.00 % |
| CE Ref 5 Nov 2019 #10–12, 50-mm shaft bent into a 60° arc of radius 0.8 m, 5 kN at the end (τ_V 3.395, τ_T 81.49, σ 282.35 MPa) | Transverse shear stress | 3.395 | 3.39531 MPa | 0.01 % |
|  | Torsional shear stress | 81.49 | 81.4873 MPa | 0.00 % |
|  | Bending stress at the section | 282.35 | 282.28 MPa | 0.02 % |
| CE Ref 5 Nov 2021 #16–18, bar curved in plan, R = 3.2 m, 40°, P = 45 kN (V 45, M 92.57, T 33.7) | Resultant shear V | 45 | 45 kN | 0.00 % |
|  | M_x | 92.57 | 92.5614 kN·m | 0.01 % |
|  | T_y (torque) | 33.7 | 33.6897 kN·m | 0.03 % |
| CE Ref 4 May 2015 #23–25, truck 19.6 + 78.6 kN (4.3 m) on a 22-m span with a 3-m overhang (498.78, −235.8 kN·m; shear 94.37 kN) | Maximum positive moment | 498.78 | 498.782 kN·m | 0.00 % |
|  | Maximum negative moment | -235.8 | -235.8 kN·m | 0.00 % |
|  | Maximum shear | 94.369 | 94.3691 kN | 0.00 % |
| CE Ref 4 May 2017 #25–27, lane 9.35 kN/m with 80 / 115 kN on a 22-m span with a 3-m overhang (1005.68, 217.85, −282.1) | Maximum moment at x = 11 m | 1005.68 | 1005.67 kN·m | 0.00 % |
|  | Maximum shear at x = 0 m | 217.85 | 217.85 kN | 0.00 % |
|  | Maximum negative moment at x = 22 m | -282.1 | -282.075 kN·m | 0.01 % |
| CE Ref 6 Nov 2025 #43–44, member GH from its influence line (0, 1.125, 0.75, 0.375, 0 at 4.3-m panels): truck 145 + 35 kN, 189.375 kN | Maximum value from the influence line | 189.375 | 189.375 | 0.00 % |
| CE Ref 6 Nov 2025 #44, the same influence line under a tandem 108 + 108 kN, 1.2 m apart: 231.70 kN | Maximum value from the influence line | 231.7 | 231.698 | 0.00 % |
| CE Ref 4 Nov 2015 #26, combined footing, P1 = 1200 and P2 = 800 kN 6 m apart, right end 3 m past P2: a = 4.2 m | Overhang beyond the first load | 4.2 | 4.2 m | 0.00 % |
|  | Length for uniform pressure L | 13.2 | 13.2 m | 0.00 % |
| CE Ref 4 Nov 2015 #27–28, P1 = P2 = 1200 kN, a = 3 m, L = 12 m: max shear 600 kN (the choices print 6000), zero moment at 6 m | Largest shear |V|max | 600 | 600 kN | 0.00 % |
|  | Inflection point 1, x | 6 | 6 m | 0.00 % |
| CE Ref 4 Nov 2015 #29, pad with 290 kN/m on its first 3 m and 580 kN/m 6 m further: L = 15 m | Length for uniform pressure L | 15 | 15 m | 0.00 % |
| CE Ref 4 Nov 2015 #30–31, the same pad: soil pressure for zero shear 5 m from the left end (174 kN/m, Solve for), then zero moment at 8.162 m | Solved input Given soil pressure | 174 | 174 | 0.00 % |
|  | Inflection point 1, x | 8.162 | 8.16228 m | 0.00 % |
| CE Ref 4 Nov 2018 #22–24, footing with 200 and 300 kN/m strips: L = 8 m, /V/max 225 kN at 5 m, inflection at 5.179 m | Length for uniform pressure L | 8 | 8 m | 0.00 % |
|  | Largest shear |V|max | 225 | 225 kN | 0.00 % |
|  | Where |V| is largest | 5 | 5 m | 0.00 % |
|  | Inflection point 1, x | 5.179 | 5.17915 m | 0.00 % |
| CE Ref 6 Nov 2025 #36, triangular load 0 to w on 9 m, M = 65 kN·m where the shear is zero: underdetermined without M_A; with M_A = 0 (the book's assumption) w = 12.51 kN/m (book 12.48 with x rounded to 5.2 m) | Solved input Load 1, w at x₂ | 12.48 | 12.5093 | 0.23 % |
|  | located at x | 5.196 | 5.19615 m | 0.00 % |
| CE Ref 4 May 2016 #31–33, beam from its shear diagram 10.5 / 0.5 / −11.5 kN (load at B 10 kN, max moment 23, R_D 11.5) | Load at 2 | 10 | 10 kN (down +) | 0.00 % |
|  | Largest moment | 23 | 23 kN·m | 0.00 % |
|  | Reaction at 8 | 11.5 | 11.5 kN (up +) | 0.00 % |
| CE Ref 4 May 2017 #22, 15-m pile lifted at two points: least shear at x = L/4 = 3.75 m | Lift point distance from end a | 3.75 | 3.75 m | 0.00 % |
| CE Ref 4 May 2017 #23, least moment at x = 0.2071 L = 3.107 m | Lift point distance from end a | 3.107 | 3.1066 m | 0.01 % |
| CE Ref 4 May 2017 #24, one end on the ground: 0.2929 L = 4.393 m (choices B and D both print 4.39) | Lift point distance from end a | 4.393 | 4.3934 m | 0.01 % |
| CE Ref 4 Nov 2018 #19–20, 400 × 400 × 20 m precast pile, 24 kN/m³: least moment at 4.142 m (w = 3.84 kN/m) | Lift point distance from end a | 4.142 | 4.14214 m | 0.00 % |
|  | Weight per length w | 3.84 | 3.84 kN/m | 0.00 % |
| CE Ref 6 Apr 2025 #28–30, loads from a moment diagram (0, 35 at B, −64 at C, 0 at D): P1 = 20, P2 = 16 kN, shear at B 16.5 kN | Load at 10 | 20 | 20 kN (down +) | 0.00 % |
|  | Load at 20 | 16 | 16 kN (down +) | 0.00 % |
|  | Reaction at 0 | 3.5 | 3.5 kN (up +) | 0.00 % |
|  | Largest shear |V|max | 16.5 | 16.5 kN | 0.00 % |
| CE Ref 6 Apr 2025 #31–33, compound bridge girder, lane 9.35 kN/m with 115 / 90 kN knife edges (book supports B, C, F, G are A, B, C, D here): loaded lengths 30 and 17.5 m, R_F 446.55 kN | Loaded length (Maximum reaction at A) | 30 | 30 m | 0.00 % |
|  | Maximum reaction at C | 446.55 | 446.55 kN | 0.00 % |
|  | Loaded length (Maximum shear at x = 17.5 m) | 17.5 | 17.5 m | 0.00 % |
| CE Ref 6 Nov 2024 #46–48, compound girder with two hinges, live 12 kN/m (book support C is the second support, B, here): R 151.2 kN, shear at the middle of CD 34.2 kN | Maximum reaction at B | 151.2 | 151.2 kN | 0.00 % |
|  | Maximum shear at x = 13 m | 34.2 | 34.2 kN | 0.00 % |
| CE Ref 6 Nov 2024 #46, the same girder under its dead load 13 kN/m only: R = 143 kN | Maximum reaction at B | 143 | 143 kN | 0.00 % |
| CE Ref 6 Nov 2024 #37, triangular load with end moments 10.2 and 15.3 kN·m, R_A = 7.65 kN: w = 8.5 kN/m (Solve for) | Solved input Load 1, w at x₂ | 8.5 | 8.5 | 0.00 % |
| CE Ref 4 Nov 2016 #34–36, H-truck (35.6 + 142.4 kN, 4.3 m) on a 25-m girder (R_max 171.88, M_max 1037.3, V at midspan 82.88) | Maximum reaction at A | 171.88 | 171.877 kN | 0.00 % |
|  | Maximum positive moment | 1037.3 | 1037.28 kN·m | 0.00 % |
|  | Maximum shear at x = 12.5 m | 82.88 | 82.8768 kN | 0.00 % |
| CE Ref 5 May 2022 #19–21, H-truck (17.8 + 71.2 kN, 4.3 m) on a 24-m girder (85.81, 496.42, 41.31) | Maximum reaction at A | 85.81 | 85.8108 kN | 0.00 % |
|  | Maximum positive moment | 496.42 | 496.416 kN·m | 0.00 % |
|  | Maximum shear at x = 12 m | 41.31 | 41.3108 kN | 0.00 % |
| uniform load of any length on a beam with an overhang (25 m span, 3 m overhang, 12 kN/m): loaded length for the largest reaction | Maximum reaction at B | 188.16 | 188.16 kN | 0.00 % |
|  | Loaded length (Maximum reaction at B) | 28 | 28 m | 0.00 % |
|  | Maximum negative moment at x = 25 m | -54 | -54 kN·m | 0.00 % |
|  | Maximum moment at x = 12.5 m | 937.5 | 937.5 kN·m | 0.00 % |
| CE Ref 4 Nov 2017 #25–27, 18-m pile lifted at two points (least moment at a = 0.2071 L = 3.728 m) | Lift point distance from end a | 3.7279 | 3.72792 m | 0.00 % |
| 18-m pile, least shear (a = L/4 = 4.5 m) | Lift point distance from end a | 4.5 | 4.5 m | 0.00 % |
| loads from a shear diagram (12 → 2 over 2 m, 2 to 4 m, −9 to the end) | Reaction at 0 | 12 | 12 kN (up +) | 0.00 % |
|  | Uniform load on 0–2 | 5 | 5 kN/m | 0.00 % |
|  | Load at 4 | 11 | 11 kN (down +) | 0.00 % |
|  | Largest moment | 18 | 18 kN·m | 0.00 % |
| loads from a moment diagram (simple beam, M = 0, 18 at 3 m, 0 at 6 m: P = 12 kN) | Load at 3 | 12 | 12 kN (down +) | 0.00 % |
|  | Reaction at 0 | 6 | 6 kN (up +) | 0.00 % |

### Friction (8)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 4 May 2017 #1–2, 500-N ladder at 30°, smooth, pushed horizontally 1.5 m up: F = 577.33 N, R_A = 500 N | Force F | 577.33 | 577.35 N | 0.00 % |
|  | Normal force at A, N_A | 500 | 500 N | 0.00 % |
| CE Ref 4 May 2017 #3, μ_A = 0.3, μ_B = 0.2, F = 200 N: largest ladder weight 420.74 N | Largest W | 420.74 | 420.73 N | 0.00 % |
| CE Ref 4 May 2017 #4–6, 120-kg man on a 4-m beam, end A on a 30° incline (μ 0.4), B on the floor (μ 0.2): x = 2.325 m from B, R_A 691.3, R_B 502.7 N | Position of Man from B | 2.325 | 2.32506 m | 0.00 % |
|  | Reaction at A | 691.3 | 691.331 N | 0.00 % |
|  | Reaction at B | 502.7 | 502.697 N | 0.00 % |
| CE Ref 6 Nov 2024 #10, blocks of 750 and 420 N joined by a rod at 90° in a smooth bowl: α = 60.75° | Angle α for equilibrium | 60.75 | 60.7512 ° | 0.00 % |
| CE Ref 6 Nov 2024 #11–12, the same with μ = 0.2 (α = 38.66°) and μ = 0.015 (59.15°) | Smallest angle α | 59.15 | 59.1533 ° | 0.01 % |
|  | α with A about to slide up | 62.34 | 62.3376 ° | 0.00 % |
| CE Ref 4 May 2017 #7–9, open tank D = 2 m with 2.4 m of water, shell 4.3 kN, μ 0.2, push at 2.4 m: slip 15.653 kN, tip 32.611 kN | P to slip | 15.653 | 15.6531 kN | 0.00 % |
|  | P to tip | 32.611 | 32.6107 kN | 0.00 % |
| CE Ref 6 Apr 2025 #10–11, pick-up truck 28 kN, rear-wheel drive, cable 0.4 m up: pull 3.761 kN, largest log 6.268 kN (μ 0.6) | Force P | 3.761 | 3.76119 kN | 0.01 % |
|  | Largest load it can drag | 6.268 | 6.26866 kN | 0.01 % |
| CE Ref 6 Apr 2025 #12, four-wheel drive: largest log 14 kN | Largest load it can drag | 14 | 14 kN | 0.00 % |

### Simple Stress and Strain (14)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 6 Nov 2025 #19–21 type, bar 50 × 75 mm, 200 kN, plane at 15° to the section (49.76, 13.33 MPa; the Nov 2018 #19–20 data) | Normal stress on the plane σ_n | 49.76 | 49.7607 MPa | 0.00 % |
|  | Shear stress on the plane τ | 13.33 | 13.3333 MPa | 0.03 % |
| CE Ref 6 Nov 2025 #19–20, glued block 80 × 40 mm, P = 48 kN, plane at 30° (11.25, 6.50 MPa) | Normal stress on the plane σ_n | -11.25 | -11.25 MPa | 0.00 % |
|  | Shear stress on the plane τ | 6.5 | 6.49519 MPa | 0.07 % |
| CE Ref 4 Nov 2017 #25–26, glued square post, P = 36 kN, glue at 30° to the vertical, 5.2 and 3.5 MPa allowed: side 41.6 (σ) and 66.74 mm (τ) | Square side needed for the normal stress | 41.6 | 41.6025 mm | 0.01 % |
|  | Square side needed for the shear stress | 66.74 | 66.7371 mm | 0.00 % |
| CE Ref 4 May 2016 #10–12 type, eyebar 60 × 75 × 5 at 30°, W = 12 kN (19.2 MPa, 0.166 mm; rod for 48 MPa: 25.23 mm) | Stress in AC | 19.2 | 19.2 MPa | 0.00 % |
|  | Change in length of AC | 0.166 | 0.166272 mm | 0.16 % |
|  | Smallest rod diameter for AC | 25.23 | 25.2313 mm | 0.01 % |
| CE Ref 4 Nov 2015 #14–16, hollow eyebar 76 × 38 × 6 at 30°; W = 80 kN gives C_H = 138.56 kN (Solve for W: 24 MPa → 14.69 kN, strain 0.0002 → 24.48 kN) | Reaction at the far end of AC, horizontal | 138.564 | 138.564 kN | 0.00 % |
| CE Ref 4 Nov 2015 #14, the same eyebar: W for 24 MPa in AC, 14.69 kN (Solve for) | Solved input Weight W | 14.69 | 14.688 | 0.01 % |
| CE Ref 4 Nov 2018 #7, W on cables at 30° and 45°, 113 mm², 124 MPa: W = 15.62 kN (Solve for) | Solved input Weight W | 15.62 | 15.6284 | 0.05 % |
| CE Ref 5 Nov 2019 #31–32, butt splice, 4 bolts each side, P = 320 kN: bolt 20.9 mm for shear, hole ≤ 63.6 mm for net tension | Smallest bolt diameter for bolt shear | 20.86 | 20.8637 mm | 0.02 % |
|  | Largest hole diameter for net tension | 63.64 | 63.6364 mm | 0.01 % |
| CE Ref 6 Nov 2025 #46–47, butt splice 16 / 12 mm, 4 bolts of 20 mm each side: hole ≤ 29.69 mm at 450 kN; bearing capacity 614.4 kN | Largest hole diameter for net tension | 29.69 | 29.6875 mm | 0.01 % |
|  | Capacity in bearing | 614.4 | 614.4 kN | 0.00 % |
| CE Ref 5 May 2022 #13–15, lap joint, nine 20-mm bolts, 25-mm plates 300 wide: bearing 2160, shear 339.3, tension 1116 kN | Capacity in bearing | 2160 | 2160 kN | 0.00 % |
|  | Capacity in bolt shear | 339.3 | 339.292 kN | 0.00 % |
|  | Capacity in gross tension | 1116 | 1116 kN | 0.00 % |
| CE Ref 4 May 2015 #35–36, 280-mm pipe column, 1200 kN, 60 MPa, bearing 9.6 MPa: t 24.96 mm, plate 398.94 mm | Smallest wall thickness t | 24.96 | 24.9617 mm | 0.01 % |
|  | Smallest base plate diameter | 398.94 | 398.942 mm | 0.00 % |
| CE Ref 4 May 2017 #31–32, 260-mm pipe, 800 kN, 55 MPa, bearing 10 MPa: t 19.23, plate 319.2 mm | Smallest wall thickness t | 19.23 | 19.2298 mm | 0.00 % |
|  | Smallest base plate diameter | 319.2 | 319.154 mm | 0.01 % |
| CE Ref 6 Nov 2024 #25–27, tension test d₀ 12 mm, L₀ 50 mm (reduction in area 15.97 %, E 182 GPa, ultimate 574.7 MPa) | Percent reduction in area | 15.97 | 15.9722 % | 0.01 % |
|  | Modulus of elasticity E | 182 | 182.04 GPa | 0.02 % |
|  | Ultimate strength | 574.7 | 574.726 MPa | 0.00 % |
| CE Ref 4 May 2015 #33–34, notched timber joint, 20 kN at 30°, b = 100, τ 2.32, p 13.2, q 4.3 MPa (x 74.66, y 19.91 mm by Hankinson) | Smallest shear length x | 74.66 | 74.6574 mm | 0.00 % |
|  | Smallest notch depth y | 19.91 | 19.9113 mm | 0.01 % |

### Torsion (4)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 6 Apr 2024 #16, wrench couple P on arms 400 + 250 mm, 20-mm solid shaft, τ_allow 87 MPa: P = 210.2 N (Solve for) | Solved input Segment 1, force P | 0.2102 | 0.210245 | 0.02 % |
| CE Ref 6 Apr 2024 #17, hollow 50 × 38 mm part, 100 mm long, twist ≤ 0.5°: P = 4336.75 N | Solved input Segment 1, force P | 4.33675 | 4.33672 | 0.00 % |
| CE Ref 6 Apr 2024 #18, T = 200 N·m in the hollow part: τ = 12.23 MPa | Largest shear stress τ_max | 12.23 | 12.2284 MPa | 0.01 % |
| CE Ref 6 Nov 2025 #22–24, shaft fixed at both ends, 40 kN·m at 4 m of 7 m, G = 83 GPa: T1 = 17.14 kN·m; size for 6° and 99 MPa (94.7 and 105.6 mm, shear governs) | Reaction torque at A, T_A | 17.14 | 17.1429 kN·m | 0.02 % |
|  | Segment 1, diameter d from Largest angle of twist in degrees | 94.7 | 94.6802 | 0.02 % |
|  | Solved input Segment 1, diameter d | 105.6 | 105.549 | 0.05 % |

### Beam Stresses (6)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 6 Nov 2024 #28–29, W520×150 on 12 m with two 30-kN loads: largest w for F_v = 88 (94 kN/m) and F_b = 135 MPa (22.9 kN/m, governs) | Solved input Load 1, w at x₁ | 22.9 | 22.9 | 0.00 % |
|  | Load 1, w at x₁ from Average web shear stress V/(d·tw) | 94 | 94 | 0.00 % |
| CE Ref 6 Apr 2025 #43–45, W450×97 on 12 m, 8 kN/m and 60 kN 3 m from each support (172.38, 21.11, 24 MPa) | Largest moment M_max | 324 | 324 kN·m | 0.00 % |
|  | Largest bending stress σ_max | 172.38 | 172.38 MPa | 0.00 % |
|  | Average web shear stress V/(d·tw) | 21.114 | 21.1144 MPa | 0.00 % |
|  | Largest shear stress τ_max | 24 | 24.0435 MPa | 0.18 % |
| cracking moment of a 200 × 400 concrete beam with its self weight (f_r = 3.5 MPa, 6 m span) | Cracking moment M_cr | 18.667 | 18.6667 kN·m | 0.00 % |
|  | Additional uniform load without cracking | 2.2281 | 2.22815 kN/m | 0.00 % |
| CE Ref 4 May 2015 #56–58, trapezoid 250 / 350 × 600 with a 150-mm hole, 6-m span, f_r = 3.528 MPa, 24 kN/m³ (58.93 kN·m, 3.119 MPa, 9.20 kN/m; the book prints 3.828 for f_r once, a misprint) | Moment of inertia I | 5.3197e+9 | 5.3197e+9 mm⁴ | 0.00 % |
|  | Cracking moment M_cr | 58.93 | 58.9295 kN·m | 0.00 % |
|  | Compressive stress at cracking | 3.119 | 3.11855 MPa | 0.01 % |
|  | Additional uniform load without cracking | 9.2 | 9.19956 kN/m | 0.00 % |
| timber 100 × 200 on a 100 × 10 steel plate, n = 20 (transformed section), radius of curvature | Largest stress in the material with n = 20 | 64.941 | 64.9412 MPa | 0.00 % |
|  | Radius of curvature ρ | 177.08 | 177.083 m | 0.00 % |
| propped cantilever (any supports), 10 kN/m on 6 m, bending stress in a 100 × 200 section (/M/ = wL²/8) | Absolute maximum bending stress σ_max | 67.5 | 67.5 MPa | 0.00 % |

### Beam Deflection (22)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 4 May 2015 #30–31, 3-m wall fixed at the base and propped at the top, 54 → 3 kN/m (M = −33.975 kN·m, V = 66.825 kN) | Largest negative moment | -33.975 | -33.975 kN·m | 0.00 % |
|  | Largest shear |V|max | 66.825 | 66.825 kN | 0.00 % |
| CE Ref 4 Nov 2015 #41, 4-m cantilever, 25 kN/m: upward end force that cancels the end deflection, 37.5 kN (Solve for; enter it as −P) | Solved input Load 2, force P | -37.5 | -37.5 kN | 0.00 % |
| CE Ref 4 Nov 2015 #42, the same cantilever (EI = 50 000 kN·m² from 16 mm): end force that cuts the deflection by 10 mm, 23.438 kN | Solved input Load 2, force P | -23.438 | -23.4375 kN | 0.00 % |
| CE Ref 4 Nov 2015 #43, the same cantilever propped at midspan: R = 106.25 kN | Reaction at B, B_y | 106.25 | 106.25 kN | 0.00 % |
| CE Ref 4 Nov 2015 #41–43, EI from the measured 16-mm end deflection: 50 000 kN·m² | Flexural rigidity EI | 50000 | 50000 kN·m² | 0.00 % |
| CE Ref 4 Nov 2017 #43, cantilever on a spring of 0.1 mm/kN, w = 18, P = 30 kN at 1 m, EI = 2500 kN·m²: R = 20.91 kN | Reaction at B, B_y | 20.91 | 20.9143 kN | 0.02 % |
| CE Ref 4 Nov 2018 #25–27, 300 × 300 × 12 tube post hit by 165 kN at 1.5 m (4.85 mm, 9.697 mm, 193.9 MPa) | Deflection at the point v | -4.85 | -4.84826 mm | 0.04 % |
|  | Largest deflection v_max | -9.697 | -9.69652 mm | 0.00 % |
|  | Largest bending stress | 193.9 | 193.93 MPa | 0.02 % |
| CE Ref 4 Nov 2018 #38–39, 9-m beam (12 kN/m) propped at midspan, prop taken as rigid: R = 67.5 kN, M = −30.375 kN·m (stress in the 200 × 6 pipe: 67.5 kN / 3657 mm² = 18.46 MPa) | Reaction at B, B_y | 67.5 | 67.5 kN | 0.00 % |
|  | Largest negative moment | -30.375 | -30.375 kN·m | 0.00 % |
| CE Ref 6 Apr 2025 #34–36, fixed at A and C with an internal hinge at B: degree 2 (n = R − E) | Degree of indeterminacy | 2 | 2 | 0.00 % |
| CE Ref 6 Nov 2024 #34, beam fixed at A and C on a middle pin B: degree 5 (PSAD count, every reaction) | Degree of indeterminacy | 5 | 5 | 0.00 % |
| CE Ref 6 Nov 2024 #35–36, without B: degree 3; with C a pin instead: degree 4 | Degree of indeterminacy | 3 | 3 | 0.00 % |
| CE Ref 6 Nov 2025 #34, triangular load 0 to w on a 6-m beam fixed at both ends with R_A = 8.1 kN: w = 9 kN/m (Solve for) | Solved input Load 1, w at x₂ | 9 | 9 kN/m | 0.00 % |
|  | Reaction at B, B_y | 18.9 | 18.9 kN | 0.00 % |
| CE Ref 6 Nov 2025 #35, the same on an 8-m beam with V_A = 7.2 kN: w = 6 kN/m (Solve for) | Solved input Load 1, w at x₂ | 6 | 6 kN/m | 0.00 % |
|  | Reaction at B, B_y | 16.8 | 16.8 kN | 0.00 % |
| CE Ref 6 Nov 2025 #37–39, propped cantilever w = 36, L = 6 (zero shear 3.75 m from the wall, M+ = 9wL²/128, v_max at 3.47 m) | Point of zero shear 1, x | 3.75 | 3.75 m | 0.00 % |
|  | Largest positive moment | 91.125 | 91.125 kN·m | 0.00 % |
|  | Where the deflection is largest, x | 3.4708 | 3.47079 m | 0.00 % |
| CE Ref 6 Nov 2024 #43–45, propped cantilever w = 24, L = 4 (1.5 m, 27 kN·m, 1.686 m from the roller) | Point of zero shear 1, x | 1.5 | 1.5 m | 0.00 % |
|  | Largest positive moment | 27 | 26.9999 kN·m | 0.00 % |
|  | Where the deflection is largest, x | 1.6859 | 1.68614 m | 0.01 % |
| CE Ref 6 Nov 2025 #40, two equal 8-m spans, live load 12 kN/m on AB only (M+ = 49wL²/512) | Largest positive moment | 73.5 | 73.5 kN·m | 0.00 % |
|  | Degree of indeterminacy | 1 | 1 | 0.00 % |
| CE Ref 6 Nov 2025 #41, two equal 8-m spans, live load on BC only (R_C = 7wL/16) | Reaction at C, C_y | 42 | 42 kN | 0.00 % |
| CE Ref 6 Nov 2025 #42, two equal 8-m spans, 15 + 12 kN/m on both (V at B = 5/8·w·L) | Largest shear |V|max | 135 | 135 kN | 0.00 % |
| CE Ref 4 May 2015 #26–28, beam on a roller at A and fixed at B, w = 36, L = 8 (M_B = wL²/8, R_A = 3wL/8) | Moment at B, M_B | -288 | -288 kN·m | 0.00 % |
|  | Reaction at A, A_y | 108 | 108 kN | 0.00 % |
|  | Where the positive moment is largest | 3 | 3 m | 0.00 % |
| cantilever with a spring under its tip, 0.5 mm/kN (R = Pk/(k + 3EI/L³)) | Reaction at B, B_y | 4.73684 | 4.73684 kN | 0.00 % |
| propped beam with an internal hinge (fixed, hinge at 4 m, roller at 6 m), 10 kN/m | Reaction at B, B_y | 10 | 10 kN | 0.00 % |
|  | Degree of indeterminacy | 0 | 0 | 0.00 % |
| CE Ref 4 Nov 2017 #42, cantilever I for L/360 (Solve for I; end deflection 2800/360 mm) | Solved input Moment of inertia I | 1.5638e+8 | 1.5637e+8 mm⁴ | 0.00 % |

### Combined Loadings (19)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 6 Apr 2024 #31–33, hollow pole 364/302 mm, 12 m, wind 1.44 → 2.88 kN/m, weight 0.28 kN/m (M 172.8, τ 1.59, σ_c 69.46) | Bending moment M | 172.8 | 172.8 kN·m | 0.00 % |
|  | Transverse shear stress | 1.59 | 1.58933 MPa | 0.04 % |
|  | Largest compressive stress | 69.46 | 69.4643 MPa | 0.01 % |
| CE Ref 5 May 2022 #34–36, sign 5 kN on a 270 × 12 pole, centre 9.6 m up and 1.6 m out (79.9, 1.027, 6.66 MPa) | Bending stress Mc/I | 79.9 | 79.8981 MPa | 0.00 % |
|  | Transverse shear stress | 1.027 | 1.02665 MPa | 0.03 % |
|  | Torsional shear stress | 6.66 | 6.65817 MPa | 0.03 % |
| CE Ref 5 May 2019 #22–24, 12-m pole 298/255 mm under 0.6 kN/m (τ 0.768, σ 35.85 MPa, M 43.2 kN·m) | Transverse shear stress | 0.768 | 0.767954 MPa | 0.01 % |
|  | Largest tensile stress | 35.85 | 35.8483 MPa | 0.00 % |
|  | Bending moment M | 43.2 | 43.2 kN·m | 0.00 % |
| CE Ref 6 Apr 2025 #22–24, 38-mm crank shaft, 125 mm to the arm, 75-mm arm, P1 20 kN along the shaft, P2 16 kN across (464.1, 111.38, 18.81 MPa; the book leaves out P1/A) | Bending stress Mc/I | 464.1 | 464.076 MPa | 0.01 % |
|  | Torsional shear stress | 111.38 | 111.378 MPa | 0.00 % |
|  | Transverse shear stress | 18.81 | 18.8106 MPa | 0.00 % |
| CE Ref 5 Nov 2021 #36, 8-mm pipe with P = 500 kN and M = 40 kN·m: outer diameter for no tension 335.62 mm (Solve for) | Solved input Outer diameter | 335.62 | 335.619 | 0.00 % |
| CE Ref 6 Apr 2025 #25–26, 400 × 15 pipe column, P = 2830 kN, 11.9 kN·m at the base (155.98 at the top, 163.06 MPa at the base) | Largest compressive stress | 163.06 | 163.055 MPa | 0.00 % |
|  | Axial stress N/A | 155.98 | 155.986 MPa | 0.00 % |
| CE Ref 6 Apr 2025 #47, W250×67, P = 200 kN at 0.25 m plus 25 kN·m: 92.84 MPa | Bending stress Mc/I | 92.84 | 92.8398 MPa | 0.00 % |
| CE Ref 5 May 2019 #37–39, 400 × 12 square tube, e = 100 and 50 mm: r 158.48 mm, tension 2.93 MPa at 280 kN (book 2.94 from rounded coefficients); max P for 108 MPa 916 kN | Radius of gyration for e_y bending | 158.48 | 158.476 mm | 0.00 % |
|  | Largest tensile stress | 2.93 | 2.9245 MPa | 0.19 % |
| CE Ref 5 May 2019 #39, the same tube: largest P for 108 MPa compression, 916 kN (Solve for) | Solved input Force P | 916 | 916.552 | 0.06 % |
| CE Ref 5 Nov 2021 #40–41, rectangular tube typed (A 13 400, S 988 154 and 635 752): r = 59.65 mm (the worked line prints 56.65; the key 59.7 is right), tension 71.05 MPa | Largest tensile stress | 71.05 | 71.0523 MPa | 0.00 % |
|  | Radius of gyration for e_z bending | 59.65 | 59.6516 mm | 0.00 % |
| CE Ref 5 Nov 2021 #42, the same tube, e = 120 and 60 mm, compression ≤ 96 MPa: P = 330.53 kN (Solve for) | Solved input Force P | 330.53 | 330.531 | 0.00 % |
| CE Ref 4 May 2018 #4–5, water tank D = 3 m, 6 m of water, t = 12 mm, hung from the top (7.36, 3.68 MPa) | Hoop stress σ_1 | 7.36 | 7.3575 MPa | 0.03 % |
|  | Longitudinal stress σ_2 | 3.68 | 3.67875 MPa | 0.03 % |
| CE Ref 4 May 2018 #6, the same tank: largest water depth for a hoop stress of 5 MPa, 4.077 m (Solve for) | Solved input Height h | 4.077 | 4.07747 | 0.01 % |
| CE Ref 4 May 2017 #28–30, tank D = 2 m, t = 3 mm, 2.4 m of water standing on its base (7.848 MPa hoop, 0 longitudinal) | Hoop stress σ_1 | 7.848 | 7.848 MPa | 0.00 % |
|  | Longitudinal stress σ_2 | 0 | 0 MPa | 0.00 % |
| CE Ref 4 Nov 2018 #11, D = 3.5 m, p = 0.05 MPa: bursting force 175 kN per metre (the key, 481, is a misprint) | Bursting force per unit length | 175 | 175 kN/m | 0.00 % |
| CE Ref 6 Apr 2024 #15, D = 1.2 m tank, cover on 24 bolts of 52.5 kN, FS 1.5: allowable p 0.7427 MPa | Allowable pressure from the cover bolts | 0.7427 | 0.742723 MPa | 0.00 % |
| CE Ref 4 Nov 2015 #32–34, closed tank D = 400, t = 2.5, circle σ = 110 and 10 MPa: p 1.375 MPa, axial compression 141.4 kN | Internal pressure p | 1.375 | 1.375 MPa | 0.00 % |
|  | Axial force N (tension +) | -141.4 | -141.372 kN | 0.02 % |
| CE Ref 4 May 2016 #28–29, open vessel D = 300, t = 3: p 0.2 MPa, axial force 311 kN | Internal pressure p | 0.2 | 0.2 MPa | 0.00 % |
|  | Axial force N (tension +) | 311 | 311.018 kN | 0.01 % |
| CE Ref 4 Nov 2016 #22–23, open tank D = 500, t = 3: p 0.12 MPa, axial force 518.36 kN | Internal pressure p | 0.12 | 0.12 MPa | 0.00 % |
|  | Axial force N (tension +) | 518.36 | 518.363 kN | 0.00 % |

### Stress and Strain Transformation (3)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 4 May 2015 #38–40, Mohr's circle with points (100, −19) and (30, 19) MPa: σ1 104.825, σ2 25.175, τ_max 39.825 | Principal stress σ_1 | 104.825 | 104.825 MPa | 0.00 % |
|  | Principal stress σ_2 | 25.175 | 25.1754 MPa | 0.00 % |
|  | Maximum in-plane shear stress τ_max | 39.825 | 39.8246 MPa | 0.00 % |
| CE Ref 4 May 2015 #41–43, circle with points at 90 and 30 MPa, 40 off the axis: σx 90, σy 30, τ_max 50 | σx from the circle | 90 | 90 MPa | 0.00 % |
|  | σy from the circle | 30 | 30 MPa | 0.00 % |
|  | Maximum in-plane shear stress τ_max | 50 | 50 MPa | 0.00 % |
| CE Ref 5 May 2022 #16–18, circle with a = 30, b = 15, c = 45, d = 40 MPa: σy = −30, σ1 = 75.208, τ_max = 60.208 | σy from the circle | -30 | -30 MPa | 0.00 % |
|  | Principal stress σ_1 | 75.208 | 75.208 MPa | 0.00 % |
|  | Maximum in-plane shear stress τ_max | 60.208 | 60.208 MPa | 0.00 % |

### Buckling of Columns (8)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 4 Nov 2017 #49–51, two channels toe-to-toe, L_y = 3 m (KL/r = 51.33 and 49.58) | Slenderness ratio (KL/r)_x | 51.33 | 51.3287 | 0.00 % |
|  | Slenderness ratio (KL/r)_y | 49.58 | 49.5803 | 0.00 % |
|  | Radius of gyration r_y | 60.51 | 60.508 mm | 0.00 % |
| CE Ref 4 Nov 2017 #51, cover plates 110 mm wide for 1200 kN at 116 MPa (t = 11.3 mm) | Average stress P/A | 116 | 116 MPa | 0.00 % |
|  | Part 2, height h from Average stress P/A | 11.3 | 11.2947 | 0.05 % |
| CE Ref 4 May 2017 #46–47, two channels toe-to-toe, 6 m (P = 2463.8 and 2822.2 kN) | Critical load P_cr | 2463.8 | 2463.76 kN | 0.00 % |
|  | Squash load σ_Y A | 2822.2 | 2822.24 kN | 0.00 % |
|  | Slenderness ratio (KL/r)_y | 95.485 | 95.4853 | 0.00 % |
| CE Ref 4 Nov 2018 #50, two channels toe-to-toe with fixed ends, K = 0.5 (P_cr = 3818 kN) | Critical load P_cr | 3818 | 3818.3 kN | 0.01 % |
|  | Radius of gyration r_y | 67.22 | 67.2221 mm | 0.00 % |
|  | Slenderness ratio (KL/r)_y | 68.43 | 68.4299 | 0.00 % |
| CE Ref 5 Nov 2019 #43–45, two channels, 9 m, cover plates 150 mm for 1200 kN at 111.5 MPa (t = 9.72 mm) | Part 2, height h from Average stress P/A | 9.72 | 9.72111 | 0.01 % |
| CE Ref 6 Apr 2024 #46–48, four-plate box 400 × 16 (KL/r = 47.55 and 17.67, σ_cr = 873 MPa) | Slenderness ratio (KL/r)_x | 47.55 | 47.5472 | 0.01 % |
|  | Slenderness ratio (KL/r)_y | 17.67 | 17.6702 | 0.00 % |
|  | Critical stress σ_cr | 873 | 873.131 MPa | 0.02 % |
| CE Ref 4 May 2015 #53–54, four-plate box 300 × 16, braced at the third points (KL/r = 94.157 and 33.998) | Slenderness ratio (KL/r)_x | 94.157 | 94.157 | 0.00 % |
|  | Slenderness ratio (KL/r)_y | 33.998 | 33.9977 | 0.00 % |
|  | Radius of gyration r_x | 127.447 | 127.447 mm | 0.00 % |
| CE Ref 4 May 2018 #25, smallest pipe column with t = 6 mm for 67.5 kN over 6 m (D = 86.39 mm) | Solved input Diameter d | 86.39 | 86.3929 | 0.00 % |

### Particle Kinetics (3)

| Preset | Output | Book | Computed | Diff |
|---|---|---|---|---|
| CE Ref 4 May 2015 #4, 20 kN car towed up a 15° incline with a = 1.2 m/s² (P = 7.623 kN) | Force needed P | 7623 | 7622.86 N | 0.00 % |
|  | Inertia force ma | 2446.5 | 2446.48 N | 0.00 % |
| CE Ref 6 Nov 2024 #13–14, conical pendulum, L = 450 mm, W = 600 N at 30° (T = 692.8 N, max W = 1082.5 N) | Tension in the string T | 692.82 | 692.82 N | 0.00 % |
|  | Largest bob weight W_max | 1082.53 | 1082.53 N | 0.00 % |
| CE Ref 6 Nov 2024 #15, conical pendulum at v = 2.5 m/s (θ = 58.85°, centrifugal force 992.6 N) | Angle of the string θ | 58.85 | 58.8483 ° | 0.00 % |
|  | Centrifugal (centripetal) force m v²/r | 992.6 | 992.606 N | 0.00 % |

## 4. Book misprints and disagreements found

Sol. p. is the page of the worked solution in the scanned book, from Appendix A. Each Test preset checks against the value worked from the mechanics, not against the key letter.

| Problem | Sol. p. | What is wrong | What the preset uses |
|---|---|---|---|
| CE Ref 4 May 2015 #56 | 59 | The solution once prints f_r as 3.828 MPa. The value used everywhere else is 3.528. | 3.528 MPa |
| CE Ref 4 Nov 2015 #27 | 110–115 | The choices are ten times too large (6000 for 600 kN). | 600 kN |
| CE Ref 4 Nov 2017 #51 | 325–333 | The key gives 11 mm; the worked value is 11.3 mm, and 12 mm if rounded up in practice. | 11.3 mm |
| CE Ref 4 May 2018 #26 | 368–375 | The text prints M as 16.875e6. With M = 30 kN·m it gives 62.255 MPa, as the handoff notes. | 62.255 MPa |
| CE Ref 4 Nov 2018 #11 | 418–419 | The key 481 is wrong. The mechanics give a bursting force of 175 kN per metre. | 175 kN/m |
| CE Ref 5 May 2019 #38 | 96–98 | The book gets 2.94 MPa from rounded coefficients; the exact value is 2.925 MPa. | 2.93 MPa |
| CE Ref 5 Nov 2021 #40 | 360 | The worked line prints r = 56.65 mm, an arithmetic slip. The key 59.7 is right (59.65 mm). | 59.65 mm |
| CE Ref 6 Apr 2025 #16–18 | 228 | The curve is a quarter circle, not the semicircle the text says. | quarter circle |
| CE Ref 6 Nov 2025 #12 | 306–307 | The largest W is 51.47 kN; key C (51.1) is a misprint. | 51.47 kN |
| CE Ref 6 Nov 2025 #34–35 | 313–314 | Not wrong, but the figure is a beam fixed at both ends: R_A = 3wL/20 gives 8.1 and 7.2 kN exactly. The book uses only ΣF_y. | fixed-fixed beam, w found by Solve for |
| CE Ref 6 Nov 2025 #36 | 313–314 | The problem cannot be solved without M_A (the book says so). With M_A = 0 the zero-shear point is 5.196 m and w = 12.51; the book rounds x to 5.2 and gets 12.48. | flagged in the preset name; 12.48 within 0.24 % |

## 5. Changes to the plan, and why

- **Branch, backups and deploy.** The handoff says to push to `main`, make a `backup-YYYY-MM-DD` branch and a zip in `/mnt/project-files/backups/`, and confirm the deploy with `gh run list`. This session may only push to `claude/cool-dirac-ses1xp`, and `/mnt/project-files` is not mounted here. So nothing went to `main`, no backup branch or zip was made, and no deploy was checked.
  - **To finish:** merge the branch into `main` (it holds only these commits on top of `020fbd1`), then make the backups.
- **Where this report lives.** It is in `psad-upgrade/PSAD-Upgrade-Report.md` in the repository instead of `/mnt/project-files/…`, for the same reason. The project memory note `mechanics-calculator-project` was not updated, because it cannot be reached from here.
- **Solver name.** The U6 solver is `BinStack`, not `Stack`, because `dy/stack.js` already uses the global `Stack`.
- **U18 sizing.** Cover-plate thickness and the smallest tube come from Solve for on the part's size, as the handoff suggests ("via U1"). The old "Section size" task stays for round and square bars and W shapes only.
- **U21b.** The conical pendulum is a scene of Particle Kinetics in its own pair of files, reached through the same plug-in path as the wedge scene. This avoids a new top-level module.
- **Labels.** No existing output label was renamed. New diagram labels use `D.text`, which places them through `UI.placeText`.
