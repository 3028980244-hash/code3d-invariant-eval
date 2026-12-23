# code3d-invariant-eval

A deterministic, 5-second verification stack for code-generated rigged 3D GLB characters and real-time interactive combat simulations, built with **Node.js**, **Three.js**, and **headless Chrome (CDP)** — with zero proprietary engine dependencies.

## Motivation

Procedural 3D character synthesis and real-time game simulation expose a stubborn multimodal reasoning failure: current coding models often satisfy isolated visual or geometric checks, yet **oscillate** when fixing one coupled constraint breaks another. Violation traces pinpoint failures in pose or runtime space, but non-oscillating repair requires joint inverse reasoning from multi-view renders back to coupled vertex, skinning, joint-axis, and spring-damper code.

Rather than relying on manual visual review or trivial smoke tests, `code3d-invariant-eval` enforces **7 deterministic mathematical and physical validators** plus a **headless Chrome DevTools Protocol (CDP) combat runner**, explicitly designed to block trivial reward hacking (e.g., freezing secondary physics to pass clearance checks, or mutating non-face base meshes during expression swaps).

## Measured Suite Performance (Reference Fixture)

Run locally on Node.js `v24.21.0` with `three@0.180.0`:

| # | Validator | Enforced Invariants | Anti-Reward-Hacking Guard | Measured Runtime | Status |
| :---: | :--- | :--- | :--- | :---: | :---: |
| 1 | `01-head-closure.mjs` | 315 skinned-mesh raycasts across 5 extreme head pitch/yaw poses (`< 1e-5` model-unit collar closure) | Evaluates actual posed skinned GLB geometry, not unposed bind mesh | 298 ms | PASS |
| 2 | `02-knee-kinematics.mjs` | 484 thigh-local joint samples (`Rig_Test` clip + synthetic gait), zero forward knee hyperextension (`ankle.z <= knee.z + 1e-6`) | Checks local coordinate frame invariant across full gait cycle | 307 ms | PASS |
| 3 | `03-expressions-immutability.mjs` | SHA-256 vertex position+color immutability across all base meshes, exact eye palette fidelity, zero-allocation blink cycling at `30/60/144` FPS | Cryptographic hash prevents destructive base-mesh edits; UUID equality blocks per-frame allocations | 273 ms | PASS |
| 4 | `04-secondary-physics.mjs` | `30/60/144` FPS secondary hair dynamics: bounded lag (`0.01 < maxLag < 0.8` model units), bone inextensibility (`< 0.005`), proxy clearance (`>= -1e-5`), damping settle (`< 0.01 rad`), plus single-step recovery from forced torso penetration | Lower bound `maxLag > 0.01` prevents freezing physics to pass; adversarial penetration injection tests collision solver directly | 764 ms | PASS |
| 5 | `05-drop-impact.mjs` | 18 drop/jump scenarios (`3` heights x drop/jump x `30/60/144` FPS at `1/120s` fixed substepping): root-anchor drift `< 1e-6`, tail-capsule clearance `>= -1e-5`, step discontinuity `< 0.12 rad`, residual `< 0.03 rad` | Multi-FPS fixed substepping catches frame-rate-dependent integration explosions | 2410 ms | PASS |
| 6 | `06-chain-settling.mjs` | 14 spring chains under body turn/bounce/impulse, strict rest settling (`< 0.01 rad`), disable & long-pause reset (`< 1e-7 rad`), exported eye highlight vertices | Rejects overdamped (`maxAngle <= 0.001`) or unstable (`>= 0.5`) spring chains | 523 ms | PASS |
| 7 | `07-articulated-skinning.mjs` | `30/60/144` FPS full-body articulated gait verifying nonzero skin-weight influence on every spring bone, fixed anchors (`< 1e-6`), settling, and teleport reset | Verifies every spring bone actually deforms mesh vertices (`skinWeight > 1e-5`) | 717 ms | PASS |

**Total wall-clock time**: **`5.29 s`** (`7/7` passed, JSON summaries emitted to `results/`).

## Quickstart

```bash
npm install
npm run verify
```

Run any individual validator:

```bash
npm run verify:head
npm run verify:knees
npm run verify:expressions
npm run verify:physics
npm run verify:drop
npm run verify:chains
npm run verify:skinning
```

Structured JSON reports are written to `results/*.json`, with a combined run summary at `results/latest-summary.json`.

## Headless Chrome CDP Combat Harness

`cdp/cdp-combat-runner.mjs` provides the runtime gameplay regression layer used alongside the 7 character validators:

- Connects to a local headless Chrome/Chromium instance over raw Chrome DevTools Protocol WebSocket (`--remote-debugging-port=9237`).
- Injects deterministic scripted input combos (`Input.dispatchKeyEvent`).
- Asserts exact HP and stamina HUD state transitions.
- Traps any uncaught runtime exceptions, console errors, or unexpected external network requests.
- Captures deterministic PNG keyframes for multimodal failure diagnosis.

See [cdp/README.md](./cdp/README.md) for usage instructions.

## Evaluation Metrics for Frontier Coding Models

When benchmarking multimodal code-repair loops across held-out rigged character specifications and multi-edit gameplay chains, we recommend logging:

1. **First-pass full-invariant rate** (`7/7` green on initial synthesis).
2. **Cross-invariant oscillation rate** (frequency at which repairing validator `i` breaks a previously passing validator `j`).
3. **Convergence turns** (median repair iterations to reach `7/7` pass).
4. **Silent CDP regressions** per fixed multi-edit chain.
5. **Tokens per verified edit** from native API/agent usage logs.

## Author & Contact

- **Qiyuan Wang** — Independent AI & Interactive Systems Researcher
- Email: `qiyuan@qiyuanwang.dpdns.org`
- License: [MIT](./LICENSE)
