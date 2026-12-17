# B1471: the spike for working together (ADR 0162, TQ1 to TQ13)

Executor, 2026-12-17, at `910dca20` (the planning commit over 1.5.42). Read-only spike: nothing in the app, the packages or the tests changed; scratch edits made for TQ6, TQ11 and TQ13 were reverted and the scratch builds deleted. **Nothing online was contacted**: every link below used no ICE servers (host candidates only) or a relay address on `127.0.0.1` where nothing listens; the brief allowed loopback only, so TQ2's providers' pages were **not** read (see TQ2).

Where: one Linux container, 4 CPUs, one network interface, `xvfb-run`; Electron **45.2.2** (Chromium **156.0.8078.80**), installed from the local Electron cache; Node 22.

Files:

- `spike-src/rtc/` the scratch Electron app (`main.cjs`, `preload.cjs`, `page.html`, `page.js`): the app's CSP (as the scheme's header and the page's meta), the app's scheme privileges and a permission handler that refuses everything, as `app/src/main/permissions.ts` does. Modes: `SPIKE_MODE=one` (one window, two connections), `windows` (two windows of one app, codes through main), `instance` (two app processes with their own `--user-data-dir`, codes through files). Run: `SPIKE_MODE=one xvfb-run -a <electron> --no-sandbox --user-data-dir=<tmp> main.cjs`.
- `spike-src/two-instances.spec.ts` the real app launched twice in one Playwright run (TQ7), run from `app/e2e/` and removed.
- `spike-src/address.ts` and `spike-src/spike.test.ts` the addressing prototype and the measurement over the library (TQ6, TQ11), run from `app/test/` in a real `ProjectSession` over memory and removed.
- `spike-src/hooks.py` and `spike-src/sizes.mjs` the first-paint hooks of TQ13, applied one group at a time, built and measured, then reverted.
- `results/` the numbers each run wrote. Addresses appear only as classes (`mdns-name`, `ipv4-other`, `loopback`); no address of any computer, no key or password (the relay's `spike-user` and `spike-password` were invented for a loopback address).

## Answers

### TQ1 The data channel: speed and limits

| Link (no ICE servers) | Connect | 16 KB chunks | 64 KB chunks | 256 KB chunks | 1 KB round trip, median / 95th / max |
|---|---|---|---|---|---|
| One window, two connections | 1.0 s (8.0 s when waiting for gathering to complete, below) | 21.7 to 24.3 MB/s | 37.0 to 42.6 MB/s | 36.4 to 41.9 MB/s | 0.3 / 0.4 to 0.5 / 1.0 to 2.2 ms |
| Two windows of one app | 1.03 s | 5.0 MB/s | 44.5 MB/s | 43.3 MB/s | 0.4 / 0.8 / 1.9 ms |
| Two app processes | 1.04 s | 28.7 MB/s | 35.6 MB/s | 31.2 MB/s | 0.7 / 1.1 / 2.6 ms |
| The real app twice (TQ7) | 3.1 to 4.3 s with launches | | | | 0.6 to 2.2 ms median, 7.7 to 284 ms max (the windows still starting) |

- 20 MB moves in about 0.5 to 0.6 s with 64 KB chunks: E4's 30 s for 300 elements and 20 MB is spent on reading and writing, not on the link. **64 KB frames** are best (16 KB was four to eight times slower in two windows).
- `sctp.maxMessageSize` is **262,144** on both sides. A larger `send` throws `TypeError` ("Trying to send message larger than max-message-size") and the channel stays open.
- Back-pressure: Chromium's send queue holds **16 MiB**; sending past it throws `OperationError` ("RTCDataChannel send queue is full") at exactly 16,777,216 bytes and the channel stays open. With `bufferedAmountLowThreshold` 1 MiB and a pause above 8 MiB, the queue peaked at 8.2 to 8.4 MiB and nothing failed.
- E5's 300 ms: a 1 KB message's round trip is under 3 ms on one machine; the budget is the session's work (TQ6), not the link.

### TQ2 STUN providers and a relay

- **Providers' terms were not read**: the brief allowed no contact outside this machine. From what was known before this session, all "(verify at implementation)" with the page and its date: Cloudflare (`stun.cloudflare.com`, port 3478) states in its realtime service's documentation that its STUN service is free to use; Google's `stun.l.google.com:19302` is widely used but has no published terms for other applications; Mozilla's and Twilio's servers exist with no terms found for this use. **Recommendation:** `TOGETHER_STUN_DEFAULT = 'stun:stun.cloudflare.com:3478'` once its page is read and dated, with Settings' sentence "A free address check run by Cloudflare tells each computer its public address and port; it sees nothing of your mod." **New question for the user**: whether Cloudflare's free STUN server (or another) may be the default (the plan expected the spike might add one).
- **A relay** goes into `iceServers` as `{ urls: ['turn:host:3478?transport=udp', 'turns:host:5349?transport=tcp'], username, credential }`. Chromium **refuses** a `turn:` or `turns:` entry without both (`InvalidAccessError`, "Both username and credential are required…"); a `stun:` entry with them is accepted.
- `getConfiguration()` returns the policy, the URLs, the user name and the **credential in clear**: the password is in the window's memory while a connection lives, and no Electron API sets ICE servers from main. C5 holds: main keeps it with `safeStorage` and hands it only into the configuration; nothing else may read it back or log the configuration.
- `iceTransportPolicy: 'relay'` with no relay reachable: gathering gives **no candidates** (20 s cap reached), and the connection stays **`new` for good** (40 s more, never `failed`). The link must time out by itself (a gathering cap and a connect cap) and say "Could not reach Ann's computer. Try the same network, a VPN you both use, or a relay of your own."

### TQ3 The codes

- With no ICE servers, Chromium 156 gives one host candidate per interface as an **mDNS name** (`<uuid>.local`) within 5 to 12 ms, and gathering **never reaches `complete`** (30 s waited). Codes must be made after the first candidate plus a short wait (300 ms) or a cap (1.5 s; 2 s with STUN), never on `complete`.
- Sizes on this machine (one interface, one candidate a side): full SDP 586 to 587 characters; the reduced form (ICE user fragment and password, SHA-256 fingerprint as base64, setup, compact candidates, a 16-byte secret, a time and a name) **254** characters as JSON; deflated and base64url **284 to 295** (invite) and **240 to 250** (answer). Compression gains nothing at this size (base64 outweighs deflate); a compact text form without compression is as short. Each more candidate adds about 55 characters (a 36-character name); eight candidates (three interfaces, IPv6, STUN) stay near 700, well under **2,000**.
- **The reduced form turned back into SDP works**: Chromium 156 accepted a rebuilt offer and answer (`spike-src/rtc/page.js` `reduce` and `rebuild`) and the link carried 20 MB at 22.5 MB/s.
- One use and 30 minutes are the **host's** checks on the host's clock: the invite carries the secret and the time; the answer carries an HMAC of its own fields under the secret (so an answer to another invite is refused); the host keeps one connection per open invite and closes it on **Let them in**, **No** or after 30 minutes.

### TQ4 The same network without pasting

- Two windows, two processes and the real app twice all linked over **mDNS names** with no switch: Chromium resolves its own names. Between two computers this needs multicast DNS on the network (most homes; not guest Wi-Fi with isolation or many office networks): "(verify at implementation)" by the user's check.
- The app's permission handler is asked **`check media`** whenever a connection is made (Chromium's test for whether to reveal local addresses); the app answers no, so addresses stay hidden. With `--disable-features=WebRtcHideLocalIpsWithMdns` the candidate was the raw local IPv4 address (`results/rtc-mdns-switch.json`): a process-wide switch that changes every page and shows local addresses to the other side, for no gain here. Electron's per-window `setWebRTCIPHandlingPolicy` only narrows further ("(verify at implementation)"; not run).
- Listing hosts on the network would need a UDP multicast listener in main: a firewall prompt on Windows at the first share, a mod's name announced to everyone on the network, and a new inbound surface. **Recommendation: do not build it; reserve B1487.** No Chromium switch (D-f).

### TQ5 Reconnecting

- An ICE restart with its offer and answer carried **over the live channel** completed in **6 ms**; the channel stayed open.
- **A restart with no message at all** works on the **same** connections: both sides derive the next ICE user fragment and password from the session's secret (HMAC), Chromium **accepts** the changed `ice-ufrag` and `ice-pwd` in a local description, the guest builds the host's answer from the invite's fingerprint and candidates and the host builds the guest's offer with no candidates (the guest's arrive as peer-reflexive): connected in **5 ms**, the channel still open, a message passed after.
- After **both connections were closed**, new connections with derived credentials and kept certificates (`generateCertificate`) did **not** connect (15 s): a new connection gathers new ports, which the other side cannot know. So **Try again** works only while both windows keep their `RTCPeerConnection` (never closed on `disconnected` or `failed`); a quit or a reload needs new codes. How long an SCTP association survives a real outage could not be cut on loopback: "(verify at implementation)" by the user's check; the five minutes stand, trying every 5 s.
- Unsent changes: the guest keeps them in order and sends them after the restart; the host checks each by the clash rule against its log since the guest's last acknowledged version, so the host keeps its clash keys for five minutes (at most 2,000 changes, about 100 bytes each). The guest holds at most 500 unsent changes or 4 MB; past that it stops editing with words until the link is back.

### TQ6 The stack's patches in practice

Measured in a real session over memory with the built-in plugins: all **324** library examples added one after another to one open mod (**Copy example**, `addBundle`; 1,260 elements and 403 asset records at the end), then 2,000 seeded edits through `setElementValue` (the Studios' and the form's route, `App.tsx` `editValue`) on the 357 elements of the six largest Studios' kinds (`msm:block`, `item`, `entity`, `game`, `game_rule`, `kit`, `main_lobby`, `rules`, `story`, `vehicle`, `world_design`), 20 renames with references and 20 removes (`results/tq6-tq11.json`).

| | Library adds | Studio edits, renames, removes |
|---|---|---|
| Commands | 322 | 2,040 |
| Touching more than one element | 171 | 20 (the renames) |
| Most elements in one command | 112 | 3 |
| With operations on `elements` or `namespaces` arrays | 321 | 20 |
| With Immer's whole-element `replace` of shifted indices | 314 | 20 |
| With an array index inside an element's data | 0 | 405 (synthetic: list edits were a third of the picks) |
| Biggest JSON patch | **1,551,212** bytes (1,166 operations) | **1,534,433** bytes (a remove: the whole `elements` array) |
| 95th percentile JSON patch | 1,105,708 bytes | 132 bytes |
| Biggest addressed change | **123,224** bytes | 28,547 bytes |
| 95th percentile addressed change | 15,328 bytes | 182 bytes |

- **Immer's patches cannot travel.** An element added in the middle of a namespace is a `replace` of every later index with the next element's whole value plus an `add` at the end (14 operations for an insert at 6 of 20); a remove in a big namespace replaces the whole `elements` array. These are the stack's `CommandEvent.patches` today.
- **Addressed changes made from the two states** (`spike-src/address.ts` `address(prev, next)`: Immer shares every untouched subtree, so a diff by identity visits only what changed) are small and exact: all **2,040** Studio changes, renames and removes applied on another copy with two more elements sorted in between came out byte for byte equal (`stableStringify`) to the first copy's result.
- Times for one change (median, 95th percentile): addressing **1.24 / 1.32 ms** on the 1,260-element mod; re-addressing on a copy (an Immer recipe, `produceWithPatches`) **0.48 / 0.66 ms** on 1,240 elements; the clash check against the last 50 changes **0.055 / 0.092 ms**. The plan's "within 2 ms for a 300-element mod" holds with room.
- **Rebuilding the reference index** (`session/references.ts`) takes **17 / 36 ms** for 300 elements and **77 / 86 ms** for 1,240. Rebuilt per remote change it alone would eat the 300 ms at a few changes a second: it must follow the session's existing laziness (rebuilt when asked) or a debounce, not every remote change.
- Neighbouring changes of the seeded session never clashed (0 of 199 pairs).

**Limits for `together/limits.ts`** (from TQ1 and TQ6): frames of **64 KiB** (under the 256 KiB `maxMessageSize`); one message (a change, the hello, the mod's list) at most **2 MiB** after framing (16 times the library's biggest addressed change); one asset file at most **16 MiB** (the library's largest is 6.7 KB; a picture the Studios make is far smaller); the whole mod's bytes at a join at most **256 MiB**; the send queue paused above **8 MiB**, resumed below **1 MiB**; a guest's unsent changes at most **500** or **4 MiB**; presence at most **1 KiB** a message and **10** a second; the host's clash log **2,000** entries or five minutes; a code at most **2,000** characters; the link's caps **1.5 s** to gather (2 s with STUN), **30 s** to connect, **20 s** to gather through a relay.

### TQ7 Two app instances in one Playwright run

- `launchApp()` twice in one test works: each instance has its own `MSM_HOME`, project folder and `--user-data-dir`; main takes no single-instance lock. The two real windows (the app's CSP, scheme and permission handlers) linked by a description each with **no ICE servers** (`getConfiguration().iceServers` empty) and carried 50 round trips: **3 of 3 runs green**, 4.6 to 5.7 s each, 6.4 to 8.6 s wall time with Playwright; the two launches 1.1 s. CI's Linux runner needs nothing more than xvfb (loopback and its own interface; no network beyond the machine). B1476's spec can read the codes from the windows' text instead of `evaluate`.

### TQ8 Effects and bytes

- `CommandEffect` types the app makes: **`app.asset-write`** (ADR 0045: `file`, and `before` and `after` as tokens under the local `.msm/undo/`; made by `applyChangeset`'s writes and by history's `planCommand`) and **`app.modpack-repin`** (B821: a modpack folder outside the mod, `before` and `after` modpack files). No other type.
- `app.asset-write` replays on another copy as the file, the SHA-256 of the new bytes and the bytes asked for by hash; each copy stages its own `.msm/undo/` tokens. `app.modpack-repin` is **the host's only**: its folder is on the host's disk and outside the mod; a guest's version move (a big change) runs on the host after **Allow**.
- **Bytes also move without any effect**, and must travel too: `addBundle` and **Copy example** write asset files before the command that adds their records; **`importAssets` replaces the bytes of an existing asset in place with no command at all** ("Bytes replaced in place run no command"); a removed asset's bytes move to `.msm/trash` and back on undo and redo (`#assetOps`). So the bridge sends bytes by watching writes under `assets/` through the session's file system (as `HistoryPoints.watch` does), not by reading effects alone.

### TQ9 The guest's copy

- **Readers.** In the window everything reads through the session's `ProjectFileSystem` over main's scoped root (`msm:v1:fs:*`): `session.readAsset` and `#fs` serve live views, Try it (`tryit/render/resources.ts`, `held.ts`, `portal.ts`), the previews (`preview/asset-source.ts`, `model-chain.ts`), Studios' pictures, What this mod does (`whats-in-mod/`), Publish's pictures, templates, the exporters and Play's builds (run in the window from the session). In main, `platform.project.currentRoot()` is read by the **history service**, **Bedrock export**, **Bedrock dev** and the `projectCurrentRoot` channel (the preload; no window caller found). Nothing reads a project folder by another path.
- **Writers.** The session's save (`msm.project.json`, `content/`, `assets/`), asset writes, `addBundle`, `importAssets`, `importFiles`, `replaceElementFromFile`; `.msm/undo`, `.msm/trash`, `.msm/pictures` (Take a picture), `.msm/plugin-storage`, `.msm/upgrades` and `.msm/upgrade-notice`, `.msm/exported-ids`, `.msm/msm-runtime`; main's `.msm/history` and `.msm/thumbnails`; Bring in's `kept/` and `original/`. All stay inside the root; on a guest they stay in the working folder and are never sent.
- **A session on a working folder** needs: main's `openRoot` without `recordRecent` (today `openRoot` always records the folder in Recent; its inner `open(path)` does not), so B1475 adds a guest open; the history service off for that root (it starts from `currentRoot()`: no lock, no `.msm/history`); save turned into a request (B1477); Publish refused in words; Bedrock export and dev may run on it (they read the root as any export does). Nothing else needs to change.
- **Long texts**, by file: the Function editor `studios/FunctionEditor.tsx` with `components/function-editor/MonacoFunctionEditor.tsx` and `TextareaFunctionEditor.tsx`; the Script editor `studios/scripting/ScriptStudio.tsx` with `components/script-editor/MonacoScriptEditor.tsx` and `TextareaScriptEditor.tsx`; the raw text view `components/RawJsonPanel.tsx` with `components/json-editor/MonacoJsonEditor.tsx` and `TextareaJsonEditor.tsx`; the Rule book's text values `studios/rules/ValueEditor.tsx` (`rules-text-editor`, a short text, not a long one: field rules suffice).
- **A thing that cannot be changed**: there is no Studio-wide read-only mode today. A missing plugin shows `components/plugins/NeededPlugins.tsx`'s bar with **Get it** (`App.tsx`), and a kind without a registry entry falls back to the raw view; `forms/NodeEditor.tsx` takes `readOnly` (used by `studios/worldgen/MadeByDesign.tsx` and `studios/plugin/LayoutSection.tsx`). The safe place for D7's read-only is the session (refuse edits to that kind's elements while a guest lacks the plugin), with a note at the Studio's head.
- **The schema form's field**: `forms/NodeEditor.tsx` (each node), `forms/scalars.tsx` (the inputs), `forms/StructEditor.tsx` and `forms/ListEditor.tsx` (where a list's clash note sits), `forms/SchemaForm.tsx` (the form).

### TQ10 The check words

Words from a hash of both fingerprints and the secret, shown as soon as the answer is pasted, give **no real protection**: a person who reads the chat sees the secret, forwards a changed invite to the guest, waits for the guest's answer, then searches for a certificate (varying its serial number; a SHA-256 over 300 to 400 bytes) whose fingerprint makes the host's words equal the guest's. At about 5 million hashes a second on one processor core: **three words (30 bits) take about 3.5 minutes on one core and under a second on a graphics card; four words (40 bits) about 2.5 days on one core and 2 to 20 minutes on a graphics card**: both fit inside the code's 30 minutes.

**Recommendation for D-j:** keep **three words**, computed **after the link opens** with a commitment, as phone-call and Bluetooth pairing do: the host sends the hash of a random value, the guest sends its own value, the host reveals its value, and both show words from both fingerprints and both values. A swapper must commit before seeing what decides the words, so each try succeeds once in about a billion and every failed try is a failed join the two people see. This adds one round trip (under 3 ms) before **Let them in**.

### TQ11 Addressing and undo

Path forms the session's commands make, and their addressed forms (`spike-src/address.ts`):

| JSON patch path (today) | Made by | Addressed form |
|---|---|---|
| `/name`, `/targets`, `/plugins`, `/settings/<key>` | rename the mod, version move, plugins, `setSetting` | `project` with the path |
| `/namespaces/<i>` (insert, remove) | `addNamespace`, `removeNamespace`, `ensure-namespace` | `ns-add`, `ns-remove` by name |
| `/namespaces/<i>/elements/<j>` (`add`, and `replace` of every later index) | `addElement`, bundles, renames | `el-add` by namespace, id and kind, with the element |
| `/namespaces/<i>/elements` (`replace` whole) or `/namespaces/<i>/elements/<j>` | `removeElement`, renames | `el-remove` by namespace, id and kind |
| `/namespaces/<i>/elements/<j>/data/…`, `/meta/…` | `setElementValue`, `setElementData` (a whole `data` replace), `setElementPluginValue`, stamps, notes | `el-set` by namespace, id and kind with the path inside the element; a list whose length changed travels whole |
| `/namespaces/<i>/assets/<k>` | `addAsset`, `removeAsset`, bundles | `asset-add`, `asset-remove` by namespace and path |

- The round trip on a copy with elements in another order: 2,040 of 2,040 equal (TQ6).
- **Re-pathing stored steps is not safe for steps that add or remove elements.** A stored "add" step's inverse is the 14 index operations above: after someone else's edit to an element after the insert, the stored inverse put that element's old value back and **lost the other person's change**, and since it names every later index, marking by its paths would refuse undo after almost any edit further down the list. A step that only edits inside one element re-paths correctly by shifting the element index (tested).
- **Recommendation for D-c and D-d:** changes travel addressed, made by `address(previous state, new state)` and never from `CommandEvent.patches`; the bridge keeps the previous state (the event carries only the new one). Undo while together is **translated at the moment of undo**: at each local command the bridge keeps the step's addressed inverse and its clash keys; undo checks those keys against the remote changes since and either refuses ("Ann has changed this since; undo would lose her change") or applies the addressed inverse to the current state and sends it. B1472's `applyRemote` (no undo step, ends coalescing, bumps the version, the `remote` event with its author) is used as planned; its `touches` marking and `isMarked` serve the refusal; its `repath` is not needed. What the stack lacks is an undo and redo that run **a recipe the caller gives** in place of the stored patches, so the step still moves between the undo and redo lists (for example `undo(recipe?)` and `redo(recipe?)`); without it the bridge has to execute a new command and the redo list is lost. The fold decides whether B1472 adds it or a follow-up does.

### TQ12 Safety in Chromium

- The app's CSP (`connect-src 'self'`, as a header and as the page's meta) **does not stop a data channel**: every link above ran under it, the real app's included.
- A plugin's worker (a dedicated worker from a `blob:` URL, as `plugins/sandbox/host.ts` makes) has **no `RTCPeerConnection`** (and no `RTCSessionDescription`) in Electron 45; `RTCDataChannel` exists as an interface, usable only if the window transfers a channel to it, which the app never does. The renderer has no `<iframe>` or `<webview>`; plugin views are the view kit's nodes. Only the app's own page can make a connection. (`RTCDataChannel` could join `WORKER_STRIPPED_GLOBALS` as belt and braces: a finding, not this brief's file.)
- The permission handler sees a **check for `media`** with each connection and no request; refusing `media` (as today) keeps local addresses hidden. No permission is needed for a data channel.
- What a connection reveals: with no ICE servers, a random `.local` name and a port per connection; with STUN, the public address and port (to the other person and to the STUN provider); with a relay, the relay's address. **The protocol must not add**: the computer's or account's name, local paths (`MSM_HOME`, the project folder, the Minecraft folder), local addresses, the launcher or its instances, settings, keys or tokens. Presence carries only the shown name, a colour and what is open.

### TQ13 Sizes

First paint measured from an empty `app/out` (`pnpm --filter @msm/app build`, then `tools/check-size`'s `measure`): base **5,114,592** bytes (146 files), renderer **22,794,731**. Representative hooks (`spike-src/hooks.py`) added one group at a time:

| Group | First paint | Share (plan) | Note |
|---|---|---|---|
| `command-stack.ts`: `applyRemote` with `repath` and `touches`, `isMarked`, marked undo and redo | **+907** | B1472 700 | over; without `repath` (TQ11) about 250 less |
| `project-session.ts` (the hook, `isGuest`, guest save, the big-change check in `applyChangeset`, the lazy loader) and `history-points.ts` (authors) | +723 | B1477 1,800 | room for the rest |
| `ElementSidebar.tsx` and `EditorArea.tsx` (presence marks, the badge lazy) | +624 | B1480 1,000 | |
| `Toolbar.tsx` (the share button with a new icon) and `StatusBar.tsx` (the line) | +558 | B1481 1,300 | without `App.tsx`'s loader and the doors |
| `settings-catalogue.ts` (three lines) | +744 | B1478 700 | over by a little |
| `built-in-commands.ts` (four commands, no handlers) | +672 | B1484 1,400 | the handlers in `App.tsx` add more |
| All six | **+4,228** | | no first-paint file added (146) |

Lazy chunks (esbuild, minified): the addressing and clash prototype **4.4 KB**, about a quarter of `@msm/core/together` (16 KB share holds); the spike page with every experiment **16.0 KB**, of which the link proper (codes, rebuild, frames, derived restart) is about 8 KB, plus the 1,024 words about **6.6 KB** as one string: about 15 KB against B1476's 20 KB. The panel (34 KB) was not prototyped. `app.asar` was not measured (no `dist:dir`; no main code was prototyped).

## Recommendations

- **ADR 0162 D2 and D-f:** as planned, with no Chromium switch; the default STUN address after its terms are read (the user's question); the link times out by itself under a relay policy; the relay's password lives in the window only inside the configuration.
- **D3:** codes about 300 characters on one interface (2,000 holds), made after the first candidate, not on `complete`; no listing on the network (reserve B1487).
- **D4 and D8:** changes addressed from two states (TQ11); bytes sent for every write under `assets/`, including writes with no command (TQ8); the limits above.
- **D5:** the clash rule by paths cut at the first array index, as planned (0.055 ms); a whole-`data` replace (`setElementData`, used by Remove this step, retexture and every changeset update: the AI helper's Apply, the Creator) clashes with every edit of that element, which is right.
- **D6 and D-d:** undo translated at undo from the addressed inverse; B1472's `repath` not used; an undo and redo with a caller's recipe wanted (TQ11).
- **D-e:** the working folder as planned, with a guest open that skips Recent and history (TQ9).
- **D-j:** three words, computed after the link opens with a commitment (TQ10).
- **D13:** raise B1472's first-paint share to about **1,000** (or drop `repath`) and B1478's to about **900**; the plan's total of +8,000 holds (+4,228 measured for six of the seven groups).
- **TQ5:** Try again keeps both connections and restarts with derived credentials; new codes after a quit or reload.

**Briefs the answers move:** B1472 (`repath` not needed; an undo and redo with a recipe; first-paint share), B1474 (address from states; the limits; the clash log; bytes by watched writes), B1475 (a guest open without Recent or history; `currentRoot()`'s three readers), B1476 (gathering cap, the code format and the answer's HMAC, the commitment before the words, the derived restart on kept connections, the relay timeout), B1477 (the previous state kept; undo translated; watching `assets/` writes; the reference index not rebuilt per remote change), B1478 (share), B1479 (bytes of bundles and in-place imports), B1482 (the editors' files above), B1483 (two launches 1.1 s; the link about 3 s with the gathering cap).
