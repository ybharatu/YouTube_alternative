# REA evidence log — CalmCove reference capture

REA MCP was used against the harness's **private** headless Chrome on
`http://127.0.0.1:9333` (Chrome/158.0.8127.108, profile under `$TMPDIR/calmcove-cdp-9333`).
The user's real Chrome profile was never read or touched, and no Google/YouTube
account control was used (no sign-in, like, subscribe, comment or save).

No REA call failed. Every ID below is a real returned `evidence_id`; nothing here is reconstructed.

Browser identity reported by every REA call:
`Chrome/158.0.8127.108`, protocol `1.3`, revision `537.36 (@5ff9b21a37fbc784561076fb23670ae4694bb605)`,
UA `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36`, V8 `15.8.62.84`.

---

## 1. `list_browser_targets` (cdp_endpoint `http://127.0.0.1:9333`)

### Call 1 — before any long-lived YouTube tab existed
* evidence_id: `ev_871c8849f6e4de839f7ffc0f4536c7f3fd60ef89a2de56853b75ceaa1affa131`
* `targets: []`, `excluded: { disallowed_origin: 0, unsupported_url: 1, non_page: 1 }`
* Finding (**OBSERVED**): the driver closes its page target when it exits, so a CDP
  target list taken between driver runs contains no `youtube.com` page. This is an
  artefact of the harness, not evidence that YouTube was unreachable.
* Limitation REA reported: "Only page targets with a validated CDP transport whose current URL
  matches an explicitly requested exact origin are listed."

### Call 2 — with two long-lived YouTube tabs open
* evidence_id: `ev_b92d56bb35c606994f5ca8fa543267c76fdcce30da44a6d84d2627256cb4053c`
* `targets` (2 pages, origin `https://www.youtube.com`):
  * `47166739222D1A33945C34ABB196C341` — title `Home - YouTube`, url `https://www.youtube.com/`
  * `590C7DCDF2385DA5FFF19CF238B7907A` — title `YouTube`, url `https://www.youtube.com/`
* `excluded: { disallowed_origin: 0, unsupported_url: 1, non_page: 2 }`
* Limitation REA reported: "CDP discovery could not establish debugger attachment state for one or more targets."

---

## 2. `inspect_web_page`

All three calls used `include_accessibility_text: true`, `include_script_sources: false`,
`detail: "summary"`; the large payloads were then paged with `inspect_analysis_view`.

### Home — `https://www.youtube.com/` (target `47166739222D1A33945C34ABB196C341`)
* parent evidence_id: `ev_1c1bc6d679313c486ad6e03de04bfe22a6683f6a33ce181d0797308259891e2c`
* summary view: `ev_308d984799e1673ebbb1fb74b1dc7e1b6af66f8b5470a3dab006726bcdf487ef`
* accessibility page (offset 0, limit 40 of 443 nodes):
  `ev_b2b6a950cc1363ce52d46f6e0b3b0caad2d51935c545657658dadfcb56442621`
* Substantive findings:
  * `title: "Home - YouTube"`; origin `https://www.youtube.com`
  * **DOM: 4281 nodes** (unit utf16-code-units)
  * **Accessibility: 443 nodes**, retained text 1666 bytes, 0 excluded fields
  * 18 scripts, 20 resources, 1 frame, 0 workers, 1 console event (`info`)
  * storage for origin `https://www.youtube.com`: **usage_bytes 3,219,875** of quota 72,610,924,953
  * Accessibility root: `RootWebArea` name `Home - YouTube`, focusable; landmark roles present:
    `banner` (node 15), `navigation` (node 34), `main` (node 116)
  * completeness `policy_filtered`: `dom`, `frames`, `metadata`, `resources`, `scripts`,
    `script_sources`, `storage_keys`, `websocket_shapes` were filtered (origin/support/approval reasons)
* **Interpretation (INFERRED):** the non-zero 3.2 MB of local storage for this origin on the
  private profile is consistent with the local watch-activity state that makes the signed-out
  home feed render populated (see §4). REA reports the byte count only; it does not read storage values.

### Watch — `https://www.youtube.com/watch?v=Lbnb_HZP9io` (target `4739446496BE6EE33EF2245A7B3DB96C`)
* parent evidence_id: `ev_596ee84fd676b6360f9118059fac40a5c9e61c031100fa27fd61fae084003570`
* summary view: `ev_350bd69fbfe509519935f5ae1afedf0a370cbdc21de0a0ff7ca8249fae637e35`
* Substantive findings:
  * `title: "The Europa Concept (Full Documentary) - YouTube"`
  * **DOM: 7849 nodes**
  * **Accessibility: 1319 nodes**, retained text 7749 bytes
  * 52 scripts, 23 resources, 1 frame, 0 workers, 1 console event (`info`)
  * **network_requests: 2**, **metadata_responses: 2**
  * storage usage 1,107,920 bytes for this origin

### Search — `https://www.youtube.com/results?search_query=calm+nature+documentary` (target `B1BECC949BCAF902861514AE591F463E`)
* parent evidence_id: `ev_ecd7cefbc5b863de63c04f280dc7e053229a8d07563cea83d2929d24ae9380eb`
* summary view: `ev_131a785e07352b6abc0eaab3044513c57bc006b4ed161f4a397ce9a2b98931b4`
* Substantive findings:
  * `title: "calm nature documentary - YouTube"`
  * **DOM: 16099 nodes** (largest of the three pages)
  * **Accessibility: 3158 nodes**, retained text 30915 bytes
  * 44 scripts, 21 resources, 1 frame, 0 workers
  * storage usage 1,433,745 bytes

**OBSERVED cross-page fact:** page weight scales strongly with result density —
search (16,099 DOM / 3,158 AX nodes) ≫ watch (7,849 / 1,319) > home-with-feed (4,281 / 443).
CalmCove should not assume the reference DOM sizes are something to reproduce;
they are recorded as a *cost* signal.

---

## 3. `capture_web_screenshot` (visible viewport; REA does not scroll)

REA reported the same attached viewport for all three: **1440 × 813** (the browser window
height minus chrome), which is *not* the 1440 × 900 CSS viewport used for the driver captures.
Treat REA screenshots as an independent second witness of layout, not as the 900px-tall captures.

| page | evidence_id | sha256 | bytes |
|---|---|---|---|
| home | `ev_666a82705a3195d854f5805d2fe05ce92a5b06340f81e9c547e569c2cf13cc82` | `6032c4f6122a3bc887ea4108424dfbab21903c46cc841496c29fa7655ecbd89e` | 59605 |
| watch | `ev_ba78024f6289dd3128b395af85ebd063667302520116462192647582950077bd` | `89d6923dfe49445ba313039a5833ccd1349e22604a5f7b6d7d66e3fe279564bb` | 917219 |
| search | `ev_28d3ec1c4b1581e8f6bc6be08890a59dcf0784ad29a271f387be5c0a7a6c7436` | `71143a6ab5202d7add890882fa129fb9abd190cc9e8d52e0c26656dc5e73add4` | 674268 |

Each `data_base64` payload was decoded locally and its SHA-256 re-computed; all three matched
the REA-reported digest and byte count exactly (verified in this session). The decoded files are:

* `.reference-capture/rea-home-1440.png` (and copy in `docs/reference/`)
* `.reference-capture/rea-watch-1440.png`
* `.reference-capture/rea-search-1440.png`

Ranking by encoded PNG size is consistent with the DOM counts: watch (917 KB) is the most
visually dense, search (674 KB) next, home (60 KB) lightest — matching the observed
fact that the freshly-loaded signed-out home tab used for this screenshot was the **empty**
feed (**OBSERVED**), not the populated grid.

---

## 4. REA's role in the signed-out home-feed finding

The populated-vs-empty home contradiction was resolved with the driver, not REA, but REA's
home evidence is what pins the state of the tab that was screenshotted:

* REA home target `47166739222D1A33945C34ABB196C341` was titled `Home - YouTube` and
  its 59605-byte screenshot is the *empty* feed layout (light, large blank content area).
* The driver's own populated-feed capture (`measure-home-1440.json`, `home-1440.png`) came
  from the same private profile after it had accumulated local watch activity.
* The driver's fresh-profile capture on a **separate** private Chrome (port 9444,
  profile `$TMPDIR/calmcove-cdp-9444`) recorded `richItemCount: 0`, `chipCount: 0`,
  `ytd-feed-nudge-renderer` present (`measure-home-1440-freshprofile.json`,
  `home-1440-freshprofile.png`).

**OBSERVED:** signed-out home is empty on a profile with no local watch activity.
**INFERRED:** the populated signed-out home feed is driven by local (profile-side) watch
activity, not by an account. No claim is made about YouTube's recommendation system.

---

## 5. REA limitations that affect this spec

Recorded verbatim from the responses, because they bound what the REA evidence can support:

* "Observation starts when REA attaches; prior network and console activity is unavailable."
* "Raw network headers, bodies, cookies, storage values, console objects, and WebSocket
  payloads are never retained."
* "Source maps are reported only as declarative URLs and are not fetched."
* "URL-less scripts and console events without an allowed source URL are excluded because
  their origin cannot be proven."
* "Worker targets are a final inventory snapshot, not worker-session observation."
* "The screenshot contains the visible viewport, including on-screen content. REA does not
  scroll, evaluate JavaScript, or capture beyond the current viewport."
* "Browser host platform and architecture were not observed."

Consequence: **no pixel or geometry number in `reference-spec.md` is taken from an REA
screenshot.** All numbers come from `getComputedStyle`/`getBoundingClientRect` dumps
(`measure-*.json`, `probe*.json`); REA is cited as corroboration of page identity, page
weight, signed-out state and (for the three pages above) an independent visual witness.

## 6. Errors

**None.** All 8 REA calls returned results. The only non-result-shaped outcome was
call 1 in §1 returning an empty `targets` array, explained there.
