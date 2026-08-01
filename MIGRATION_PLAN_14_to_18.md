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
| Angular | **18.2.14** (`@angular/core 18.2.14`) — completed Step D |
| Design system | **Nebular 14.0.2** (`@nebular/theme`, `@nebular/auth`, `@nebular/security`, `@nebular/eva-icons`) |
| TypeScript | ~5.4.5 |
| Node used to build | 18.20.5 (Angular 18 supports Node 18.19+ / 20 / 22) |
| Production build | **passes** (bundles generated; benign CommonJS optimization-bailout warnings for `eva-icons`, `leaflet`, `ngx-charts`, `chart.js`) |

> The Angular 14 baseline (commit `43d1ebe`) and the self-serve verification harness
> (commit `a219046`) still exist in git history; work is proceeding one major at a time.

### Nebular ↔ Angular compatibility (drives each step)

| Angular | Nebular (`@nebular/*`) | Node (supported) | TypeScript |
|---|---|---|---|
| 14 | 10.x | 14.20 / 16 | 4.6–4.8 |
| 15 | 11.x | 14.20 / 16 / 18 | 4.8–4.9 |
| 16 | 12.x | 16 / 18 | 4.9–5.1 |
| 17 | 13.x | 18.13 / 20 | 5.2–5.4 |
| 18 | 14.x* | 18.19 / 20 / 22 | 5.4–5.5 |

> *Nebular later released separate majors 15/16/17 for Angular 19/20/21; for Angular 18 the
> compatible line is **Nebular 14.x**.*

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
reviewable diff. If previous migrations are uncommitted, use `ng update --allow-dirty` or
commit the prior step first.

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

### Step B — Angular 15 → 16  (Nebular 11 → 12, Node 16/18)  ✅ COMPLETE

**Automated migrations:** `ng update` moves guards/resolvers typings, `Router` typed
strictness, TypeScript 5.0, removes some deprecated router symbols, RxJS 7 alignment.

**Packages pinned at this step:**
- Angular core/common/forms/router/platform-browser/animations/compiler/compiler-cli/language-service: `16.2.12`
- Angular CLI / devkit: `16.2.16`
- `@angular/cdk` + `@angular/google-maps`: `16.2.14`
- `@nebular/*`: `12.0.0`
- `typescript`: `~5.1.6`, `zone.js`: `~0.13.3`, `rxjs`: `7.8.1`
- `ngx-echarts`: `16.2.0` + `echarts` `^5.6.0`, `@swimlane/ngx-charts` `20.5.0`, `@asymmetrik/ngx-leaflet` `16.0.1`, `chart.js` `2.9.4`

**ngx-admin-specific work:**
- Removed the `postinstall` `ngcc` script and all View Engine packages that depend on it:
  `angular2-chartjs`, `ng2-ckeditor`, `ng2-completer`, `ng2-smart-table`, `rxjs-compat`.
- Replaced the `angular2-chartjs` `<chart>` element with a local Ivy-compatible `ChartjsChartComponent` that drives `chart.js` directly.
- Removed the `ng2-smart-table` and `ng2-ckeditor` routes from `tables`/`editors` (the tree-grid and TinyMCE editor pages remain).
- Aligned `NgxEchartsModule` imports to the v16 API (`NgxEchartsModule.forRoot({ echarts })`) and added explicit `import * as echarts from 'echarts';` to every component using `echarts.graphic.LinearGradient`.
- Cleaned up conflicting `declare const echarts: any;` declarations and the global `echarts` entry in `src/typings.d.ts`.
- Fixed `LeafletModule.forRoot()` (removed in v16) to `LeafletModule`.
- Fixed `rxjs@7` typing: `new Subject()` → `new Subject<void>()` in `layout.service.ts`.

**Gate status (Angular 16):**

|| Gate | Command | Status |
|---|---|---|
|| G1 production build | `npm run build:prod` | passes |
|| G2 unit smoke | `npm run test:ci` | **12/12 pass** |
|| G3 lint | `npm run lint:ci` | passes (1 pre-existing warning) |
|| G4 e2e golden paths | `npm run e2e:smoke` | **9/9 pass** |
|| G5 version consistency | `package.json` | Angular 16 + Nebular 12 + CDK 16 aligned |

> This step is where a "just run `ng update`" approach fails and where Devin's value is
> clearest: methodically resolving each broken View Engine dependency and re-verifying the UI.

---

### Step C — Angular 16 → 17  (Nebular 12 → 13, Node 18.13+/20)  ✅ COMPLETE

**Automated migrations:** `ng update` updated the classic `browser` builder configuration
(`browserTarget` → `buildTarget`) and bumped TypeScript to 5.4. We deliberately kept the
classic builder to isolate esbuild risk; that stays for Step D.

**Packages pinned at this step:**
- Angular core/common/forms/router/platform-browser/animations/compiler/compiler-cli/language-service: `17.3.12`
- Angular CLI / devkit: `17.3.17`
- `@angular/cdk` + `@angular/google-maps`: `17.1.2` (pinned exact; CDK 17.3 introduces a type-level `sticky` accessor that conflicts with Nebular 13.0.0's compiled `.d.ts`)
- `@nebular/*`: `13.0.0`
- `typescript`: `~5.4.5`, `zone.js`: `~0.14.10`, `rxjs`: `7.8.1`
- `ngx-echarts`: `17.2.0`, `@swimlane/ngx-charts`: `21.1.0`, `@asymmetrik/ngx-leaflet`: `17.0.0`

**ngx-admin-specific work:**
- Applied the Angular 17 `ng update` migrations to `package.json`, `package-lock.json`, `angular.json`, and TypeScript config.
- Bumped `@angular-eslint/*` to `17.5.3` and `@typescript-eslint/*` to `7.11.0` so linting works with TypeScript 5.4 (v5 still uses the removed `originalKeywordKind` API).
- Replaced `zone.js/dist/zone-testing` with `zone.js/testing` in `src/test.ts` to match zone.js 0.14 exports.
- Bumped the Playwright web server's `NODE_OPTIONS` to `--max-old-space-size=8192`; Angular 17's dev server needs more headroom for lazy chunks during the golden-path e2e run on this VM.
- Kept the classic `browser` builder; esbuild migration is intentionally deferred to Step D.

**Gate status (Angular 17):**

| Gate | Command | Status |
|---|---|---|
| G1 production build | `npm run build:prod` | passes |
| G2 unit smoke | `npm run test:ci` | **12/12 pass** |
| G3 lint | `npm run lint:ci` | passes (1 pre-existing warning) |
| G4 e2e golden paths | `npm run e2e:smoke` | **9/9 pass** |
| G5 version consistency | `package.json` | Angular 17 + Nebular 13 + CDK 17.1.2 aligned |

> The CDK 17.1.2 pin is a deliberate Nebular 13.0.0 stabilization fix: later CDK 17 patches
> expose `sticky` as an accessor in `CdkColumnDef`/`CdkHeaderRowDef`, which collides with
> Nebular's inherited instance-property declarations. This is the kind of peer-dependency
> micro-version incompatibility that appears in real shared-library upgrades and the harness
> caught it on the first `build:prod` run.

---

### Step D — Angular 17 → 18  (Nebular 13 → 14, Node 20/22)  ✅ COMPLETE

**Automated migrations:** `ng update` replaced deprecated `HttpClientModule` with the
`provideHttpClient(withInterceptorsFromDi())` provider function and installed Angular 18.2.x.
We kept the classic `browser` builder to avoid mixing the esbuild migration into this step.

**Packages pinned at this step:**
- Angular core/common/forms/router/platform-browser/animations/compiler/compiler-cli/language-service: `18.2.14`
- Angular CLI / devkit: `18.2.21`
- `@angular/cdk` + `@angular/google-maps`: `18.2.14`
- `@nebular/*`: `14.0.2`
- `typescript`: `~5.4.5`, `zone.js`: `~0.14.10`, `rxjs`: `7.8.1`
- `ngx-echarts`: `18.0.0`, `@swimlane/ngx-charts`: `20.5.0`, `@asymmetrik/ngx-leaflet`: `18.0.1`, `echarts`: `^5.4.3`, `chart.js`: `2.9.4`
- `@angular-eslint/*`: `18.4.3` (kept `@typescript-eslint/*` `7.11.0` for ESLint 8 / eslintrc compatibility)

**ngx-admin-specific work:**
- Bumped `@nebular/*` 13.0.0 → 14.0.2, satisfying the new peer dependency on `@angular/core ^18.1.2`.
- Aligned third-party integrations to their Angular 18 lines:
  - `ngx-echarts` 17.2.0 → 18.0.0
  - `@asymmetrik/ngx-leaflet` 17.0.0 → 18.0.1
  - `@swimlane/ngx-charts` 21.1.0 → 20.5.0 (the 21.x line no longer declares Angular 18 in its peer range; 20.5.0 has permissive `>=12.0.0` peers)
- Bumped `@angular-eslint/*` 17.5.3 → 18.4.3 so ESLint rules recognize Angular 18 APIs.
- Reformatted `src/app/app.module.ts` after the automated migration so `HttpClient` providers are readable.

**Gate status (Angular 18):**

|| Gate | Command | Status |
|---|---|---|
|| G1 production build | `npm run build:prod` | passes |
|| G2 unit smoke | `npm run test:ci` | **12/12 pass** |
|| G3 lint | `npm run lint:ci` | passes (1 pre-existing warning) |
|| G4 e2e golden paths | `npm run e2e:smoke` | **9/9 pass** |
|| G5 version consistency | `package.json` | Angular 18 + Nebular 14 + CDK 18 aligned |

> The 17→18 jump was the cleanest of the run: once Nebular 14 and the third-party chart/map
> integrations were aligned, all four verification gates passed on the first try. The classic
> builder still works, leaving the optional esbuild `application` builder migration as a
> standalone follow-up.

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
- `ng update` on a clean tree whenever possible; `ng update --allow-dirty` only when migrations are stacked in one branch.
- CI must run G1 (build) + G2 (lint) + G3/G4 (Playwright smoke) on every step's PR.
- Keep the previous major's `node_modules`/lockfile tagged so a step can be pinned back fast.

## 5. Effort snapshot (relative)
| Step | Automated by `ng update` | Manual effort | Primary risk |
|---|---|---|---|
| 14→15 | High | Low | Sass/node-sass |
| **15→16** | Medium | **High** | **ngcc removal → View Engine libs** |
| 16→17 | High | Medium | esbuild builder + CommonJS deps |
| 17→18 | High | Low | Nebular 14 peer alignment + chart/map peer ranges |
