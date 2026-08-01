# ngx-admin — Angular 14 → 18 Migration Plan

Incremental, one-major-at-a-time upgrade (14 → 15 → 16 → 17 → 18) with an explicit
verification gate at every step. Mirrors the Bank of America "Angular 14 EOL → 18"
scenario: a large dashboard app built on a shared design-system/component layer
(here **Nebular**, analogous to BofA's internal component library on Angular Material)
with deep third-party integrations (charts, maps, rich-text editors, data tables, auth).

---

## 0. Current state (verified on this branch)

| Item | Value |
|---|---|
| Angular | **15.2.10** (`@angular/core 15.2.10`) — completed Step A |
| Design system | **Nebular 11.0.1** (`@nebular/theme`, `@nebular/auth`, `@nebular/security`, `@nebular/eva-icons`) |
| TypeScript | ~4.9.5 |
| Node used to build | 16.20.2 (Angular 15 supports Node 14/16/18) |
| Production build | **passes** (bundles generated, two benign CommonJS optimization-bailout warnings for `eva-icons` and `leaflet`) |

> The Angular 14 baseline (commit `43d1ebe`) and the self-serve verification harness
> (commit `a219046`) still exist in git history; work is proceeding one major at a time.

### Nebular ↔ Angular compatibility (drives each step)

| Angular | Nebular (`@nebular/*`) | Node (supported) | TypeScript |
|---|---|---|---|
| 14 | 10.x | 14.20 / 16 | 4.6–4.8 |
| 15 | 11.x | 14.20 / 16 / 18 | 4.8–4.9 |
| 16 | 12.x | 16 / 18 | 4.9–5.1 |
| 17 | 13.x | 18.13 / 20 | 5.2–5.4 |
| 18 | 14.x | 18.19 / 20 / 22 | 5.4–5.5 |

### Verification baseline added before migration

Because the repository had **zero tests**, a self-serve, agent-run verification harness is
added as the first commit on the Angular 14 baseline:

- **Route smoke specs** (`src/app/page-modules.smoke.spec.ts`): compile every lazy-loaded
  page module (dashboard, e-commerce, charts, tables, maps, editors, forms, etc.) in a
  single Karma run. Caches any template/DI/dependency breakage as each module is imported.
- **Karma headless launcher** (`karma.conf.js`): `ChromeHeadlessCI` with `--no-sandbox`,
  auto-discovery of the Devin Chromium binary (`/opt/.devin/chrome/...`), so both local
  Devin sessions and CI work without environment setup.
- **Playwright e2e** (`e2e/smoke.spec.ts`, `playwright.config.ts`): golden-path routes
  (`/auth/login`, `/pages/dashboard`, `/pages/charts`, `/pages/tables`, `/pages/maps`,
  `/pages/editors`, etc.) verified to load without console errors.
- **npm scripts**: `npm run test:ci`, `npm run e2e:smoke`, and `npm run lint:ci` give a
  deterministic gate per step.

**Baseline gate status (Angular 14):**

| Gate | Command | Status |
|---|---|---|
| Production build | `npm run build:prod` | passes |
| Unit smoke | `npm run test:ci` | **12/12 pass** |
| Lint | `npm run lint:ci` | passes (1 pre-existing warning) |
| E2E smoke | `npm run e2e:smoke` | **9/9 pass** |

One pre-existing runtime bug (`CountryOrdersChartComponent` calling `setOption` on an
undefined echarts instance) was fixed so the e2e baseline would be green.

### Third-party integration surface (the real migration risk)

These are the packages most likely to break across majors and must be tracked at every step:

| Package | Baseline | Role | Risk |
|---|---|---|---|
| `@angular/cdk` | ^15* | Nebular/overlay primitives | Low — moves with `ng update` |
| `@swimlane/ngx-charts` | ^14 | charts | Med — version must track Angular |
| `ngx-echarts` + `echarts` | ^4.2 / ^4.9 | charts | Med — v4 is old; needs major bumps |
| `@angular/google-maps` | ^12.2 | maps | **High — 3 majors behind Angular already** |
| `@asymmetrik/ngx-leaflet` + `leaflet` | 3.0.1 / 1.2.0 | maps | Med — peer-dep pins, CommonJS |
| `angular2-chartjs` | 0.4.1 | charts | **High — unmaintained, View Engine** |
| `ng2-smart-table` | ^1.6 | data tables | **High — unmaintained, View Engine** |
| `ng2-completer` | ^9.0 | autocomplete | **High — unmaintained, View Engine** |
| `ng2-ckeditor` + `ckeditor` | ~1.2 / 4.7 | rich text | **High — unmaintained, View Engine** |
| `node-sass` | ^4.14 | (vestigial) | **Blocker — dead, won't compile on Node 16+** |
| `rxjs` + `rxjs-compat` | 6.6 / 6.3 | reactivity | Med — Angular 16+ expects RxJS 7 |
| `tslint` | 6.1 | lint (legacy) | Med — dead; migrate to ESLint |
| `core-js` | 2.5 | polyfills | Low — bump to 3 |

> **The single biggest risk is Angular 16's removal of `ngcc`.** `ngcc` (the compatibility
> compiler that made old "View Engine" libraries work with Ivy) is gone from Angular 16+.
> Any dependency still shipped as View Engine — here the `ng2-*` family, `angular2-chartjs`,
> `ng2-ckeditor` — will fail to build. These must be upgraded to an Ivy build or replaced
> **before** the 15→16 step. This is exactly the class of problem BofA will hit with their
> older internal/third-party Angular libraries.

---

## 1. Verification strategy (read this first)

**Honest finding: the repo has test *infrastructure* but effectively no tests.**

- Unit tests: `ng test` is configured (Karma + `src/test.ts` + `karma.conf.js`), but there are
  **zero `*.spec.ts` files** in `src/`. Running it verifies almost nothing today.
- E2E: a Protractor `e2e` target exists in `angular.json`, but there are **no `*.e2e-spec.ts`
  files** and Protractor itself is deprecated/EOL.
- Lint: `ng lint` is wired (with legacy `tslint` present alongside `eslint`).

So per-step verification cannot lean on an existing test suite. Each step is gated on the
signals we *do* have, strongest first:

| Gate | Command | What it proves |
|---|---|---|
| **G1 — Compile/build** | `ng build --configuration production` | Types, templates, DI, and all third-party libs resolve and AOT-compile. This is the primary gate. |
| **G2 — Lint** | `ng lint` (+ `npm run lint:styles`) | No new static-analysis regressions; catches deprecated-API usage `ng update` flags. |
| **G3 — Dev serve + UI smoke** | `ng serve` then exercise routes | Runtime wiring works (lazy modules load, no console errors). |
| **G4 — Visual smoke of integrations** | manual/automated click-through | The high-risk widgets actually render: dashboard charts, e-commerce tables (`ng2-smart-table`), maps (leaflet + google-maps), editors (ckeditor/tinymce), auth pages. |

### Recommended additions (do these as part of, or just before, the migration)
Because G1–G4 are the only real safety net, harden it early — this doubles as the BofA
"test coverage" story:

1. **A route-level smoke spec.** One `app.smoke.spec.ts` that boots each lazy-loaded page
   module and asserts it renders without error. Cheap, catches ~80% of upgrade regressions.
2. **Playwright e2e** (replacing dead Protractor): a handful of golden-path journeys —
   load dashboard, open a data-table page, open a chart page, open a map page, open an
   editor page, walk the auth (login) screens. Run headless in CI on every step.
3. **Visual-regression snapshots** (Playwright `toHaveScreenshot`) on the dashboard and one
   page per integration, so theme/Material/Nebular rendering changes are caught, not just
   compile errors.

### Per-step "Definition of Done"
A step is complete only when **all** hold:
- [ ] G1 production build passes: `npm run build:prod`
- [ ] G2 unit smoke passes: `npm run test:ci`
- [ ] G3 lint passes: `npm run lint:ci`
- [ ] G4 e2e golden paths pass: `npm run e2e:smoke`
- [ ] G5 `package.json` Angular + Nebular + CDK versions are internally consistent (table in §0).
- [ ] Committed as one isolated commit (`chore(angular-N): ...`) so any step is independently revertible.

---

## 2. Step-by-step plan

Common mechanics for every step:
```bash
# switch Node to the version this Angular supports (nvm), then:
npx ng update @angular/core@<N> @angular/cli@<N>
npx ng update @angular/cdk@<N>
npm i @nebular/theme@<Neb> @nebular/auth@<Neb> @nebular/security@<Neb> @nebular/eva-icons@<Neb>
# then bump the third-party integrations flagged for that step, rebuild, fix, re-verify.
```
Always run `ng update` on a clean git tree so its automated code migrations produce a
reviewable diff.

---

### Step A — Angular 14 → 15  (Nebular 10 → 11, Node 16) ✅ COMPLETE

**Packages pinned at this step:**
- Angular core/common/forms/router/platform-browser/animations/compiler/compiler-cli/language-service: `15.2.10`
- Angular CLI / devkit: `15.2.11`
- `@angular/cdk` + `@angular/google-maps`: `15.2.9`
- `@nebular/*`: `11.0.1`
- `typescript`: `~4.9.5`, `zone.js`: `~0.12.0`, `@types/node`: `18.11.9`

**Key manual work:**
- Aligned `@angular/cdk` and `@angular/google-maps` to Angular 14 *before* the jump so the `ng update` delta is single-major.
- Switched from `@types/googlemaps` to `@types/google.maps@3.58.0`.
- Removed `node-sass` and corrected the Karma entry point / zone.js loading for Angular 15's test builder.

**Gate status (Angular 15):**

| Gate | Command | Status |
|---|---|---|
| G1 production build | `npm run build:prod` | passes |
| G2 unit smoke | `npm run test:ci` | **12/12 pass** |
| G3 lint | `npm run lint:ci` | passes (1 pre-existing warning) |
| G4 e2e golden paths | `npm run e2e:smoke` | **9/9 pass** |
| G5 version consistency | `package.json` | Angular 15 + Nebular 11 + CDK 15 aligned |

---

### Step B — Angular 15 → 16  (Nebular 11 → 12, Node 16/18)  ⚠️ highest-risk step

**Automated migrations:** `ng update` moves guards/resolvers typings, `Router` typed
strictness, TypeScript 5.0, removes some deprecated router symbols, RxJS 7 alignment.

**ngx-admin-specific work / risks:**
- **`ngcc` is removed.** Every View Engine dependency must be Ivy or be replaced:
  - `ng2-smart-table` → upgrade to a maintained Ivy fork (e.g. `angular2-smart-table`) or replace with `@swimlane`/CDK table. **Touches the e-commerce + tables pages.**
  - `ng2-completer` → replace with Nebular autocomplete or a maintained package.
  - `ng2-ckeditor` + `ckeditor@4` → move to CKEditor 5 Angular component, or isolate.
  - `angular2-chartjs` → replace with `ng2-charts` (maintained) or use `chart.js` directly.
- **RxJS 6 → 7**: remove `rxjs-compat`; fix any `rxjs/operators` deep imports and typing changes.
- Bump `@swimlane/ngx-charts` and `ngx-echarts` to their Angular-16-compatible majors; bump `@angular/google-maps` to 16.
- `core-js@2 → 3`.

**Verify (G1–G4), with the heaviest manual G4 pass of the whole migration** — specifically the
tables, autocomplete, editors, and chart pages, since their libraries were swapped.

> This step is where a "just run `ng update`" approach fails and where Devin's value is
> clearest: methodically resolving each broken View Engine dependency and re-verifying the UI.

---

### Step C — Angular 16 → 17  (Nebular 12 → 13, Node 18.13+/20)

**Automated migrations:** `ng update` can migrate to the new **application builder (esbuild/Vite)**
and optionally the new control-flow syntax (`@if`/`@for`) and `@defer`. TypeScript 5.2.

**ngx-admin-specific work / risks:**
- Decide builder strategy: keep the classic `browser` builder first (lower risk), migrate to the
  `application` builder as a **separate** commit so any bundling/asset regressions are isolated.
- Re-check CommonJS deps (`leaflet`, `eva-icons`) under esbuild — may need
  `allowedCommonJsDependencies` in `angular.json`.
- Bump `@nebular/*` 12 → 13; bump chart/map libs to Angular-17 lines.
- Node must be ≥ 18.13 (use 20).

**Verify (G1–G4).** Extra: with esbuild, re-check that lazy chunks and global styles still load
(G3), and that maps/leaflet render (CommonJS handling).

---

### Step D — Angular 17 → 18  (Nebular 13 → 14, Node 20/22)

**Automated migrations:** `ng update` handles control-flow completion, `provideRouter`
features, and minor API removals. TypeScript 5.4.

**ngx-admin-specific work / risks:**
- Bump `@nebular/*` 13 → 14 (peer `@angular/core ^18.1.2` — ensure Angular is on ≥ 18.1).
- Final sweep of remaining chart/map/table/editor libs to their Angular-18 lines.
- Remove any leftover legacy tooling: `tslint` → confirm ESLint only; drop `web-animations-js`,
  `classlist.js`, `intl` polyfills if unneeded on modern browsers.

**Verify (G1–G4) + full regression:** run the recommended Playwright golden-path suite (if added)
across every page one more time; confirm production build size/no new bailouts; lint clean.

---

## 3. Cross-cutting decisions to confirm with stakeholders (BofA framing)

- **View Engine dependency policy (Chief Architect):** which unmaintained `ng2-*` libraries are
  replaced vs. wrapped/vendored? This is the make-or-break decision and mirrors BofA's own
  internal legacy-library exposure.
- **Builder migration timing (VP Eng):** adopt the esbuild `application` builder during the
  upgrade, or defer to a follow-up to reduce blast radius?
- **Verification bar (Security Eng / compliance):** since there's no existing suite, agree on the
  minimum automated smoke/e2e coverage that must exist *before* the upgrade is declared done —
  especially around auth pages (`@nebular/auth`/`security`).

## 4. Rollback & safety
- One commit per major; each independently revertible.
- `ng update` only on a clean tree → automated migrations are a reviewable diff.
- CI must run G1 (build) + G2 (lint) + G3/G4 (Playwright smoke) on every step's PR.
- Keep the previous major's `node_modules`/lockfile tagged so a step can be pinned back fast.

## 5. Effort snapshot (relative)
| Step | Automated by `ng update` | Manual effort | Primary risk |
|---|---|---|---|
| 14→15 | High | Low | Sass/node-sass |
| **15→16** | Medium | **High** | **ngcc removal → View Engine libs** |
| 16→17 | High | Medium | esbuild builder + CommonJS deps |
| 17→18 | High | Low | Nebular 14 peer alignment |
