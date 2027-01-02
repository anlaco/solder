# 05 — Decisions

> Status: **DRAFT** — under construction
> Not normative. It records **why** each thing is decided in the Rust project.
> What a decision obliges does not live here: it goes to `spec/` as numbered rules,
> with their verification mechanism, and to `schema/` as data.

## Numbering

New decisions **continue the series** of the Red project: the last one was
DT-034 (`decisiones.md` (from the Red stage, outside this repository)), so the first one in this document is
**DT-035**. A number is never reused: DT-nnn identifies a single decision across
the whole history of the project, with no need to say which stage it belongs to.

## Index

| DT | Decision | Status |
|----|----------|--------|
| [035](#dt-035) | The editor clones LabVIEW's information architecture and declares what it does not do | Accepted · being implemented |
| [036](#dt-036) | The AI assistant is external, and is launched from the button that opens Nigel in LabVIEW | Accepted · not implemented |
| [037](#dt-037) | The editor interface is built with web technologies and runs on Electron | Accepted · implemented in the skeleton |
| [038](#dt-038) | The numeric types are LabVIEW's representations, with their conversion | Accepted · implemented in the editor |
| [039](#dt-039) | The core is written in JavaScript and the VI runs in the page's WASM engine; Rust only for hardware | Accepted · being implemented |
| [040](#dt-040) | How a VI runs while the panel stays alive: dataflow by clumps with JSPI, live indicators, Abort, Latch and Wait | Accepted · being implemented |
| [041](#dt-041) | Structures in the flat model: nodes `inside` their structure, tunnels and shift registers as border nodes, and their compilation onto clumps | Accepted · being implemented |
| [042](#dt-042) | Strings, arrays and clusters as in LabVIEW: a data space of handles in linear memory, no collector, with copies decided at compile time | Accepted · being implemented |
| [043](#dt-043) | The error cluster as in LabVIEW: type, error in/out passing, automatic handling and own texts | Accepted · being implemented |
| [049](#dt-049) | The items of an enum are its type; one Edit Items… for constant, control and indicator | Accepted · being implemented |
| [060](#dt-060) | An array is born without an element type, and its element gives it one | Accepted · implemented in the editor |
| [061](#dt-061) | One scheduler of our own decides which clump runs next; how a clump is suspended depends on the host | Accepted · not implemented |
| [064](#dt-064) | Hardware before Core 1: VISA, then a classic ESP32 as a DAQ by SCPI, then a DAQmx-like layer; instruments simulated with Crucible | Accepted · not implemented |
| [065](#dt-065) | Our own VISA in Rust: a library crate, an N-API addon run in a `utilityProcess`; no NI-VISA | Accepted · being implemented |
| [062](#dt-062) | Until 1.0 every beta is published from `main`: a feature raises MINOR, a fix raises PATCH | Accepted · in use |
| [063](#dt-063) | A Run uses every core: a pool of workers over one shared memory; independent Runs keep separate memories | Accepted · not implemented |
| [068](#dt-068) | A wire with several sinks is a tree from its geometry: the junction dot is where routes part, never stored | Accepted · implemented |
| [069](#dt-069) | An Express VI is a catalog node configured in its `config` and compiled to WebAssembly; lean: Time Delay and File Dialog first, reviewed with the community before 1.0 | Accepted · implemented (Time Delay, File Dialog) |
| [076](#dt-076) | DAQ: Solder's own acquisition layer, DAQmx's API one to one under the name DAQ, a native engine in `solder-io` over swappable drivers | Accepted · not implemented |
| [077](#dt-077) | When Solder is 1.0: what a LabVIEW developer certified on Core 1 and Core 2 does, reliably, with nothing lost; not a coverage figure | Accepted · not implemented |
| [089](#dt-089) | The compiler is split into modules of one responsibility each, after everything native and before 1.0 | Proposed · not implemented |
| [091](#dt-091) | Rings are plain numerics of their representation with items as text–value pairs, saved as pairs from `.sdg` version 5 | Accepted · core built |
| [105](#dt-105) | The work goes in order of importance for programming, in seven phases; fixes reported in issues go first | Accepted · in use |
| [106](#dt-106) | While the Front Panel is edited, a cluster's elements are panel objects of their own, folded back into the cluster after each edit | Accepted · built |
| [101](#dt-101) | Solder's docked view: the Project Explorer and the OVIs in one window, switched live from the floating LabVIEW view | Accepted · experimental, being built |
| [102](#dt-102) | A subOVI behaves in memory as LabVIEW's subVI: reserved while a caller runs, held by Defer Decision, broken by an unsaved connector change | Accepted · partly built |
| [103](#dt-103) | A compiled application is the Solder Runtime: wasmtime, a web server and a desktop window at once, with the HTML front panel reachable from any browser and from a remote viewer built with it | Accepted as the end result · not built |
| [104](#dt-104) | The control editor is the Front Panel page editing one object: an entry of its own kind with an `.octl`, one window, the Control / Type Def. / Strict Type Def. ring | Accepted · being built |
| [107](#dt-107) | A new control is created the ways LabVIEW creates one; an `.octl` holds zero, one or more objects (format 10) | Accepted · built |
| [108](#dt-108) | Inf, -Inf and NaN are written in files as the texts "Inf", "-Inf" and "NaN" | Accepted · built |
| [109](#dt-109) | The Feedback Node: one node in the file and the editor, two halves for the compiler, its memory in the data space | Accepted · built |
| [110](#dt-110) | A string keeps every byte: valid UTF-8 as text, other bytes as escaped surrogates; '\\' Codes Display shows and reads them as LabVIEW does | Accepted · built |
| [111](#dt-111) | A Local Variable is one node linked to a control or indicator of its own OVI | Accepted · built |
| [112](#dt-112) | The Application Builder's basics come right after phase 1; 1.0 has no date | Accepted · being built |
| [113](#dt-113) | One execution engine, the Solder Runtime in Rust on wasmtime, grown inside Node by bridges (amended by DT-126: one protocol, several engines) | Accepted · stage 0 being built |
| [114](#dt-114) | The engine addon: wasmtime LTS inside solder-io-node, bridges on the calling thread, the memory wasmtime's and seen by calls in Electron | Accepted · being built |
| [115](#dt-115) | The way to a WebApp stays open (its pure crate replaced by DT-120, its host by DT-126's JavaScript host) | Accepted · amended |
| [116](#dt-116) | A Global Variable is an `.ovi` of kind global, read and written by item label; its values live in the engine's store of globals, in Rust | Accepted · built |
| [117](#dt-117) | Contributors sign a CLA: they keep their copyright and give anlaco a licence to use and relicense their code | Accepted · amended by DT-177 |
| [118](#dt-118) | The For Loop may have a conditional terminal: it stops at N, at an indexed input's end or when its condition stops it, read after each iteration | Accepted · built |
| [119](#dt-119) | A loop's output tunnel: Last Value, Indexing or Concatenating, and Conditional on top of any of them | Accepted · built |
| [120](#dt-120) | A compiled OVI leaves its module only for hardware, the computer and the user; everything else is computed inside, in WebAssembly | Accepted · being built |
| [121](#dt-121) | Solder's runtime library: Rust compiled to `wasm32`, joined function by function into each module by our encoder | Accepted · being built |
| [126](#dt-126) | Six build targets, one compiler, one host contract with capabilities, three engines (browser, wasmtime, WAMR) and two hosts (JavaScript, Rust); the editor uses the same engine interface | Accepted · being built |
| [127](#dt-127) | The running OVI owns its panel; windows are viewers that pull changes and write through a checked inbox; Value never waits for a screen | Accepted · being built |
| [128](#dt-128) | A host import only does its I/O; the module composes the error cluster; every external wait parks and completes through one queue of finished operations, answered in Rust | Accepted · being built |
| [133](#dt-133) | The editor ships an Electron major that is still patched: patches every release, the major jumped late to the newest; for defence installations that never update, the editor shows only its own pages | Accepted · being applied |
| [134](#dt-134) | A Run lives in a run service of its own process, not in a window; its session lives while its OVI is held, as a VI in LabVIEW: closing the last window of a running OVI that nothing else holds aborts it. Amended 2026-12-18: the run process holds the service, the engines and Solder's own native code; foreign libraries go to a host of their own, a Rust executable reached by one connection per calling thread, with requests back for VISA (amendment of 2026-12-21) | Accepted · partly built |
| [135](#dt-135) | The code is TypeScript in its erasable subset, run with no build (Node strips types; `solder://` strips them for the windows), checked strict in `npm test`; files move one by one, `core/model` first | Accepted · infrastructure built |
| [136](#dt-136) | The next work, in order: the hidden dialog of 0.17 (0.17.1), DT-135's step 4.3, the bridges to JavaScript removed (§3b's parked Rust steps), the Event Structure (phase 2, step 2) brought forward in two stages, then the Application Builder's basics (1b). Amended 2026-12-21: the imports an application needs, then 1b before the 31st, then the Event Structure; the debugger in Rust and the library host after | Accepted · steps 1–2 done |
| [137](#dt-137) | A Run's error dialogs are windows of their own, opened by the main process over the OVI's windows as LabVIEW's: centred on the work area, modal; the automatic one brings the Block Diagram forward | Accepted · built |
| [138](#dt-138) | LabVIEW is measured by default in LabVIEW Community for Linux, in an Ubuntu 24.04 container; the Windows virtual machine only for what depends on Windows (system controls, fonts, window frames, ActiveX, .NET) | Accepted · box built, tools not yet |
| [139](#dt-139) | Solder is inspired by LabVIEW, not a clone: every public text says so, with NI's trademark and no affiliation | Accepted · public texts reworded |
| [140](#dt-140) | An OVI written as text will be saved as `.tovi`; `.sdt` is released and `.ovt` kept for OVI templates; the language itself is not decided | Accepted · nothing reads `.tovi` yet |
| [141](#dt-141) | The error dialogs are computed inside the module; one import, `io.dialog_request`, asks the host to show one; the error texts have one source | Accepted · built 2026-12-21 |
| [142](#dt-142) | A file function's requests: `io.file_request` for the disk, answered in Rust on wasmtime; `io.file_dialog_request` for the user | Accepted · built 2026-12-21 |
| [143](#dt-143) | The Property Node runs inside the module: a panel object's properties are state in the Run's memory, with no import; a VISA session's go over `io.visa_request`; `io.panel_draw` is removed | Built 2026-12-21 · not yet reviewed by the developer |
| [144](#dt-144) | The Call Library Function Node is computed inside the module; one import, `io.library_request`, carries an encoded call to one executor in Rust for both engines | Accepted (DT-134, amendment of 2026-12-21, 1–2) · built 2026-12-21 |
| [145](#dt-145) | The Application Builder's basics: a folder with three processes in Rust (Run, screen, libraries) around the same WebAssembly module; the system's web engine draws the panel; the editor uses the same Rust host on wasmtime | Accepted 2026-12-21 · not built |
| [146](#dt-146) | The Event Structure: a panel event is born inside the module, from operations that viewers report in order; a queue per structure, whose wait is a Dequeue's | Accepted · being implemented |
| [147](#dt-147) | The variant: its type, its data and its attributes in one block; amended to a counted value with a tree of attributes | Base built 2026-12-23 · the tree built 2026-12-24, but for queues and events (step 5) |
| [148](#dt-148) | The Run's heap for several threads: each thread keeps free blocks of its own and exchanges them in batches with a shared store; the lock is taken once a batch | Built 2026-12-23 |
| [149](#dt-149) | Stacked shift registers, one node with a pair of ports per element; version 16 of the format, with the bends of a Case tunnel by frame (issue #18) | Built 2026-12-24 |
| [150](#dt-150) | Diagram Disable and Conditional Disable: only the active frame is compiled, chosen on the graph before the types that run and the compiler | Built 2026-12-24 |
| [151](#dt-151) | Mathematics ▸ Elementary: 38 functions in the runtime library, the nearest double where LabVIEW misses it | Built 2026-12-24 |
| [152](#dt-152) | The Formula Node: its language read and checked in the model, compiled to WebAssembly in the clump; LabVIEW's rules measured with 670 formulas | Built 2026-12-24 |
| [153](#dt-153) | The special functions: SciPy's xsf and two functions of Solder's own in the runtime library; LabVIEW's domain, exact values | Built 2026-12-24 |
| [154](#dt-154) | The rest of the Array palette, over elements of any type: the runtime library copies and compares them by the bytes of their type | Built 2026-12-25 |
| [177](#dt-177) | The copyright holder is Angel Laforga Olabarria (ANLACO); CLA v1.1: additional licences only, the AGPL for ever, reversion to the authors | Accepted · legal review pending |
| [178](#dt-178) | The `.ovi` format is an open standard (CC-BY-4.0 text, Apache-2.0 schema); trademarks, REUSE and a licence audit in CI | Accepted · legal review pending |
| [179](#dt-179) | Map and Set: a counted tree shared as the variant's attributes are, whose keys are placed by bytes that order as LabVIEW does | Accepted · its tree built in the runtime library 2026-12-31; the compiler and the editor not |
| [180](#dt-180) | Shared clones and recursion: what an OVI compiles names places of a clone, each call takes a clone of a pool, and the scheduler makes clumps while the Run goes on | Accepted · built in the core 2026-12-31; not debugged inside |
| [185](#dt-185) | User events and dynamic registration: a registration is a queue of its own, merged by order with the structure's, and its refnum's type says what it was registered for | Accepted · built in the core, not in the editor |

## The 34 Red decisions

**Pending.** The classification is already done and verified in
[`../whitelist.md`](../reference/history/whitelist.md) §3: 13 in force, 3 rewritten, 12 repealed,
4 fictions, 1 orphan and 1 superseded. What is missing is to write here the repeal of each
one and what replaces it.

---

## DT-035

**The editor clones the information architecture of LabVIEW 2026Q3 and declares in
its place what it does not do.**

- **Status:** Accepted on 2026-09-29. **Implementation started** the same day:
  the skeleton of the *Front Panel* and the *Block Diagram* (`editor/`, in Electron
  since [DT-037](#dt-037)), cloned from the captures and with everything it shows
  taken from the inventory. It is started with `npm run app`.
- **What it obliges:** rules 52–56 of [`spec/05-editor.md`](../spec/05-editor.md)
  §9, rule 57 of [`spec/06-visual.md`](../spec/06-visual.md) §9 and the format
  of [`schema/inventario-labview.schema.json`](../schema/inventario-labview.schema.json).
- **How it was decided:** in a conversation with the developer of the project, who
  proposed bringing over the way of working that Anvil —the TestStand replacement of the
  same family— adopted in its
  [ADR-0043](https://github.com/anlaco/anvil/blob/main/docs/adr/0043-the-editor-is-laid-out-as-teststand-and-declares-what-it-does-not-do.md):
  clone the interface of the reference tool and leave greyed out what is
  not done, so that the interface itself is the guide to what is missing. The
  reference version was fixed and it was agreed to document the decision, the rules and the
  format right away, **without cataloguing LabVIEW yet**.
- **What this text says about LabVIEW is second-hand**: general
  knowledge of the product, not verified against 2026Q3. It stays **[NOT VERIFIED]** until
  captures exist (§8). What it says about this repository carries its citation.
- **Replaces:** the palette hierarchy of
  [`spec/06-visual.md`](../spec/06-visual.md) §6.2.
- **Amended by** [DT-139](#dt-139) (2026-12-20): Solder is inspired by LabVIEW, not a clone of it; public texts say
  "inspired by". The way of working described here stays until a DT of its own says otherwise.

### Context

**1. The project already clones LabVIEW, but only in what you see.** The guiding
principle of `06-visual.md` is *"the same as LabVIEW in shape, sizes and
behavior; not in styles"*, and from it come the wire colors, the
4224 pattern or the right-click palette. What no document fixes is
**where each thing is**: the menus, the toolbars, the hierarchy of
the palettes. It is the first thing someone arriving from LabVIEW looks for.

**2. The failure the audit found is the false green.** `waveform-chart` and
`waveform-graph` were listed as completed without doing anything
([`../reference/history/whitelist.md`](../reference/history/whitelist.md) §6.2 and §9), and #19 was closed with the TCP
refnum merely decorative (§6.1). In both cases the declared status was not tied
to anything that could fail. The rule in [`README.md`](../README.md) —every claim carries
something that fails when it is broken— was born from that, but it covers the specification, not
the state of the product.

**3. The specification already declares gaps, in prose and in four places.** Rules
36 and 42 of `05-editor.md` carry a *not implemented* notice;
`blocks.json` has a `no-implementados` section; `06-visual.md` §7 lists what is
*pending definition*; `01-glossary.md` §2.3 leaves undo *undecided*.
Four formats, and none visible to whoever uses the editor.

**4. Anvil has already tried it.** Its ADR-0043 clones the TestStand *Sequence Editor*
and declares each gap with a verdict. The inventory —103 entries— is
a data file from which come both the greys and a generated page that
CI compares, and a test keeps it honest. Its most useful lesson: when changing the
reference from TestStand 2019 to 2026Q3, the differences were found in one
afternoon, because the inventory was a list of claims in a single file and not
behavior spread across the code.

**5. LabVIEW is much bigger than TestStand.** Anvil's 103 entries
cover its whole editor; LabVIEW's functions palette alone has thousands of
elements. Cataloguing everything before building anything would repeat the failure mode
the audit describes (`../reference/history/whitelist.md` §13): good analysis that does not get executed.

**6. "Parity" already has an owner.** [`spec/07-parity.md`](../spec/07-parity.md) is
the contract between Solder in Rust and Solder in Red. This is something else, and must
not share a name.

### Decision

#### 1. The information architecture is LabVIEW's; the semantics are not

Menus, toolbars, palettes, windows and context menus, with their
names and their order, are LabVIEW's. What each thing **means** is fixed by the
specification, and where it differs from LabVIEW the difference is documented and
kept. There are already two: belonging to a structure is explicit and does not depend
on geometry ([`05`](../spec/05-editor.md), rule 26), and types are compared
by strict equality, with no implicit conversion
([`03`](../spec/03-static-semantics.md), rule 2).

The **structure** is cloned, not the art: the icons are our own (`06-visual.md`),
the help texts are written in our own words and LabVIEW captures do not
enter the repository (§8).

#### 2. The reference is LabVIEW 2026Q3

Fixed, because without a version *"the same as LabVIEW"* names nothing and changes without
notice. It lives in **a single place**: the `referencia` field of
[`schema/inventario-labview.json`](../schema/inventario-labview.json). Changing it
is a new decision, not an edit.

The glossary records it as a term ([`01`](../spec/01-glossary.md) §9): throughout the
specification, *LabVIEW* means *the reference*.

#### 3. Scope

**Proposal, to be confirmed with the first captures.**

**Inside** — the environment in which a VI is edited and run:

- The two windows of a VI, *Front Panel* and *Block Diagram*, with their menu
  bar and their toolbar, in edit mode and in run mode.
- The controls, functions and tools palettes.
- The context menus of the objects that exist in Solder.
- The help and debugging windows: context help, error list, probes
  and breakpoints.
- The property dialogs of controls, indicators and the VI.
- The start window and the project explorer, which the Red plan already
  foresaw and whose file, `.qproj`, is defined by the glossary (§7).
- The palettes of the instrument I/O and acquisition *drivers* (VISA,
  serial, DAQ), even though in LabVIEW they are installed separately: they are the focus of the project.

**Outside** — the modules and *toolkits* that are installed separately (Real-Time, FPGA,
Vision…), even if the installation in the captures has them. They are not part of the
reference, so they generate no entries. FPGA is also parked
([`ideas/fpga-yosys.md`](../ideas/fpga-yosys.md)). Being outside is a
scope decision, not a gap: entering requires a new decision.

*(The first capture confirms it: the reference installation has at least the
Unit Test Framework toolkit, whose bar appears in the Project Explorer, and two
single-button bars not yet identified. None generates entries.)*

#### 4. A gap is declared in its place, with one of three verdicts

What the reference has is never omitted from Solder's interface: it appears
where LabVIEW puts it, disabled, saying what LabVIEW does there and which of
three situations Solder is in.

| Verdict | Means | Must carry |
|---------|-------|------------|
| `todo` | Solder wants it and does not have it yet | `necesita`: the *unlock* it is waiting for (§6) |
| `elsewhere` | Solder solves it another way | `solder`: how, and where to find it |
| `never` | Left out on purpose | `porque`: the decision **already written** that excludes it, cited |

A fourth state, `built`, marks what exists, so that the inventory is
a census and not just a list of holes. Everything that is not `built` also carries
`labview`: what LabVIEW does there, in our own words.

The four names are Anvil's on purpose: the same vocabulary in both
projects. There are two differences, and both come from the audit:

- **`built` must name its proof** (`prueba`): the test that demonstrates, without an
  interface, that it exists. In Anvil what exists *explains itself*; here what
  "existed" was precisely what did not exist (context, 2).
- **`necesita` cites an unlock by its identifier**, declared only once
  in the inventory, instead of describing it in free text. Several gaps that
  wait for the same unlock are a priority, and the count is only exact if
  they all name it the same way.

#### 5. Variable granularity

An entry may cover a whole subtree of the reference: the *Signal Processing*
subpalette, declared as a single entry, covers everything hanging from
it until something more concrete is declared. Each element is resolved with the
most specific entry that contains it.

Only `todo`, `elsewhere` and `never` may cover a subtree. **`built` is
declared one by one**: a group marked as done would be a false green by
construction.

An area is broken down **when work on it begins**, with the captures in front;
not before.

#### 6. The core unlocks it, never the editor

An entry becomes `built` only when what is behind it is implemented and
**verified without an interface** —`cargo test`, `solder run`, `solder check`— and
names that test. If it is a function or a control of the palettes, its block
also exists in `blocks.json`. Never the other way around: that something is easy to draw does not
unlock it.

In Solder this has a nuance that Anvil does not have: a good part of LabVIEW's
interface is pure editing —align, distribute, clean up the diagram, undo,
search—, with no compiler or runtime behind it. For those, what is behind is
a model operation, tested without an interface, and the editor only triggers it. The rule
is the same.

It is also what corrects the method's own risk: a pace set by the
interface builds what is cheap to draw and postpones the expensive thing that matters. **The order
is still set by the phases and the focus of the project**, acquisition and control; the
grey shows the tail, it does not decide it.

#### 7. The inventory is data, in a single place

[`schema/inventario-labview.json`](../schema/inventario-labview.json), validated
by its schema, next to `blocks.json`. The identifiers follow LabVIEW's
nesting, starting from the window: `window.project-explorer.toolbar.standard.new`
is the *New* button of the *Standard* bar of the *Project Explorer*. The order of
the entries within each area is LabVIEW's, separators included, and it is the one
the editor draws. What LabVIEW shows in an element when it is not its name —the
value of a dropdown, a version number— is also data: the `muestra` field. The editor takes from there the
verdict of each element and does not decide it in its code; from that same file the
page `docs/inventario-labview.md` will be generated, and CI will fail if they do not match.

It is called the **LabVIEW inventory**, never "parity" (context, 6).

#### 8. The captures are the evidence, and they are not published

Each entry may carry `captura`: the 2026Q3 image against which it was
checked. Without it the entry is **[NOT VERIFIED]**, and the generated page says
so. The captures live in `labview-captures/`, at the root of the repository,
**outside git** (`.gitignore`): they are NI's interface, not ours. It is the
same solution as `Capturas_de_TS/` in Anvil.

### Consequences

a. **The interface becomes the guide to what is missing**, and the inventory, the
   migration document for those coming from LabVIEW: what Solder does, what it does not
   and why, generated from the same data the editor draws.

b. **What is missing will make noise, starting with the most serious.** *(Illustrative, [NOT
   VERIFIED] against 2026Q3.)* LabVIEW's run bar —Abort, Pause,
   Highlight Execution, Retain Wire Values, Step Into, Step Over, Step Out—
   will come out almost entirely greyed out, and almost all of it waiting for the same unlock, which today
   **no document specifies**: stopping the *guest* between two nodes and
   resuming it. Abort waits for something that is specified —stopping a VI even if it
   is inside a blocking operation
   ([`04`](../spec/04-dynamic-semantics.md), rules 20 and 20b, verified in the
   T8 probe)—, but not yet implemented.

c. **At first everything will be grey.** There is no editor in Rust; until R1 nothing is
   `built`. That is the honest thing: the alternative, omitting what is missing, is the false green
   by omission.

d. **A `never` is a public commitment**: it appears on the generated page.
   Undoing it requires a new decision, like any other.

e. **The claims about LabVIEW that the specification already makes now get a
   reference** —the first case appeared the same day: LabVIEW has had zoom in the
   diagram since 2023 Q3, and rule 35 says otherwise; it was resolved
   by keeping "no zoom" as a documented difference—, and those that touch the interface will be checked against the
   captures: dropping a wire onto an occupied input replaces it
   ([`05`](../spec/05-editor.md), rule 32), there is no zoom (rule 35 and
   `06-visual.md` §1.1), LabVIEW reassigns a node's scope by geometry
   (rule 26), a control is told apart from an indicator by the thickness of its border
   (`06-visual.md` §2.2). Any that does not hold up in 2026Q3 is corrected or becomes
   a documented difference (§1).

f. **`06-visual.md` §6.2 is replaced**: the palette hierarchy is
   LabVIEW's, not the list of categories it gave as an example.

g. **The gaps that the specification declares in prose** —undo (rule
   42), the waveforms in `blocks.json`, what is pending in `06-visual.md` §7— move to the
   inventory when their area is broken down.

h. **Not decided here:** the order in which each box is built; the exact
   visual mark of a gap (`06-visual.md`, rule 57); the exact form of
   `prueba`, which depends on how the Rust workspace is organized; which
   concrete installation is captured (edition and *drivers*); and whether the generated page
   is published on the project's website.

### Verification

| What | Mechanism | Status |
|------|-----------|--------|
| The inventory has the right shape: each verdict carries its field and only its own, `built` requires `prueba`, a `never` cites a decision | [`inventario-labview.schema.json`](../schema/inventario-labview.schema.json) + [negative cases](../schema/examples/inventario-casos-no-validos.json), in `npm test` (`test/schema/schemas.test.mjs`) | **Verified** |
| Each `necesita` names a declared unlock, and each unlock is awaited by some entry | Inventory test (`test/editor/labview-inventory.test.mjs`) | **Verified** |
| Each `prueba` names a test that exists, and each `bloque`, a block of `blocks.json` | Inventory test | **Verified**. The first `built` entry is the palette's double arrows, with their test |
| The identifiers are unique | Inventory test | **Verified** |
| The editor draws exactly what is declared, and in its order | Screenless drawing test (`test/editor/window-view.test.mjs`, rules 52 and 55 of [`05`](../spec/05-editor.md)) | **Verified** for the *Front Panel* and the *Block Diagram*; the *Project Explorer* is not drawn yet |
| And in the place where LabVIEW puts it | Position test against the captures, to 2 px ([`06-visual.md`](../spec/06-visual.md) §10) | **Verified** for the *Front Panel* and *Block Diagram* bar; the header and the palette, compared pixel by pixel |
| The generated page matches the data | Generator with a check mode in CI | Pending |
| Each entry is checked against 2026Q3 | `captura` field | **In progress**: 127 of 127 with a capture. Broken down: the *Project Explorer*, the *Front Panel*, the *Block Diagram* and the functions palette; the contents of the menus, not yet |

---

## DT-036

**The AI assistant is external, and is launched from the button that opens
Nigel in LabVIEW.**

- **Status:** Accepted on 2026-09-29. **Not implemented**: the button is in the
  two bars, as a gap.
- **How it was decided:** in a conversation with the developer of the project, while
  reviewing the Nigel button in a VI's bar.

### Context

LabVIEW 2026Q3 integrates Nigel, NI's AI assistant: a button in the VI's bar
opens its chat, the global search is resolved by it and, since 2026 Q3, it generates
VIs from a description (NI help, *LabVIEW New Features and
Changes*).

Solder already made the decision that makes integrating one unnecessary: a `.qvi` is JSON
validated by its schema (DT-021), so an external assistant can read it,
generate it and check it without any API of its own.

### Decision

Solder does not ship an assistant of its own. The button that opens Nigel in LabVIEW **launches
an external AI assistant**. Which one and how it is configured remains undecided.

It is a difference in what it does, not in where it is: the button stays in LabVIEW's
place, as DT-035 §1 requires.

### Consequences

a. In the inventory, the button goes from `elsewhere` to `todo`: Solder will
   have it after all. It waits for the `asistente-externo` unlock.

b. The glyph is our own, like all of them (DT-035 §1): Nigel's is NI's brand.

c. The search box does not change: it keeps waiting for `busqueda-en-paletas`.

---

## DT-037

**The editor interface is built with web technologies and runs on Electron.**

- **Status:** Accepted on 2026-09-29. **Implemented in the skeleton**:
  [`editor/`](../../editor/) —the two windows of a VI and the functions
  palette, cloned from LabVIEW 2026Q3 ([DT-035](#dt-035))—, which replaces the
  skeleton that had been started in egui, withdrawn the same day. It is started
  with `npm run app`.
- **How it was decided:** in a conversation with the developer of the project. The
  skeleton had been started in egui, as the provisional plan said; on
  reviewing it, it was remembered that the August study already proposed a web editor, and it was
  settled: the interface, with web technologies and on Electron, without continuing to compare
  toolkits.
- **Replaces:** the row "Editor GUI: egui + eframe" of
  [`00-provisional-plan.md`](../reference/history/00-provisional-plan.md) §1 and the one in
  [`00-provisional-index.md`](../reference/history/00-provisional-index.md) §8.

### Context

**1. Two documents said different things.** The provisional plan (July) chose
egui because the Red rendering already recalculated the scene every frame, which is the
egui model. The later study (August, branch `spike/wasm-migration`,
`estudio-post-red.md`) proposed a core in Rust with the editor on the web, and
tested it with a React Flow spike. The skeleton was started following the first.

**2. DT-035 turns the editor into a clone measured to the pixel.** The header
lines measure 2/3 px at 150 %, an italic menu must not shift the
following ones, the palette has a one-pixel bevel and a two-pixel highlight. In egui each
such detail is drawing code; on the web it is CSS, and the result is compared with
the captures using the browser's own tools.

**3. The family already works this way.** Anvil, the TestStand replacement of the same
family, has its editor in Electron with the tests in `node:test`.

**4. The web does not tie us down.** The same page can end up in a browser, in Tauri or in
another wrapper if Electron does not convince. Changing native toolkit, on the other hand,
forces a rewrite of the interface.

### Decision

The editor is written in HTML, CSS and JavaScript —ES modules, no framework and no
build step— and runs on Electron. Electron only opens the windows and serves
the files: what is seen and how it reacts lives in the page, which does not know it is
in Electron.

### Consequences

a. **The core stays in Rust**: format, graph, compiler and runtime.
   *(Corrected by [DT-039](#dt-039): the core is JavaScript; Rust is left for
   the hardware host.)* What is
   verified without an interface (DT-035 §6) does not change.

b. **The egui skeleton is withdrawn**: `crates/tk-ui`, the `crates/solder`
   binary and the Cargo workspace, which only existed for them. The
   workspace returns with the first core crate; meanwhile, `rust-toolchain.toml`
   keeps fixing the Rust version of the plan (§2.2).

c. **Dependencies.** The editor adds `electron` and, only for the tests, `ajv`,
   pinned in `package.json`. The rule that replaces DT-001 ("everything in
   Rust, no dependencies outside the pinned crates.io ecosystem",
   `reference/history/00-provisional-plan.md` §5) stays for the core; the interface is web.

d. **Tests without a browser.** `window-view.mjs` returns HTML and `window-state.mjs` are
   pure functions, so `npm test` (`node:test`) checks what is drawn,
   where, in what order and how it reacts, against the inventory.

e. **Linux.** Chromium needs its sandbox helper with root permissions.
   `npm run app` checks it and explains how to fix it, or starts without a sandbox
   with `SOLDER_SIN_SANDBOX=1`, for development only.

f. **Typography.** Segoe UI at 12 px if present, which is LabVIEW's; if not, Noto
   Sans at 11.3 px, which matches its widths ([`06-visual.md`](../spec/06-visual.md)
   §10). The page decides at startup.

g. **Not decided here** is how the editor talks to the core in Rust —compiled to
   WASM inside the page, or as a separate process the editor calls—, nor
   where the compiled VI runs: wasmtime in a separate process or the page's own WASM
   engine. It depends on the gates of phase R7.
   *(Decided in [DT-039](#dt-039): there is no boundary, because the core is
   JavaScript, and the VI runs in the page's WASM engine, in a worker.)*

### Verification

| What | Mechanism | Status |
|------|-----------|--------|
| The editor draws and reacts as the inventory says, without a browser | `npm test` | **Verified**: 33 tests |
| It looks like LabVIEW | Electron on a virtual screen at 150 % scale (`--force-device-scale-factor=1.5`), compared pixel by pixel with the captures | **Checked** with measurements, not with a test: the header, the status bar and the palette fall within 1 px of LabVIEW |

---

## DT-038

**The numeric types are LabVIEW's representations, and they are converted
as in LabVIEW: with a coercion dot, not a broken wire.**

- **Status:** Accepted on 2026-09-29. **Implemented in the editor**
  ([`core/model/types.mjs`](../../core/model/types.mjs) and
  [`core/model/graph.mjs`](../../core/model/graph.mjs)); the compiler and the
  runtime, which do not exist yet, inherit it.
- **How it was decided:** when the developer of the project asked that the Numeric
  blocks could be placed on the diagram and wired with the color of their type, it
  was raised that this required first closing question 5 of
  [`03-static-semantics.md`](../spec/03-static-semantics.md) §9 —"do not add
  numeric types without first defining their conversion"—, and it was chosen to clone LabVIEW
  rather than stay with f64 only.
- **Replaces:** rule 2 of `03` (strict equality, no implicit
  conversion) for numerics, and closes its §3.7.

### Context

**1. The palette is LabVIEW's.** DT-035 clones Numeric one to one, and in it there is a
constant that is I32, another that is DBL, an enum, a U16 ring and functions whose
result depends on what is wired to them. With a single numeric type, half
of those icons would lie: they would all give DBL.

**2. The wire color is information.** Someone coming from LabVIEW reads blue as
integer and orange as floating point. An editor where everything is orange takes that
reading away.

**3. The conversion was undecided, not forbidden.** `03` §3.7 asked to decide it
before adding integers. LabVIEW's is written in its help ("Numeric
Conversion") and is the one its audience expects.

### Decision

1. **Types.** `i8`, `i16`, `i32`, `i64`, `u8`, `u16`, `u32`, `u64` and
   `sgl` are added. `number` remains the DBL (f64): the name that the schema
   and the corpus already use is kept. The compound type `{ "enum": [labels] }` is added,
   which counts as U16 for conversion.
2. **Common type.** A function that expects its inputs to be of the same type takes the
   common one, with NI's rule: the representation with more bits wins and, with the
   same bits, the unsigned one. In addition, floating point beats integer: I64 + DBL gives
   DBL and I32 + SGL gives SGL.
3. **Conversion on the wire.** Between two different numerics, also from array to
   array, the wire is **valid** and the terminal that converts carries a **coercion
   dot**. Between types that do not convert, the wire is drawn **broken** and says
   why (`05-editor.md` rule 31, `06-visual.md` §5.1).
4. **Polymorphism in the catalog.** `blocks.json` declares `{ "num": "N" }`: a
   numeric type variable, which binds the common type of what arrives at the
   inputs that share it. With `"flotante": true`, an integer result becomes
   DBL: this is what Divide, Square Root and Reciprocal do with integers. With nothing
   wired, the variable is DBL, which is what LabVIEW shows.
5. **Out, for now:** EXT (80 bits: WebAssembly does not have it), complex numbers
   (CSG, CDB, CXT) and fixed point (FXP). Their subpalettes remain gaps.
   *(2026-10-01: they are no longer declared `never` but `todo` —pending—, at the request
   of the developer; how they would be represented is still undecided. That decision,
   which touches the compiler and the type catalog, is yet to be made.)*

### Consequences

a. **Rule 2 of `03` changes**: strict equality for everything that is not
   numeric; conversion with a coercion dot between numerics. `03` §3.1 and §3.7
   and the `.qvi` schema pick up the new types.

b. **A palette function is done when it is placed on the diagram with its
   catalog terminals** and wired. Compiling it is another piece, that of
   running a VI (`ejecutar-vi` in the inventory). The 32 Numeric functions
   become `built`.

c. **The graph model lives, for now, in the editor**, in JavaScript: the
   ports come from `blocks.json`, and `can_connect`, type resolution and
   cycles are in `graph.mjs`. This contradicts for the moment rule 4 of `03` —a
   single core function for editor, compiler and `check`—, because the core
   does not exist. When it exists, the editor will call it and `graph.mjs` will disappear.
   It is open whether the core ends up being JavaScript too: it changes nothing in
   this decision. *(Closed by [DT-039](#dt-039): the core is JavaScript;
   `graph.mjs` does not disappear, it moves to `core/`.)*

d. **Ports carry `label`**, the terminal name in LabVIEW ("x+y",
   "floor(x/y)"), which the editor shows in the tip strip. `name` remains the
   identifier in the `.qvi`.

e. **Pending, no captures yet:** how LabVIEW draws a node, a constant
   and a wire on the diagram. The editor uses the palette glyphs, boxes with the
   value for constants and the colors of their borders for wires; it still needs
   to be compared against captures of the diagram.

### Verification

| What | Mechanism | Status |
|------|-----------|--------|
| The common type rule | Test "the common type follows LabVIEW's rule" (`test/core/types.test.mjs`) | **Verified** |
| Coercion and broken wire | Tests "a function takes the common type and marks the coercion" and "a wire between incompatible types is left broken and explains why" (`test/editor/palettes.test.mjs`) | **Verified** |
| The 32 functions are placed with their terminals | Test "each numeric function is placed on the diagram with its terminals" | **Verified** |
| It looks like LabVIEW on the diagram | Captures of a LabVIEW diagram with these blocks | **Pending**: there are no captures |

---

## DT-039

**The core —format, graph, compiler and `check`— is written in JavaScript, and
the compiled VI runs in the page's own WebAssembly engine. Rust is left
only for the hardware host.**

*Revisited by [DT-113](#dt-113) (one engine, the Solder Runtime in Rust on wasmtime) and sharpened by
[DT-120](#dt-120): the compiled OVI computes everything inside its module and leaves it only for hardware, the computer
and the user. Amended by [DT-135](#dt-135) (2026-12-19): the core and the editor are written in TypeScript, its erasable
subset, still run with no build.*

- **Status:** Accepted on 2026-09-30. **Being implemented**: `core/` has the
  graph, the types, reading and writing of the `.qvi`, the compiler to
  WebAssembly with its encoder and the executor, which the editor's worker and
  the command line use (`cli/solder.mjs run|wat|check`). Still missing are the structures,
  the aggregates and the hardware host.
- **How it was decided:** in a conversation with the developer of the project, on
  reaching step 2 of the 2026-09-30 roadmap: decide where the
  core lives before writing the compiler. Three options were compared —core in
  JavaScript, core in Rust compiled to WASM inside the page, and core in
  Rust as a separate process— and the first was chosen.
- **Corrects:** [DT-037](#dt-037) (a) and (g) and [DT-038](#dt-038) (c). **Replaces:**
  in [`00-provisional-plan.md`](../reference/history/00-provisional-plan.md), the row "Compiler
  backend" of §1, the *crates* tree of §3 and the "everything in Rust" rule of §5;
  in [`00-provisional-index.md`](../reference/history/00-provisional-index.md) §8, the rows
  "Language and runtime", "Compiler backend" and "Public surface".

### Context

**1. The graph is already in JavaScript, and it works.** DT-038 left `can_connect`,
type resolution, coercion and cycles in `core/model/graph.mjs` and
`types.mjs`, with tests. It left them as provisional because it contradicts rule 4 of
[`03-static-semantics.md`](../spec/03-static-semantics.md): a single
implementation for editor, compiler and `check`. With the core in Rust, that
rule forces porting everything and having the editor call it across a boundary
(wasm-bindgen or a separate process).

**2. The editor is no longer in Rust.** The July plan put the core in Rust
because the interface was going to be too (egui). Since DT-037 the interface is web,
and a core in Rust forces it to cross languages at every edit: to validate
a wire, to resolve a type, to draw a coercion dot.

**3. The page already brings a complete WebAssembly engine.** The V8 in Electron 40 and in
Node 24 runs WasmGC, which is what the plan asks for strings, arrays and
clusters (§2). wasmtime contributed two more things: the sandbox without WASI and
interruption by *epoch*. A WASM module in the browser is already born without access to
files, network or clock —it only touches what is imported into it—, and an infinite loop is
cut off by terminating the *worker* where it runs.

**4. Hardware does need native code.** Talking to a serial port, to VISA
or to a DAQ card cannot be done from a page. That is the only thing left
outside the reach of JavaScript, and it is not needed until the Instrument
I/O subpalette (step 4 of the roadmap) or phase R7.

### Decision

1. **A single core in JavaScript**, ES modules with no framework and no build
   step, like the editor (DT-037). It contains the format (`.qvi`, `.qlib`,
   `.qproj`), the graph model, the block registry, the compiler and
   `check`. The editor, in the page, and the command line, in
   Node, use it equally. It lives in its own directory, `core/`, outside `editor/`.
2. **The compiler builds a typed WASM tree** —as §1 of the plan already asked for
   the WAT— and serializes it in two ways: to **binary**, with its own encoder,
   to run it; and to **WAT text**, to read it when debugging and for the
   golden-output tests. It never concatenates strings: DT-008 is kept. The
   own encoder covers only the subset the compiler emits; `wabt` is
   discarded, since it does not assemble WasmGC, and so is `binaryen`, which is a multi-megabyte
   dependency for this.
3. **The compiled VI runs in the page's WASM engine**, inside a *Web
   Worker*: the interface does not freeze while the VI works, and Abort terminates the
   *worker*. `solder run` does the same in Node. wasmtime leaves the project.
   *(Revisited by [DT-103](#dt-103) for compiled applications, which will run on wasmtime in the Solder Runtime;
   the editor is not affected.)*
4. **The gates do not change.** The module only touches what is imported into it, and
   the host validates each import against the manifest (plan §4). What changes is
   who acts as host: the *worker*, not a wasmtime `Store`.
5. **Rust, or a native module, only for the hardware host.** How it connects
   to the editor —a native Node module in Electron's main process or
   a separate process— will be decided when the time comes, with the first driver.
6. **No runtime dependencies** in the core. `ajv` stays only in
   the tests.

### Consequences

a. **Rule 4 of `03` is met** as soon as `graph.mjs` and `types.mjs` move to
   `core/`: they stop being provisional and become the core. They are moved when writing the
   compiler, not before.

b. **Tests.** The whole core is tested with `node:test`, like the editor. The plan's
   §5 rule "`cargo test` + golden corpus" becomes "`npm test` + golden
   corpus".

c. **Phase R0** changes mechanism, not criterion: `solder run
   examples/suma-basica.qvi` prints `8.0`, executed by Node.

d. **Blocking I/O remains open** (plan §3), with another candidate: JSPI
   (*JavaScript Promise Integration*), which lets an import return a promise
   without the guest noticing. It is decided with the first driver, together with point 5.

e. **Rust.** The Cargo workspace does not return with the core, as DT-037
   (b) foresaw, but with the hardware host. `rust-toolchain.toml` stays fixing the
   version until then.

f. **The public surface** is the format, the command line and the module's
   imports. The core's API in JavaScript, like Rust's before it, is internal.

g. **Accepted risk: compiler performance.** Compiling in JavaScript is
   slower than in Rust; for diagrams the size of a VI it is not noticeable. If someday
   it gets in the way, it is measured before touching anything.

### Verification

| What | Mechanism | Status |
|------|-----------|--------|
| A single implementation of the graph | `graph.mjs` and `types.mjs` in `core/`, imported by the editor and by `check` | **Done in the editor** (2026-09-30), next to `core/model/qvi-format.mjs`; `check` does not exist yet |
| The generated binary is valid | `WebAssembly.validate` on the output of each compiler test | **Verified** (`test/core/compiler.test.mjs`) |
| The WAT text is the same program | Golden-output tests of the `.wat` | **Pending** |
| R0 | `solder run examples/suma-basica.qvi` prints `8.0` | **Verified**: `node cli/solder.mjs run docs/schema/examples/suma-basica.qvi.json` prints `Resultado = 8` (test "suma basica se compila a webassembly y da 8"). The `examples/` corpus is still in the Red format |
| An infinite loop does not freeze the interface | *Worker* test: Abort terminates it | **Pending** |

---

## DT-040

**How a VI runs while the panel stays alive: live indicators, controls
that change while running, Abort, Latch, parallel loops and Wait (ms).**

- **Status:** **Decided on 2026-10-01: option C**, with the diagram split
  into *clumps* (see "Decision", below). Implemented for what exists without loops:
  Wait (ms), parallel branches, live indicators, Abort, Latch and Run mode.
- **How it was decided:** the developer asked to check it in LabVIEW and to choose
  as architect. The circuits were built in LabVIEW 2026 Q3
  (`labview-captures/run/`) and what was measured was cloned. The proposal of options, further
  below, is kept as it was written.
- **Complements:** [DT-039](#dt-039) (decision 3 and consequence d). It does not change the
  core in JavaScript nor the VI in WebAssembly: it chooses the mechanism that is missing from
  "the VI runs in a worker".

### Context

Today `run()` runs from start to finish. `core/runtime/runtime.mjs` instantiates the module,
gives it the controls through `panel.leer_*` **once, when it reads them**, collects the
indicators into an object and returns them at the end. `editor/src/window/editor-window.mjs`
(`ejecutarVI`) launches it in a worker (`run-worker.mjs`) and draws the results
when the single message back arrives. Without loops that is enough. With loops,
in LabVIEW:

1. Indicators update **while** the loop spins.
2. Controls are changed **while running** (a Stop wired to the condition of a
   While).
3. The **Latch** mechanical actions return by themselves to their default value when the
   diagram reads them (When Pressed / When Released / Until Released).
4. **Abort** stops the VI even if it is in an infinite loop.
5. The panel goes into **Run mode** (a click operates the control; in edit mode, it
   selects it); Ctrl+M toggles.
6. Later: **Wait (ms)** and Timing, subVIs, **several loops in parallel** in
   the same diagram (dataflow) and hardware through a host in Rust.

Facts checked to decide (2026-10-01, in the project's Electron):

- **Version.** `package.json` asks for Electron `^40.10.6`; installed, 40.10.6
  with Chrome/V8 144. Node 24.19 (V8 13.6) for the command line.
- **How the page is loaded.** Through its own protocol, `solder://`, served by
  `protocol.handle` in `editor/electron/main.mjs`, with
  `webPreferences { contextIsolation, sandbox }`. Since the response is built by the
  main process, **setting headers is trivial**.
- **SharedArrayBuffer.** With the page as it is (no headers): `crossOriginIsolated
  = false` and **`SharedArrayBuffer` does not exist**, not in the worker either. With the
  headers `Cross-Origin-Opener-Policy: same-origin` and
  `Cross-Origin-Embedder-Policy: require-corp` in the protocol response:
  `crossOriginIsolated = true`, and a worker blocked in `Atomics.wait` is
  woken with `Atomics.notify` from the page (measured: 91 ms with a notify at
  100 ms). `Atomics.waitAsync` exists in both cases.
- **JSPI.** `WebAssembly.Suspending` and `WebAssembly.promising` **exist without
  flags** in Electron 40, in the page and in a worker. A test module with
  an import suspended by `setTimeout(50)` returns 42 from `promising`. Each
  suspension on an already-resolved promise costs **≈ 2 µs** (2000 iterations, in a
  worker). In Node 24 **it is not available without flags**: `--experimental-wasm-jspi` is needed
  (with it, it works); the CLI would have to relaunch itself with
  that flag or wait for Node 26.
- **Windows.** The panel and the diagram are separate windows and talk through
  `BroadcastChannel` (`canal`): a `SharedArrayBuffer` cannot be shared through it;
  values are copied in messages. The one that launches the VI is the window from which
  Run is pressed.

### Options

#### A. Worker with shared memory (`SharedArrayBuffer` + `Atomics`)

*How it works.* The VI runs in the worker, from start to finish and blocking, as
today. A shared region holds one slot per control and indicator (value,
version number and flags). `panel.leer_*` and `escribir_*` read and write
the slot with `Atomics`; the page reads it every frame and draws. Wait (ms) is
`Atomics.wait(flag, 0, 0, ms)`, which also wakes earlier if Abort
notifies it. Abort is `worker.terminate()`.

*Compiler.* Almost nothing: loops with `loop`/`br_if`; Wait is a blocking import.
*Panel.* It draws from the shared region in `requestAnimationFrame`; when a
control is pressed, it writes the slot and marks it. *Editor.* COOP/COEP headers in
`main.mjs`; reserve the region when launching Run.

*Pros.* It is the simplest mental model: one thread, linear code, no reifying
stacks. Controls and indicators are real time without messages: the page
never waits for the worker. Abort is immediate and reliable even if the loop does not yield
even once. Latch: the worker does the read with `Atomics.compareExchange(slot,
1, 0)`, atomic by construction, with no race against the click.

*Cons.* **It gives no parallelism between loops**: a single thread with a blocking
Wait stops all the others, and two independent loops in the same
diagram (the typical case: one for acquisition and another for the interface) would run
one after the other, which is not what LabVIEW does. For real parallelism several
workers with shared `WebAssembly.Memory` (WebAssembly threads) or
several modules would be needed, and **WasmGC is not shared between threads**: strings, arrays and
clusters (M3, M6) would not pass from one loop to another except by copying them. It requires COOP/COEP,
which closes the page to any resource from another origin without CORP (today it loads
none, but it remains as a restriction). The value of a large control (array) does not
fit in an atomic slot: it has to move to linear memory with a copy.

#### B. Yield points: the compiler splits the program into steps

*How it works.* The compiler does not emit a `run` that runs to the end, but
resumable tasks. Each loop becomes `init()`, `paso()` and `fin()`, with
its state (shift registers, counter) in WebAssembly globals; `paso()`
executes one iteration and returns "continue" or "done" (and, for Wait, "sleep n ms").
A scheduler in JavaScript calls each task's steps in turns, between
ticks of the event loop. Abort is a flag the scheduler checks
before each step.

*Compiler.* It is the one that asks the most: **each structure becomes a state
machine**. A Wait *in the middle* of an iteration, a loop inside another loop and a
Case with a loop inside force storing in globals or memory the values that
stay alive after a yield (Wasm locals do not survive), which clashes
with WasmGC values in locals and makes debugging the `.wat` harder. A reduced
version (yielding only between iterations of each task's outermost loop)
fits in the current compiler, but then an endless inner loop does not respond to
Stop. *Panel.* Indicators are written at step boundaries and sent through
`postMessage` grouped by tick; controls arrive between steps.
*Editor.* No headers or COOP/COEP.

*Pros.* It depends on no new engine feature: it runs in Electron,
Node and any browser. Parallelism and Wait come from the scheduling
itself, with independent tasks and turns. Abort, and step-by-step inspection
for future debugging with probes, are natural.

*Cons.* It is the most expensive option to build and maintain, and the hardest to
get right with LabVIEW's semantics: a Wait in the middle of an iteration does not delay
only what depends on it, but the iteration has to be divided into pieces and it must be worked out
which nodes fall before and after. Each new structure (Case, sequences, reentrant
subVIs, the future Event Structure) has to be rewritten in the form of a
state machine. Each yield costs a trip around the event loop (four milliseconds
minimum with nested `setTimeout`; with `MessageChannel` or a microtask, less,
but then it does not yield to the rest of the worker). An iteration of a compute-heavy loop
is still not interruptible, except with `terminate()`.

#### C. JSPI: the VI suspends at wait points, without changing its shape

*How it works.* The compiler keeps emitting linear code with `loop`/`br_if`.
The imports that may wait —`panel.esperar(ms)`, `panel.ceder()`— are
wrapped with `new WebAssembly.Suspending(...)` and the export is wrapped with
`WebAssembly.promising(run)`, so that `await run()` returns a promise that
resolves when the VI finishes. Inside, each loop iteration calls `ceder()`
(or only if ≥ 8 ms have passed, checked with an `ahora()` import, so that the
normal iteration pays nothing), and Wait (ms) is `esperar(ms)`: a `setTimeout`.
While the VI is suspended, the worker serves its messages: control changes
arrive, and indicators go out in one message per tick. Abort: the flag
makes the `ceder()` promise reject, which unwinds the VI at the point where
it was suspended; and `worker.terminate()` remains as a last resort for a computation
that does not yield.

*Parallelism.* Each independent branch of the diagram —each top-level structure
with no data dependency on another— is compiled as **an exported function of its own**
(`tarea_k`), and the host launches them all with `promising` and
`Promise.all`: each has its own suspendable stack, and they interleave at each
`await`. Those that depend on each other (a value from the first enters the
second) are chained by the host with the graph's order; values that cross
from one task to another go through exported globals. It is the same split as B, but
done by the engine, not by the compiler.

*Compiler.* Little: the body does not change; it adds the call to `ceder`/`esperar` in
the loop iteration and in Wait, and distributes the nodes into tasks by connected components
of the graph (done once, before emitting). *Panel.* It receives the
indicators by messages every tick (there is no shared region); it sends the controls
by messages, which the worker applies to a local mirror at each suspension.
*Editor.* No headers. For the CLI, relaunch Node with
`--experimental-wasm-jspi` until it is stable in Node.

*Latch.* The worker's local mirror keeps the "pressed" flag; the read
consumes it and sends a "go back to the default value" message to the panel. Latch When
Pressed is satisfied even if the click happens between two suspensions because the message
waits in the worker's queue and is applied at the next one. Latch Until Released is
satisfied equally with a second flag that only the release turns off.

*Pros.* The compiler stays almost as simple as in A; there is no need to reify the
stack or split structures. It gives cooperative parallelism and Wait without extra threads, and
it suits WasmGC (nothing is shared). A suspension on an already-resolved promise
costs ≈ 2 µs, measured. It works in a worker, which keeps the
interface free and leaves `terminate()` for the worst case. No COOP/COEP. An asynchronous
hardware host (serial, TCP, VISA through IPC) is just one more promise:
`leerSerie()` suspends until the bytes arrive, which is exactly what
DT-039 (d) asked for.

*Cons.* It depends on JSPI, which in Electron 40 is active but recent: the
API was renamed before being published and its behavior in Node 24 requires a
flag. The Electron version has to be pinned and a test added that fails if it
disappears. A long computation between two suspensions freezes *all* tasks
(it is cooperative, not preemptive), and data from one task to another are globals,
not a queue. A suspension cannot happen in the middle of a call from WebAssembly
to JavaScript that is not wrapped with `Suspending`, and it does not pass through intermediate
JavaScript functions: each import that waits must be the immediate one.

#### D. Hybrid: JSPI for yield and Wait, shared memory only for the panel

*How it works.* Like C, but the state of controls and indicators is carried in a
`SharedArrayBuffer` region instead of messages (with COOP/COEP), so that the
panel draws without waiting for the worker to suspend or for its message queue
to empty, and the click on a control is seen at the next read even if the loop
has not yielded.

*Pros.* Smooth display with loops that yield rarely; Latch by atomic
`compareExchange`. *Cons.* It adds the demands of C and of A (COOP/COEP and compound values
that do not fit in a slot). With control changes in one message every 8 ms
(a tick) the advantage is small. It is left as a possible optimization on top of C, without
changing the compiler, if a problem is ever measured.

### How each requirement fits

| | A. Worker + SAB | B. Yield points | C. JSPI in worker | D. C + SAB |
|---|---|---|---|---|
| Live indicators | Shared region, no messages | Per tick, between steps | Message per tick, after each yield | Shared region |
| Controls while running (Stop) | Immediate | Between steps | At each yield (≤ 8 ms) | Immediate |
| Latch (read and return to default) | Atomic `compareExchange` | Scheduler mirror | Worker mirror + message | `compareExchange` |
| Abort | `terminate()`, always | Scheduler flag (+ `terminate()`) | Rejection at the yield (+ `terminate()`) | Same as C |
| Several loops in parallel | **No** (single thread) except Wasm threads without WasmGC | Yes, by scheduler, at the cost of state machines | Yes, one task per branch | Same as C |
| Wait (ms) | `Atomics.wait` (blocks everything) | "Sleep" state, with iteration splitting | Suspended `esperar(ms)` | Same as C |
| Hardware host in Rust | Blocking; the thread stays stopped | Each I/O is one more state | One more promise: the I/O suspends | Same as C |
| Requires COOP/COEP | Yes | No | No | Yes |
| Load on the compiler | Minimal | **High** | Low | Low |
| Risk | Parallelism has no way out | Complexity and Wait semantics | Dependency on JSPI in Electron and Node | Those of C and of A |

The "dataflow model" (two loops with no wire between them running at the
same time) is only truly solved in B and C: A needs threads, and threads do not
get along with the WasmGC types of M3 and M6. None of the four gives preemptive
parallelism: a loop whose iteration is a single long operation blocks the others;
LabVIEW does spread them across system threads, and that difference is either accepted or
reopened with threads later.

### Recommendation

**C: JSPI in a worker, with one task per independent branch, without shared
memory; D stays as a measurable improvement afterwards.** The developer decides.

Reasons. (1) It is the only option that gives at once A's simple compiler and
B's cooperative parallelism: a loop's body is emitted just as today, and the
difference is a `call` at the end of the iteration. (2) The two hard points of
M4 —Stop while running and live indicators— are solved with ≤ 8 ms of latency with
messages, which is finer than what the eye sees on a panel. (3) The hardware I/O
of step 4, blocking by nature, already has a place: a promise. (4) Today's
verification comes out well: JSPI is active without flags in Electron 40, in the
page and in the worker, and at a cost of ≈ 2 µs. (5) It does not require COOP/COEP, which closes
the door to other origins. Abort is doubly covered: rejection at the
yield and `terminate()`.

What is accepted with C: depending on JSPI (the Electron version is pinned, CI tests
that `typeof WebAssembly.Suspending` is `function`, and B remains as plan B, since
its pieces —tasks and scheduler— are half built in the host),
that the CLI on Node 24 needs the flag and that the split is cooperative.

### Decision (2026-10-01)

**C, and the diagram runs by clumps, like LabVIEW.** Measured in LabVIEW 2026
Q3 with a While with Stop, a 500 ms Wait, an output tunnel and two Waits of 1000
and 2000 ms outside the loop (`labview-captures/run/r1.png` to `r4.png`):

| Behavior | LabVIEW |
|----------|---------|
| Branches with no data dependency | They run at the same time: the loop counts while the two Waits wait; the 1000 one comes out at one second and the 2000 one at two |
| An indicator | It is drawn when its data arrives, not when the VI finishes |
| An output tunnel of a loop | It gives its value only when the loop ends |
| Stop (Latch When Released) | It is read in the iteration after the click and returns to FALSE by itself |
| Abort | It stops on the spot, in the middle of a Wait; indicators keep the last thing written and what was missing is not written |
| When a Run starts | Indicators keep the value from the previous Run |
| Run mode | The arrow fills in, Abort lights up, the editing tools and the panel grid disappear |

**The design.** The compiler splits the diagram into clumps
(`core/compiler/compiler.mjs`, `partir`): each node that takes time (Wait (ms), Wait Until
Next ms Multiple; later, loops, subVIs and I/O) goes alone in its own, and
the instantaneous ones are grouped by the set of time-taking nodes they
depend on. An instantaneous node thus runs as soon as the last long node it
depends on ends, which is exactly when its data arrives: what is observable (when an
indicator is written, when a control is read) is the same as if each node ran on
its own, without paying one task per node. Each clump is an exported function
(`c0`, `c1`…); the values that cross from one clump to another go through globals. The
host (`core/runtime/runtime.mjs`, `planificar`) launches each clump when those from which it receives
something have ended; the long ones, with `WebAssembly.promising`,
and their waits are `Suspending` imports. A VI with no long nodes is a single
clump and runs in one go, without JSPI.

**Done:** Timing (Tick Count (ms), Wait (ms), Wait Until Next ms Multiple), the
scheduler, live writes (the worker gathers them and sends them when the VI
yields), Abort (with `terminate()` if it does not answer within 500 ms), Latch When Released
(the factory action of Stop, OK and Cancel, which now take it when placed), Run
mode in both windows and Ctrl+. Tested in `test/core/execution.test.mjs` and in
the real editor, in Xvfb (`labview-captures/run/solder/`).

**For M4:** a loop is a long node; its body is emitted inline and calls
`ceder` at the end of each iteration (with a time threshold, so as not to suspend on every
one). If its body in turn has independent long nodes —two Waits inside the
same While, which in LabVIEW overlap—, the body is split into clumps the same way and
the iteration calls a suspendable import that runs them and waits for all of them.
Ctrl+M (toggle Run mode without running) is left undone.

### Consequences

a. `core/runtime/runtime.mjs` stops being "instantiate and call `run` once": it becomes
   an asynchronous host with `Suspending`/`promising` wrappers, a
   task scheduler and a message channel with the panel (control values,
   indicator values, Latch resets, Abort).
b. The compiler emits, per independent branch, an exported function, the call
   to `ceder` in each loop's iteration (with a time threshold) and `esperar` in Wait.
   Values that cross between branches go through exported globals.
c. The panel gains **Run mode** and the behavior of controls (mechanical
   action, Latch). The editor's worker is kept alive between Runs and is
   restarted only if Abort fails to stop it.
d. This decision does not touch `.qvi`, the schema, or the format: it is execution only.
e. `cli/solder.mjs` and `npm test` pass `--experimental-wasm-jspi` only to a Node that lacks JSPI without
   it (`cli/jspi.mjs`): Node ships JSPI from 24.20 on and Node 26 refuses the flag (DT-061, "What was
   measured" 1). A VI with no waits also runs without it.

### Spike that validates C before building M4

An afternoon's script, without touching the compiler (modules written by hand with the
encoder from `core/`):

1. A module with a While that counts, writes the counter to an indicator on each
   iteration, calls `ceder` and ends when `leer_bool(stop)` gives true.
   Run it in the editor's worker with `promising`, with the page drawing the
   counter and a Stop button that sends a message. **Criterion:** the counter rises in
   view at ≥ 30 Hz and Stop stops it in < 50 ms.
2. Two independent loops in two exported functions (one with `esperar(100)`,
   the other with `esperar(30)`), launched with `Promise.all`: each keeps its
   own rhythm. **Criterion:** the measured periods are within ±15 % of the requested ones.
3. Abort with the loop not yielding (empty `loop`): `terminate()` cuts it and the
   next Run works. And Abort on the one that does yield: the promise is rejected and
   no dirty state remains.
4. A simulated Latch When Pressed: two clicks between yields count as one; one
   click between yields is not lost.
5. Cost: 1,000,000 iterations with `ceder` conditioned by time versus without it.
   **Criterion:** overhead < 10 %.
6. With the module and an `esperar` that returns a `fetch` or an IPC to the main
   process, check that JSPI holds up to a real simulated-hardware wait.

If 1 and 2 pass, C is accepted. If 5 goes badly or JSPI fails in the pinned Electron, it
moves to reduced B (yielding between iterations of each task's outermost loop).

### Verification

| What | Mechanism | Status |
|------|-----------|--------|
| JSPI available in the project's Electron, page and worker | Experiment of 2026-10-01 (`Suspending`/`promising`, 42 returned, ≈ 2 µs per yield) | **Verified**; CI test missing |
| `SharedArrayBuffer` only with COOP/COEP | Same experiment | **Verified** |
| Parallel branches, live indicators, chained waits (spike, 2) | `execution.test.mjs`, and in the editor in Xvfb: Wait 1000 and 2000 end at 2 s | **Verified** |
| Abort on a VI that is waiting (spike, 3) | `execution.test.mjs`: stops at 30 ms of a 2000 Wait | **Verified** |
| Latch When Released | `execution.test.mjs` and the Stop in the real editor | **Verified** |
| A loop that yields, its cost and Stop while running (spike, 1, 4 and 5) | With the loops, in M4 | **Pending** |

## DT-041

**Structures (While, For, Case, sequences) in the editor model and in the
compiler.**

- **Status:** **Accepted on 2026-10-01**, when starting M4. It is taken by the project's architect
  at the request of the developer, like DT-040. **Done** is the core
  of While and For: model (`core/model/graph.mjs`), types, compilation, adaptive
  yielding and `.qvi` (`test/core/structures.test.mjs`, 13 tests: sum with
  shift register, live Stop, For with N ≤ 0, nested, parallel, Abort of an
  infinite loop, a million iterations in ~10 ms, save and open).
- **Complements:** [DT-040](#dt-040) (a loop is a long node of its scope) and
  `spec/02` §scopes (the file format, nested, does not change).

### Context

The editor graph (`core/model/graph.mjs`) is flat: `nodos` and `cables`, with one id
per node. Selection, dragging, wires with
bends, undo, synchronization of the two windows and type resolution are all built on that shape.
The `.qvi` file, on the other hand, nests: each structure has its `body` (or its
`frames`), with its own nodes and wires. In LabVIEW a loop is a rectangle
that contains nodes; the wires that cross its border pass through **tunnels**, the
**shift registers** go in pairs on the left and right borders, and the
iteration (`i`), condition and count (`N`) terminals are inside.

### Decision

1. **Flat, with membership.** A structure is just another node (`while-loop`,
   `for-loop`…) with its size (`tam: { ancho, alto }`). Each node of its body
   carries `dentro: <id of the structure>`; without `dentro`, it is on the VI's
   diagram. A node's *scope* is its `dentro`.
2. **What is on the border are also nodes**, with `dentro` = the structure and a place on
   its border (`borde: { lado, pos }`):
   - `tunnel`: one port faces **outside** and another **inside**. For an input, the outer one
     is its input and the inner one its output; for an output, the reverse.
   - `shift-register-left` and `shift-register-right`, a pair (`config.par`): the
     left one receives the initial value from outside and gives, inside, the one from the previous
     iteration; the right one receives inside the one from this iteration and gives outside the last one.
   - `loop-iteration` (`i`, I32) and `loop-condition` (boolean; Stop if True or
     Continue if True) inside the While; `loop-count` (`N`) in the For, which is
     wired from outside.
   Each port declares in the catalog its **side** (`"lado": "fuera"` or
   `"dentro"`): a wire only joins ports of the same scope, counting the side.
   Wiring from one scope to another creates the tunnels that are needed, like LabVIEW.
3. **Types and order, without changing shape.** A tunnel or a shift register passes its
   type from one side to the other; a shift register's pair shares its type. The topological
   order stays that of the flat graph: what is inside depends on the
   input tunnels, and the output ones on what is inside.
4. **Hierarchical compilation on top of clumps.** In its scope, a structure with
   everything of its own is **a single long node** (DT-040): a clump of its own, which depends
   on what enters through its tunnels and on which those that read its outputs depend.
   Its function emits the WebAssembly loop (`loop` / `br_if`) with the body
   inline, in topological order; shift registers and tunnels are locals. At the
   end of each iteration one unit of a **budget** is spent; when it runs out,
   `tiempo.ceder()` (suspendable) measures how long those iterations took, gives the next
   budget to call it again about every ~1 ms and, about every ~8 ms, it
   suspends so that the other clumps, the panel and Abort can run. Calling it on every
   iteration cost ~310 ns (measured); with a budget, a million iterations take
   ~10 ms. Output tunnels give their value when the loop ends.
5. **The file does not change shape:** `core/model/qvi-format.mjs` translates from flat to nested
   on save and the reverse on open.

### Consequences

a. The editor draws the structure as a rectangle that stretches, and what is
   inside moves with it; putting a node in or taking it out changes its `dentro`.
b. Two long nodes **inside the same body** (two Waits, or a Wait and a
   read) run at the same time, as in LabVIEW: a body (or a frame) with two or
   more long nodes is split into clumps —a *subplan*—, each one a function, and
   the structure calls on each iteration the suspendable `tiempo.correr_plan`, which
   runs them by dataflow and waits for all of them. What a clump reads from another
   function goes through a global, copied exactly where it is needed (each output
   is assigned once per execution). Tested: 4 iterations with Waits of 50 and 30 ms
   take ~200 ms, not 320.
c. The literal `init` of the shift registers in the `.qvi` schema does not clone
   LabVIEW (there the initial value is wired): it is amended when saving structures.
   *(Done: spec/02 §5 amended.)*

### Case Structure (2026-10-01)

6. **Frames in the same plane.** The Case keeps its frames in `config.marcos`
   (`{ valores: [number | boolean | { min, max }], default }`, in LabVIEW's
   order) and the one that is shown in `config.activo`. Each node of a frame carries, in addition
   to `dentro`, `marco: k`. The selector (`case-selector`) is a border node that
   is wired from outside. An input tunnel serves all frames; an output one
   (`case-tunnel-out`) has one input per frame (`x-0`, `x-1`…) and, with
   `use-default`, those that are not wired give the default value. A wire does not join
   two different frames. `fijarMarcos` adds, removes and reorders frames: what is in a
   removed frame is deleted and the tunnels' inputs follow their frames.
7. **Compilation.** A Case is long only if something in it is; otherwise it runs
   instantaneously in the clump of what surrounds it. It is emitted inline: input
   tunnels, the selector to I32 (a decimal is rounded to even, like coercion),
   and an `if/else` chain with the values and ranges of each frame; the Default,
   at the end. Broken, as in LabVIEW: a numeric selector without a Default, a
   boolean one without its two frames, a value in two frames or an output tunnel not
   wired in some frame without Use Default If Unwired.
8. **File:** `frames` with `match` and `default` (both in a frame "0,
   Default") and its `body`; the selector is wired to `caso.selector`.

### Flat and Stacked Sequence (2026-10-01)

9. **Like the Case, with all frames running in order.** `flat-sequence` and
   `stacked-sequence` keep their frames in `config.marcos` (`{}` each) and what is in
   each frame carries `marco: k`. A wire can go from a frame to a
   **later** one (in the Flat, crossing the border between frames; in the Stacked, through
   a sequence local variable), never to an earlier one. The tunnels are
   the loop's (`tunnel-in`, `tunnel-out`). Each frame runs in full when the
   previous one ends (`emitirCuerpo`, in a subplan if it has several long nodes). In
   the file, `frames` with their `body`.
   **When a piece of data comes out, checked in the VM (2026-10-01):** in a **Flat**, what
   comes out of a frame comes out **when that frame ends**: with a two-frame Flat,
   frame 0 with a constant coming out through a tunnel and frame 1 with a 2000 ms Wait, the
   indicator is written right after frame 0 ends and the sequence continues until
   2 s (`labview-captures/structures/secuencia-run*.png`). Therefore, for dataflow,
   each frame of a Flat is an element of its own (`secuencia#k`),
   chained to the previous one: an output tunnel belongs to the frame that feeds it
   and an input one to the first that reads it. The **Stacked** is a single node: its
   outputs come out when the last frame ends (from NI's help, unverified).
10. **The sequence editor (2026-10-01, spec/05 rule 40g).** The width of each
    frame of a Flat goes in `config.marcos[k].ancho` (the structure's is their
    sum), and in the file, in the layout (`frame-widths`): it is presentation. A
    sequence local variable is not a node: it is the wire that goes from a frame to a
    later one in a Stacked, and the editor draws it as the two halves of a local
    variable; this way the model and the compiler do not change. Changing a sequence's
    shape (Replace with …) keeps the wires.

## DT-042

**How strings, arrays and clusters are stored and moved in the compiled VI.**

- **Status:** **Accepted on 2026-10-01** by the developer ("the same as
  LabVIEW"), after studying how LabVIEW does it. Replaces the idea of using
  WasmGC from the DT-039 plan.
- **Complements:** [DT-039](#dt-039), [DT-040](#dt-040), [DT-041](#dt-041).

### How LabVIEW does it (NI and community documentation)

1. **There is no garbage collector.** NI says so expressly; *Request
   Deallocation* "is not a collector in any sense".
2. **Buffers belong to nodes, not to wires,** and live in the VI's *data space*:
   they are reserved on load and reused from one execution to another and from
   one loop iteration to another.
3. **A string is a handle** (pointer to pointer) to a block with 4 bytes of
   length and the bytes: it admits any byte, also 0. **An array**, likewise,
   with the size of each dimension (I32) in front of the data; handle 0 is the
   empty array. **A cluster** carries its scalars inside and, by handle, its
   strings and arrays.
4. **Copy only when needed ("inplaceness"):** branching a wire does not
   copy; a node writes over its input's buffer when nobody else
   needs it, and **the compiler** decides that. The memory manager tries to grow a
   block in place before moving it.

Sources: *How LabVIEW Stores Data in Memory* and *In Place Element Structures*
(NI help), *Deallocating Memory in LabVIEW* (NI Support), the NI and
LAVA forums (see the 2026-10-01 session).

### Decision

1. **Linear memory, no collector.** The module exports its memory. At the
   start, the *data space*: a 4-byte cell for each output of type
   string, array or cluster with handles (its **handle**: the address of the cell,
   which holds that of the block). Behind it, the heap.
2. **Blocks like LabVIEW's:** string = `[length I32][bytes]`; array =
   `[size of each dimension I32][data]`. The handle (I32) travels along a wire; the
   block can move when it grows without the handle changing.
3. **An allocator of its own in WebAssembly**, by size classes in powers of
   two: `redimensionar` grows in place while it fits and, if not, moves the block
   and frees the old one. Deterministic: nothing is collected "later".
4. **Each node writes in its own buffer** (its data space cell), which is
   reused on each iteration. Constants live in a static zone that is
   never written. This already gives LabVIEW's by-value semantics.
5. **Inplaceness later:** a node writes over its input's buffer (the
   same cell) when it is the last one that uses it, like LabVIEW. It changes memory and
   speed, not results; it is added once strings and arrays
   work.
6. **The panel reads and writes memory directly:** a string is copied with
   `TextEncoder`/`TextDecoder`; a numeric array, as a typed view
   (`Float64Array`…). What the user types is stored in UTF-8.

### Consequences

a. The encoder gains linear memory (memory and data sections, loads,
   stores, `memory.copy`, `memory.grow`) and internal functions.
b. The string functions that depend on LabVIEW's format (Format Into
   String, Scan From String, the number-to-string ones) can be imported from JS
   over the same memory.
c. **Clusters (done on 2026-10-02):** a flat fixed-size block in the node's data
   space, with the scalars inside (aligned to their size), strings
   as handle cells and the clusters inside inline; its
   address travels along the wire. Bundle writes its fields into its block (strings copied);
   Unbundle reads them without copying (a string comes out as the address of its cell
   inside the cluster); a shift register keeps its copy; the default
   cluster is a zeroed zone that is never written. The panel reads and
   writes it field by field with the layout the compiler gives
   (`test/core/clusters.test.mjs`). Comparing clusters, not yet: it gives a
   compile error with its reason.
d. **One-dimensional arrays (done on 2026-10-02):** the block
   `[n I32][4 of padding][elements]`, so that a DBL stays aligned; each
   element with its LabVIEW size (U8 one byte, I16 two, DBL eight, boolean
   one) and, if it is a string, a cluster or an array, by reference (its cell or its
   block inside the array). `nuevo_array(celda, n, tam, ref)` grows the block and
   zeroes the new part of an array by reference. Done: Array Size, Index
   Array, Build Array (elements and, mixed or with Concatenate Inputs, arrays),
   Initialize Array, Array Subset, Reverse 1D Array, Array Max & Min, Search 1D
   Array, Add/Multiply Array Elements, And/Or Array Elements, constants and the
   panel, and the **auto-indexing** of loops: an indexed input tunnel gives its
   element on each iteration and a For without N runs as many iterations as the shortest
   array; an indexed output one builds the array (`test/core/arrays.test.mjs`).
   **Update of 2026-10-02:** Replace Array Subset, Insert Into Array, Delete From Array, Sort 1D Array, Rotate 1D Array, Split 1D Array and Increment/Decrement Array Element are JavaScript imports (module `arr` of the `.wasm`, `a_*`) that read and rewrite the elements' bytes with `nuevo_array`; they do not touch the allocator. **Not yet:** 2-dimensional arrays (Build Array of several arrays without
   Concatenate Inputs gives an error with its reason) and *inplaceness* (§5).
e. The data space lives as long as the module instance lives. For an uninitialized shift
   register to keep its value between executions, as in
   LabVIEW, the instance will have to survive between Runs.

### Update 2026-10-01: the String functions (M3)

*Amended by [DT-120](#dt-120) (2026-12-03): these JavaScript imports, and the array ones of the update of 2026-10-02,
are a bridge while they last; they move inside the module.*

The string functions that depend on LabVIEW's format are, as consequence b says,
**JavaScript imports** (module `cad` of the `.wasm`) that read
the input handles from memory and write the result into the node's cell
with `ex.redimensionar`, like `panel.leer_cad`: `sub`, `mayus`, `minus`, `invertir`,
`rotar`, `recortar`, `reemplazar`, `buscar` (+ `extra`), `cmp`, `dec`, `hex`, `oct`,
`frac`, `exp`, `eng` and the four `leer_*` (`core/runtime/runtime.mjs`, `CADENAS` object,
which are pure functions over "binary strings": one JavaScript character per
byte, so a byte >127 arrives intact). These stay in WebAssembly: String Length,
Concatenate Strings (N inputs, a single `redimensionar` and `memory.copy`), the
constants (static zone), character comparisons and Empty String/Path?. A
node that gives two strings (Replace Substring) or a string and numbers (Search and
Replace String, the `… String To Number`) uses one cell per string and a pass-through
scalar (`cad.extra()`), because an import only returns one value.

- Numbers arrive at Number To … String as `f64` (plus the bits of their type, for
  the two's complement of a negative hexadecimal): an I64 or U64 of more than 53 bits
  loses precision.
- The system decimal separator is an executor option
  (`opciones.separador`), which the editor's worker receives from the page; without it, the
  point. Only the functions with `use system decimal point` use it.
- A string **is not copied when wired**: two nodes that read the same output read
  the same handle. Select with strings returns the handle of the chosen branch.
- The allocator, memory and cells were not touched (nothing changes in `linear-memory.mjs`).

## DT-043

**The error cluster: how it travels, how functions treat it and what happens if
nobody wires it.**

- **Status:** **Accepted on 2026-10-02**, when starting M6, at the request of the
  developer. Replaces levels 1 and 2 of DT-029 and §8 of spec/04.
- **Based on:** [DT-042](#dt-042) (clusters in memory) and what was measured in
  LabVIEW 2026 Q3, [`../reference/labview-errors.md`](../reference/labview-errors.md).
- **Amended by** [DT-137](#dt-137) (2026-12-19): the error dialogs are windows of their own, opened by the main
  process over the OVI's windows, no longer drawn in the page.

### Decision

1. **The `error` type** is the cluster `{ status: boolean, code: I32, source:
   string }`, in that order: a DT-042 cluster with its own name. The wire is
   drawn as in LabVIEW (yellow with black dashes, 3 px, olive border).
2. **Error passing.** A catalog block can declare `error in` and `error
   out`. The compiler wraps its work:
   - `status` TRUE at the input: it **does not work**; its outputs give the default
     value of their type and `error out` is **the same cluster**, untouched.
   - Otherwise (no error or with a warning, FALSE with code ≠ 0): it works; if it fails,
     `error out` is its error, with `source` = "`<función> in <VI>`" + `<APPEND>` +
     the detail; if it does not fail, it passes on the one that came in (the warning continues on its way).
3. **Automatic error handling**, active by default and deactivatable per VI
   (VI Properties ▸ Execution): if a node's `error out` is left unwired and
   after running carries `status` TRUE, the VI stops at that point and the
   editor shows LabVIEW's modal dialog ("Error N occurred at …", "Possible
   reason(s):", Continue / Stop). It is a suspendable import: the VI waits for the
   answer; Stop aborts it. With `error out` wired there is no dialog.
4. **Functions:** Clear Errors, Merge Errors (errors before warnings;
   within each class, the topmost one first; a code 0 with FALSE does not count), Simple
   Error Handler (its own dialog, with OK), Error Cluster From Error Code,
   Explain Error and the error constant.
5. **The error texts are our own.** LabVIEW's are in NI files of its installation:
   they are not copied (like the captures, DT-035 §8). LabVIEW's **codes** are used
   (they are data: 7 is "file not found") with a text written in Solder, in
   `core/runtime/error-codes.mjs`, with the same structure
   ("Possible reason(s):", several reasons separated by `=====`, the paragraph for an
   undefined code).
6. **Errors are values, not exceptions.** They travel along the wire like any
   cluster; WebAssembly exceptions are not used for this.

### Consequences

a. The String functions that in LabVIEW carry `error in`/`error out` gain them.
   Hardware and file I/O will be born with them.
b. The panel gains the Error In and Error Out controls and the editor, its two
   dialogs (the automatic one and that of Simple Error Handler).
c. spec/04 §8 is rewritten: it stops being "any error stops the VI".


## DT-044

**Multidimensional arrays: how their type is written and how they are stored.**

- **Status:** **Accepted on 2026-10-03** by the developer, after comparing the
  two options against LabVIEW's own documentation ("whichever respects
  LabVIEW's philosophy more").
- **Complements:** [DT-042](#dt-042) (memory of strings, arrays and clusters).

### How LabVIEW does it (NI documentation)

1. **The type of an array is an element type plus a dimension count.** The
   array type descriptor is the type code 0x40, a word with the number of
   dimensions, the size of each one and then the element's descriptor; "the
   element type can be any type except an array" (*Type Descriptors*).
2. **There are no arrays of arrays.** NI has an error for it ("Type definition
   cannot have array of arrays"); the workaround is an array of clusters that
   contain arrays.
3. **In memory, one block:** "the size of each dimension of the array in 32-bit
   integers followed by the data", with padding so that the first element is
   aligned; handle 0 is the empty array (*How LabVIEW Stores Data in Memory*).
4. NI publishes no maximum number of dimensions (the descriptor field is a
   16-bit word); what LabVIEW 2026 Q3 allows is measured in the VM.

### Decision

1. **Type:** `{ array: E, dims: N }`, with `dims` left out when it is 1, so every
   1D array already written stays the same. `E` is never an array. Wherever an
   array of arrays would appear —an indexed output tunnel that receives
   arrays, Build Array of arrays without Concatenate Inputs— the type gains a
   dimension instead (`arrayOf` in `core/model/types.mjs`), and one index takes
   one away (`withoutOneDimension`).
2. **Catalog:** a port `{ array: X }` takes only one dimension. A port
   `{ array: X, dims: "any" }` takes an array of any dimensions and binds `X` to
   what is left after one index (a 2D gives `X` = a 1D row); this is how the
   indexed tunnels are declared.
3. **Memory:** a single block `[size of each dimension I32][padding to 8][elements]`,
   the elements in row order (the last dimension varies fastest). The 1D
   block of DT-042 d is the case of one dimension; a 2D needs no padding.
4. **A row or a column taken out** (Index Array with fewer indices than
   dimensions, a loop indexing a 2D) is copied into the node's own buffer;
   avoiding that copy belongs to inplaceness (DT-042 §5).

### Consequences

a. spec/03 §3 and the `.qvi` schema stop allowing arrays of arrays.
b. Each array function declares which dimensions it accepts, as LabVIEW does:
   most 1D functions (Sort, Search, Reverse…) break the wire with a 2D.
c. The panel reads and writes an N-dimensional array as a typed view plus its
   sizes.

## DT-045

**SubVIs: how a call is compiled, how its state lives and how the file refers to it.**

- **Status:** **Accepted on 2026-10-03** by the developer, after researching LabVIEW's
  model and having the premises checked again by an independent review
  (11 of 12 confirmed; the path search, partly).
- **Complements:** [DT-040](#dt-040) (clumps and JSPI), [DT-041](#dt-041),
  [DT-042](#dt-042) (data space).

### How LabVIEW does it (NI documentation, LabVIEW Wiki, NI forums)

1. **Each VI is compiled separately**, and a call to a subVI is a call into its
   compiled code. A statically linked subVI is loaded into memory with its caller.
2. **A new VI is non-reentrant by default:** it has a single data space for its
   parameters, its temporary values and the state it keeps between calls, and
   simultaneous calls are serialized ("callers take turns"). *Measured on
   2026-10-10* (`Two Calls.vi`, two parallel calls of the non-reentrant
   *Simulated Instrument* with different commands): each call answers its own
   command, so the turn covers the whole call —inputs written, code run, outputs
   read—, not only the run. Solder entered the turn after writing the inputs and
   mixed them (bug #30); test "two parallel calls to a non-reentrant subVI that
   waits each get their own inputs" in `test/core/subovis.test.mjs`.
3. **That state survives between calls** —an uninitialized shift register keeps
   its value: the "functional global variable"— and also **between runs of the
   top-level VI, while the VI stays in memory**; it is lost when it is unloaded.
4. **Reentrant VIs use clones**, each with its own data space: *preallocated*, one per
   call site, which keeps its own state; *shared*, a pool allocated on demand,
   with no per-call-site state.
5. **Recursion**, direct or mutual, requires shared-clone reentrancy; with
   preallocated clones LabVIEW reports a broken recursive cycle.
6. **Inlining** is an option the user enables; it requires preallocated clones,
   forbids recursion, ignores priority and reentrancy, and disables automatic
   error handling and debugging.
7. **A subVI node** runs when all its inputs have arrived and gives all its
   outputs when the whole subVI has finished. An unwired input takes the default
   value of the subVI's control, as saved; an unwired **Required** input breaks the
   caller.
8. **The caller stores the subVI's path relative to itself.** On load, LabVIEW looks
   first in memory by name, then at that path, then in the VI search paths.
9. The default connector pattern is 4×2×2×4, twelve terminals (to be measured
   in the VM).

### Decision

1. **One WebAssembly module per hierarchy**, the equivalent of LabVIEW's static
   linking: every VI that the top-level VI uses is compiled into it, **each with its
   own functions and its own data space** (its cells, constants and buffers),
   never copied into its callers.
2. **The call:** a subVI without long nodes is a direct `call` between functions of
   the module. One that waits (Wait, loops, I/O) is a long node of its caller: the
   call suspends with JSPI and the host runs the subVI's clumps with the same
   scheduler as the top-level VI (DT-040). Inputs go into the subVI's data space;
   outputs are read from it when it ends.
3. **Non-reentrant by default:** one data space for all the call sites, and
   simultaneous calls wait in a queue in the host.
4. **Preallocated clone reentrancy:** one data space per call site. Shared clones,
   recursion and inlining are left for later; a recursive cycle, direct or mutual,
   is a compile error with its reason ("not yet"), as LabVIEW breaks a recursive
   cycle without shared clones.
5. **State between runs:** the instance of the module, with its data spaces,
   survives between Runs while the hierarchy is loaded in the editor, as DT-042 e
   anticipated; it is discarded when a VI of the hierarchy is edited (it must be
   recompiled) or closed. What "unloaded" means in the editor is measured in
   LabVIEW before closing this point.
6. **The file:** the `subvi` node keeps the path of the `.qvi` relative to the
   caller (`config.vi`). The `connector` of the `.qvi` stores the pattern, which
   control or indicator is in each terminal, and whether it is Required,
   Recommended or Optional. The ports of a `subvi` node come from that connector, by
   a single core function (spec/03 Rule 4). Search on load: VIs already loaded by
   name, then the relative path; the search paths, later.
7. **In stages:** (a) the core —format, catalog of a hierarchy, compiled call,
   reentrancy, the command line—; (b) the editor —several VIs open, connector pane,
   placing a subVI, opening it with a double click—; (c) the icon editor.

### Consequences

a. The compiler receives the hierarchy (a function that loads a `.qvi` by path)
   and the catalog resolves the ports of each `subvi` node from it.
b. The editor's main process stops being "one VI, two windows" and keeps a set of
   open VIs, each with its own windows.
c. The host keeps a queue per non-reentrant VI and the module instance between Runs.

### Amendment of 2026-12-26: OVIs on a network share

From the security audit of that day (`editor/src/common/path-parts.ts`).

1. **The root of `\\server\share\…` is the server and the share**, as `C:/` is a disk's: a subOVI beside its caller there is found (before, its path lost a
   slash and named a folder of the current disk), and no `..` climbs out of the share.
2. **Opening a file never has Solder reach a server that the file itself is not on.** On Windows only looking for a file on a server gives it the
   user's credentials. The path of an OVI on another server is stored whole, and kept when the caller is saved elsewhere, but it is not looked for there: it is
   missing, as it was until now.
3. **Open, for the developer:** an OVI of this computer that calls one on a server, which LabVIEW allows (*unverified here*), needs a way for the user to say
   that the server is trusted.

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| 1 and 2, as text | the last three tests of `test/editor/ovi-paths.test.mjs` | **Verified** (2026-12-26) |
| An OVI on a real share opens with its subOVIs in Windows | — | **Unverified** |

## DT-047

**Debugging: how the compiled VI reports what it does and stops.**

- **Status:** **Accepted on 2026-10-09** by the developer, after researching how LabVIEW does it.
- **Complements:** [DT-039](#dt-039) (pure WebAssembly, no interpreter), [DT-040](#dt-040) (clumps, JSPI).

### How LabVIEW does it

1. **Allow Debugging** (VI Properties ▸ Execution, on by default) "causes extra code and data to be generated
   for the VI" to set breakpoints and single-step; turning it off removes them, making the VI smaller and
   slightly faster (LabVIEW Wiki, *Execution.Allow Debugging*).
2. Because that code is always there, Highlight Execution can be turned on before, during a Run or at a
   breakpoint.
3. Highlight Execution slows the code down and runs parallel code sequentially in a single thread
   (LabVIEW Wiki, *Execution highlighting*).
4. LabVIEW 2026 Q3 (`labview-captures/debugging/REPORT.md`): one Debug Window holds probes and
   breakpoints; Retain Wire Values lets a probe added later show the last value; four highlight speeds.

### Decision

1. **One compilation with debug hooks**, as Allow Debugging: after each node, the code reads a global
   "debugging" flag and, only when it is set, calls the host with the node and the values of its outputs
   (one import per value type). Unset, the hook costs a load and a branch per node. With Allow Debugging off
   (`vi.execution["allow-debugging"]: false`) the compiler emits no hooks.
2. **The host sets the flag** when Highlight Execution, a probe or a breakpoint is active, also in the
   middle of a Run.
3. **Stopping** (a breakpoint, Step Into/Over/Out, Pause) suspends the hook with JSPI until the user
   continues, as Wait (ms) does; Highlight Execution delays each node by the measured speed.
4. **With Highlight Execution the host runs one clump at a time**, as LabVIEW's single thread.
5. **Retain Wire Values** keeps the last value of each wire in the host.
6. No interpreter: the debugged program is the same compiled program.

### Editor side (2026-10-09)

Done in `editor/src/debugging/`; the rules are spec/05 §16. Decisions taken there:

1. **"Before" a node.** The hook is after the node, LabVIEW stops before it. The run worker's controller counts the values that reach each node
   from reporting nodes and stops in the report that makes a node ready; constants stop right after. Borders of structures report too
   since 2026-10-16 (spec/05 Rule 90b): as a source of values, counted once per source, but never a place to stop.
2. **The Debug Window and the Error list are floating windows of the Block Diagram**, drawn in the page like the other dialogs, not
   operating-system windows. The Front Panel asks the diagram to open them.
3. **The state is shared by the two windows of a VI** over the BroadcastChannel (`debugState`, `debugEvent`, `workerMessage`); the worker
   belongs to the window that launched the Run.
4. **Probes and breakpoints are not saved** in the `.qvi`; `vi.execution["allow-debugging"]` is (only when false).
5. **Highlight pace** = longest outgoing wire over a speed in px/s, with a floor per node; Fast and Very Fast are extrapolated (unverified).

## DT-048

**How Solder's versions are numbered.**

- **Status:** **Accepted on 2026-10-09** by the developer.

### Decision

1. **Semantic versioning with an alpha label while unstable:** `0.MINOR.PATCH-alpha`. A release that adds
   features raises MINOR (`0.2.0-alpha`); one that only fixes things raises PATCH (`0.1.1-alpha`).
2. The `0.` and the `-alpha` label say that neither the language nor the `.qvi` format are stable. The
   maintainable version (plan, "Road to a maintainable version") changes the label to `-beta` and stays
   a `0.x`: there is no 1.0 planned (decided 2026-10-09).
3. Four numbers (as Java's `FEATURE.INTERIM.UPDATE.PATCH`) and the year as a number were considered:
   npm and Electron only accept three numbers, and the label says "unstable" more clearly than the `0.`.
4. Each release has a git tag `v<version>` and an entry in `CHANGELOG.md`; the version lives in
   `package.json`.

## DT-046

**Broken wires: a wire may keep one loose end.**

- **Status:** **Accepted on 2026-10-09** by the developer; the open facts were measured the same day
  (`labview-captures/broken-wires/REPORT.md`) and are folded into points 2 and 4.
- **Why now:** step 1 of the "Road to a maintainable version" (plan): a valid `.qvi` must always open, and
  this is the last change of the file format before it is frozen.

### What LabVIEW does (measured)

1. Deleting a control on the front panel leaves its wire on the diagram, broken: dashed black with a red
   cross, still attached to the terminal that remains
   (`labview-captures/create-paste/panel-delete-control-diagram-leaves-broken-wire.png`).
2. Ctrl+X on the diagram takes the node and its wires, leaving nothing broken.
3. Edit ▸ Remove Broken Wires (Ctrl+B) clears broken wires. A VI with a broken wire does not run; the
   Error List shows it.

### Decision

1. **Model:** one end of a wire may be a point of the diagram instead of a terminal: `{ suelto: [x, y] }`,
   where the terminal was.
2. **When a loose end appears:** deleting a control or indicator on the panel; **Delete on the diagram**
   (a node, a constant or a structure with its tunnels: every wire to the rest stays, broken — measured;
   Ctrl+X instead takes the wires); opening or refreshing a VI whose subVI no longer has the port a wire went
   to — that VI **always opens** and is not marked modified (measured).
3. **Types and compiler:** a wire with a loose end is broken, with a clear reason; the VI does not run and
   the Error List shows it.
4. **Editor:** drawn as in LabVIEW (1 px black dashes 4/4, a red cross near the middle flanked by two
   arrowheads in the colours of the ends, nothing at the loose end); selected and deleted like any wire;
   Ctrl+B removes every broken wire, or with a selection only the broken wires selected; the wiring tool
   re-wires a loose end onto a terminal (all measured). The reasons tell apart a wire with no source and one
   that reaches nothing, in our own words.
5. **File:** a loose end is saved as `{ "loose": [x, y] }` in `from` or `to`. Existing files stay valid.

Rejected: dropping the wires that no longer fit when a VI is opened — simpler, but it loses information
without telling and it is not what LabVIEW does.

## DT-049

**The items of an enum are its type; one Edit Items… for constant, control and
indicator.**

- **Status:** Accepted on 2026-10-14 by the developer: option 1 of the study presented (items in the
  type), with B decided as "always like LabVIEW" and the dialog's five tabs present, the other four
  greyed. **Implemented the same day** (spec/05 Rule 40l, spec/04 Rule 17e amended). Implements
  finding #32 of [`real-programs-0.2.md`](real-programs-0.2.md) for `0.3.0-alpha`.
- **Complements:** [DT-038](#dt-038) (the enum type and its conversions), [DT-035](#dt-035) (menus
  and dialogs clone LabVIEW, gaps greyed with their reason).
- **Measured:** [`labview-captures/reports/2026-10-14-enum-edit-items.md`](../../labview-captures/reports/2026-10-14-enum-edit-items.md)
  (dialog, menus, panel look, item-edit behavior, Case after item edits, Ring & Enum subpalette) and
  [`labview-captures/reports/2026-10-14-enum-edit-items-2.md`](../../labview-captures/reports/2026-10-14-enum-edit-items-2.md)
  (value clamped into range, Add Item After/Before, Remove Item, Select Item…, the fresh constant's caret).

### Decision

1. **The items live in the type**: `config.type = { enum: [names] }` of the node — the `enum-const`
   on the diagram and the panel `control`/`indicator` with an enum type. No separate `config.items`
   (that is the ring's, whose values are data, not type). Two enums with different items are
   different types. No schema change for the type itself.
2. **The enum's value is the item index** (U16). Deleting an item does not clamp it (measured: value
   2 with "Cool" deleted shows "Done"); when the value falls out of range — deleting the last item —
   it clamps into range (measured: shows "Init", value 0). Create ▸ on an enum terminal copies the
   terminal's items.
3. **A fresh enum is born with one empty item**, value 0 (measured: one empty row; Solder used to
   birth zero items).
4. **Edit Items…**: one dialog for the three kinds, cloned from the measurement — 500 × 500, five
   tabs (Appearance, Data Type, Display Format, Edit Items, Documentation; the other four present and
   greyed with their reason), Items|Values list with Values sequential and read-only, Insert / Delete
   / Move Up / Move Down, "Allow undefined values at run time" greyed, OK / Cancel / Help. Enter
   commits and inserts an empty row below; duplicates, empty names and any characters are accepted
   verbatim; Delete goes by the name and not by the row count — measured again on 2026-10-15
   ([`2026-10-15-enum-delete.md`](../../labview-captures/reports/2026-10-15-enum-delete.md)) because
   the two reports of 2026-10-14 contradicted each other and both were half right: it works whenever
   a row is chosen, except on a single row whose name is empty, and on the last row it empties that
   row instead of removing it, so an enum never has zero items. The dialog edits `config.type.enum`
   through a core operation (DT-035 §6).
5. **Menus**: the enum constant gets its own node menu (this fixes #32's right-click bug) and the
   panel control and indicator theirs, with the measured rows and order; only what is done is
   enabled, the rest greyed saying why. Add Item After / Before (an empty item made current with an
   inline name editor), Remove Item (removes the current item; the last one can never be removed)
   and Select Item… (a filter window; Enter commits) are measured (second report) but stay greyed
   until a program needs them.
6. **The panel**: Controls ▸ Modern ▸ Ring & Enum breaks down into its five measured entries (Text
   Ring, Menu Ring, Enum, Pict Ring, Text & Pict Ring); only **Enum** is built: 61 × 25 px showing
   the item's name, arrows on the left (control), grey interior `#d2d2d2` without arrows (indicator);
   terminal and wire blue `#0000ff`. The four Ring entries stay `todo`.
7. **The Case, like LabVIEW**: the frames of an enum selector store the **item name** (the schema
   for those frames takes strings). A rename in Edit Items propagates to the frames of the Cases fed
   by that enum; a deletion leaves the stale name, drawn in red, and breaks the Case with
   «Case Structure: Selector values have wrong type»; the wire stays whole (measured). A number typed
   in the selector resolves to that item's name.
8. **The ring does not change**: its dialog and menu differ (measured: Sequential values, Allow
   undefined values enabled, Data Entry tab); `ring-const` keeps `config.items`.

### Consequences

a. The panel `control`/`indicator` with an enum type draw as enums (name and arrows; grey without
   arrows), without new block types; Create ▸ Indicator on an enum wire — what *Oven Controller*
   does — comes out right.
b. Enum Case frames change from numbers to names in the `.qvi`. No real file carries them (the
   examples used I32 states and `0.3.0-alpha` is four days old) and the format is an unstable `0.x`
   (DT-048).
c. The Edit Items dialog is drawn in the page, like the Debug Window (DT-047, editor side 2).
   What a key or a click means for it is decided in its own module and in
   `editor/src/window/modal-dialog.mjs`, which also took over the Chart History dialog: the window
   shell only applies the intent it is given. It is that way since the review of 2026-10-14, which
   found that the shell had taken Enter for OK — so the measured Enter could not be reached — and
   that the dialog shared its state field with the chart one; `test/editor/modal-dialogs.test.mjs`
   is the test of that seam, which no test used to cross.
d. The inventory breaks `palette.controls.modern.ring-and-enum` into its five entries and `Enum`
   becomes `built` with its test; `palette.functions.programming.numeric.enum-constant` gets its
   real proof (its `built` was the false green of #32).

### Verification

| What | Mechanism | Status |
|------|-----------|--------|
| The items are the type; a fresh enum is born with one empty item; the value stays and only clamps into range | `test/core/enum-items.test.mjs` | **Verified** (2026-10-14) |
| Rename propagates to frames (through shift registers); a deletion leaves the stale name and breaks the Case with LabVIEW's reason; the wire stays whole | `test/core/enum-items.test.mjs`, "a frame whose item was deleted…" in `test/core/structures.test.mjs` | **Verified** (2026-10-14) |
| An enum Case compiles its frames by name (a number resolves to the item's name) | `test/core/structures.test.mjs`, `test/editor/case-selector-kinds.test.mjs` | **Verified** (2026-10-14) |
| The dialog, the menus and the panel look | `test/editor/enum-edit.test.mjs` | **Verified** (2026-10-14) |
| A `.qvi` with items and enum frames by name round-trips | "a .qvi with enum items and enum frames by name round-trips" in `test/core/enum-items.test.mjs` | **Verified** (2026-10-14) |

## DT-050

**Unbundle By Name stores the names of its rows; their types come from the wire.**

- **Status:** Accepted on 2026-10-15 by the developer ("the most similar approach to LabVIEW").
  Implements the core of finding #23 of [`real-programs-0.2.md`](real-programs-0.2.md) for
  `0.3.0-alpha`: reading `status` from an error cluster, which *Instrument Protocol* needs.
- **Complements:** [DT-042](#dt-042) (clusters in memory), [DT-043](#dt-043) (the error cluster),
  [DT-044](#dt-044) (a node that adapts to what is wired, as Index Array does).
- **Measured:** [`labview-captures/reports/2026-10-15-cluster-palette.md`](../../labview-captures/reports/2026-10-15-cluster-palette.md)
  (the subpalette, the four nodes unwired, their context help) and
  [`labview-captures/reports/2026-10-15-unbundle-by-name.md`](../../labview-captures/reports/2026-10-15-unbundle-by-name.md)
  (wired to an error cluster: rows, growth, menus, unwiring, run).

### Decision

1. **The `.qvi` keeps only the names**: `config.items` of an `unbundle-by-name` node is the name each
   row shows, top to bottom, `null` for a row not named yet. No cluster type is written: the file
   stores only the diagram (rule 4 of CLAUDE.md), and a stored type could go stale when the source
   cluster changes.
2. **The types come from the wire**, as in LabVIEW: the input binds only a cluster, and each output is
   the element of that name in it. Unwired, the names stay (measured) and the outputs have no type, so
   the VI cannot run (measured: the Run arrow breaks).
3. **Naming follows LabVIEW**: when a cluster is wired, or the node grows, a row with no name takes the
   element after the row above it, and past the last element the last again (measured). Rows that
   already have a name keep it.
4. **Outputs are named by row** (`element-0`, `element-1`…), so a wire stays on its row when Select
   Item changes the element. Remove Element renumbers the wires of the rows below.
5. **Bundle, Unbundle and Bundle By Name** are not changed by this decision: the plain two still carry
   `config.type`, and they get their own decision when the palette entries are built.

### Consequences

a. `blocks.json` gains `unbundle-by-name` with the port types `clusterOf` and `fieldOf`; `qvi.schema.json`
   gains `config.items` (also documenting the ring's).
b. The editor draws the rows, their click list, the row and body menus and the growth (spec/05), from the
   same measurement.

### Verification

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A fresh node has one unnamed row and no output; wiring names it after the first element | `test/core/unbundle-by-name.test.mjs` | **Verified** (2026-10-15) |
| Growth names rows after the one above and repeats the last element | `test/core/unbundle-by-name.test.mjs` | **Verified** (2026-10-15) |
| Each row gives its element when run (TRUE, 42, `abc`), also after Select Item | `test/core/unbundle-by-name.test.mjs` | **Verified** (2026-10-15) |
| Unwired, the names stay and the VI cannot run; a non-cluster breaks the wire | `test/core/unbundle-by-name.test.mjs` | **Verified** (2026-10-15) |
| Remove Element renumbers the rows below | `test/core/unbundle-by-name.test.mjs` | Tested here; in LabVIEW only the last row was measured |
| A `.qvi` with `config.items` validates and round-trips | `test/core/unbundle-by-name.test.mjs` | **Verified** (2026-10-15) |

## DT-051

**The file extensions share the root `sd`: `.sdg` for a diagram, `.sdt` reserved for the textual
language, `.sdproj` for a project and `.sdlib` for a library.**

- **Status:** Accepted on 2026-10-15; the developer asked for the change, left the choice of the pair to
  the main session ("decide tú") and fixed the root for the others: the project is `.sdproj`, "lo
  común es sd". **Implemented the same day** for the VI (editor, CLI, installer, examples); the
  project and library formats do not exist yet, so for them only the name is decided.
- **Why change:** `.qvi` reads as LabVIEW's `.vi`; Solder clones LabVIEW's interface (DT-035) but is
  its own language, and its files should not be mistaken for NI's.
- **Why a pair:** a textual Solder language is planned far in the future, once the graphical one is
  stable. The two extensions share a root and differ by one letter, as `.js`/`.jsx` or `.md`/`.mdx`
  do: `g` for graphical, `t` for text. `.sdt` is reserved now so the graphical one never has to move
  again.

### Decision

1. **`.sdg`** (Solder Graphical) replaces `.qvi` for a VI: the diagram, its panel and its connector, as
   the `.qvi` stores them today (the content and `qvi.schema.json` do not change with the name).
2. **`.sdt`** (Solder Text) is reserved for the future textual language. Nothing reads or writes it yet.
3. **`.sdproj`** replaces `.qproj` for a project and **`.sdlib`** replaces `.qlib` for a library: every
   Solder extension starts with `sd`. Neither is in shared-mime-info.
4. **Old files still open**: a `.qvi` opens as before. **Saved in place (Ctrl+S) it keeps its name**,
   because its callers name it with that extension and renaming it would break them; Save As offers
   the same name with `.sdg`. A `.sdg` caller can call a `.qvi` subVI and the other way round. The
   installer associates both extensions and its uninstaller removes both.
5. **Only the extension changes**: the content, `qvi.schema.json` and the reader
   `core/model/qvi-format.mjs` keep their names; renaming those is a cleanup of its own.

### Alternatives studied (2026-10-15)

| Pair | Against it |
|------|------------|
| `.sdv` / `.sdc` (visual / code) | `.sdc` is Synopsys Design Constraints, the live standard of timing constraints in chip and FPGA tools (Quartus, Efinity, Synplify), next to Solder's own field; shared-mime-info already maps `*.sdc` to StarOffice Calc |
| `.sdr`, `.sold`, `.solder` alone | No room for the textual twin |
| `.sld`, `.sol` | `.sld` is OGC's Styled Layer Descriptor; `.sol` is Solidity |
| `.sdp` for the project | shared-mime-info maps it to the Session Description Protocol and StarOffice Impress |
| `.sdgproj` for the project | Free, but breaks the common `sd` root the developer chose |

`.sdg` (Golden Software Strater projects, StarOffice galleries) and `.sdt` (SmartDraw 6 templates, the
audio of old Electronic Arts games) collide only with obsolete or niche formats, and neither is in
shared-mime-info.

### Verification

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Save As writes `.sdg` unless a VI extension is chosen; both extensions name a VI file; the debugger and the error chain drop either | "Save As writes .sdg…" and "both extensions name a VI file…" in `test/editor/ovi-paths.test.mjs` | **Verified** (2026-10-15) |
| Every example is a `.sdg` and every subVI it calls exists | "every example is a .sdg…" in `test/editor/ovi-paths.test.mjs`; `cli/solder.mjs check` on each | **Verified** (2026-10-15) |
| A `.sdg` caller runs a `.qvi` subVI; a missing subVI is reported | `cli/solder.mjs check` on a copy of Temperature Monitor (2026-10-15) | **Verified** by hand, no test |
| The Windows installer associates `.sdg` and `.qvi` and the uninstaller removes both | the next installer test in the VM | **Pending** |

## DT-052

**Solder has LabVIEW's Getting Started window: it starts on it, and it comes back when the last VI closes.**

- **Status:** Accepted on 2026-10-15. Closing the last VI with File ▸ Close or Close All had to do
  something, and LabVIEW shows its Getting Started window; asked between quitting, opening a blank VI
  and cloning that window, the developer chose to clone it. Measured the same day
  (`labview-captures/reports/2026-10-15-file-close.md`, `2026-10-15-getting-started.md`).

### Decision

1. **Start.** Without a file, Solder starts on the Getting Started window, as LabVIEW does. Started with a
   VI file (a double click in the file manager, `SOLDER_ABRIR`), it opens only that VI. The captures for
   the comparisons (`SOLDER_CAPTURAS`) still start on a new VI.
2. **Lifecycle.** Opening or creating a VI hides it; closing the last VI shows it again, on the next
   carousel page; closing it with no VI open quits Solder without a question. Closing it while VIs are open
   only hides it (**unverified** in LabVIEW). View ▸ Getting Started Window... shows it from any VI.
3. **Layout, 1:1.** Its menu bar (File, Operate, Tools, Help), the three panels (Create Project, Open
   Existing with its recent list and filter, the carousel with its pager and collapse button) and the two
   captions, at the measured places and colours. What Solder does not do is greyed with its reason
   (DT-035): Create Project and the templates (no projects yet), Operate, Tools and most of Help.
4. **Texts and images of its own.** The product name is Solder with its version, the logo is Solder's
   icon, and the eight carousel pages and the captions are written anew about Solder (CLAUDE.md rule 3);
   their links, which go to NI's web in LabVIEW, are greyed until Solder has pages to send them to.
5. **What it remembers** lives in `getting-started.json` in the user's data folder: the recent files
   (each VI opened or saved goes to the top, at most 30) and the carousel page.
   `editor/src/getting-started/start-state.mjs` has the rules, pure and shared by the main process and the
   page.

### Verification

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Recent list order and limit, the filter, the carousel wrapping | `test/editor/start-state.test.mjs` | **Verified** (2026-10-15) |
| Start, hide, come back on the last close, quit on its X; the carousel moving on | the editor under Xvfb, driven by the labview-driver agent (`labview-captures/solder-close-check/`, 2026-10-15) | **Verified** by hand, no test |

**Known differences:** the dialogs are the system's, so on a Spanish desktop their Cancel reads "Cancelar"
(the Exit dialog too); the first show on a new user-data folder is page 2, since the page moves on before
each show.

## DT-053

**A front-panel object has a current value and a default value; only the default is saved.**

- **Status:** Accepted on 2026-10-15, after measuring what the proposal left open. Item C4 of
  `docs/design/real-programs-0.3.md` §3. In LabVIEW 2026 Q3 a value typed into a control in edit mode is only
  its current value, an undoable "Data Change", gone after save and reopen; Solder kept a single value per
  control, so typing changed what the file saves (spec/05 Rule 40m). Measured in
  `labview-captures/reports/2026-10-15-editor-gestures.md` §5 and `2026-10-15-default-values.md` (stages 1 and 2).

### Decision

1. **Two values in the model.** A panel object's `config.value` stays its **default**: what the `.sdg` saves as
   `default`, what the modified mark compares, and what a VI opened from a file starts with. Its **current
   value** lives in `node.currentValue`, outside `config`, so `qvi-format.mjs` never writes it; absent means
   "the same as the default". The `.sdg` format does not change. Measured: a typed value is not saved; a value
   made default is.
2. **Pure operations in `core/model/control-values.mjs`:** `setCurrentValue`, `makeCurrentValuesDefault(graph,
   ids)` (each current value becomes the default and is dropped) and `reinitializeToDefault(graph, ids)`
   (drops it); `startValue` is the current value, or the default. Representation, Edit Items and Add/Remove
   Dimension carry the current value along with the default.
3. **Editing.** Operating a panel object in edit mode changes only its current value: one undo step, without
   the modified mark (measured: "Undo Data Change", no asterisk). Constants on the diagram keep one value.
4. **The commands, as measured.** Edit ▸ Make Current Values Default and Reinitialize Values to Default act on
   every panel object; on the panel, with a selection, they read Make Selected Values Default and Reinitialize
   Selected Values to Default and act only on it. Both are always enabled. Data Operations ▸ Reinitialize to
   Default Value and Make Current Value Default act on the object right-clicked, control or indicator. Each is
   one undo step; Make … Default marks the VI modified (it changes the file) and Reinitialize does not.
5. **Run.** The Run starts from the current values, and the controls keep what was operated during it
   (measured: 8 typed while running still shows after the Run); a Latch that was read is FALSE again. When
   the Run ends, what the indicators show becomes their current value, since Make Current Values Default makes
   it their default (measured); the Run's changes are one undo step (**unverified**). The graph is no longer
   put back at the end of a Run, and Save needs no special case: `graphAsSaved` and `defaultsBeforeRun` go.
6. **Greyed, with their reason (DT-035):** Cut Data (greyed in LabVIEW too, in edit mode), Copy Data and Paste
   Data until Solder has a data clipboard ("copiar-datos"; LabVIEW's is its own, no text arrives elsewhere). The
   charts' and graphs' Make Current Value Default and Reinitialize to Default stay to do: their data is history,
   not a value.

### Consequences

- spec/05 Rule 40m is rewritten: operating a control, in edit mode or while running, changes its current value;
  only Make … Default changes what the file saves.
- The examples keep their saved defaults (`test/end-to-end/examples.test.mjs`); a file opened has no current
  values.
- The undo label is "Undo" for every step in Solder; LabVIEW's names ("Data Change") are not cloned yet.

### Verification

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A typed value is not saved; the commands set and restore the default, for all or some objects | `test/core/control-values.test.mjs` | **Verified** (2026-10-15) |
| Data Operations and the Edit menu rows, labels and scope | `test/editor/default-values.test.mjs`, `test/editor/edit-menu.test.mjs` | **Verified** (2026-10-15) |
| A Run keeps the operated values and gives the indicators theirs | `test/editor/run-values.test.mjs` | **Verified** (2026-10-15) |
| The menus in the running editor | the editor under Xvfb (`labview-captures/reports/2026-10-15-solder-default-values.md`) | **Verified** by hand, no test (2026-10-15) |

## DT-054

**The beta is released when Solder can do LabVIEW Core 1, except what needs hardware.**

- **Status:** Accepted on 2026-10-16 by the developer; **moved after the beta the same day** (DT-055): Core 1
  is the first goal after `0.4.0-beta`, not a condition for it.

### Decision

1. **NI's LabVIEW Core 1 course is the yardstick for the beta.** Every lesson must be possible in Solder:
   the student can build, run and debug what the lesson asks for, with the same windows, menus and
   behavior as LabVIEW (DT-035).
2. **What needs hardware is left out:** lesson 2 (First Measurement, NI DAQ device), lesson 15 (First
   Measurement, non-NI instrument) and the DAQ and instrument parts of lessons 4, 7 and 8. Their
   acquire-analyze-visualize exercises are done with simulated data (for example a generated signal) instead.
3. **The guide is the public outline only.** Lesson and topic names come from NI's course overview pages,
   kept locally in `labview-captures/core-courses/README.md`. The course manuals are paid NI material and are
   not used; each exercise is written anew (rule 3) and measured in LabVIEW before it is cloned (rule 2).

### Consequences

- Core 1 lessons that Solder does not cover yet become work for the beta, for example LabVIEW projects
  (lesson 3), file I/O and paths (lesson 9) and type definitions (lesson 13); the gap is listed in the plan.
- Core 2 and Core 3 are a later guide, not a beta requirement.

### Verification

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Each Core 1 lesson (without hardware) can be done in Solder | one example per lesson, run in the end-to-end tests | **Unverified**: the examples do not exist yet |

## DT-055

**The beta is released now, with steps 1–5 of the road; Core 1 comes after it.**

- **Status:** Accepted on 2026-10-16 by the developer ("I want a beta this weekend").

### Decision

1. **`0.4.0-beta` is released the weekend of 2026-10-17**, when step 5 (the `.sdg` format frozen as version 1) is
   done, instead of in 2027. It is the maintainable version of DT-048: it keeps the files it saves.
2. **LabVIEW Core 1 without hardware (DT-054) is no longer a condition for the beta**: it is the first goal after
   it, in `0.x-beta` releases that add features.
3. **The month of maintenance** that the road gives the beta (`0.4.x-beta`, fixes only) starts with the release.

### Consequences

- From `0.4.0-beta` on, every change to the `.sdg` format raises its version and comes with an automatic migration
  (spec/02 §4.1), since users now keep files.
- The plan's step 6 becomes the first item after the beta.

### Verification

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Files of every released version open | `test/end-to-end/format-versions.test.mjs` | **Verified** when step 5 lands |

## DT-056

**Two themes: Old School (the LabVIEW clone, for development) and Solder (the default of the releases).**

- **Status:** Accepted on 2026-10-16 by the developer. It amends DT-035: the behavior stays a one-to-one clone of
  LabVIEW, but the look of a release has an identity of its own. Mockups: `docs/ideas/theme-mockups.html`.
- **Why:** an editor that looks like LabVIEW at a glance is too close to NI's trade dress, even with no NI bitmap,
  and does not say "Solder".

### Decision

1. **A theme changes only the look:** colors, typography and the window chrome (toolbar, menus, dialogs). Names,
   order, shortcuts, geometry (sizes, positions, margins) and behavior are the same in every theme, so what was
   measured in LabVIEW stays valid and the geometry tests are not duplicated.
   *Amended on 2026-10-17:* a theme may change the **shape** of a node (rounded corners, another outline, a circle
   for a triangle), but never the **space it takes**: each node keeps its bounding box and its terminals where they
   are, and that is not negotiable. Wires keep their path; their stroke width is look.
2. **Old School** is the current look, cloned from LabVIEW 2026 Q3 pixel by pixel; the measurements and the tests of
   colors are checked against it. `npm run app` starts in it. It is never called "LabVIEW" in the editor.
3. **Solder** is the default of the releases: the **Workbench** style of the mockups — a light canvas with a
   breadboard dot grid, white nodes with a thin graphite border and slightly rounded corners, an orange "solder"
   accent for the selection. *Amended on 2026-10-17:* it keeps the fonts of Old School (Inter and JetBrains Mono
   of the mockups are not shipped).
4. **Nodes stay neutral and the wires and terminals carry the color of their type**, as in LabVIEW. **The type colors
   are LabVIEW's standard ones in every theme** (DBL orange, integers blue, Boolean green, string pink…): they are
   meaning, not decoration.
5. **Light only for now**, with the tokens ready for a dark variant.
6. **The theme is chosen** by the environment variable `SOLDER_THEME` (`old-school` or `solder`), with no option
   in the interface for now (amended on 2026-10-17; Tools ▸ Options comes later). Without it, development
   (`npm run app`) starts in Old School and a packaged release in Solder.
7. **The Front Panel.** In Old School its controls are LabVIEW's, as now (*amended on 2026-10-17 by DT-058 §5:* drawn
   as the same plain HTML, with a panel style that gives them LabVIEW's look). In Solder they are plain HTML with a minimal
   CSS, and a panel style (a CSS sheet) gives them their look: **Plain** (no style: the template users start from),
   **Solder** (the default) and others shipped later. The position and size of each object belong to the VI (the
   `.sdg` keeps them); a style changes everything else. The classes and attributes of the panel's HTML (such as
   `.sd-control`, `.sd-indicator`, `.sd-numeric`, `data-label`) are a public API, frozen like the file format once
   published. Where a panel's style is chosen was decided on 2026-10-17 in DT-058: window > project > editor, with
   companion `.css` files, so the `.sdg` format does not change.
8. **The first step is to centralize the colors** into theme tokens with no visible change: Old School must stay
   identical, and the tests say so. Today there are about 95 distinct colors in `editor/src/styles.css` and more than
   1000 color literals in the glyphs and views.
9. **How the tokens are made** (decided 2026-10-17):
   - They are CSS custom properties on `:root` in `editor/src/themes/old-school.css`, loaded before the other sheets;
     a later theme redefines the same names. `styles.css` and `getting-started.css` keep no color of their own.
   - Names are in English and say the role, not the color (`--node-fill`, `--menu-border`, never `--yellow`). Two
     roles that share a value in Old School are still two tokens, because another theme may split them.
   - The glyphs and views take a token only for what a theme changes, as the Workbench mockup shows: ink, paper,
     the fill and border of nodes, chrome, canvas, selection, menus, dialogs, value tags and the Highlight Execution
     band. The drawing inside a palette icon (a die, a thermometer, an LED) stays a literal: it is illustration.
   - The type colors stay in `core/model/types.mjs` and are the same in every theme (point 4). So do the Old School
     Front Panel controls, which point 7 replaces in Solder rather than recolors, and the data-URL cursors, which
     cannot read CSS.
   - "No visible change" is shown by a test (no color literal outside the theme, no token used and not defined) and
     by a pixel-by-pixel comparison of the editor before and after.

### Kept for later themes

The other mockups were liked and are kept to be implemented later: **Neon (light)** (wires and Highlight Execution
glow while the VI runs), **Oscilloscope** (dark, scope traces), **Blueprint** (dark blue technical drawing) and
**Synthwave** (dark purple, full neon). The three dark ones wait for the dark variant.

### Verification

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Old School looks the same after the colors become tokens | `test/editor/theme-tokens.test.mjs`, the color tests through `oldSchoolToken`, and a pixel diff of the editor before and after (`labview-captures/reports/2026-10-17-theme-tokens.md`) | Verified 2026-10-17 |
| A theme changes no geometry | a test that draws a VI in both themes and compares positions and sizes | **Unverified**: not written yet |

## DT-057

**Development happens on `main`; each published beta is maintained on its own release branch, which takes only
fixes cherry-picked from `main`.**

- **Status:** Superseded by [DT-062](#dt-062) on 2026-10-23, until 1.0. Accepted on 2026-10-17 by the developer, once 0.4.0-beta was published. Chosen over keeping `main` for
  fixes and every feature on a long-lived branch (Git Flow without `develop`): features that last weeks (the HTML
  Front Panel, Core 1) would drift from `main`, every fix would have to be merged into each open branch, and
  conflicts between features would show up late.
- **Why:** the beta is the maintainable version (DT-055): whoever uses it must get fixes without half-finished
  features. This is the model of Electron and of trunk-based development with release branches.

### Decision

1. **`main` is the development line.** The plan's steps are done there. A feature that takes more than one session
   goes on a short branch `feature/<short-name>` cut from `main` and merged back as soon as it works and the tests
   are green; a small one goes on `main` directly. `main` stays green after every commit.
2. **Each published beta has a release branch** `release/0.<MINOR>`, cut from its tag (`release/0.4` from
   `v0.4.0-beta`). It receives fixes only, never features, and is **never merged back** into `main`.
3. **A fix is made on `main` first**, with a test that fails without it, and then copied to the release branch with
   `git cherry-pick -x`. Fixing on the release branch first is not done: a fix forgotten on its way back to `main`
   comes back as a regression in the next version. Only when the code no longer exists on `main` is the fix made on
   the release branch alone, and the commit says why.
4. **Fix releases come from the release branch:** raise PATCH there (`0.4.1-beta`), tag `v0.4.1-beta` on that
   branch, build and publish.
5. **A new MINOR is cut from `main`:** `release/0.5` from the commit that becomes `v0.5.0-beta`. Only the latest beta
   is supported: when 0.5 is published, `release/0.4` gets nothing more.
6. **What is a fix:** something that is broken or behaves differently from LabVIEW in what the beta already does.
   Something the beta does not do yet is a feature. When in doubt, it is a feature: it waits for the next MINOR.
7. **When to publish** (added on 2026-10-18 by the developer). A release costs the user a download and a changelog to
   read, and costs us a tag, a build and a publication, so a commit is not a release:
   - **A fix release goes out at once** when the fix is serious: the editor crashes, a `.sdg` is lost or damaged,
     a VI computes a wrong result, or a common task cannot be done. One commit is then enough.
   - **Minor fixes are batched** (drawing, texts, a rare case with a workaround): they wait on the release branch until
     a few have gathered or one to two weeks have passed, whichever comes first, and go out together, so the
     changelog tells one story instead of one version per fix.
   - **A new MINOR goes out when `main` has a coherent set of features** that can be told in one sentence and changes
     the experience against the current beta, with the tests green and tried by hand in the app; not one release per
     feature.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A release branch holds only fixes from `main` | every commit on it after its tag carries `cherry picked from` (`-x`) or says why it exists only there; checked with `git log` before each fix release | **Unverified**: process, no automatic check |

## DT-058

**Panel styles: Plain is the mother template, and a panel's style comes from its window, its project or the editor,
in that order, through companion `.css` files.**

- **Status:** Accepted on 2026-10-17 by the developer. It settles the open point of DT-056 §7. Mockup with the pattern
  the styles follow: `docs/ideas/panel-style-mockups.html`.
- **Priority (2026-10-17, the developer):** the styles that matter are the editor's: **Old School for development
  and Solder for the releases**. The window style (§1–2) is kept as it is, but it is **provisional**: it is an
  exception that will probably change once LabVIEW's own way of styling panels has been looked at, and no more time
  goes into it, nor into the project level, until then.
- **Why:** the person who programs sees the panels in the style they like, the program they ship can have a look of
  its own, and one window can still differ. Plain keeps every control usable in every style, even before a style
  draws it.

### Decision

1. **Who chooses, by priority: window > project > editor.**
   - **Editor:** the programmer's own preference, kept in their settings and never in a VI. It is the default for
     every panel they open.
   - **Project:** an alternative style for a whole project. A built executable uses the project's style if there is
     one, otherwise the editor's.
   - **Window:** one VI can carry its own style, which wins over the other two.
2. **The stylesheet goes with its file, as in Angular:** it has the same name next to it. `Oven Controller.sdg` +
   `Oven Controller.css` styles that window; `My Project.sdproj` + `My Project.css` styles the project. Nothing is
   referenced from inside the `.sdg`, so **its format does not change** (no version 2, DT-055). The `.css` is edited
   with any editor and versioned with the VI.
3. **Plain is the mother template.** Every control has a Plain version: plain HTML with the public classes
   (DT-056 §7) and a minimal CSS that makes it usable. A style is loaded on top of `plain.css` and only redefines
   what it wants; **a control a style does not draw shows as Plain**. A new control works in every style from the day
   it exists.
4. **Styles shipped:** **Plain**, **Solder** (the default of the releases) and **Solder Night** (dark, to show how a
   general template works). The dark limit of DT-056 §5 is for the editor's theme, not for panel styles.
5. **Old School is also a panel style:** LabVIEW's controls, as now. It is the default in development, so the
   clone can still be compared with LabVIEW.
   *Amended on 2026-10-17:* Old School is **a CSS sheet over Plain like the others** (`panel-styles/old-school.css`),
   not a drawing of its own. The editor draws every panel one way only, the Plain HTML; Old School's sheet gives it
   LabVIEW's look, pixel for pixel the same as the drawing it replaces. Where that look is an illustration CSS does
   not draw (the gradients of a Boolean, the incrementer's capsule, the check of an error's status), the sheet takes
   it as SVG images that go with the style, as any user's style may. **Why:** two drawings drift apart and every new
   control would have to be made twice; and if Old School, the hardest look, is reachable from Plain's markup, that
   markup is complete for any style.
6. **Until Tools ▸ Options exists**, the editor's style is chosen with the environment variable
   `SOLDER_PANEL_STYLE` (`old-school`, `plain`, `solder`, `solder-night`, `gummy`), like `SOLDER_THEME` (DT-056 §6).
   *Amended on 2026-12-10, with the developer:* **Gummy** (`panel-styles/gummy.css`) is a sample style, never a
   default, that dresses every control as a jelly sweet, graphs included, to show how far a sheet over Plain goes. A
   style may animate (`@keyframes`, named `sd-…` so it never takes an editor animation's name); motion tied to a state
   runs once when the state changes, because the editor morphs the DOM. Sounds and scripts stay out: a style is CSS.
   A style may bring its own fonts (`@font-face`, family named `Solder …`, the file and its licence next to the sheet,
   never from the network): Gummy brings Fredoka and Nunito (SIL OFL, from github.com/google/fonts).
   *Amended on 2026-12-10 again, with the developer: the style is chosen in Tools ▸ Options, and a release may feature
   a joke.*
   - **Where:** Tools ▸ Options ▸ Front Panel, as a group "Panel Style" of Solder's own, right after LabVIEW's "Control
     Style for New OVIs" (which stays greyed: Solder has one palette). Measured: labview-captures/reports/
     2026-12-10-tools-options.md. OK applies it to every open window at once, with no restart.
   - **Kept** in the application's preferences file (`userData/preferences.json`, `electron/preferences-file.mjs`, one
     owner for the docked view's keys and this one). A preference is written only when a style is chosen.
   - **Order:** `SOLDER_PANEL_STYLE` (development) > the preference > the default.
   - **Featured style:** now and then a release shows a sample style to whoever has not chosen one, as a joke that shows
     what styles can do, for one release or a few; then the default goes back to Solder. `FEATURED_PANEL_STYLE` in
     `front-panel/panel-style.mjs` names it (null when no joke is on). The first was Gummy, in 0.16 only; 0.17 is back
     to Solder. A chosen style is always kept, so the joke never overrides anyone.
7. **First the editor and window levels.** The project level waits for projects (`.sdproj`) and the executable for
   the application builder; this decision already fixes how they will take part.
8. **The look follows the pattern of the mockup**: a quiet base with color only for meaning, depth on what is
   touched and flat on what is read, values as arcs or fills, numbers in monospace with tabular figures, hairline
   rings instead of borders, controls raised and indicators recessed (LabVIEW's white control and grey indicator,
   said with depth), and light as feedback.
   *Amended on 2026-10-17, when the Solder and Solder Night sheets were written (`panel-styles/solder.css` and
   `solder-night.css`), with the developer:*
   - **The panel style paints the canvas too** (it is the `.sd-panel` itself): Solder a warm `#f6f5f1`, Solder Night
     `#121418`, with the editor's 12 px grid as dots of the style's color, hidden in Run mode as the grid is.
     Otherwise Solder Night would put dark controls on the theme's light grey.
   - **Values in the interface font with tabular figures**, not monospace: the figures do not jump and still fit
     LabVIEW's 55 px field ("98765,4" in a 12 px monospace touches its edge).
   - **ISA-101 colors:** the normal state is neutral and only an alarm is red. "No error" is a grey light and an
     error a glowing red one; a lit LED takes the orange accent and glows, as in the mockup.
   - **A halo on the field being typed**, through a new public state class `.sd-editing` on the object
     (DT-056 §7), next to the editor's own `editando-valor`; array elements already had it.
   - **Solder Night is Solder's rules with other tokens:** its sheet `@import`s `solder.css` and redefines only
     the tokens, so a style that only changes colors is a list of tokens. A user's style may import a shipped one
     the same way.
   - Not taken from the mockup, because the markup has no part for it: the area filled under a chart's plot.
9. **How the HTML panel is built** (decided on 2026-10-17, before writing it):
   - **A style changes neither sizes nor the place of terminals.** Every object of an HTML style takes exactly the
     box it takes in Old School (`cajaObjeto` in `front-panel.mjs`), so labels, clicks, selection and the connector
     pane are the same in every style; the style draws inside that box. The larger boxes of the mockup are only
     illustration.
   - **Typing stays in the editor's model.** The text and the caret of a field are drawn by `front-panel.mjs` as in
     Old School, so editing, Enter, Esc and undo behave the same in every style. The HTML carries ARIA roles
     (`button`, `switch`, `radio`) but no native `button`, `input` or `select`, which would take the keyboard
     focus away from the editor.
   - **The label stays a separate object** that moves and is edited as in LabVIEW. It gets the class `.sd-label`, and
     the object carries its text in `data-label`.
   - **Plain covers every control that exists** from its first step (numeric and enum, string, the Booleans, error
     in and out, arrays and the three graphs). *Amended on 2026-10-17 (§5):* it is the only drawing, so there is
     nothing to fall back on.
   - **The window's style** is read by the main process from `<VI name>.css` next to the VI's file
     (`editor/electron/window-style.mjs`, `companionStylesheetPath` in `ovi-paths.mjs`) and put by the page in a
     `<style>` after every other sheet (`front-panel/window-stylesheet.mjs`), so with the same specificity it wins.
     The folder is watched: creating, changing or deleting the file shows at once, and Save As to another folder
     takes the style found there. An unsaved VI has none.
   - The style reaches the window as a parameter of its URL; `plain.css` is always loaded, with the chosen style's
     sheet after it, and every rule of a panel style lives under `.sd-panel`, so it never touches the editor.
   - *Added on 2026-10-17 (§5):* **the markup carries every part a style may draw, ornament included.** What is only
     ornament in Plain (the bevel of a field, the body of an incrementer, the shine of an LED, the radix of a
     numeric, the scrollbar of a string or of an error's source, the pieces of a graph's frame) is an element with
     its own class and `aria-hidden`, hidden by `plain.css` and shown by the style that wants it. Those classes are
     part of the public API (DT-056 §7). The geometry of every part comes from the box measured in LabVIEW, so a
     style places it with CSS, not with markup of its own.
   - *Added on 2026-10-17 (§5):* **Old School's illustrations are SVG files of the style**, in
     `editor/src/panel-styles/old-school/`, which `old-school.css` takes as background images. They are generated by
     a script from the drawings of `glyphs.mjs`, which the palette and the diagram's terminals still use, and a test
     fails when a file differs from what the script writes, so the two never drift. Each one is adopted only if it
     gives the same pixels as the inline SVG it replaces; one that does not is drawn inline in the markup instead,
     with its colors in the sheet, and the reason is written next to it.
   - *Added on 2026-10-17 (§5):* **Old School is migrated control by control.** Each kind moves to Plain's markup
     with its Old School look in `old-school.css` only when a pixel diff against the old drawing shows zero changed
     pixels in every state of a fixture VI (each kind as control and indicator, on and off, empty, selected, being
     typed into, with data). Until the last kind moves, the old drawing stays for the kinds not yet migrated; then
     the old drawing and the switch between drawings are deleted.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A window's style wins over the editor's, and follows its file on disk | `test/editor/window-style.test.mjs` (the companion path, reading, watching creation, change and deletion, the `<style>` kept last) and the editor under Xvfb: written, edited and deleted while open, Save As to another folder, two VIs each with its own (`labview-captures/reports/2026-10-17-window-style.md`) | Verified 2026-10-17 |
| The project's style sits between the window's and the editor's | a test of the order of the sheets, when projects exist | **Unverified**: projects are not done |
| A control a style does not draw shows as Plain | `test/editor/panel-styles.test.mjs`: every kind an HTML panel draws has rules in `plain.css`, and every rule lives under `.sd-panel` | Verified 2026-10-17 |
| A style changes neither sizes nor terminals | `test/editor/panel-styles.test.mjs`: every object of an HTML panel has its Old School box, and keeps the editor's hooks | Verified 2026-10-17 |
| Old School over Plain looks exactly like the drawing it replaces | `scripts/panel-pixels/compare.sh`: a pixel diff of a fixture with every kind and state, the commit before as BEFORE; then the real editor under Xvfb (`labview-captures/reports/2026-10-17-panel-old-school-numeric.md`) | Verified 2026-10-17 for every kind, the last check after the old drawing was deleted (`2026-10-17-panel-old-school-final.md`) |
| Old School's SVG files match the drawings of `glyphs.mjs` | `test/editor/panel-styles.test.mjs`: every file equals what `old-school-art.mjs` writes, and every file `old-school.css` takes exists | Verified 2026-10-17 |
| The editor has one panel drawing | `test/editor/panel-styles.test.mjs`: every panel style, Old School included, draws the same markup (only the sheets differ) | Verified 2026-10-17 |
| Every ornament part is hidden in Plain | `test/editor/panel-styles.test.mjs`: every class of `ORNAMENT_CLASSES` has a `display: none` rule in `plain.css`, and the markup hides no other part | Verified 2026-10-17 |
| Solder and Solder Night are registered and every sheet a style imports exists | `test/editor/panel-styles.test.mjs`: every `stylesheet` of `PANEL_STYLES` and every `@import` in it is a file of `panel-styles/`; every rule lives under `.sd-panel` | Verified 2026-10-17 |
| Solder and Solder Night dress every kind (numeric, enum, string, Booleans, error clusters, arrays, graphs) | the fixture of `scripts/panel-pixels/render.mjs` rendered in both styles, and the three examples in the real editor (`labview-captures/reports/2026-10-17-panel-solder.md`), seen by the developer | Seen 2026-10-17; no test fails if a kind loses its look |
| Writing Solder's sheets left Old School unchanged | `scripts/panel-pixels/compare.sh` against b58c735: identical in every scene | Verified 2026-10-17 |
| The `.sdg` does not change | the format tests (`test/end-to-end/format-versions.test.mjs`) stay green | Holds today; to recheck when styles are implemented |


## DT-059

**Solder opens LabVIEW's `.vi` files itself, without LabVIEW installed.**

- **Status:** Accepted on 2026-10-17 by the developer, as a goal. When it is done, and in which order against the
  plan, is not decided yet; nothing is built for it now.
- **Why:** whoever comes from LabVIEW has programs already written. Being able to open them is what makes moving to
  Solder possible, and it is the natural end of cloning LabVIEW one to one (DT-035).

### Decision

1. **Solder reads a `.vi` directly**: its own reader of LabVIEW's binary format, in JavaScript like the rest of
   the core. A route that needs LabVIEW installed (exporting through VI Scripting) is not the product; it may be a
   tool for us.
2. **What opens is converted to Solder's model**, and saved as `.sdg`. A node or control Solder does not do yet
   opens greyed and says why, as everything not done does (DT-035), instead of refusing the file.
3. **Nothing of NI is copied** (rule 3): the reader is written from what the files contain, and the test files are
   VIs we build ourselves in the virtual machine, never NI's.

### Open points

- Which LabVIEW versions are read (2026 Q3 first is the obvious start), and whether Solder ever writes a `.vi`.
- The legal check of reading a closed format for interoperability (in the EU, Directive 2009/24/EC art. 6),
  before the work starts.
- How it is verified: LabVIEW in the virtual machine can describe the same VI in text (VI Scripting, the
  `Solder Probe.vi` family of 2026-10-17), which gives the expected result for every test file.

### Verification

| Statement | What fails if it is broken | Status |
|---|---|---|
| Solder opens a `.vi` | nothing yet | Unverified: not started |

## DT-060

**An array is born without an element type, and its element gives it one.**

- **Status:** Accepted on 2026-10-18 by the developer, after the measurements of
  `labview-captures/reports/2026-10-18-array-typing-stage1.md` and `-stage2.md`.
- **Complements:** [DT-044](#dt-044) (the type of an array), [DT-035](#dt-035).

### How LabVIEW does it (measured in LabVIEW 2026 Q3)

1. A new Array on the panel and a new Array Constant on the diagram are **empty shells**: they have no element,
   their type is "1D array of void", and the VI is broken ("Control contains no elements and is undefined",
   "Constant has undefined type").
2. The type comes **only from the element dropped inside**: a control, indicator or constant. On the panel the
   element also decides whether the array is a control or an indicator.
3. An empty array **never adapts to a wire**: wired to a typed array the wire breaks (source "1D array of void");
   wired to a polymorphic input such as Array Size, that node has a bad terminal.
4. Changing the element (Replace, Representation, dragging it out) retypes the whole array and keeps its wires,
   which break if the types no longer match.

### Decision

1. **The element type `"void"`** (`VOID` in `core/model/types.mjs`) is the element of an empty array:
   `{ "array": "void" }`. It is valid only as an array's element and only on `arr-const`, `arr-control` and
   `arr-indicator`; it never reaches the compiler, because a VI that carries it is not runnable.
2. **The palette's Array and Array Constant place `{ "array": "void" }`.** `.sdg` files written before this keep
   their `{ "array": "number" }` and open the same: there is nothing to migrate.
3. **Nothing infers a type from a wire.** A void array wired to a typed input breaks the wire; wired to an input
   that takes any array, the node has a bad terminal.

### Verification

| Statement | What fails if it is broken | Status |
|---|---|---|
| A void array breaks the VI with LabVIEW's errors | `test/core/array-typing.test.mjs`, `test/editor/error-list.test.mjs` | Verified |
| The palette places empty arrays; an element dropped inside types them; Representation and Change to Indicator on the element retype the whole array; dragging a constant's element out empties it, and so do dragging out, Cut and Delete of a panel array's element (reports/2026-10-23-array-remove-element.md) | `test/editor/front-panel.test.mjs`, `test/editor/diagram-editing.test.mjs`, `test/editor/labview-inventory.test.mjs` | Verified (Replace ▸ is a placeholder) |

## DT-061

**One scheduler of our own decides which clump runs next; how a clump is suspended depends on the host.**

- **Status:** Accepted on 2026-10-23 by the developer. §3 (one clump at a time) and §8 (the same order in every host)
  amended by [DT-063](#dt-063) on 2026-10-24: a pool of threads over one shared memory, with the exact order as the
  N = 1 mode.
- **How it was decided:** issue [anlaco/solder#1](https://github.com/anlaco/solder/issues/1) opened the question. The
  developer called a council of five independent voices: four fresh sessions with no context, plus the main session,
  which wrote its idea down before reading theirs. The four sessions proposed the same idea (A, below), and the main
  session a different one (B). The vote gave A 44 points and B 25. Two spikes then checked A's assumptions
  (see "What was measured").
- **Complements:** [DT-039](#dt-039) (the VI runs in the page's WASM engine), [DT-040](#dt-040) (clumps with JSPI),
  [DT-041](#dt-041) (the iteration budget and `tiempo.ceder`), [DT-045](#dt-045) (subVIs that wait their turn),
  [DT-047](#dt-047) (the debugger). It does not change the `.sdg` or what a VI computes.

### Context

Today the host's event loop is the scheduler: every suspending import (`ceder`, `esperar`, `esperar_multiplo`,
`entrar_subvi`, `correr_plan`, `correr_subvi`, the two error dialogs, `dep.nodo`) builds its own promise and its own
host callback (`setTimeout`, `setImmediate`, a `MessageChannel`, a worker message). The order in which clumps resume
is therefore decided by Node, Chromium and the operating system's timers. Issue #1 is that class of bug: on Windows,
two waits that end together ran in one task, two clumps yielded through one shared `MessageChannel`, and one of them
was never woken again. The fix for 0.4.x (`core/runtime/turn-yielder.mjs`, a queue of waiting yields) repairs that one
import; the others still depend on the host's order.

### Decision

1. **One scheduler per Run is the only thing that resumes a clump.** Every suspending import parks the clump that is
   running with a typed reason (`yield`, `timer(deadline)`, `subvi-turn(plan)`, `join(subplan)`, `dialog(id)`,
   `debug-pause`, later `io(handle)`) and nothing else may wake it.
2. **The order is ours, never the host's.** A ready queue in order of arrival; a timer queue ordered by
   (deadline, sequence number); a FIFO queue for each non-reentrant subVI; an inbox for what comes from outside
   (control changes, Abort, dialog answers, debugger commands), read only at the start of a turn. Ties are broken by
   a monotonic sequence number.
3. **One clump runs at a time.** The scheduler resumes one, waits until it parks again or ends, and only then picks
   the next. The iteration budget of DT-041 is kept **per clump**, not shared by all of them as today
   (`presupuesto`, `ultimaLlamada`, `ultimaCesion`).
4. **The host gives three things only:** the time, one timer for the earliest deadline, and "run the next turn".
   The panel's writes are sent at the end of each turn, before a dialog and at the end of the Run, not on a timer of
   their own.
5. **Abort and deadlock are states of the scheduler.** Abort rejects every parked clump, clears the timers and
   answers the open dialogs. If clumps are still alive while none is ready, no timer is pending and nothing is
   expected from outside, the Run ends with an error that names the parked clumps and why they wait. The fault of
   issue #1 would have been that error, not a VI that never finishes. The editor keeps `worker.terminate()` as a
   last resort when Abort gets no answer.
6. **A simulated clock for tests:** the same scheduler runs with a clock that jumps to the next deadline, so an
   interleaving of parallel waits is checked exactly and in microseconds.
7. **How a clump is suspended depends on the host, behind the scheduler's interface** "resume clump *i* and say why
   it parked":
   - in a JavaScript host (the editor's worker, the command line, the tests), **JSPI**, as today: the compiled
     WebAssembly does not change;
   - in the Rust hardware host, the **continuations of WebAssembly's stack-switching proposal**: each clump is a
     continuation (`cont.new`) that parks with `suspend`, and the module exports a `resume` that runs one clump until
     it parks and returns the reason. The compiler changes only the calls to suspending imports and the entry of each
     clump. These are not state machines: the engine keeps the stack;
   - when V8 ships stack switching, the JavaScript host may move to it too, and there is one mechanism everywhere.
8. **The same semantics in every host:** reference traces shared by all the schedulers (the same VI and the same
   instants must give the same order of resumes).

### Rejected

- **Leaving the event loop as the scheduler and fixing each import:** fixes issue #1, but every new suspending
  feature (queues, notifiers, events, hardware I/O) brings its own ordering bug, and nothing is testable exactly.
- **Compiling every clump to a resumable state machine, with the scheduler inside the module (idea B):** it is as
  deterministic as A (determinism comes from owning the scheduler, not from where it lives); its one advantage, not
  depending on JSPI, is given by stack switching without transforming every structure. DT-040 had already turned down
  this option.
- **Threads, a worker for each loop, shared memory:** real parallelism, but non-deterministic by nature, with
  COOP/COEP and locks on the data of several clumps.

### What was measured (2026-10-23)

1. **JSPI without a flag in Node:** `WebAssembly.Suspending` and `WebAssembly.promising` exist with no flag in Node
   24.22.1 (the current LTS) and 26.12.1, and the diagram of issue #1 gives the right values in both. Node 24.19
   still needs `--experimental-wasm-jspi`, and **Node 26 refuses to start with it** (`bad option`), so `npm test` and
   the documented command line do not run on Node 26 today.
2. **wasmtime 50, two clumps of one instance suspended at once with `call_async`:** it does not compile
   (`E0499: cannot borrow store as mutable more than once`). A call takes the `Store` for itself until it ends, so
   the Rust host cannot do what JSPI does.
3. **wasmtime 50 with stack switching** (`wasm_stack_switching`): two loops of 1000 ms and 500 ms as continuations of
   one instance, resumed by a scheduler in Rust with synchronous calls only, give 3 and 3 iterations in 3000 ms, and
   the tie at 1000 ms is resumed in the fixed order (deadline, then sequence).
4. **The same module in V8 (Node 26.12.1):** it needs `--experimental-wasm-wasmfx`, and with it Node stops with an
   internal compiler error (`Check failed`). In V8 stack switching is not ready yet.

The spikes were run outside the repository and are not kept: items 2–4 have no test here yet.

### Verification

| Statement | What fails if it is broken | Status |
|---|---|---|
| Two turns asked for at once through the `MessageChannel` both run, in order, and two waits that end together both wake (issue #1) | `test/core/scheduler.test.mjs` (the real host) | Verified |
| The scheduler alone resumes clumps, in order of (deadline, sequence), with one clump running at a time | `test/core/scheduler.test.mjs` | Verified in the scheduler, which runs every clump of a Run since 2026-10-24 |
| A Run whose clumps can no longer be woken ends with an error naming them | `test/core/scheduler.test.mjs` | Verified in the scheduler, which runs every clump of a Run since 2026-10-24 |
| The same VI and instants give the same order of resumes in every host | `test/end-to-end/reference-traces.test.mjs` | Verified in the JavaScript host; the Rust host does not exist yet |
| JSPI runs with no flag from Node 24.22 on, and Node 26 refuses the flag | Measured on 2026-10-23 (above); `test/end-to-end/command-line.test.mjs` checks that the flag is passed only when the running Node lacks JSPI and that the command line runs a VI that waits from a plain `node` (run on 24.19.0, 24.22.1 and 26.12.1 on 2026-10-23) | Verified on the Node that runs `npm test` |
| wasmtime can keep several clumps of one instance suspended only through stack switching | Measured on 2026-10-23 (above) | Measured, no test |

## DT-062

**Until version 1.0 the beta follows `main`: every release is tagged on `main`, a feature raises MINOR and a fix
raises PATCH. There are no release branches.**

- **Status:** Accepted on 2026-10-23 by the developer. It supersedes [DT-057](#dt-057) until 1.0; §6 and §7 of DT-057
  (what is a fix, when to publish) still hold.
- **Why:** while Solder is a `0.x`, whoever tries the beta should get what `main` does. With DT-057 the two drifted
  apart within a week: `release/0.4` stayed before DT-060 (arrays born empty), so of three fixes made on 2026-10-23 one
  had no bug to fix on the beta and another no longer cherry-picked, while the developer, trying `main`, took it for
  the beta.

### Decision

1. **`main` is the line of development and of releases.** It stays green after every commit. A feature longer than one
   session goes on a short `feature/<short-name>` branch, merged back as soon as it works.
2. **Versions** (`0.MINOR.PATCH-beta`, DT-055): a release that brings any feature raises MINOR and sets PATCH to 0
   (`0.5.0-beta`); a release with fixes only raises PATCH (`0.5.1-beta`). A fix comes with a test that fails without it.
3. **A release is made on `main`:** raise the version in `package.json` and `CHANGELOG.md`, `npm test`, tag
   `v0.<MINOR>.<PATCH>-beta` on `main`, `npm run dist`, publish on GitHub as a pre-release. What goes out is told in the
   CHANGELOG's "Unreleased" section, gathered as work lands.
4. **When to publish** is DT-057 §7: a serious fix at once, minor fixes batched, a new MINOR when `main` has a coherent
   set of features tried by hand in the app.
5. **0.4 is no longer maintained:** the branch `release/0.4` was deleted on 2026-10-23, and the tags `v0.4.0-beta` to
   `v0.4.3-beta` keep what was published. There is one line of versions, 0.x, and only the latest beta is supported.
6. **From 1.0 on** the release branches of DT-057 may come back; that is decided then.

### Amendment of 2026-12-26: a serious fix while `main` has features not tried yet

A serious fix that cannot wait (DT-057 §7) when `main` already has features since the last release goes out as a PATCH from the tag of that release: a worktree on the tag, the fix brought from `main` with
`git cherry-pick`, the version, and the new tag there. No branch stays, and the fix is on `main` first. Accepted by the developer for 0.26.1-beta, a security fix.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Every published beta is a tag on `main`, or follows the amendment above | `git merge-base --is-ancestor v<version> main` before publishing | **Unverified**: process, no automatic check |

## DT-063

**A Run uses every core, as LabVIEW does: a pool of workers shares one WebAssembly memory, and the scheduler of
DT-061 hands ready clumps to whichever thread is free. Independent Runs keep separate memories.**

- **Status:** Accepted on 2026-10-24 by the developer. It amends [DT-061](#dt-061) §3 and §8 and reverses the option
  DT-061 rejected ("Threads, a worker for each loop, shared memory"); the rest of DT-061 holds. §8 (stackless
  clumps that resume on any thread), §9 (the scheduler in the shared memory, with work stealing) and §10 (the panel
  as a transfer buffer in the shared memory) accepted on 2026-10-25; they retire JSPI (DT-061 §1, §7) and replace
  DT-061 §4. §10's phase-fair lock and §11 (a persistent pool in the editor) accepted the same day.
- **Why:** the developer's rule for technical choices (2026-10-24): **what brings Solder closest to LabVIEW and is the
  most powerful, never the easiest.** LabVIEW runs the clumps of a VI on the threads of its execution systems, so two
  independent loops that only compute use two cores; with one clump at a time Solder would be up to N times slower on
  N cores for that kind of program. DT-061 chose determinism over parallelism; this decision chooses LabVIEW's
  capability and keeps determinism as a mode.
- **Complements:** [DT-039](#dt-039) (the VI runs in the page's WASM engine), [DT-040](#dt-040) (clumps),
  [DT-042](#dt-042) (the data space in linear memory), [DT-045](#dt-045) (non-reentrant subVIs), [DT-061](#dt-061).
  It does not change the `.sdg` or what a VI computes.

### Decision

1. **A pool of N workers per Run, one shared memory.** The compiled module declares its memory `shared`; every worker
   of the pool instantiates the same module over that memory. The scheduler of DT-061 keeps its queues, its typed
   park reasons, its inbox, Abort and deadlock as states, and its simulated clock; what changes is that it resumes a
   ready clump on **any free thread** instead of one clump at a time. The iteration budget stays per clump.
2. **What the compiler adds:** a stack of its own for each thread; the dependency counters of the clumps updated with
   atomics, so a clump starts only when every wire it reads has been written; and a lock for what LabVIEW also
   serializes — a non-reentrant subVI (its FIFO of DT-061 §2 becomes a lock shared by the threads), global variables,
   and later queues, notifiers and functional globals.
   *Done on 2026-10-25, in three parts (plan step 7, parts 1–3).* (1) A value that one clump writes and another reads
   crosses through a cell of the data space instead of a WebAssembly global, since each instance of the module (each
   thread) has globals of its own; the only globals left are each thread's: `parking`, `resumeValue`, the clump and
   the thread it runs (`test/core/thread-pool.test.mjs`). (2) The module imports its memory (`env.memory`, shared, at
   most 65536 pages: wasm32's whole space, the limit a VI already had, which costs only address space) and its data
   is passive, written once per Run by the exported `initialize`, so a thread that instantiates the module later does
   not write it again; the encoder emits the atomics of the threads proposal; the heap's `asignar` and `liberar` take
   a lock in the memory (`lock`/`unlock`, Drepper's three-state mutex: spins on `cmpxchg`, sleeps on
   `memory.atomic.wait32`), checked by four threads allocating and freeing at once (without the lock they corrupt
   the free list). No stack in the memory is needed: a parked clump's state is in its frame (§8), and each thread's
   WebAssembly stack is its own. (3) The scheduler is in the module (§9).
3. **Why shared memory is safe here.** The WebAssembly sandbox is not broken: the threads share the memory of their
   own program, and nothing outside it is reachable except through our imports. The security risk of
   `SharedArrayBuffer` is Spectre (a precise timer that can read other data of the same process), which is why it
   needs cross-origin isolation: the editor's window that runs VIs is served with COOP/COEP, and it loads no
   third-party content. *Done on 2026-10-25:* every response of the editor's `solder://` scheme carries
   `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`; Chromium gives a
   shared memory only to an isolated page, so this came with part 2 (checked in the editor under Xvfb:
   `crossOriginIsolated` true, and a VI runs). The real risk is data races; dataflow removes most of them by construction (a wire has one
   writer, and its readers start after it), and the locks of §2 cover the rest, as in LabVIEW.
4. **Determinism is a mode, not the rule.** With N = 1 the order of resumes is exact, and the reference traces of
   DT-061 §8 check it in every host. With N > 1 the order between independent branches is free, as in LabVIEW, and
   the traces check the dataflow constraints (who may start before whom) and the results, not the order.
5. **Where memories are separate.** One shared memory per Run (a top-level VI with all its subVIs). Two Runs that
   are independent each have their own memory, so a fault in one cannot corrupt the other; later, code not
   compiled by Solder (third-party libraries or plugins) runs in its own memory too. Within a Run there is no mix of
   private and shared memory: WebAssembly shares a whole memory or none, wires cross branches all the time and
   copying them between memories would lose what this decision is for, and mixing gains no security (one shared
   memory already needs cross-origin isolation for the whole process).
6. **In the Rust hardware host:** wasmtime with shared memory and one thread per worker, each with the stack-switching
   continuations of DT-061 §7.
7. **Measured in LabVIEW before N and the dispatch policy are fixed** (rule 2): how many threads each execution
   system has and what decides it, how two loops that only compute are spread over the cores, how a reentrant subVI
   called from parallel branches runs, and what the user can set (execution system and priority of a VI).

8. **A parked clump resumes on any thread: clumps are compiled stackless** (decided by the developer on 2026-10-25,
   after the measurements of 2026-10-25 below). A clump that can park is emitted as a resumable function: at each
   point where it may park (yield, Wait, Wait Until Next ms Multiple, a subplan, a subVI's turn or call, a dialog,
   the debugger) it saves its live locals and a resume point into a frame in the data space and returns to the
   scheduler; called again on any thread, it restores them and goes on from that point. Every function on the way
   (the clump, the subVIs it calls) does the same, so a Wait deep inside a subVI parks the whole chain. The frames
   live in the shared memory, so no state belongs to a thread. This replaces JSPI, whose suspended stacks belong to
   the worker that suspended them and cannot move; the Rust host then needs no stack switching (DT-061 §7). Order of
   work: first on the single-threaded runtime of today, with every existing test and the reference traces as the
   check; then the pool, which then pins nothing.
   *Done on 2026-10-25 on the single-threaded runtime* (`core/compiler/stackless.mjs`, applied to every function of a
   module in `assemble`). A suspending import answers at once or leaves the promise of its answer and raises the
   module's exported global `parking`; the clump stores the locals still read after that point (a liveness
   analysis) and the point's number into its frame, and returns; its runner waits for the answer, puts it in the
   global `resumeValue` and calls the clump again. Each function has a rewinding copy (every statement before a park
   point guarded, a structure entered only if the point is inside it, an `if` taking the branch that holds it, a
   loop rewound for the one iteration it parked in) and running copies that are the original code with a check of
   `parking` after each call that may park, leaving through one exit outside every loop. A function with debugger
   hooks has two running copies, with and without them, and takes the one the debug flag asks for when it starts or
   resumes: turning debugging on reaches a running loop at its next yield (~8 ms), where it reached the next node
   before. The frames are cleared at the start of every Run, since the memory a VI keeps between Runs (DT-045)
   holds them too. JSPI is gone from the runtime, the command line and `npm test`.
9. **The scheduler lives in the shared memory and its threads steal work** (decided by the developer on 2026-10-25).
   Each thread has its own deque of ready clumps: a clump that ends decrements its dependents' counters with atomics,
   pushes the ones that reach zero onto its own deque and takes the newest next (its inputs are still in that core's
   cache); a thread with nothing to do steals the oldest from another's deque. The timers are a heap in the shared
   memory ordered by (deadline, sequence), and a thread with nothing to do sleeps with `memory.atomic.wait32` until
   the earliest deadline or a notify. Abort is a flag in the memory that every clump reads at its park points. A
   deadlock is every thread asleep with no deadline and nothing waited for from outside. Each worker's loop (take a
   clump, `call_indirect` it, read how it returned) is WebAssembly, so passing from one clump to the next never
   crosses into JavaScript. Only the outside world stays in JavaScript: one coordinating thread takes the editor's
   messages (the panel, a dialog's answer, Abort) and writes them into the memory. With N = 1 the ready queue is FIFO,
   so the order of resumes and the reference traces stay as they are. `core/runtime/scheduler.mjs` is kept as the
   reference model: on the virtual clock with N = 1 the WebAssembly scheduler must give exactly its trace.
   This replaces the per-Run scheduler of DT-061 §1 as the thing that runs clumps; its rules (one order of our own,
   typed park reasons, deadline and sequence, Abort and deadlock as states) hold.
   *Done on 2026-10-25* (`core/compiler/pool-scheduler.mjs`, in every module after the memory functions). A header
   at a fixed address (`SCHEDULER`) points to the module's tables: a record per clump (the wires it still waits
   for, its state, why it parked, the value it resumes with, its deadline, its group, its dependents, its budget of
   iterations), a record per group (group 0 is the top-level VI, group p + 1 is plan p: a subplan or a subVI that
   waits), the timer heap, a lock with a FIFO of waiters per group, and one Chase–Lev deque per thread plus one for
   the coordinator, allocated on the heap the first Run and kept with the memory. Clumps are called through a table
   with `call_indirect`. A clump's state goes IDLE → READY → RUNNING → PARKED → READY … → ENDED; a clump woken while
   it is still returning from its park (another thread ended its subplan, left the subVI it waits for, or the
   coordinator answered) goes to WAKE_PENDING, and its thread makes it ready once it has returned, so no clump
   resumes before its state is saved. The waits, the yields of a loop, subplans and a subVI's turn are functions of
   the module (park primitives, `stackless.mjs`); only the dialogs and the debugger park through JavaScript
   (`park_external`, `wake_external`). Two clocks are imported: `ahora`, the Run's clock for timers (virtual in the
   reference traces), and `reloj_real`, for the budget of a loop, as before. `run_thread(thread, blocking)` has
   two modes. Not blocking, as one thread in the runtime today: it runs one clump and returns, and JavaScript drives
   the turns as the reference model does (the panel's writes at each turn, Abort and answers read between turns);
   the reference traces, written from the model, pass unchanged. Blocking, as a thread of a pool: it takes the
   newest clump of its own deque, steals the oldest of another's, and sleeps on `memory.atomic.wait32` until a
   push, a new earliest deadline or the end of the Run; a deadlock is every thread idle with nothing ready, no timer
   and nobody outside to answer. Checked with up to 16 real threads (`test/core/thread-pool.test.mjs`): parallel
   loops whose every iteration starts a subplan and parks twice give every write exactly once, 30 times in a row;
   a non-reentrant functional global called from six parallel loops on six threads counts every call (with its
   lock broken the threads end in deadlock); and two loops that only compute take 450 ms on two threads against
   790 ms on one (the rest is starting the workers). A compute loop runs as fast as before (3.71 ns an
   iteration). The runtime still runs every Run on one thread: the pool needs the panel in the memory (§10) first,
   and then N threads (plan step 7, parts 4 and 5). Threads of a pool must share one clock origin
   (`performance.timeOrigin + performance.now()`), since each worker's `performance.now()` starts at its own.
10. **The panel lives in the shared memory, as LabVIEW's transfer buffer** (decided by the developer on 2026-10-25:
    "what is closest to LabVIEW"). A worker of the pool never receives a message during a Run (its loop is
    WebAssembly, and it sleeps in `memory.atomic.wait32`), so control values cannot be copied to each worker; they
    are in the memory, and the coordinator writes there what the editor sends.
    - **A control, a local variable of it:** a scalar (Boolean, integer, SGL, DBL as its 64 bits) is written and read
      with one atomic store and load; WebAssembly's atomics are sequentially consistent, so no thread reads an older
      value after a newer one, as measured in LabVIEW. A string, array or cluster has a lock of its own: a writer takes
      it, puts the new block, frees the old one and lets go; a reader takes it and **copies** the value, as NI says a
      local variable copies its data. The lock spins briefly, then sleeps. LabVIEW protects large values too (measured on 2026-10-25,
      below, case 8): a reader never sees a torn array or string of 10⁶ elements, so the lock per control stays. A
      reader that never waits slows LabVIEW's writer 35–100 times for a string (case 8): its lock takes no turns.
      **Solder's is a phase-fair reader-writer lock** (decided by the developer on 2026-10-25: "the most powerful";
      Brandenburg and Anderson, "Spin-Based Reader-Writer Synchronization for Multiprocessor Real-Time Systems",
      2010): any number of readers copy at once, a writer that arrives makes the new readers wait until it has
      written, and after each write the readers that were waiting go in before the next writer. Neither readers nor
      writers starve, and several loops that read one large control copy it in parallel. The values are the same as
      in LabVIEW (never torn); only the pace differs, where LabVIEW's writer is held back. Rejected: the mutex of the
      heap, which takes no turns (LabVIEW's pace, writers starved and readers one at a time), and a ticket lock
      (turns, but readers still one at a time and a wake-up at every hand-over).
    - **A Latch:** read with an atomic exchange that leaves FALSE, so only one reader sees TRUE; the release goes to the
      editor as an indicator write does.
    - **An indicator:** a cell with its last value and a version counter; the diagram writes it and never waits
      (LabVIEW's default, Synchronous Display off). The coordinator walks the cells at the display's pace and sends the
      editor only what changed; values written faster than that are skipped, as in LabVIEW.
    - **A chart:** a ring in the shared memory of the chart's history length (1024 by default), written by the diagram;
      the coordinator sends what is new since its last pass. When the VI writes more than the history holds between two
      passes the oldest are lost, which is what LabVIEW's history does.
    - **Synchronous Display and the Value property** (when they are done): the clump parks waiting for the editor to
      confirm the drawing, on purpose slower than a local variable, as LabVIEW is (≈ 100–277 µs a write against
      ≤ 0.2 µs).
    This replaces DT-061 §4 (the panel's writes sent at the end of each turn): with threads there is no turn of the
    whole Run.
    *Done on 2026-10-25 (plan step 7, part 4;* `core/compiler/panel-memory.mjs`*).* Every control and indicator of the
    top-level VI has a record in the data space: the lock (`read_lock`/`write_lock`, linear-memory.mjs), a count of
    writes, a count of a Latch's releases and the value (8 bytes for a scalar, a handle, or the cluster in place); a
    chart's record holds a ring of its history length instead of one value. The panel imports are gone. The diagram
    writes an indicator and never waits: a scalar is one atomic store and its count goes up, a string, array or
    cluster is copied in under the write lock, a chart writes the next slot of its ring. It reads a control with one
    atomic load, a Latch with an atomic exchange that leaves FALSE (counting the release), and a string, array or
    cluster by copying it under the read lock. The runtime, which is the coordinator, passes over the panel at the
    end of each turn, before a dialog or the debugger shows something and when the Run ends: it reports each
    indicator whose count changed with its last value, every write a chart's ring still holds, and each Latch
    released; at the start of each turn it writes into the records the controls the caller changed. Values
    written faster than the passes are skipped, as in LabVIEW (`test/editor/graphs.test.mjs`: 3000 writes in one
    turn reach a chart of history 100 as the last 100, and an indicator as its last value). Four threads read
    four 100,000-element array controls 3000 times each while the coordinator rewrites them: no read torn (16–17
    per loop with the read lock removed), in `test/core/thread-pool.test.mjs`. The lock is checked on its own with
    four readers and two writers on six threads: never a torn value or a reader beside a writer, readers inside
    together, and nobody starved (a broken lock leaves a thread stuck, and the test ends it after 30 s). Writing an
    indicator 10⁶ times in a loop takes 21 ms (LabVIEW 126–136 ms) and a chart 131 ms. Still missing: Synchronous
    Display and the Value property, and the pass at the display's pace on its own thread, which comes with the pool
    (part 5).

11. **The pool lives as long as the editor, and a built application chooses its threads** (decided by the developer on
    2026-10-25). In the editor the pool's workers are created at the first Run, N of them (one per logical
    processor, as each of LabVIEW's execution systems has: measured on 2026-10-24), and they stay, asleep, between
    Runs; each Run hands them its module and its new memory, so a Run starts at once, as in LabVIEW, whose threads
    exist from the start, and Run Continuously does not pay a start at every round. Measured on the development
    machine (28 logical processors): an idle worker of the editor costs ~4.8 MB (134 MB for 28, on an editor of
    633 MB), one of Node ~10.5 MB; starting one cold, 50–75 ms. The command line runs one Run, so its pool lives as
    long as the Run. A built application (the Application Builder, when it exists) starts its VI once, so its pool
    is created at launch either way, and its number of threads is chosen when it is built, as LabVIEW's
    `threadconfig.vi` sets the threads of each execution system; for a small target, the Rust host (§6) runs the
    pool on native threads, which cost little more than their stacks.
    Rejected: a pool for each Run (simple, nothing alive between Runs, but ~75 ms more at every Run and at every
    round of Run Continuously), and a persistent pool released after a while without Runs (saves the memory while
    nothing runs, but adds creating and destroying it, its races with a Run that arrives then, and the start again
    after a pause).
    **Amendment of 2026-12-25: one set of threads for the whole editor, lent to each Run.** Since the Runs moved to the run process
    ([DT-134](#dt-134)) each open OVI had kept a pool of its own, 28 threads here, and each thread loaded the whole compiler for a few constants: 1.2 to 1.6 GB an OVI, and the engine
    ran out of memory at the fifth one that ran (found trying the 0.23.0 package; in 0.22.1 too). Now (a) what a host needs of the memory map is in `core/compiler/memory-map.ts`, which imports
    nothing that runs, and `test/core/run-thread-imports.test.mjs` keeps the compiler out of the threads; (b) `core/runtime/thread-lender.mjs` lends a Run as many threads as clumps its
    module has, up to the processors, each comes back by itself when it is done, and those of a Run that was killed end. An OVI that is open and does not run costs its session, 24 MB, and
    the first Run takes 0.25 s instead of 2.3. Threads that wait stay for the next Run, as decided above. *Rejected:* a larger limit of memory, which only moves the OVI that fails.
    *Done on 2026-10-25 (plan step 7, part 5).* A thread of the pool (`core/runtime/pool-thread.mjs`, the same in a
    worker of the editor and one of Node) receives, through a new port for each Run, the compiled module and the
    Run's memory, instantiates the module with its own host functions (`createHostFunctions`, over its instance)
    and runs `run_thread` blocking until the Run is over. `ejecutar` with `poolPorts` is the coordinator: it
    prepares the Run, hands every thread the module and the memory, passes over the panel every 16 ms (about one
    frame of the display; LabVIEW's pace is unverified), turns Abort into the memory's abort flag, and shows the
    dialogs the threads ask for: a thread parks the clump that called (`park_external`) and sends the dialog; the
    coordinator answers and wakes the clump onto its own deque. A Run whose debugging is on from the start runs on
    the coordinator's thread, turn by turn, so Highlight Execution keeps one clump at a time; debugging turned on in
    the middle of a pool Run reaches its threads, which read each output's value before the clump goes on and send
    it, and park at each node until the debugger lets it go. The editor's window creates its pool at the first Run
    (`editor/src/window/browser-pool.mjs`, `navigator.hardwareConcurrency` workers) and hands the run worker one
    port per thread; if the run worker has to be ended after an unanswered Abort, the pool goes with it, since its
    threads may still be running that Run. The command line makes a pool for its one Run, `--threads N` (one per
    logical processor by default, as `threadconfig.vi`; 1 gives the exact order). Measured on the development
    machine (28 logical processors, Node 24.19): starting 28 workers of Node costs ~4.5 s of CPU and their first
    Run ~2.3 s more (≈ 0.25 s of wall time), and from then on a Run of a newly compiled VI starts in 5 ms; 28 idle
    threads spend 141 ms of CPU in 2 s of waits against 22 ms on one thread. In the editor the pool adds ~180 MB
    when it is created. Checked by `test/core/pool-runtime.test.mjs` (parallel loops, a non-reentrant subVI that
    keeps counting across pool Runs, Abort and the next Run, a dialog from a thread, a Stop button, debugging
    turned on mid-Run), and by the three examples, which give LabVIEW's values on one thread and on a pool
    (`test/end-to-end/examples.test.mjs`); in the editor under Xvfb, Temperature Monitor runs on the pool, ends on
    LabVIEW's average and is aborted at once.

### What was measured in LabVIEW (2026-10-25): where a clump resumes, and the load it balances

Reports `labview-captures/reports/2026-10-25-thread-resume.md` and `2026-10-25-load-balance.md`; VIs in
`C:\solder-measure\exec-systems\`.

1. **A clump resumes after a Wait on whichever thread is free.** GetCurrentThreadId (Call Library Function Node,
   Run in any thread) read before and after a Wait (ms) 1, 500 iterations, 3 runs: one loop resumed on another
   thread in 7–9 % of the iterations, using 2 threads; four loops in parallel in 13–52 %, all four sharing the same
   3–4 threads. With Wait (ms) 0 or no Wait the thread never changed (1500 iterations each).
2. **Loops of different lifetimes do not slow each other.** Loops of 20 × (≈ 47 ms of computing + Wait 10 ms): 8 in
   parallel 1143 ms; 16 in parallel 1805 ms; 8 of them beside 8 that do only 2 iterations, 1173 ms (the long ones end
   as they do alone). A model of the scheduler with 8 threads gives 1140, 1947 and 1227 ms when a clump resumes on any
   thread, and 1140, 1947 and **1947 ms** when it is pinned to the thread it started on: pinning would make that
   program 66 % slower than LabVIEW.
3. **A loop that only computes yields about every 56 ms.** A loop of Wait (ms) 1 has a mean period of 1.75 ms alone and
   2.53 ms beside 8 compute loops on the 8 threads, with 15–16 periods per run of 55.99–56.06 ms (unverified as a
   quantum). Solder's loops yield every ~8 ms (DT-041).
4. **What JSPI and a worker cost** (Node 24.19, measured on the development machine): a JSPI suspension and resume
   285 ns, 4.2 µs through a turn of the scheduler; a worker 50–75 ms to start cold and ~7 MB. A loop parks at most
   ~1000 times a second, so the cost of parking does not decide the design; balance and memory do.
5. **What handing work between threads costs** (Node 24.19, same machine): a `postMessage` round trip between two
   workers 44 µs; waking a sleeping thread with `Atomics.notify` and its answer 16 µs; an uncontended atomic decrement
   (a dependency counter) 26 ns. A loop whose body has two long branches starts a subplan of 2–3 clumps per
   iteration: at 1 kHz that is ~6000 starts and ends a second, about half a core through a coordinator, nothing
   through counters (§9).
7. **The cost of stackless clumps** (Node 24.19, development machine; a For Loop of 10⁸ iterations of
   x = x·1.0000001 + 0.5 in a DBL shift register, best of 5): with JSPI 3.72 ns an iteration with Allow Debugging
   off and 5.77 ns with it on; stackless with saving every local and guards in the loop, 5.42 and 27.85 ns; with the
   running and rewinding copies, 3.73 and 7.43 ns; with one exit outside the loops, 7.04 ns on; with a running copy
   without the debugger's hooks, **3.72 ns both**. An exit from inside a loop costs ~0.8 ns an iteration even when it
   is never taken, and saving dead locals keeps them alive in the loop.
6. **The panel** (reports `2026-10-25-indicator-chart.md`, `2026-10-25-local-variable.md`): writing an indicator in a
   loop of 10⁶ iterations takes 136 ms with the panel open, 126 ms closed (the diagram does not wait for the drawing);
   Advanced ▸ Synchronous Display exists, off by default, and on it costs ≈ 0.82 ms a write with the panel open. A
   Waveform Chart written 100,000 times in 34 ms holds exactly 0…99,999 in its history (default length 1024; when full,
   the oldest go). One loop writing a local variable of an I32 control 10⁶ times and another reading it in parallel:
   never a decrease in 7.08 M reads, values skipped and repeated; the same with a string control: never a torn or
   foreign value in 1.4 M reads (strings of 3–6 bytes). A write costs ≤ 0.2 µs by local variable and ≈ 100 µs (panel
   closed) to 277 µs (open) by the Value property; Value (Signaling) the same.

8. **A large value read by a local variable while another loop writes it is never torn** (report
   `2026-10-25-torn-large-values.md`; `TornArray.vi`, `TornString.vi`). One loop writes 2000 times a 1D I32 array of 10⁶
   elements all equal to i (Initialize Array) to a local variable; another reads a local variable of it with no wait and
   checks Array Max & Min: 0 torn in 7 runs (~2,560 reads), never an older value after a newer one. The same with a string
   of 10⁶ equal characters: 0 torn in 4 runs (~818,000 reads). Show Buffer Allocations puts a dot on the local read (it
   copies). The reader slows the writer: ~25 % for the array, 35–100 times for the string (0.17 ms a write alone,
   6.5–18.4 ms with the reader, varying ~3× between runs), which looks like a lock on the control's data that a reader
   that never waits keeps taking (mechanism unverified).

### What was measured in LabVIEW (2026-10-24)

In the VM (Xeon E5-2683 v3, 4 physical cores, 8 logical processors), with VIs built for it in
`C:\solder-measure\exec-systems\`; reports `labview-captures/reports/2026-10-24-exec-systems-{a,b,c}.md`.

1. **Threads:** `vi.lib\Utility\sysinfo.llb\threadconfig.vi`, run, shows 5 execution systems (standard,
   instrument I/O, data acquisition, other 1, other 2) × 5 priorities (background, normal, above normal, high, time
   critical), **every cell with as many threads as logical processors** (8). `LabVIEW.ini` has no thread key by default.
2. **VI Properties ▸ Execution** (defaults first): reentrancy Non-reentrant / Shared clone / Preallocated clone;
   priority normal, background, above normal, high, time critical, subroutine; preferred execution system same as
   caller, user interface, standard, instrument I/O, data acquisition, other 1, other 2; Allow debugging ✓, Inline
   subVI ☐, Enable automatic error handling ✓, Run when opened ☐, Suspend when called ☐, Clear indicators when
   called ☐, Auto handle menus at launch ✓.
3. **Compute-only loops run on separate cores:** a For Loop of 8·10⁸ iterations (x = x·mul + add) takes 3.0 s alone,
   3.0 s with 2 copies in parallel and 3.1–3.6 s with 4; with 4, about 4 of the 8 logical processors are busy.
4. **SubVI called from two parallel branches** (3 s per call): non-reentrant 5.9 s (the calls wait for each other),
   shared clone 3.1 s and preallocated clone 3.2 s (in parallel).
5. **A branched wire does not serialize:** one array wire branched to two 3 s consumers takes 3.2 s (3.0 s with one).
   Show Buffer Allocations: two readers make no copy; two Replace Array Subset make **one** copy, in one of them,
   and the other works on the original buffer.
6. **Wait (ms):** 1 ms gives a mean period of 1.70–1.76 ms (min 0.01, max 10, sd ≈ 0.74; mostly 1–2 ms); 10 ms gives
   10.44–10.47 ms (8.8 to 17.6, sd ≈ 0.8). Two 1 ms loops in parallel each keep the same period as one alone.

### Rejected

- **One clump at a time in one worker (DT-061 §3):** deterministic and simple, but it uses one core, below LabVIEW.
- **Private memory per worker, shared only where needed:** WebAssembly cannot share part of a memory; mixing two
  memories (multi-memory) makes every load and store choose one, with two paths in the compiler and runtime; every
  wire between workers would be copied (an acquisition array of a million samples, on every crossing), which LabVIEW
  never does; and it would not remove the need for cross-origin isolation.
- **A parked clump pinned to the thread it started on (JSPI kept, §8 rejected):** no change to the compiler, but
  LabVIEW resumes on any thread, and with loops of different lifetimes two long ones end up sharing a thread while
  others idle (66 % slower than LabVIEW in the model, measured case 2 above).
- **An elastic pool, a worker for each parked clump, the OS sharing the cores:** balances as well as §8 in the model
  without touching the compiler, but costs a worker (~7 MB, 50–75 ms to start) for every loop that waits, puts more
  threads than cores, and does not behave as LabVIEW's fixed threads do (no 56 ms stalls, case 3).
- **The scheduler of DT-061 in one coordinating thread, the workers asking it by message (§9 rejected):** it exists
  and is tested, but every start, end and park costs a round trip of ~44 µs and one thread hands out work for all.
- **A coordinator with a fast path (dependents started by the worker through atomics, parks through the
  coordinator):** two schedulers that must agree, with a clump's state half in JavaScript and half in the memory,
  and every park still a round trip; it was needed only while a parked clump belonged to its worker (JSPI).

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Two independent loops that only compute run in parallel on N cores | `test/core/thread-pool.test.mjs` (two threads under 75 % of one) | Verified |
| The examples give LabVIEW's values on a pool of threads, dialogs included | `test/end-to-end/examples.test.mjs` (each example on one thread and on a pool of four) | Verified |
| A Run on the pool stops at once on Abort, and the pool serves the next Run | `test/core/pool-runtime.test.mjs` | Verified |
| A clump never starts before every wire it reads is written, with N > 1 | `test/core/thread-pool.test.mjs` (every write exactly once, with subplans, 16 threads in the probe) | Verified by results; not by a trace of the order |
| A non-reentrant subVI called from parallel branches runs one call at a time | `test/core/scheduler.test.mjs` (the model, four threads); `test/core/thread-pool.test.mjs` (six real threads) | Verified |
| No value crosses between clumps through a WebAssembly global, and the memory is the host's and shared | `test/core/thread-pool.test.mjs` | Verified |
| Threads allocate and free on the heap at once without sharing a block | `test/core/thread-pool.test.mjs` (four threads, 200,000 times each) | Verified |
| With N = 1 the order of resumes is the same in every host | `test/end-to-end/reference-traces.test.mjs` | Verified in the JavaScript host |
| LabVIEW: one thread per logical processor per execution system and priority; compute loops, reentrant calls and branch consumers run in parallel; a non-reentrant subVI serializes | Measured on 2026-10-24 (above) | Measured, no test |
| LabVIEW resumes a clump after a Wait on any free thread, and loops of different lifetimes do not slow each other | Measured on 2026-10-25 (above) | Measured, no test |
| A stackless clump goes on after each park with the same values, and is not called into its import again | `test/core/stackless.test.mjs` (a loop that parks inside an `if`), and every test of waits, loops, subplans, subVIs, dialogs and the debugger | Verified on one thread; on another thread, when the pool exists |
| A Run after an aborted one starts every clump afresh | `test/core/stackless.test.mjs` (fails without clearing the frames) | Verified |
| A VI that waits needs no JSPI | `test/end-to-end/command-line.test.mjs` (runs with `WebAssembly.Suspending` removed) | Verified |
| Debugging turned on in the middle of a loop reaches its nodes, and turned off stops them | `test/core/stackless.test.mjs` | Verified |
| A loop runs as fast as with JSPI with debugging off, and faster with it on | Measured on 2026-10-25 (above, case 7) | Measured, no test |
| With N = 1 on the virtual clock the WebAssembly scheduler gives the reference model's trace | `test/end-to-end/reference-traces.test.mjs` (traces written from the model, now run by the module's scheduler) | Verified |
| The work-stealing deques lose and duplicate no clump under contention | `test/core/thread-pool.test.mjs` (every write exactly once, three times on six threads) | Verified |
| LabVIEW: indicators asynchronous by default, a chart keeps every value up to its history, a local variable read across loops never goes back and is never torn (I32, short strings) | Measured on 2026-10-25 (above) | Measured, no test |
| LabVIEW protects large values (arrays, long strings) read by a local variable while written | Measured on 2026-10-25 (above, case 8) | Measured, no test |
| A control read by several threads never goes back and is never torn in Solder | `test/core/thread-pool.test.mjs` (four threads read array controls while the coordinator writes them; the lock on its own, six threads) | Verified for torn; going back follows from the lock and is not tested |
| A chart keeps the last writes of its history between two passes, an indicator its last value | `test/editor/graphs.test.mjs` | Verified |

## DT-064

**Hardware comes before LabVIEW Core 1: first Instrument I/O with VISA, then a classic ESP32 as a DAQ spoken to by
SCPI, then a DAQmx-like layer, and only then Core 1, with its hardware lessons included.**

- **Status:** Accepted on 2026-10-25 by the developer. It moves [DT-054](#dt-054) (Core 1) behind the hardware and
  narrows its exclusions; point 5 of [DT-039](#dt-039) (how the native I/O connects to the editor) stays open and is
  discussed when that step comes. **Amended on 2026-10-26** by the developer: the order of point 1 is replaced by the
  one in [Amendment of 2026-10-26](#amendment-of-2026-10-26).
- **Why:** acquisition and control is what Solder is for (decided 2026-09-29), and Core 1 without hardware leaves out
  exactly that: lessons 2 and 15 and the measuring parts of 4, 7 and 8. With hardware first, Core 1 is done once, with
  real measurements, instead of with simulated data to be redone later. The charts and graphs a measurement needs are
  already done (plan §3b step 4).

### Decision

1. **Order of work:**
   1. **Instrument I/O with VISA:** the VISA resource name control, constant and wire, and the VISA functions LabVIEW
      shows (Open, Configure Serial Port, Write, Read, Close, Bytes at Port and the rest of the palette, greyed with
      its reason until done), over the transports the steps need.
   2. **A classic ESP32 (with its two DACs) as a small DAQ:** analog inputs, analog outputs, digital lines and
      counters, and hardware-timed sampling sent in SCPI definite-length binary blocks. **The developer writes the
      firmware**; Solder only needs the command set, which is written down when this step comes and is served first by
      a simulated ESP32 (point 3).
   3. **A DAQmx-like layer** over it (Create Channel, Timing, Start, Read, Stop, Clear), so the ESP32 is a device the
      way an NI card is. It gets its own DT, after measuring DAQmx in LabVIEW with a simulated NI device.
   4. **LabVIEW Core 1** (DT-054), with the hardware lessons done on the ESP32 and on simulated instruments.
2. **Measured in LabVIEW first** (rule 2): the VISA palette and every function's behavior (timeouts and their error
   codes, termination characters, Bytes at Port), with LabVIEW in the VM speaking to a simulated instrument on the
   Linux host. Later the ESP32 can be passed to the VM by USB to compare with the real device.
3. **Instruments are simulated with [Crucible](https://github.com/anlaco/Crucible)**, the anlaco digital twin of a test
   bench: it serves devices described in YAML over their protocol and transport (SCPI over TCP today, as
   `TCPIP0::<host>::5025::SOCKET`; serial is in its roadmap). The same simulated instrument answers LabVIEW in the VM
   (measurement) and Solder in the tests, so no test depends on hardware. A Crucible profile of the ESP32 DAQ is where
   its command set is first written. What Crucible lacks (a serial transport, a DAQ profile) is done in Crucible, as
   Crucible work.
4. **The Olimex GateMateA1-EVB** (Cologne Chip FPGA) is the platform for anlaco's own instruments later; to Solder it
   will be one more SCPI instrument. Programming it from Solder stays parked (`docs/ideas/fpga-yosys.md`).

### Amendment of 2026-10-26

The order is decided by technical dependencies, with Core 1 left out of the reasoning. It replaces point 1:

1. **Merge `feature/visa` into `main`:** VISA Open, Write, Read and Close over TCP sockets, done and tested (DT-065,
   DT-066).
2. **File I/O:** the Path type (control, constant, wire, Build Path, Strip Path), text and delimited spreadsheet files,
   the file dialogs, binary files later; measured in LabVIEW first.
3. **VISA over serial:** ASRL resources and VISA Configure Serial Port, with a serial transport in Crucible. VISA
   Bytes at Serial Port stays greyed until step 4.
4. **Refnums with classes and the Property Node** (then the Invoke Node), in their own DT, designed from the start
   with two classes: Instr (VISA, run as an external wait) and the panel controls (implicit nodes, run against the
   panel memory of DT-063 §10). It brings the VISA Property Node and Bytes at Serial Port.
5. **The classic ESP32 as a DAQ by SCPI** (old step 2). Its firmware can be written in parallel from step 3.
6. **The DAQmx-like layer** (old step 3), over refnums and Property Nodes.
7. **The rest of VI Server** (Open VI Reference, the VI and Application classes), and Core 1 (DT-054) as decided later.

- **Why File I/O first:** almost every real program saves measurements or reads configuration, and acquiring without
  saving is half the job; it needs nothing external (no Crucible transport, no firmware); each file function is an
  external wait served by the I/O process of DT-065, which already exists; and its file refnum gives a second real
  refnum, next to VISA's, before the class system is designed. It was already before Instrument I/O in the plan's
  original order ("Afterwards, in this order").
- **Why refnums and the Property Node before DAQmx:** DAQmx in LabVIEW rests on refnums (the task) and on Property
  Nodes with classes of their own (Timing, Channel, Read); this is from memory and is measured before the DAQmx DT.
  Neither VISA over serial nor the ESP32 by SCPI needs them, since VISA Configure Serial Port already enables the
  termination character (T, 0xA) and sets the timeout (10 s) (`labview-captures/reports/2026-10-25-visa-palettes.md`).
- **Why not the VISA Property Node alone:** in LabVIEW it is the generic Property Node of class "Instr"
  (`labview-captures/reports/2026-10-26-visa-property-node.md`); built alone, it would be redone when the class system
  comes. Its look, menus and behavior are already measured
  (`labview-captures/reports/2026-10-26-visa-property-node-behavior.md`) and wait for step 4.

### Consequences

- §3b of the plan gets these steps after the execution scheduler; Core 1 moves behind them (order amended on
  2026-10-26, above).
- The first transport may be TCP rather than serial, since that is what Crucible serves today; decided with the
  measurements of step 1.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Each VISA function behaves as in LabVIEW | Measurements against Crucible in the VM, and tests against Crucible in `npm test` | **Unverified**: nothing done yet |
| No test of hardware I/O needs hardware | The I/O tests run against Crucible only | **Unverified** |

## DT-065

**Solder speaks to instruments through its own VISA, written in Rust: a library crate, loaded by Node as an N-API
addon, which the editor runs in an Electron `utilityProcess`. Solder does not depend on NI-VISA.**

- **Status:** Accepted on 2026-10-25 by the developer. It settles point 5 and consequence d of [DT-039](#dt-039)
  (how the hardware host connects to the editor; blocking I/O) for the Instrument I/O of [DT-064](#dt-064).
- **Why:** the behavior VISA shows in LabVIEW is measured
  (`labview-captures/reports/2026-10-25-visa-read-socket.md`): its defaults, its stop conditions and its status
  codes can be reproduced exactly by our own code, so Solder runs where NI-VISA is not installed and carries no
  proprietary runtime. One Rust implementation serves every host: Node today, the future wasmtime host tomorrow.

### Decision

1. **Two crates in a Cargo workspace at the root** (DT-039 e: the workspace comes back with the hardware host):
   - `native/solder-io`: the library. A resource manager with sessions, the resource strings, each session's
     attributes (Timeout Value, Termination Character, Termination Character Enable) and VISA's status codes:
     0 for success, positive for a warning, negative for an error, the values of the VISA standard (`visa.h`).
     Transports: TCP sockets (`TCPIP[n]::host::port::SOCKET`) first, serial next. No Node in it.
   - `native/solder-io-node`: the N-API binding (napi-rs), a `cdylib` loaded by Node as a `.node` file. Every
     operation runs off the JavaScript thread (libuv's pool) and answers a promise, so a Read that waits for its
     timeout blocks nobody.
2. **An operation answers its status with its data**, as VISA does: a Read that times out still returns the bytes it
   got (measured: 27 bytes and the timeout error).
3. **In the editor**, the addon is loaded in a `utilityProcess` created by the main process, not in the renderer
   (which is sandboxed) nor in the main process: a fault of native code ends that process, not the editor. The Run's
   coordinator talks to it over a `MessagePort`. **In Node** (command line, tests) the coordinator loads the addon
   directly.
4. **A VISA function in a VI is an external wait**, like a dialog (DT-063 §8): the clump parks, the coordinator asks
   the I/O, and wakes the clump with the answer, writing the data into the shared memory. No thread of the pool
   blocks on I/O.
5. **Tests do not need hardware nor NI-VISA.** The library's own tests, and the addon's from Node, run against a
   small SCPI responder started by the test itself; Crucible (DT-064 §3) is the instrument for measuring LabVIEW and
   for end-to-end runs. `npm test` builds the addon with Cargo first.

### Consequences

- Building Solder now needs the Rust toolchain of `rust-toolchain.toml`, and `npm run dist` needs the addon for each
  platform it packages (Windows included).
- What VISA does that is not measured yet (an invalid resource string, a peer that closes, Close's own result, how long
  a refused Open takes) is written as "unverified" in the code and measured before it is relied on.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Read stops at the count, at the termination character when enabled, or at the timeout, with LabVIEW's codes | `native/solder-io/tests/socket_session.rs` against a local responder | **Verified** on a TCP socket (2026-10-25); by hand against Crucible's Keithley the addon gave LabVIEW's Q1: 27 bytes, the timeout code, 2026 ms |
| The addon answers from Node without blocking its thread | `test/native/solder-io.test.mjs` | **Verified** |
| A fault of the addon does not end the editor | `test/end-to-end/io-process.test.mjs`: the I/O process, a real `utilityProcess`, is killed with SIGSEGV while Electron's main process goes on, and the next connection starts a new one that answers | **Verified** (2026-10-26; skipped where Electron has no display) |
| A Run waiting for an instrument fails when the I/O process ends | `test/core/visa.test.mjs`, through a message port | **Verified** |

## DT-066

**A VISA resource name is a type of its own, laid out in memory as its resource string and its session; VISA Open,
Write, Read and Close are compiled as external waits that the Run's coordinator answers through Solder's VISA.**

- **Status:** Accepted on 2026-10-26 by the developer, who chose to join the external wait of [DT-065](#dt-065) §4
  with the core of the VISA functions, so that it is tested with real VIs. It builds on [DT-042](#dt-042) (the data
  space), [DT-043](#dt-043) (the error cluster) and [DT-063](#dt-063) §8 (external waits).
- **Why:** LabVIEW's VISA resource name carries a name and a refnum (measured over ActiveX as `[name, refnum]`,
  `labview-captures/reports/2026-10-25-visa-read-socket.md`); laid out as a cluster, it reuses every piece of
  memory, copying, panel records and subVI slots that clusters already have, while staying a type of its own on
  wires, in the catalog and in the `.sdg`.

### Decision

1. **The type** is `"visa-resource"` (`VISA_RESOURCE` in `core/model/types.mjs`), a scalar name in the catalog,
   the graph and the `.sdg`. The compiler lays it out, and only there (`inMemory`), as the cluster
   `{ "resource name": string, session: U32 }`; a new constant has session 0.
2. **The blocks** `visa-open`, `visa-write`, `visa-read`, `visa-close` and `visa-resource-constant`, with the terminals
   and types measured (`labview-captures/reports/2026-10-26-visa-edges.md` Q1: counts, byte count and Open timeout
   are U32). Access mode and duplicate session are accepted and not used yet.
3. **Each VISA function parks its clump** through an import of the `io` module (`visa_open`, `visa_write`,
   `visa_read`, `visa_close`), which takes the addresses of its inputs and of its outputs. On one thread the
   runtime parks on the I/O's promise; on a pool the thread hands the call to the coordinator, as a dialog does.
   The coordinator talks to the I/O and writes the outputs into the shared memory before waking the clump
   (`core/runtime/instrument-io.mjs`).
4. **What LabVIEW does, measured** (2026-10-25 and 2026-10-26 reports): with an error in nothing runs, the error
   passes untouched, the resource name passes through and the buffer and the count give "" and 0; a warning that
   comes in passes a clean function unchanged; an error or warning carries `"<function> in <call chain>"` as its
   source; Write and Read on a name with no live session (never opened, or closed) open it from the name and go on;
   every Open gives a new session; Close of a session that is not open is the warning VI_WARN_NULL_OBJECT
   (1073676418). *Amended on 2026-11-27 (`reports/2026-11-27-visa-close-error-in.md`):* Close is the exception to
   "with an error in nothing runs": it closes its session with an error in too and gives that error out unchanged,
   so a Read that timed out does not leave its connection open.
5. **The I/O is given to the Run** (`ejecutar`'s `io` option): the addon in Node (the command line loads it itself,
   the tests pass it). A Run without it that reaches a VISA function fails, saying that instrument I/O is not
   available: the editor until its `utilityProcess` exists.

### Consequences

- The editor's palettes, the VISA resource name control and its wire are still to do. The `utilityProcess` exists
  (2026-10-26): the main process starts it with the first Run that has a VISA function (`usesInstrumentIo`), and
  each such Run gets its own `MessagePort` to it, which the page hands to the run worker. A packaged Solder does not
  carry the addon yet; its I/O process then answers every operation with that error.
- The sessions a Run opens and does not close stay open after it, as in LabVIEW with its default options (measured
  2026-11-27: "Automatically close VISA sessions" is unchecked, and a VI that ends with a session open leaves it open).
  Unverified: a refnum 0 on entry (LabVIEW gives a name a refnum as soon as it is set), Open with a
  nonzero timeout, access mode or duplicate session, which status wins when a warning comes in and the function
  gives its own, and a failed auto-open's error.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Open, Write, Read and Close run against an instrument, on one thread and on a pool, with LabVIEW's warning passed through Close | `test/core/visa.test.mjs` against a local responder | **Verified** |
| With an error in, nothing runs and the outputs give their defaults | `test/core/visa.test.mjs` | **Verified** |
| Close closes its session even with an error in (a Read that timed out), on one thread and on a pool, and gives the error out unchanged | `test/core/visa.test.mjs` against `reports/2026-11-27-visa-close-error-in.md` | **Verified** (2026-11-27) |
| Write and Read with no Open, and after a Close, open from the name; a second Close is a warning | `test/core/visa.test.mjs` | **Verified** against LabVIEW's measurements of 2026-10-26 |
| A Run without I/O fails saying why | `test/core/visa.test.mjs` | **Verified** |

## DT-067

**File I/O: a path is a type of its own, kept as a kind and a list of components and read and written with the rules
of the system Solder runs on; file refnums and the file functions are external waits served by `solder-io`, which
does all the file semantics; component names are UTF-8.**

- **Status:** Accepted on 2026-10-26 by the developer. It is step 2 of the order of [DT-064](#dt-064) (amendment of
  2026-10-26) and builds on [DT-042](#dt-042) (the data space), [DT-043](#dt-043) (the error cluster and its codes),
  [DT-063](#dt-063) §8 (external waits), [DT-065](#dt-065) (`solder-io` and the I/O process) and
  [DT-066](#dt-066) (a typed reference laid out as a cluster).
- **Why:** measured in LabVIEW on 2026-10-26 (`labview-captures/reports/2026-10-26-file-io-palette.md`,
  `-path-type.md`, `-file-io-behavior.md`): a path is not text. It never coerces to or from a string (the wire
  breaks), it keeps "empty" apart from `<Not A Path>`, and Path to Array of Strings shows it as a kind (absolute,
  relative, Not A Path) plus components. LabVIEW users rely on exactly that: the community's standing advice is to
  keep paths as paths, so that LabVIEW changes the separator when a VI moves to another system, and their complaints
  are about paths built as text, about losing `<Not A Path>` through a string, and about non-ASCII names, which
  LabVIEW stores in bytes with a 255-byte limit per component (forum research of 2026-10-26, sources in the session
  of that day).

### Decision

1. **The type** is `"path"` (`PATH` in `core/model/types.mjs`), a scalar name in the catalog, the graph and the
   `.sdg`. Its value is a kind and components (`core/model/paths.mjs`), with kind 0 = absolute, 1 = relative,
   2 = Not A Path, the numbering Path Type gives (measured). The empty path is absolute with no components; the
   relative "." is relative with no components; Not A Path has no components; a ".." component is kept as an empty
   string, as Path to Array of Strings shows it. **In memory** a path is one handle, like a string's and like
   LabVIEW's own path handle: its block holds the kind in one byte and then each component as its UTF-8 length (U32)
   and its bytes, and an empty block is the empty path, so a path never written (handle 0) reads as the empty path.
   The compiler lays it out so (`inMemory`, amended on 2026-10-26 from a cluster with an array, which needed new
   machinery for arrays inside clusters while the handle reuses every piece strings already have).
2. **The `.sdg` stores a path as its kind and components**, never as text, so a VI saved on one system opens with
   the same path on another, as LabVIEW recompiles path constants for its target.
3. **The rules of the system Solder runs on.** Parsing text into a path (String To Path, typing into a control),
   writing it out (Path To String, the panel, error sources) and comparing paths follow the host:
   - **Windows:** the rules measured on 2026-10-26: `\` is the only separator (`/` is an ordinary character), a
     drive is its first component (`C:\a` → ["C","a"]), a UNC share is one component (`\\server\share`), a trailing
     separator and a doubled one are dropped, `\\?\` is removed, the text `<Not A Path>` gives Not A Path, and Equal?
     ignores case.
   - **Linux and macOS:** `/` as separator and `/` as root; the rest (how the root and the empty path differ, whether
     Equal? keeps case) is **unverified** until it is measured in LabVIEW for Linux, and is written so in the code.
   Build Path and Strip Path work on the components and are the same everywhere (measured cases: an absolute or
   empty name, or a Not A Path base, give Not A Path; an empty base with "b" gives the root "b"; Strip Path of a root
   gives the empty path and the drive as name; of a single relative name, "." and the name).
4. **Component names are UTF-8**, like every Solder string (DT-042 §6), with no byte limit; `solder-io` turns them
   into the system's own names (wide names on Windows). A VI whose names are ASCII behaves as in LabVIEW; beyond
   ASCII, Solder does what LabVIEW users ask for instead of reproducing a limit. This is the one deliberate departure.
5. **The file refnum** is a type of its own, `"file-refnum"`, laid out as a U32; 0 is Not A Refnum. Each Open gives
   a new nonzero number (LabVIEW's grow by 0x100000; the values themselves are not reproduced).
6. **`solder-io` gains files and does all their semantics**, so every host (Node today, wasmtime later) behaves the
   same: the six operations and three access modes of Open/Create/Replace File with their codes (7, 8, 10, 43), the
   position at the start after an open, Write and Read at the current position, Convert EOL (on by default: any
   end of line is written as the system's, CRLF on Windows; on reading, CR, LF, CRLF and LFCR become LF), Read Lines,
   reading past the end (error 4 with the data read), Close File of a closed refnum (error 1), Get File Size, Delete.
   The end of line written on Linux is LF: **unverified**.
7. **Each file function is an external wait** (DT-063 §8, as in DT-066 §3): the clump parks, the coordinator asks the
   I/O process and writes the outputs into the shared memory. The error sources are LabVIEW's as measured:
   `"<function> in <VI>.vi"`, a line break and the path (or `<Not A Path>`); Close File without the path.
8. **The dialogs** (a `file` input left unwired, op 5's confirmation, File Dialog) are external waits answered by the
   editor with the system's own dialog and LabVIEW's titles (measured: "Choose or enter path of text file to write",
   "… to read"). The command line has no dialogs: it answers cancelled, with error 43, and says why.
9. **Write and Read Delimited Spreadsheet** are compiled as what they are in LabVIEW: Array To Spreadsheet String or
   Spreadsheet String To Array (the format engine of Format Into String and Scan From String, already in the core)
   plus a file write or read. Their measured edges are kept: the instance follows the data (DBL with format unwired is
   `%.3f`, I64 `%d`), `%d` rounds half to even, every row ends with the system's end of line, a ragged file is padded
   with 0, EOF? is true only when more rows are asked for than exist (with warning 4), and their error sources are
   LabVIEW's subVI chains. **Before they are written**, LabVIEW's localized decimal point is measured (the Spanish VM
   wrote and read "."; the option behind it is not identified).
10. **In this order:** (a) the type, its wire, terminals, constants (Path, Empty Path, Not A Path), File Path Control
    and Indicator, and Build Path, Strip Path, Path To String, String To Path, Path Type, Path to Array of Strings,
    Array of Strings to Path, Empty String/Path? and Not A Number/Path/Refnum? on paths, Equal? on paths; (b) the file
    refnum, Open/Create/Replace File, Close File, Write to Text File, Read from Text File, Get File Size, Delete;
    (c) Array To Spreadsheet String, Spreadsheet String To Array and the two Delimited VIs; (d) the dialogs and File
    Dialog. Binary files, Format Into File and Scan From File, Configuration File VIs and the folder functions come
    later; TDMS, Storage/DataPlugin, Zip, XML, Datalog and Waveform File I/O are greyed with their reason (DT-035).

### Amendment of 2026-10-28 (before the dialogs)

Decided by the developer while starting (b):

1. **Until (d), every host answers a dialog as cancelled.** A `file` input left unwired on Open/Create/Replace
   File, Write to Text File or Read from Text File gives what LabVIEW gives when its dialog is cancelled
   (measured): cancelled TRUE, Not A Refnum, error 43 with the source `"<function> in <VI>.vi"`, a line break and
   `<Not A Path>`. The editor does the same as the command line until (d) gives it the system's dialog.
2. **Op 5 on an existing file is a Cancel until (d):** the file is left untouched, cancelled TRUE, error 43, Not A
   Refnum. A file is never replaced without the confirmation LabVIEW asks for.
3. **File contents are the string's bytes.** Solder strings are UTF-8 (DT-042 §6), so Write and Read Text File
   write and read those bytes with no conversion. With ASCII text this is LabVIEW's behavior; beyond ASCII LabVIEW
   writes the system's ANSI code page (measured: "é" → `e9`), and Solder keeps UTF-8, the same departure as §4.

### Amendment of 2026-10-29 (the dialogs, step (d1))

Measured on 2026-10-29 (`labview-captures/reports/2026-10-29-file-dialogs.md`, `2026-10-29-file-dialog-express.md`
§8–§10) and decided with the developer. It replaces points 1 and 2 of the amendment of 2026-10-28 in the editor:

1. **Step (d) is split.** (d1) is the dialog of every file function already done when its path input is unwired,
   and the two confirmations (op 5 on an existing file, Delete with `confirm` true). (d2) is File Dialog, the first
   Express VI, after its own DT on Express VIs; until then it stays greyed with its reason.
2. **The host shows the dialog, the core says which.** A Run takes an optional `dialogs` host next to `io`:
   `chooseFile({ title, mode })` answers the system's name of the file chosen or `null` for Cancel, and
   `confirm({ message, detail })` answers whether OK was pressed. The core decides the title and the mode
   (`core/runtime/file-dialogs.mjs`) and what each answer does; a host without `dialogs` (the command line) answers
   every dialog Cancel, as before. The editor serves `dialogs` from Electron's main process with the system's own
   dialogs, as LabVIEW uses Windows' (run worker → its window → IPC → `dialog`).
3. **Titles and modes, as measured.** The wired `prompt` is the title; unwired, the title is the function's own:

   | Function | Title | Mode |
   |---|---|---|
   | Open/Create/Replace op 0 | Choose or enter path of file to open | existing |
   | op 1 | Choose or enter path of file to replace | existing |
   | op 2 | Enter path of file to create | new |
   | op 3 | Choose or enter path of file to open or create | any |
   | op 4, op 5 | Choose or enter path of file to replace or create | any (4), new (5) |
   | Write to Text File | Choose or enter path of text file to write | new |
   | Read from Text File | Choose or enter path of text file to read | existing |
   | Write Delimited Spreadsheet | Choose file to write. | any |
   | Read Delimited Spreadsheet | Choose file to read. | existing |
   | Delete | Choose or enter path of file to delete | existing |

   *existing*: only a file that exists (an Open dialog); *new*: any name, and the system asks before an existing
   file is chosen (a Save dialog with its overwrite question); *any*: any name, with no question. The OK button reads
   "OK" and the filter is "All Files (*.*)". After the dialog the function opens the file chosen with its own
   operation, except op 5, which opens with op 4: the system's question took the place of LabVIEW's confirmation
   (measured). Op 2 on an existing file answered Yes is error 10, as with a wired path.
4. **Confirmations.** Op 5 with a wired path that exists asks with a message box with no title, the path, "This file
   already exists." and "Do you want to replace it?", OK and Cancel; OK replaces (op 4), Cancel is error 43 with
   the path, as measured. Delete with `confirm` true asks "`<prompt>` `<path>`?" (prompt "Delete" unwired), OK and
   Cancel. Unverified: the text with a wired prompt, and `confirm` after Delete's own dialog (asked here too).
5. **Cancel, as measured:** cancelled true, Not A Refnum or Not A Path, error 43 with the source
   `"<function> in <VI>.vi"` for Open/Create/Replace and Delete (no file), with `<APPEND>\n<Not A Path>` for Write
   and Read Text File, and the Delimited VIs' own sources (§9).
6. **One last folder for the editor.** Every dialog opens in the folder of the last file chosen in any dialog of the
   editor (measured: LabVIEW shares it between functions; a Cancel leaves it). The first one is the user's home
   folder (unverified: what LabVIEW opens first was not measured). It lives in memory, not on disk.
7. **Departures the system's dialogs force, written down:** Delete's dialog has no "Current Folder" button and picks
   only files (Electron's open dialog is a file or a folder picker on Windows and Linux, not both); *any* on
   Windows is a Save dialog that asks before an existing file (on Linux the question is turned off, as LabVIEW);
   the button and window texts are the system's, in its language, as LabVIEW's are.

### Consequences

- `core/runtime/error-codes.mjs` gains the codes 1, 4, 5, 6, 7, 8, 10, 43, 1059 and 1430 with texts of our own
  (DT-043 §5); 5, 6, 1059 and 1430 were measured on 2026-10-28 (`2026-10-28-file-size-delete.md`,
  `2026-10-28-file-io-gaps.md`).
- A path's look (teal wire, its pattern, terminals, the three constants, the control and indicator with their browse
  button) goes into `spec/06` from `labview-captures/reports/2026-10-26-path-type.md` as each piece is drawn.
- Measured on 2026-10-28 and done (`2026-10-28-file-io-gaps.md`): an empty, relative or Not A Path path is error 1430
  in every file function and a folder 1059; a closed refnum is error 1 with no file in the source; Close File closes
  even with an error in; the files a Run leaves open are closed when it finishes; Read Lines with `count` unwired
  gives a string, the next line with its end of line, and LFCR is two ends of line in Read Lines; an array of
  strings ends every element with the system's end of line, also with Convert EOL off; with an error in, Write to
  Text File gives Not A Refnum and Read from Text File passes its refnum.
- Measured but not settled: the Path Type enum's item names, a GUI-dropped control's label, the system File Path
  Control. They are written "unverified" where the code meets them.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Build Path, Strip Path, String To Path, Path To String, Path Type and Equal? give LabVIEW's values on Windows | `test/core/paths.test.mjs`, `test/core/path-functions.test.mjs` with the measured tables of `2026-10-26-path-type.md` | Verified (2026-10-26) |
| A path keeps its kind and components through the `.sdg` | Round-trip test | **Unverified** |
| Open/Create/Replace, Write and Read Text File, Close File, Get File Size and Delete give LabVIEW's bytes, positions and codes | `native/solder-io/tests/files.rs` and `test/core/file-io.test.mjs` with the measured tables of `2026-10-26-file-io-behavior.md`, `2026-10-28-file-size-delete.md` and `2026-10-28-file-io-gaps.md` | Verified (2026-10-28), on Linux; the end of line written is the host's |
| Array To Spreadsheet String and Spreadsheet String To Array give LabVIEW's strings and arrays, and the decimal is the point | `test/core/spreadsheet.test.mjs`, `test/core/spreadsheet-functions.test.mjs` with the tables of `2026-10-28-spreadsheet-strings.md` | Verified (2026-10-28) |
| Write and Read Delimited Spreadsheet give LabVIEW's bytes and arrays | `test/core/delimited-spreadsheet.test.mjs` and `test/core/spreadsheet.test.mjs` with the tables of `2026-10-26-file-io-behavior.md` §5–§7 and `2026-10-28-delimited-spreadsheet.md` | Verified (2026-10-28), on Linux; the end of line written is the host's |
| The unwired path input asks with the title and mode measured, Cancel gives LabVIEW's outputs and the confirmations replace or cancel as measured (amendment of 2026-10-29) | `test/core/file-dialogs.test.mjs` with a scripted `dialogs` host and the tables of `2026-10-29-file-dialogs.md`; the Electron side by `test/editor/file-dialog-options.test.mjs` | Verified in the core; the system dialogs **unverified** by eye |
| Linux and macOS path rules and end of line | Measured in LabVIEW for Linux | **Unverified** |

## DT-068

**A wire with several sinks is a tree that comes from its geometry: one route per sink is stored, the tree is the
union of the routes that leave the same source, and a junction dot is drawn wherever two of them part. The dot is
never stored.**

- **Status:** Accepted on 2026-10-28 by the developer. It replaces the stored branch point (`union` in memory,
  `junction` in the `.sdg`).
- **Why:** the dot was a point saved when the branch was made, unrelated to the routes: moving a node or dragging a
  segment left it floating, and the branches came apart. It was also born in the wrong place. Measured in LabVIEW on
  2026-10-28 (`labview-captures/reports/2026-10-28-wire-junctions-a.md`, `-b.md`): a dot is wherever three branches
  meet; it moves with the segment it lies on, follows the sink whose branch leaves there, and the shared vertical is
  one segment that carries every branch. A point that is a function of the geometry needs no storage, and storing it
  is what made it float. An explicit tree in the `.sdg` was considered and left out: no measured behavior needs it.

### Decision

1. **The tree** of a source is the union of the routes of its wires (`editor/src/block-diagram/wire-tree.mjs`).
   Two routes part at the last point they share walking from the source; that point, unless it is the source
   terminal itself, is a junction and gets a dot of the wire's colour. Broken wires are not part of it.
2. **A shared segment is one segment.** Dragging a segment drags it in every wire of the same source whose route
   shares it from the source (same start, same direction), so the branches and the junctions on it stay together.
3. **Where a branch is born** (measured, `-a.md`): a second wire from a wired output takes the default route, so the
   trunk grows to the farthest sink and each nearer branch leaves it with a dot; a wire pulled from an input and
   finished on a horizontal comes down at the click when the input is below, no closer than 3 px to the input, and
   goes up next to the input (5 px before it when the click is left of it, 3 px otherwise) when the input is above;
   finished on a vertical, it leaves from the point of the segment nearest the input, never at the click.
4. **The `.sdg`** keeps `bends` per sink as before and no longer writes `junction`; a `junction` saved earlier is
   accepted by the schema and not read, so older files open and show their dots where the routes part.

### Consequences

- `Gr.fijarUnion` and the wire's `union` are gone; the clipboard and the format no longer carry them.
- Not done and not measured: in LabVIEW the source moving right takes the shared vertical with it (output x + 7,
  `-b.md` Q1), while Solder keeps a wire's bends where they are; selecting a branch and deleting it (what is left,
  whether the rest becomes one plain wire); a branch started on a junction.

### How it is verified

| What | Mechanism | Status |
|------|-----------|--------|
| Dots where branches part, trunk that grows, dot at the elbow for a sink above and one below | `test/editor/diagram-editing.test.mjs`, `test/editor/wire-tree.test.mjs` with the numbers of `-a.md` Q3 | Verified (2026-10-28) |
| The dot follows nodes and dragged segments; a shared segment moves every branch | `test/editor/diagram-editing.test.mjs` with `-b.md` Q1–Q4 | Verified (2026-10-28) |
| A branch finished on a horizontal or a vertical is born where LabVIEW puts it | `test/editor/diagram-editing.test.mjs` with `-a.md` Q1, Q2 | Verified (2026-10-28) |
| An old `junction` opens and is not kept | `test/end-to-end/qvi-round-trip.test.mjs` | Verified (2026-10-28) |

## DT-069

**An Express VI is a catalog node whose configuration lives in the node (`config` in the `.sdg`) and is compiled
straight to WebAssembly; the editor gives it LabVIEW's configuration dialog, its two states and an expandable node.
The mechanism is kept lean: File Dialog and Time Delay first, dynamic data and the large Express VIs later.**

- **Status:** Accepted on 2026-10-29 by the developer, with a review before 1.0: if the community does not use
  Express VIs in Solder, they are taken out before 1.0, and the community decides.
- **Why:** File Dialog, step (d2) of DT-067, is an Express VI, and Express VIs are what LabVIEW's beginners and
  courses meet first (Core 1, DT-054), the audience of the courses the developer plans. Experienced developers avoid
  them, mostly because of dynamic data and the large ones (DAQ Assistant, Simulate Signal); those can wait. Measured
  on 2026-10-29 (`labview-captures/reports/2026-10-29-express-vi-common.md`, `2026-10-29-file-dialog-express.md`).

### Decision

1. **What it is.** A block of the catalog with an `express` section: its context-help number, the lines of its
   "configured as follows" block, and the configuration keys each line shows. Its configuration is the node's
   `config`, saved in the `.sdg` as any other node's (as the Expression Node's text); `config.configured` says
   whether a configuration dialog was ever closed with OK. The compiler compiles the block from its configuration,
   as any other function (DT-039): there is no hidden subVI and no interpreter. In LabVIEW an Express VI is a subVI
   with its configuration (measured: the scripting export lists it as `SubVI` named `"0"`); Solder keeps the same
   behavior without the subVI.
2. **Two states, as measured.** Dropped and cancelled (or made by a program), the node is *unconfigured*: the
   default terminals on the icon, no configuration block in its help. Any OK, even with nothing changed, makes it
   *configured*: the terminals the dialog sets move into expansion rows under the icon, the others stay on the
   icon, and the node grows around it. Which terminals each state shows, and their types, come from the block's
   configuration through the catalog (as `type-if-config` does today), so a configuration can add a terminal (Square's
   Duty cycle) or change a type (File Dialog's `selected paths`).
3. **The dialog.** It opens when the node is dropped from a palette or Quick Drop, on a double click and on
   Properties; its title is "Configure `<Express VI>` [`<caption>`]", with OK (default), Cancel and Help. Each
   Express VI's dialog is its own module in the editor; their frame and buttons are shared. An OK is one undo step,
   "Change Attribute"; Cancel changes nothing.
4. **Wires.** A reconfiguration keeps every wire whose terminal still exists with the same name; a wire whose
   terminal changed type is broken, and one whose terminal is gone is removed (measured on File Dialog: the
   indicator of `selected path` breaks when it becomes an array).
5. **The node.** Fill #cce8ff, border #3366ff, 96 px wide, the 32 × 32 icon at the top and a Caption (Visible Items
   ▸ Caption, checked) below it; expansion rows 16 px apart, white, with #3366ff lines, grown by dragging the bottom
   edge; View As Icon makes it 38 × 38 with the icon at (3, 3) and no terminals drawn. The expandable node is a new
   piece of the editor, made for Express VIs and shaped so that subVI nodes can take it later.
6. **The menu** is the one measured, common to every Express VI: Visible Items ▸ Caption, Help, Examples,
   Description and Tip…, Add Breakpoint, `<palette>` Palette ▸, Replace ▸, Open Front Panel, Size To Text, View As
   Icon, Remove and Rewire, Create ▸, Properties.
7. **Not yet, greyed with their reason (DT-035):** Open Front Panel ▸ Convert (it needs a VI generated from the
   configuration, done later), every Express VI that carries dynamic data (Simulate Signal and the Express palette's
   signal ones, which wait for their own DT), and the large ones (DAQ Assistant waits for the DAQmx-like layer of
   DT-064).
8. **First ones:** Time Delay, small and cheap, to try the mechanism with a wait the runtime already has; then File
   Dialog, which closes DT-067 (d2), with the system's dialogs as in (d1): File or folder, existing or new, single
   or several files, with the departures (d1) already wrote down.

### Consequences

- `docs/schema/blocks.json` gains the `express` section and its schema; the `.sdg` schema needs nothing new
  (`config` is free), but each Express VI's keys are written in its block.
- The context help gains the "configured as follows" block after a dashed line.
- Measured since (`2026-10-29-time-delay.md`): Time Delay waits also with an error in, which passes unchanged; a
  wired value wins over the configuration; 0, a negative number and NaN do not wait; File Dialog placed from the
  palette opens its dialog. Still unverified: Redo of a reconfiguration, how a fraction of a millisecond is rounded.
- File Dialog (2026-10-30, `2026-10-29-file-dialog-run.md`): with an error in it shows no dialog; a warning passes on
  an OK and a Cancel replaces it with error 43, whose source is `File Dialog->` and the VI, ended by CR LF; its title
  follows what it selects; a start path that does not exist opens its nearest existing folder, or the Desktop. Its
  folder modes other than Folder + Existing use the system's folder picker (DT-067's amendment of 2026-10-29, point 7).
- Taken while building the editor (stage A, 2026-10-29), small enough to follow from the points above: the block's
  `express` section also names the Express VI (`name`) and its palette (`palette`), which the dialog's title, the
  caption and the menu's palette row show; `config.caption` is a node's own caption, the name by default; an
  Express node's `y` is the top of its unconfigured box, and a configured one sits 8 px higher; the undo history
  gains step names, and only the Express OK has one yet; an OK that changes nothing on a configured node records
  no step; the terminals keep the function terminal menu, only the body has the Express VI menu.

### How it is verified

| What | Mechanism | Status |
|------|-----------|--------|
| Unconfigured and configured terminals, types by configuration, wires kept or broken | `test/core/express-ovi.test.mjs` | **Unverified** (to do) |
| Time Delay waits its configured time, or the wired one | A test on the virtual host (`createVirtualHost`, DT-061 §6) | **Unverified** (to do) |
| Dialog on drop, double click and Properties; OK is one undo step | `test/editor/express-ovi-nodes.test.mjs` (Time Delay) | Done for Time Delay; File Dialog's body is to do |
| The node, its rows and its menu look as LabVIEW's | Comparison of captures with `scripts/measure.py` | **Unverified** (to do) |

## DT-070

**VISA over serial: Solder's own serial transport in `solder-io` (no serial library), ASRL resources with a table,
device paths and aliases, and the session behavior measured in LabVIEW. VISA Configure Serial Port waits for the
Property Node and comes as a real polymorphic subVI; Crucible serves a serial port, real or a pseudo-terminal.**

- **Status:** Accepted on 2026-10-30 by the developer, who chose the Property Node first and our own serial code.
  It amends [DT-065](#dt-065) §1 (the serial transport) and the order of [DT-064](#dt-064)'s amendment of
  2026-10-26 (steps 3 and 4).
- **Why:** measured on 2026-10-30 with a real COM1 in the VM (a QEMU 16550 on a host socket):
  `labview-captures/reports/2026-10-30-visa-serial-no-port.md` and `2026-10-30-visa-serial-com1.md`. VISA
  Configure Serial Port is not a primitive: it is a polymorphic VI of `vi.lib` whose diagram is one Property Node of
  nine rows, and its errors name that node ("Property Node (arg 2) in VISA Configure Serial Port (Instr).vi->x.vi").
  Built as a block, it would be redone when the Property Node comes; the developer chose to build it once, right.

### Decision

1. **The transport.** `solder-io` gains a serial transport next to the TCP socket, behind one interface (write by a
   deadline, receive with a patience). The serial code is ours: termios on Linux and macOS, the Win32 communications
   API on Windows; only the system's declarations come from crates (`libc`, `windows-sys`).
2. **Resources.** `ASRL<n>::INSTR`, `ASRL<device path>::INSTR` (`ASRL/dev/ttyUSB0::INSTR`) and aliases. On Windows
   `ASRL<n>` is `COM<n>` and `COM<n>` is an alias of it (measured: COM1 is ASRL1::INSTR, LPT1 is ASRL10). On Linux
   and macOS a table like NI-VISA's `visaconf.ini` gives each port its number, kept between runs: ASRL1–ASRL4 for
   `/dev/ttyS0`–`3` (macOS has none), and the next free number for a USB port the first time it is seen, by its stable
   name (`/dev/serial/by-id/…`, `/dev/cu.*`); the user's aliases (`ESP32` → `ASRL5::INSTR`) live in the same table.
   What NI-VISA does on Linux is **unverified**. A name that is not a resource, malformed or unknown, is
   VI_ERROR_RSRC_NFOUND (-1073807343), as measured for `ASRL1`, `ASRL::INSTR`, `COM1` with no port; name out keeps an
   alias as typed and gives the canonical case of a resource (`asrl1::instr` → `ASRL1::INSTR`).
3. **A new serial session** (measured on ASRL1): Timeout Value 2000 ms, Termination Character 10, Termination
   Character Enable false, End Mode for Reads TermChar (2), End Mode for Writes None (0), 9600 baud, 8 data bits, no
   parity, 1 stop bit (10), no flow control. Each Open sets the port to those: what a session set does not survive
   its Close.
4. **Read** stops at the byte count (warning 1073676294), at the termination character when End Mode for Reads is
   TermChar (code 0) or, failing that, when Termination Character Enable is true (warning 1073676293), or at the
   timeout (-1073807339, with what arrived). A timeout of 0 returns what is buffered at once, with the timeout error.
   Bytes beyond a Read wait for the next one. **Write** sends exactly the bytes given (End Mode for Writes None; the
   other modes are not implemented).
5. **Two sessions on one port** both open (measured); what the second reads of an answer to the first's Write is
   nothing (measured: a timeout). Solder shares one handle per port, with the line settings of the port and the
   timeout and termination of each session, and gives what arrives to the oldest open session (where NI-VISA puts it
   is unverified).
6. **Serial attributes** in `solder-io`, for the Property Node of step 4: Baud Rate (0 is
   VI_ERROR_NSUP_ATTR_STATE, -1073807330; a value such as 7 is accepted, measured), Data Bits 5–8 (3 and 9 refused
   with -1073807330; 5 and 6 unverified), Stop Bits 10/15/20, Parity 0–4, Flow Control 0–5, End Mode for Reads 0–2,
   and Number of Bytes at Serial Port (read only). On a TCP socket a serial attribute is VI_ERROR_NSUP_ATTR
   (-1073807331, measured at Baud Rate).
7. **VISA Configure Serial Port and VISA Bytes at Serial Port come after the Property Node** (step 4): Configure as a
   polymorphic subVI of Solder's own `vi.lib` (`ovi.lib` since DT-071), (Instr) and (Serial Instr), its diagram drawn anew with the measured
   rows in their order (Timeout Value, Baud Rate, Data Bits, Stop Bits, Parity, Termination Character Enable,
   Termination Character, Flow Control, End Mode for Reads: TermChar when the termination is enabled, None when not)
   and its measured terminals and defaults (timeout 10000 U32, baud 9600 U32, data bits 8 U16, parity enum U16, stop
   bits ring U16, flow control ring U16, Enable Termination Char TRUE, termination char 0xA U8). Solder's `vi.lib`
   and polymorphic VIs each get their own DT then. Until then both stay greyed in the palettes, saying why.
   *VISA Bytes at Serial Port is done (2026-11-05): an Instr Property Node with the row "Bytes at Port"
   (`labview-captures/reports/2026-11-05-visa-bytes-at-port.md`).*
   *VISA Configure Serial Port is done (2026-11-05): `ovi.lib/Instr/VISA Configure Serial Port.sdp` ([DT-073](#dt-073),
   [DT-074](#dt-074)) with its two instances drawn anew from the measurement
   (`labview-captures/reports/2026-11-05-visa-configure-serial-port.md`). Measured since: End Mode for Reads comes from
   a Case Structure on Enable Termination Char (False: 0 None, True: 2 TermChar), not a Select; the rows' short names
   are Timeout, Baud, Data Bits, Stop Bits, Parity, TermChar En, TermChar, Flow Cntrl, ASRL End In; the connector is
   pattern 4833 ([DT-075](#dt-075)) with timeout, termination char, Enable Termination Char and stop bits Optional and
   the rest Recommended (none looks Required: an unwired caller runs; read from Context Help, not as text). parity is
   an enum (None, Odd, Even, Mark, Space); stop bits (1.0 10, 1.5 15, 2.0 20) and flow control (None 0, XON/XOFF 1,
   RTS/CTS 2, XON/XOFF & RTS/CTS 3, DTR/DSR 4, XON/XOFF & DTR/DSR 5) are rings, which Solder's panel does not have yet:
   they are U16 numeric controls until it does. Both instances use an Instr node, as Solder's VISA resource name has no
   VISA class yet (DT-074 §6).*
8. **Crucible serves a serial port** (Crucible work, its own code too): its SCPI loop serves any stream of bytes, and
   a bench's `transporte` gains `tipo: serial` with `dispositivo:` (a real port, with its line settings) or `pty:` (a
   pseudo-terminal Crucible creates, with a link at that path, for runs without hardware). The VM's COM1 reaches it
   through `socat` between QEMU's socket and that pseudo-terminal.
9. **Tests.** `solder-io`'s own tests open a pseudo-terminal pair with a responder on the other side; Node's tests
   use a small responder binary of `solder-io` built by `npm test`'s Cargo step, which opens a pseudo-terminal and
   prints its path. Windows' code is tried by hand in the VM against its COM1.

### Order of the hardware steps, amended

3. **VISA over serial, the transport:** points 1–6 and 8; VISA Open, Write, Read and Close over ASRL with a new
   session's settings.
4. **Refnums with classes and the Property Node**, as decided (Instr and the panel controls).
4b. **VISA Configure Serial Port and Bytes at Serial Port** (point 7), with Solder's `vi.lib` and polymorphic VIs.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| ASRL names, aliases and NFOUND | `native/solder-io` unit tests (`resource.rs`, `port_table.rs`) | **Verified** (2026-10-30) |
| A new serial session's defaults; Read's stops and codes; Write adds nothing; refused values; two sessions | `native/solder-io/tests/serial_session.rs` over a pseudo-terminal | **Verified** against the measurements of 2026-10-30 |
| VISA functions over serial in a VI, on one thread and on a pool | `test/core/visa.test.mjs` against `serial-test-instrument` | **Verified** |
| Crucible serves a serial port | `crates/crucible/tests/smoke_serie.rs` in Crucible; Solder and LabVIEW in the VM against Crucible's Keithley through COM1 and `socat` | **Verified** (2026-10-30): both read `Keithley,2400,1234567,A1.2\n`, 27 bytes, code 0 |
| The Win32 transport | By hand in the VM against COM1 (`ASRL1::INSTR`, `COM1`, `asrl1::instr`; settings, baud 0, timeout, Bytes at Port) | **Verified** (2026-10-30); no automatic test, as Windows has no pseudo-terminal |
| What NI-VISA does on Linux and macOS (numbers, device paths) | — | **Unverified** |

## DT-071

**Solder's program unit is the OVI, *Open Virtual Instrument*, not the VI: in the documentation, the code and the
editor's interface. "VI" is LabVIEW's word and is used only for LabVIEW's.**

- **Status:** Accepted on 2026-10-30 by the developer, to start setting Solder apart from LabVIEW in how it is named.
  It amends [DT-035](#dt-035) (the editor clones LabVIEW's names one to one): where a name says what Solder's program
  unit is, Solder's word wins over LabVIEW's.
- **Why:** "VI" is NI's term. Solder's unit is the same idea, open: an OVI. Its files already have names of their
  own ([DT-051](#dt-051)): `.sdg` (*Solder Graphics*), an OVI drawn as a diagram, and in the future `.sdt` (*Solder
  Text*), an OVI written as code.

### Decision

1. **The words.** An OVI (plural OVIs); a subOVI; an Express OVI; a polymorphic OVI; Solder's own library of OVIs is
   `ovi.lib` (it replaces the `vi.lib` of [DT-070](#dt-070) §7). Every LabVIEW name built on "VI" follows: New OVI,
   OVI Properties, OVI Server, Open OVI Reference, the OVI class.
2. **Where.** The documentation, comments, new identifiers, commit messages and **the editor's interface** (menus,
   windows, dialogs, tooltips, palettes). The rest of what the editor shows stays LabVIEW's, as DT-035 says.
3. **What keeps "VI".** LabVIEW itself: its VIs measured in the virtual machine, the `.vi` files there, the reports in
   `labview-captures/`, NI's names quoted as such (`VISA Configure Serial Port (Instr).vi`), and the history of this
   log: the decisions before this one say VI where they mean what is now an OVI.
4. **What is already written.** The living documentation (README, `docs/README.md`, `spec/`, the plan, CLAUDE.md)
   is changed now. Code and tests change by the Boy Scout rule, when they are touched (`buildVI` becomes `buildOvi`
   then); the editor's interface texts are changed as a step of their own, each with its test.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The editor's interface says OVI where LabVIEW says VI | `test/editor/ovi-words.test.mjs`: no "VI" as a word in the inventory's names and reasons, nor in the string literals of `editor/` and `core/` (an allow-list for LabVIEW names that must keep it; NI's `.vi` file names pass) | Verified (2026-10-30) |

## DT-072

**Refnums with classes and the Property Node: one node with a class (the panel controls' implicit nodes, control
references and Instr from the start), a catalog of properties in LabVIEW's order, LabVIEW's run-time rules, Value
against the panel memory and waiting for the drawing, and the rest of a control's properties answered by the
editor, as LabVIEW's UI thread does.**

- **Status:** Accepted on 2026-10-30 by the developer ("as close to LabVIEW as possible"; control references in this
  same step; the error source as LabVIEW's; Value waits for the drawing, as LabVIEW). It is step 4 of
  [DT-064](#dt-064)'s amendment of 2026-10-26 and brings what [DT-070](#dt-070) §7 waits for.
- **Amended by** [DT-143](#dt-143) (2026-12-21): the rows of §5–6 run inside the module; no editor and no host answers them.
- **Why:** measured on 2026-10-30 and 2026-10-26: `labview-captures/reports/2026-10-30-panel-property-node.md`
  (menus, look), `2026-10-30-panel-property-node-behavior.md` (run time), `2026-10-26-visa-property-node.md` and
  `-behavior.md` (Instr). Every property's name, short name and direction is in
  `labview-captures/catalog/vi-server-properties.tsv` (13 276 rows, local evidence).

### Decision

1. **One Property Node with a class.** A block `property-node`, `config: { class, link?, rows: [{ property, write }],
   ignoreErrors }`. The class is a path in LabVIEW's hierarchy (`GObject ▸ Control ▸ Numeric`, `Boolean`, `String`…;
   `Instr`), so what `Control` offers every control offers. Its terminals come from its rows, as an Express OVI's do
   ([DT-069](#dt-069)). Two kinds, as measured:
   - **Implicit**, made from a control (`link` is the control's id, never its label): no reference terminals, error
     in and out. An 8 px cream (#ffffcc) header framed in #4c4c3d with the error glyphs at both ends and a 12 × 5 bar
     in the control's type colour, the control's label drawn above the node, 16 px rows, the width of the longest row
     text, grown around its centre.
   - **Explicit**, with a reference wired (Instr, and the control references of §2): an 18 px header with the class
     name, reference in and out.
2. **Refnums with classes are a type**, `{ refnum: "<class>" }`. The VISA resource name is the Instr class's and keeps
   its layout ([DT-066](#dt-066)). **Control references come in this step**: Create ▸ Reference, the control refnum
   on the panel and the diagram, and Disconnect From Control (an implicit node becomes an explicit one). Their look
   and menus are measured before they are built.
3. **The catalog of properties**, `docs/schema/properties.json`: for each class, its properties in LabVIEW's menu order
   and groups, long and short name, type, read or write, and a verdict (done, or a hole with its reason, as
   [DT-035](#dt-035) asks), made from the TSV and the measured types (Disabled the enum Enabled, Disabled, Disabled
   and Grayed Out; Position `LVPositionTypeDef` Left, Top I32; Bounds `LVBoundsTypeDef` Width, Height U32). Create ▸
   Property Node ▸, Select Property ▸ and the rows' colours come from it.
4. **The run-time rules, for every class, as measured.** Rows run top to bottom. An error in runs nothing: the outputs
   are their defaults and the error passes unchanged; a warning in runs and passes. A failing row stops the node and
   the rows after it give defaults; the source is LabVIEW's, `Property Node (arg N) in <chain>`, and for a panel
   control's error (1193, 1320) it goes on `<APPEND>\nProperty Name: <b>P</b>`, with the `<b>` as LabVIEW writes it;
   an Instr row's error (-1073807330, -1073807331) has no `<APPEND>` (measured). With Ignore Errors inside Node every
   row runs and the error is still given, without what follows `<APPEND>`. An unwired write row breaks the OVI.
5. **Instr** rows are external waits served by `native/solder-io` ([DT-065](#dt-065) §3), which keeps each session's
   timeout, termination and serial attributes ([DT-070](#dt-070) §6): auto-open of a closed or never-opened name,
   the defaults back after Close, and the measured codes (-1073807330, -1073807331).
6. **The panel controls' properties:**
   - **Value** reads and writes the control's record in the panel memory ([DT-063](#dt-063) §10), so a terminal read
     after a Value write gives what was written (measured). **A write waits until the editor has drawn it**, as
     LabVIEW does (≈ 277 µs a write, against ≤ 0.2 µs for a terminal or a local variable): the clump parks and the
     editor's confirmation wakes it. Where there is no panel (the command line) it does not wait. Reading Value of a
     latch Boolean is error 1193. *Amended 2026-12-08 ([DT-126](#dt-126) §6): a node of Value rows alone, linked
     implicitly to a control or indicator of the top-level OVI that is not a chart or a graph, is computed inside the
     module as a Local Variable is; only its wait for the drawing leaves the module (`io.panel_draw`), and only while a
     window draws the panel.* *Amended 2026-12-09: "drawn" is the window having the value, as LabVIEW's UI thread has
     it, not a frame of the display: the window answers as soon as it has taken what was sent before the request, and
     paints at the display's pace as for any indicator. Answering at the next `requestAnimationFrame` cost 16.7 ms a
     write (10 000 Value writes ~170 s in the editor); answering at once, 0.15 ms a round trip measured in Electron
     under Xvfb (`test/editor/panel-requests.test.mjs`).* *Amended 2026-12-09 again ([DT-127](#dt-127) §3): a Value
     write no longer waits for the editor at all; the claim "a write waits until the editor has drawn it" is withdrawn,
     and `test/core/property-node-value.test.mjs`, `property-node-run.test.mjs` and `control-reference-run.test.mjs`
     check that a write never asks a viewer, even one that never answers.*
   - **Value (Signaling)** is Value plus a Value Change event once there is an Event Structure; on an indicator it
     gives no error (measured).
   - **Every other property** (Visible, Disabled, Key Focus, Label.Text, Caption.Text, Position, Bounds, Has
     Caption…) is the panel's state, not the diagram's data: each row is an external wait answered by the panel's
     host, as LabVIEW runs them in its user interface thread. The editor answers from its panel; the command line
     from a panel model with no window. Measured: Visible hides the control and its label; Disabled 1 stops the
     control without greying it, 2 greys it too; writing Caption.Text does not show a hidden caption; Key Focus
     reads FALSE with no panel open; a control with no caption gives 1320 on its Caption row.
7. **The editor:** Create ▸ Property Node ▸ from a terminal and from the panel object; the node's and the row's menus
   as measured (Select Property, Change To Write/Read, Change All To…, Add and Remove Element, Find ▸, Link to ▸ Pane ▸,
   Name Format with Short Names, Ignore Errors inside Node, Disconnect From Control); Create ▸ Constant, Control and
   Indicator from a row; the Instr node from Functions ▸ Instrument I/O ▸ VISA ▸ VISA Advanced and from Create ▸
   Property for Instr Class.
8. **The first properties done:** for the controls Value, Value (Signaling) (its event when the Event Structure
   comes), Visible, Disabled, Key Focus, Label.Text, Caption.Text, Position and Bounds; for Instr Timeout Value,
   Termination Character and its Enable, Resource Name, Resource Class, the serial attributes of DT-070 §6 and Number
   of Bytes at Serial Port. Every other one is listed, greyed with its reason.
9. **Stages:** (a) the catalog and the core (the block, the refnum type, rows, errors, Value on the panel memory,
   Instr's waits), tested on the virtual host; (b) the rows answered by the panel's host; (c) the editor; (d) control
   references, measured first; (e) compared with LabVIEW. Then DT-070 §7: VISA Configure Serial Port in `ovi.lib`
   and Bytes at Serial Port.

### Amendment of 2026-11-03 (stage d: running a node fed by a control reference)

Measured on 2026-11-03 (`labview-captures/reports/2026-11-03-control-reference-run.md`, `-errors.md`); point 1 decided
by the developer ("strict refnum").

1. **A control reference is a strict refnum**, `{ refnum: "<class>", of: <the control's data type> }`, as LabVIEW's
   "DigNum (strict)": the data type is worked out when types are resolved (the `.sdg` keeps `{ refnum }` on the
   constant) and travels along wires, tunnels and reference outs, so a node fed by any of them knows Value's type.
2. **A refnum is the control's identifier**: the compiler lists the controls the OVI's references name and a
   reference is its index plus one, a U32 in memory; 0 is Not A Refnum. Not A Number/Path/Refnum? takes it
   (measured: FALSE on a constant, TRUE on a null refnum).
3. **An explicit node runs as the implicit one** through its control: the same rows, Value waits for the drawing
   (measured: ≈ 290 µs a write against ≈ 320 implicit, panel open), the same failing-row source with `<APPEND>`.
   **reference out is the reference in, unchanged, even with an error in** (measured: a node not chained to the
   error reads the control through it).
4. **A refnum that names no control** gives error 1055 with the source `Property Node in <chain>` (no row, no
   `<APPEND>`), all rows their defaults, with Ignore Errors on too, and it **replaces a warning in**; an error in
   passes unchanged instead (measured). An unwired reference breaks the OVI (measured: "Contains unwired or bad
   terminal").
5. **The control refnum on the panel**, `refnum-control` and `refnum-indicator`, of a strict refnum type: made by
   Create ▸ Control or Indicator on a reference's terminal or wire, a 36 × 48 page that shows no value, Not A Refnum by
   default (measured: a node fed by it gives 1055). On a subOVI's connector it passes the caller's reference in
   (measured: the subOVI writes the caller's control). Two strict refnums of different data types do not wire
   (measured: "Class conflict"). **Create ▸ Control and Indicator on the reference constant work in Solder**, where
   LabVIEW 2026 Q3 closes with an internal error: Solder does what the rows name instead of copying a crash.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The run-time rules of §4 (error in, a warning, a failing row, Ignore Errors, rows in order, the sources) | `test/core/property-node-run.test.mjs`, on one thread and on a pool | **Verified** (2026-10-30) |
| Value is the panel's record, and a write never waits for a viewer (DT-127 §3) | `test/core/property-node-run.test.mjs` (a later row reads the write; a viewer that never answers is never asked) | **Verified** (2026-12-09); a terminal read after the write is not tested yet |
| Instr's rows (§5): auto-open, defaults, NSUP_ATTR on a socket, the timeout limit | `test/core/property-node-run.test.mjs` against the test instrument | **Verified** (2026-10-30); the serial rows' short names and types are unverified (`properties.json`) |
| The panel rows of §6 | `test/editor/panel-properties.test.mjs` (the editor's answers and drawing), `test/core/property-node-run.test.mjs` (Position and Bounds as clusters, the windowless panel) | **Verified** (2026-10-30) against the measurements; Disabled 2's shade is not measured, and what Label.Text and Position written while running do, nor whether the state outlives the Run, is **unverified** |
| The editor (§7): Create ▸ Property Node ▸ and Property for Instr Class ▸ from the catalog, the look and terminals, the node's menus, the edits of the rows as one undo step each, the Instr node from VISA Advanced, the link through paste | `test/editor/property-nodes.test.mjs` against the measurements (spec/05 rules 115–119, spec/06 §20); `test/core/property-node.test.mjs` (a label's Position is not done) | **Verified** (2026-10-30) by test; where LabVIEW's node hangs from the cursor, where a node made from the panel lands, the Instr header menu and a paste into another OVI are **unverified** |
| The node's look and menus by eye | Compared with LabVIEW's captures under Xvfb (`labview-captures/reports/2026-11-03-property-node-solder-compare.md`) | **Verified** (2026-11-03): size, glyphs, bar, header and row menus; the Old School theme not looked at |
| Control references (§2), look and menus: Create ▸ Reference, the constant, its teal wire, Property for <class> Class ▸ and the explicit node, Disconnect From Control | `test/editor/control-references.test.mjs` against `labview-captures/reports/2026-11-03-control-references.md` (spec/05 rule 120, spec/06 §20) | **Verified** (2026-11-03) by test; Link to on a reference and the string class's names are **not built** |
| A node fed by a reference runs as the implicit one (amendment of 2026-11-03, 1–4): the rows, the wait for the drawing, reference out with an error in, the chain's types, 1055 and its source, a warning replaced, an unwired reference | `test/core/control-reference-run.test.mjs` against `reports/2026-11-03-control-reference-run.md` and `-errors.md` | **Verified** (2026-11-03) by test; whether every row "runs" with a null refnum and Ignore Errors is not observable in LabVIEW; Close Reference (no effect on a control reference, measured) is not built |
| The control refnum (amendment, 5): Create ▸ Control/Indicator from a reference, its page and terminal, Not A Refnum by default, a subOVI writing the caller's control, the class conflict | `test/core/control-reference-run.test.mjs`, `test/editor/control-references.test.mjs` against `reports/2026-11-03-control-reference-subvi.md` and `-references.md` Q2 | **Verified** (2026-11-03) by test; the compact terminal, the Refnum palette and the refnum's menus are **not built** |
| The control reference pieces by eye (stage e): the constant, the explicit node, Disconnect From Control, the refnum's terminal and page | Compared with LabVIEW's captures under Xvfb (`labview-captures/reports/2026-11-03-control-reference-solder-compare.md`, two passes) and corrected (the terminal is 38 × 38, the Boolean node 100 px, glyphs redrawn) | **Verified** (2026-11-03) within the editor's font (the strict nodes are 2–4 px wider, the font is not LabVIEW's); the last touches to the terminal's glyph are not re-captured |
| Long Names and No Names; whether the label above an implicit node follows a rename; Caption.Text on a control with no caption; a subOVI writing its own indicator with its panel closed; whether changes made at run time are saved | To measure in LabVIEW | **Unverified** |

## DT-073

**`ovi.lib`, Solder's own library of OVIs: OVIs drawn anew that ship with Solder, referenced from a `.sdg` by a
symbolic path and opened and edited as LabVIEW opens vi.lib's.**

- **Status:** Accepted on 2026-11-05 by the developer (symbolic path; editable as LabVIEW). It is what [DT-070](#dt-070)
  §7 waits for (VISA Configure Serial Port) and the library [DT-071](#dt-071) names.
- **Why:** measured on 2026-11-05 (`labview-captures/reports/2026-11-05-vilib-and-type-polymorphic.md` §A): LabVIEW
  stores a vi.lib subVI as `<vilib>\Utility\error.llb\Clear Errors.vi` and resolves it against the installation; its
  hierarchy says "(vi.lib)"; the VI opens with no lock or warning, can be edited, and closing it asks Save, Defer
  Decision or Cancel.

### Decision

1. **A folder `ovi.lib/`** in the repository, shipped inside the application, holds Solder's library OVIs as `.sdg`
   files (and `.sdp`, [DT-074](#dt-074)) in folders like vi.lib's (`Instr/`, `Utility/`). Every one is drawn anew from
   what was measured: never NI's diagrams, icons or help texts (rule 3).
2. **A caller references one by a symbolic path**, `"vi": "<ovilib>/Instr/VISA Configure Serial Port (Instr).sdg"`,
   resolved against the `ovi.lib` of the Solder that opens it; a user's subOVI keeps its path relative to the caller.
   The hierarchy and the subOVI's tip say "(ovi.lib)".
3. **It opens and edits like any OVI**, as LabVIEW's: double-click opens its panel, its diagram can be changed, and Save
   writes into `ovi.lib` when the folder can be written (an installed application usually cannot: the system's error is
   shown). The Defer Decision dialog comes when several OVIs share one in memory.
4. **It compiles as any subOVI**: no special case in the core.
5. **Palette entries** that LabVIEW fills with a vi.lib VI place the `ovi.lib` OVI (`bloque: "subvi"` with its path).
   As LabVIEW's (measured, `labview-captures/reports/2026-11-05-palette-files.md`): its palettes are `.mnu` files that
   name each entry by path (`serial.mnu` → `<vilib>\Instr\_visa.llb` and the names in it), so a VI added to vi.lib
   does not reach a palette. Solder's inventory is that list: an OVI put in `ovi.lib` reaches a palette only through
   its inventory entry.
6. **Later, `user.lib` and `instr.lib`** with their own symbolic paths (`<userlib>`, `<instrlib>`): folders of the
   user's, whose palettes (User Libraries, Instrument Drivers) are filled from what the folder holds, as NI documents
   (the files on disk agree; LabVIEW's sync itself is unverified). A user drops an OVI there and finds it in the palette.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The symbolic path, its resolution against the ovi.lib of the Solder that opens it, a path chosen in ovi.lib stored symbolically and never rebased, the hierarchy's "(ovi.lib)", the folder shipped outside the archive | `test/editor/ovi-lib.test.mjs` | **Verified** (2026-11-05) by test; no window shows the hierarchy or a subOVI's tip yet, so "(ovi.lib)" is only the name they will use; Save into an installed, read-only ovi.lib is **unverified** |

## DT-074

**Polymorphic OVIs: a `.sdp` file listing its instances, a subOVI node that picks one by hand or by the types wired, and
LabVIEW's selector and menus.**

- **Status:** Accepted on 2026-11-05 by the developer (a `.sdp` file of its own; VISA classes later; users make their
  own, so it must be easy to use). VISA Configure Serial Port ([DT-070](#dt-070) §7) is the first one.
- **Why:** measured on 2026-11-05 (`labview-captures/reports/2026-11-05-polymorphic-vi.md`,
  `2026-11-05-vilib-and-type-polymorphic.md` §B) on VISA Configure Serial Port and Write Delimited Spreadsheet.vi.

### Decision

1. **The file**, `.sdp` (*Solder Polymorphic*), JSON with its schema: the instances in order (each an OVI path, a menu
   name and a selector name), Show Selector by Default, Allow Polymorphic OVI to Adapt to Data Type, and which icon the
   node draws (the polymorphic OVI's or the instance's).
2. **The node** is a subOVI whose `config` names the `.sdp`, `instance` (null for Automatic, else an index) and whether
   the selector shows. Its terminals and behavior are the chosen instance's; it compiles as a call to that instance.
3. **Automatic** (measured): unwired, the first instance; wired, the first instance in order whose connector takes every
   wired input without breaking a wire; if none does, the first instance, its wire broken with the error of a wire of
   different types. Select Type ▸ ticks only Automatic while it is on, whatever it picked; picking an instance ticks it
   and turns Automatic off, and a wire that instance does not take breaks.
4. **The look and menus as measured:** the polymorphic OVI's 32 × 32 icon, the selector hidden by default (Visible
   Items ▸ Polymorphic VI Selector), a ring 1 px under the icon, centred on it, as wide as its text, showing the menu
   name ("Integer") with a dropdown triangle; the node menu with Select Type ▸ and Open Polymorphic VI; double-click
   opens the chosen instance.
   *Amended 2026-11-15 (reports/2026-11-15-poly-selector.md):* a ":" in a Menu Name makes cascading submenus, in Select
   Type ▸ and in the ring's dropdown, which opens over the ring (its left edge on the ring's, its top 2 px above); the
   rows along the path to the instance are ticked; Automatic and its separator are rows only when the OVI adapts to the
   data type (not greyed otherwise). Enter in the Selector Name field types a line break; the ring then has one line per
   line of the name (19 px + 15 per extra line) and the list's row grows to match. Code: `core/model/polymorphic-menu.mjs`.
5. **Users make their own:** File ▸ New ▸ Polymorphic OVI and the Polymorphic OVI window (measured: Instance VIs with
   VI Name, Menu Name and Selector Name; Add..., Remove, Edit Name..., Edit Icon..., Help and the reorder arrows; Draw
   Polymorphic VI Icon or Draw Instance VI Icon; Show Selector by Default; Allow Polymorphic VI to Adapt to Data Type),
   also reached by Open Polymorphic VI on a node, are built with the rest, not left greyed. Where LabVIEW only says "You
   have connected two terminals of different types" naming the first instance's type, Solder says it too and adds what
   came in and which instances there are, so a user can tell why none was picked.
6. **VISA classes later:** Solder's VISA resource name has no VISA class yet, so Automatic picks (Instr) for VISA
   Configure Serial Port and (Serial Instr) is picked by hand; both behave alike on a serial port in Solder. Select VISA
   Class ▸ on the constant stays a hole with its reason.

### Details fixed while building it (2026-11-05)

- **The file** (`docs/schema/sdp.schema.json`, `core/model/polymorphic.mjs`): `solder-polymorphic` (version 1),
  `instances` (`ovi`, a path relative to the `.sdp` or `<ovilib>/…`; `menu-name`, the file name when left out;
  `selector-name`, the menu name when left out), `show-selector-by-default` (false), `adapt-to-data-type` (true),
  `draw-icon` (`polymorphic` or `instance`) and `icon`, the 32 × 32 icon as the text of an SVG drawn anew, kept in the
  file so that a polymorphic OVI is one file. It is drawn as an image, so nothing in it runs.
- **The node's config:** `vi` (the `.sdp`), `instance` (null for Automatic, else the index picked), `selected` (the
  instance Automatic picked, kept as LabVIEW keeps Selected Type while Automatic is on, so the file reads and
  compiles without choosing again) and `selector`.
- **Its terminals are named by connector cell** (`cell-5`): the instances share one connector, as in LabVIEW, and a
  wire stays on its terminal when another instance is chosen whatever the instance calls its control. The compiler
  writes the instance's own slots (`calleeName`).
- **Automatic prefers an exact fit:** the first instance that takes every wired input as it comes, else the first
  that takes them with a coercion, else the first, its wire broken. Measured: 2D DBL picks (DBL) though (I64) comes
  first and would take it coerced; 1D I32 picks (I64). Only wired inputs count.
- **The selector shows the selector name.** In both measured OVIs it equals the menu name ("Integer"; VISA's are
  the VI names); where the two differ is **unverified**.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The `.sdp` file and its schema, the node's terminals by cell, Automatic (unwired, exact before coercion, none fits), an instance picked by hand, the broken wire's message with what came in and the instances, the call compiled as the chosen instance, the hierarchy read with the `.sdp` | `test/core/polymorphic.test.mjs` | **Verified** (2026-11-05) by test |
| Select Type ▸, the selector ring and its geometry, the icon as a data-URI image, the node menu, Automatic kept up to date on every edit, double-click opening the instance | `test/editor/polymorphic-nodes.test.mjs` (spec rule 121) | **Verified** (2026-11-05) by test; what a click on the ring opens, the ring's text padding and its exact blue are **unverified** |
| File ▸ New... and the Polymorphic OVI window: its controls at the measured rectangles, the list, Add... / Remove / Move / Edit Name..., the options, Edit Icon..., the title and menu bar, Save as a `.sdp`, File ▸ Open, Open Polymorphic OVI, refreshing the callers | `test/editor/polymorphic-window.test.mjs`, `test/editor/new-dialog.test.mjs` (spec rules 122 to 124) | **Verified** (2026-11-05) by test; Edit Icon... takes an SVG file until there is an icon editor (a deviation); the rows of the menus but File's, colours, fonts, resizing and what Remove selects are **unverified** |

## DT-075

**Connector panes: LabVIEW's 36 patterns by their number, and a terminal's cell is LabVIEW's connector index.**

- **Status:** Accepted on 2026-11-05 by the developer ("all of them, with LabVIEW's indices"). VISA Configure Serial
  Port ([DT-070](#dt-070) §7) uses pattern 4833, which Solder lacked.
- **Why:** measured on 2026-11-05 (`labview-captures/reports/2026-11-05-connector-4833.md`) two ways that agree: the
  table of NI's example `Connector Pane Pattern Reference.vi` (each pattern 4800–4835 with the rectangle of every
  connector index) and VIs built by scripting with control tN on index N, found on a subVI node. The grid of the
  Patterns submenu was matched thumbnail by thumbnail; a blank VI's current pattern is 4815, the 4-2-2-4. LabVIEW
  numbers 4815 from the bottom right, up each column, right to left, while Solder had numbered it its own way.

### Decision

1. **Every pattern by LabVIEW's number** (`core/model/connector-patterns.mjs`): the rectangles of its terminals in the
   order of the connector index, and the grid order of the Patterns submenu.
2. **A terminal's `cell` is LabVIEW's connector index**; the `.sdg` names the pattern by its number (`4815`, the
   default when left out). The format goes to **version 2**; a version 1 file is migrated on reading (cell n of
   4-2-2-4 becomes 11 − n, `"4-2-2-4"` becomes 4815), so every released file still opens with its terminals where
   they were.
3. **An OVI's pane is drawn and its subOVI node's terminals placed by its own pattern.** Changing the pattern from
   the Patterns submenu, Add/Remove Terminal, Rotate and Flip stay holes with their reason until what LabVIEW does with
   the terminals already assigned is measured.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The 36 patterns cover their pane once each, the grid order, 4833's cells, 4815's indices | `test/editor/connector-patterns.test.mjs`, `test/editor/connector-pane.test.mjs` | **Verified** (2026-11-05) by test |
| A version 1 connector migrates to LabVIEW's indices with its terminals in the same place | `test/end-to-end/format-versions.test.mjs` | **Verified** (2026-11-05) by test |
| Where a terminal of a middle cell, or of a cell as wide as the pane, meets the subOVI icon | — | **Unverified** |

### Amendment of 2026-11-13: choosing a pattern

Measured the same day ([`connector-pattern-change`](../../labview-captures/reports/2026-11-13-connector-pattern-change.md)),
which opens the first of §3's holes:

1. **Patterns ▸ changes the pattern and moves the terminals by position**, not by index or side: each assigned terminal
   goes to the cell of the new pattern whose centre is nearest to its old cell's, the nearest pairs first, one terminal
   per cell; a terminal left without a cell is dropped and its control stays. No dialog. Ties go to the lower new
   index, then the lower old one (the simplest order that fits; no measured case tells it apart). Built in
   `core/model/connector.mjs` (`changePattern`).
2. **Add and Remove Terminal, Rotate and Flip stay holes.** LabVIEW keeps a turn or a flip of the pane apart from the
   pattern number (the Patterns grid still outlines 4815 after Rotate 90 Degrees, and Remove Terminal from 4815 gives a
   turned 4829), which Solder's connector, a pattern number alone, does not hold; their own decision comes when they are
   needed. The measured ladders of Add and Remove are in the report.
3. **Callers.** LabVIEW marks every caller broken when a subVI's pattern changes, even if the wired terminals survive;
   Solder does not yet (not built).

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Patterns ▸ moves each terminal to the nearest cell and drops what is left, as in eleven changes from 4815 with five terminals and 36 with one | `test/editor/connector-patterns.test.mjs` | **Verified** (2026-11-13) |
| The tie order | — | **Unverified** |

## DT-076

**DAQ: Solder's acquisition layer is called DAQ, clones DAQmx's API one to one, and runs on a native engine over
drivers that can be swapped.**

- **Status:** Accepted on 2026-11-05 by the developer, before plan step 5 (it was left open on 2026-11-03). Its details
  wait for the measurement of DAQmx in LabVIEW with a simulated NI device ([DT-064](#dt-064)).
  Amended on 2026-11-06 with those details (§5–§10), which replace §3's simulated driver served by Crucible; §6 replaced the same day by [DT-079](#dt-079) §5.
- **Why:** NI-DAQmx is a driver, not a hardware family: one API (the DAQmx palette, its tasks and channels) over every
  NI acquisition device. "NI-DAQ" and "DAQmx" are NI's names; "DAQ" (*data acquisition*) is the generic word, and the
  clearest one for whoever comes from LabVIEW. "openDAQ" is an open SDK of Dewesoft and HBK, so a name like it would be
  confused with theirs. The developer's goal is to **open National Instruments' VIs in Solder some day**: whatever a
  LabVIEW diagram holds must exist in Solder, node for node, so the diagrams are identical. The reverse is not needed:
  Solder may add functions LabVIEW lacks.

### Decision

1. **The name is DAQ.** Where LabVIEW says DAQmx, Solder says DAQ: the palette, the OVIs ("DAQmx Read" is "DAQ Read",
   "DAQmx Create Virtual Channel" is "DAQ Create Virtual Channel"), the task and channel refnums, the Property Node
   classes. Nothing else of NI's (code, icons, help texts) is copied (CLAUDE.md rule 3).
2. **DAQmx's API one to one** ([DT-035](#dt-035)): the same OVIs, in the same palette places and order, with the same
   polymorphic instances, terminals, connector indices ([DT-075](#dt-075)), defaults and errors; tasks as refnums;
   the same Property Node classes and rows. A LabVIEW VI that uses DAQmx maps onto Solder node by node. That is the
   base; Solder's own additions come after it and never change it.
3. **One layer over every driver.** The engine (tasks, buffers, timing, triggers) is native, in `native/solder-io`,
   and the nodes are catalog blocks, as VISA's are. Below it, drivers that can be swapped:
   - **SCPI over VISA** first, for our own hardware (the classic ESP32 of plan step 5, the GateMate board later):
     SCPI for control, IEEE 488.2 binary blocks for data.
   - **Simulated**, served by Crucible, for the tests and for whoever has no hardware, as NI MAX's simulated devices.
   - **NI-DAQmx**, calling NI's C library only when the user has installed NI's driver (as Python's `nidaqmx` does),
     after reading its licence.
   - **openDAQ** (Apache 2.0) and **Comedi** (Linux kernel drivers): ideas, without commitment.
4. **Before building it**, DAQmx is measured in LabVIEW with a simulated NI device: the palette, the OVIs and their
   connectors, the Property Node classes, the errors. Each part gets its rules in the spec then.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The DAQ palette, OVIs, connectors and Property Node classes are DAQmx's | Measurement of DAQmx with a simulated device, then tests per OVI | **Not built** |
| A LabVIEW VI that uses DAQmx maps onto Solder node by node | — (opening NI's VIs is a future goal) | **Unverified** |

### Amendment of 2026-11-06 (the details, after measuring DAQmx)

Accepted on 2026-11-06 by the developer, as proposed the same day after DAQmx was measured with NI-DAQmx 2026 Q4 and
two simulated devices: the palette (`labview-captures/reports/2026-11-06-daqmx-palette.md`) and the basic flow
(`2026-11-06-daqmx-create-channel.md`, `-timing-trigger.md`, `-read-write.md`).

5. **One type, `"daq-name"`, with a kind**, as LabVIEW's single DAQmxName class (control) and DAQmxNameConstant
   (constant), measured on 2026-11-06 (`labview-captures/reports/2026-11-06-daqmx-types.md`; this corrects the two
   types proposed the same day). The kinds are LabVIEW's: `task`, `global-channel`, `physical-channel`, `terminal`,
   `scale`, `device`, `switch`. A task is laid out by the compiler as `{ name: string, task: U32 }`, as a VISA resource
   name is ([DT-066](#dt-066) §1), because LabVIEW shows it as `["", 0]` (*amended by [DT-087](#dt-087), 2026-11-13 §7:
   `{ name, number: U32, record: U64 }`*); the other kinds are strings. Every kind has
   the same #7f007f wire and constant (with the I/O glyph and the dropdown); kinds do not connect to each other, every
   kind coerces to a string and a string to every name input, with a coercion dot. The name filter (I/O Name
   Filtering…: I/O type, port/line filtering, internal channels, advanced terminals) is part of the constant and the
   control. A task is released when its top-level OVI stops, without Clear Task.
6. *(Its primitives are replaced by a Call Library Function Node into `solder-daq`: [DT-079](#dt-079) §5.)*
   **The nodes are polymorphic OVIs of `ovi.lib` over a few primitives** ([DT-073](#dt-073), [DT-074](#dt-074)):
   `ovi.lib/DAQ/` holds `DAQ Read.sdp`, `DAQ Create Virtual Channel.sdp` and the rest, whose instances are OVIs with
   LabVIEW's instance names, menu paths, ring texts, connector 4833, indices and defaults (`DAQ Read (Analog 1D DBL
   1Chan NSamp).sdg`, …). Inside, each instance calls a primitive block (`daq-create-channel`, `daq-timing`, `daq-read`,
   …) compiled as an external wait answered by the I/O process, as VISA's are ([DT-066](#dt-066) §3). So a LabVIEW
   diagram that names "DAQmx Read.vi" with an instance maps onto one Solder node, and the core keeps few primitives.
   Errors carry DAQmx's codes (-200220, -200077, -200284, …) with messages written anew.
7. **The engine** in `native/solder-io` keeps tasks through their states (created, verified, running, stopped,
   cleared), with their channels, timing, trigger, a ring buffer and a read position, over drivers behind one trait
   whose capabilities (channels, ranges, maximum rate) are data, so errors such as a rate above the maximum come from
   them. Devices are named in a configuration file, `daq-devices.conf` (as `visa-ports.conf` names serial ports), as
   MAX does: `Dev1 = simulated:<profile>`, `Dev2 = scpi:ASRL3::INSTR`. The profiles are Solder's own, not NI's models.
8. **The simulated driver lives in `solder-io`**, not in Crucible (this replaces §3's "served by Crucible"): NI's
   simulated devices live in the driver, with no other process, and the tests stay deterministic. It reproduces what
   was measured, quirks included: a sine of about 4.8 V with about 0.09 V rms of noise, one cycle per finite
   acquisition, and a read of more samples than a finite task holds returns what it holds with no error. The real
   drivers behave as their hardware does. Crucible keeps serving the SCPI driver's tests.
9. **The SCPI driver** reaches the ESP32 of plan step 5 over VISA, first with on-demand reads and writes only: its
   firmware has no buffered acquisition yet.
10. **Stage A:** Create Virtual Channel (AI Voltage, AO Voltage, Digital Input, Digital Output); Timing (Sample Clock);
    Trigger (Start None, Start Digital Edge); Start, Stop, Clear and Wait Until Done; Read (Analog DBL 1Chan 1Samp, 1D DBL
    1Chan NSamp, 1D DBL NChan 1Samp, 2D DBL NChan NSamp, Digital Bool 1Line 1Point, Digital U32 1Chan 1Samp); Write
    (Analog DBL 1Chan 1Samp, 1D DBL 1Chan NSamp, 2D DBL NChan NSamp, Digital Bool 1Line 1Point); the whole DAQ palette,
    what is not done greyed with its reason, in the palette and in each ring's menu. **Stage B**, in order: the waveform
    and timestamp types (their own DT; Solder has neither, and LabVIEW's are native), which open the Waveform instances;
    counters; DAQ Property Nodes ([DT-072](#dt-072)); buffered acquisition on the ESP32 (firmware and SCPI commands).

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The basic flow's instances, connectors, defaults and errors are DAQmx's | The 2026-11-06 reports, then tests per instance | **Measured, not built** |
| The simulated driver gives what NI's simulated device gives | Tests against the 2026-11-06 measurements | **Not built** |

## DT-077

**Solder is 1.0 when a LabVIEW developer can do in it everything Core 1 and Core 2 teach, with LabVIEW's results,
without losing work, on Windows and Linux; and when people outside the project have used a release candidate for
four months without a serious fault. A coverage figure is not a condition.**

- **Status:** Accepted on 2026-11-05 by the developer, as proposed the same day except the time of the release
  candidates, raised from four weeks to **four months**.
  Amended the same day: inplaceness is a condition (§8).
- **Why:** a 1.0 is a promise about what is in it, not about what is missing. LabVIEW 1.0 (1986) ran only on the
  Macintosh and CATIA V1 (1981) was an add-on to CADAM; both shipped with known faults and far less than their later
  versions. What they promised worked well enough for their users to rely on it. Solder's users come from LabVIEW,
  so the yardstick is theirs: NI's first certification, the CLAD, covers Core 1 and Core 2. Below that line a LabVIEW
  developer cannot write the programs they write at work (no Event Structure, no queues, no executable); above it
  (Core 3, classes, frameworks) is what a 1.x can add without breaking anything.

### Decision

1. **Scope: Core 1 and Core 2, every lesson** ([DT-054](#dt-054) extended). Core 1 including its hardware lessons,
   done on the ESP32 and on Crucible's instruments through VISA and DAQ ([DT-064](#dt-064), [DT-076](#dt-076));
   Core 2 with the Event Structure, queues and channel wires, VI Server, configuration files, error handling and
   building an executable and an installer. Each exercise is written anew (rule 3), built in LabVIEW and in Solder,
   and a test compares their outputs value by value, as `test/end-to-end/examples.test.mjs` does today.
2. **Everything else stays greyed and says why** ([DT-035](#dt-035)). [`coverage.md`](coverage.md) reports where
   Solder is; no percentage of it is a condition for 1.0.
3. **No work is lost.**
   - The `.sdg` format of 1.0 is a promise: every 1.x opens every file saved by 1.0 or later, and every beta's file
     through its migration ([DT-055](#dt-055)); a newer file is refused with a clear message, never opened wrong.
   - A crash of the editor or of a Run leaves the unsaved OVIs recoverable on the next start, as LabVIEW's
     recovery dialog does (to be measured).
   - A valid file that cannot be opened is a blocker, whatever its cause.
4. **No known blocker.** A public list of known issues (`docs/known-issues.md`). A blocker is a crash, a lost or
   damaged file, a wrong result, or a Core 1 or Core 2 task that cannot be done; none is open at release. Every
   other known fault is on the list, with its workaround if it has one.
5. **Release candidates.** When 1 to 4 hold, `1.0.0-rc.1` is published and features are frozen: only fixes go in,
   each with its test. 1.0.0 is tagged when **four months** pass after the last candidate without a new blocker,
   and when **at least five people outside the project** have done some Core 1 or Core 2 exercises with it.
6. **Platforms: Windows 10/11 and Linux (AppImage and deb)**, each installed, used and uninstalled on a clean machine
   for every candidate. macOS waits for 1.x: there is no Mac to test it on.
7. **Help.** The Context Help window, with a text of our own for every function, control and structure that is
   built; Explain Error; and Find Examples with the Core 1 and Core 2 exercises as Solder's examples.
8. **Performance, measured and written down before the candidate**, with a test for each where it can: start-up
   time, opening and compiling an OVI of a few hundred nodes, the time from Run to the first indicator, and an
   acquisition loop on the ESP32 that loses no samples at its nominal rate. The budgets are set after measuring
   LabVIEW doing the same. **Unverified** until then.
   **Inplaceness ([DT-042](#dt-042) §5) is done before the candidate** (amendment of 2026-11-05): a node writes over
   its input's buffer when it is the last one that uses it, as LabVIEW does, and a benchmark of large arrays (a
   million elements through a loop with a shift register, Replace Array Subset, Build Array) is compared with LabVIEW.
   Talked over that day: compiled to WebAssembly, Solder may be somewhat slower than LabVIEW's LLVM code on scalar
   arithmetic, which a laboratory program hardly notices, but copying large arrays where LabVIEW does not would make
   it many times slower, and that is the real risk to performance.
9. **Legal and safety review.** No NI bitmap or text (rule 3), checked file by file; the trademarks Solder names
   (LabVIEW, DAQmx, NI) only as references; the licences of every dependency compatible with AGPL-3.0; Electron's
   hardening (context isolation, no remote content, no `nodeIntegration` in pages that show user data).
10. **After 1.0.** Semantic versioning: 1.x adds and fixes, never breaks an OVI or a file; anything that breaks waits
    for 2.0. The release branches of [DT-057](#dt-057) come back ([DT-062](#dt-062) §6): the latest 1.x gets fixes;
    a serious fix goes out at once.

### What is not a condition

The panel styles and themes beyond Old School and Solder, pixel-level differences from LabVIEW that do not change
what a user can do, the palettes outside Modern (Silver, System, Classic), Mathematics and Signal Processing,
classes, the Actor Framework and Core 3, macOS, and the future textual language (`.sdt`).

### Answered on acceptance

- **Core 2 is in 1.0**, not left to the 1.x versions.
- **Five outside testers**, and **four months** without a new blocker after the last candidate (the developer's
  change; the proposal said four weeks).
- **Recovery after a crash is a condition** for 1.0.
- **macOS is out of 1.0.**

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Every Core 1 and Core 2 exercise gives LabVIEW's results | One end-to-end test per exercise, like `examples.test.mjs` | **Not built** |
| Every file of 1.0 or later, and of each beta, opens in every 1.x | `test/end-to-end/format-versions.test.mjs` with fixtures from every release | **Partly built** (betas) |
| No blocker is open at release | `docs/known-issues.md`, reviewed for each candidate | **Not built** |
| The installers work on clean machines | A checklist run on Windows and Linux per candidate | **Not built** |
| Performance stays within its budgets | Tests per budget, after measuring LabVIEW | **Unverified** |
| Large arrays are not copied where LabVIEW does not copy them | The large-array benchmark against LabVIEW, and tests of which nodes reuse their input's buffer | **Not built** |

## DT-078

**An OVI saves where its windows were and how far each canvas was scrolled, as LabVIEW does; the `.sdg` format goes to
version 3.**

- **Status:** Asked for by the developer on 2026-11-05 ("the size of the windows is saved when the VI is saved"),
  measured that day (`labview-captures/reports/2026-11-05-scrollbars-and-window-bounds.md` §B).

### Decision

1. **What is saved:** in `layout.windows`, for the Front Panel and the Block Diagram, the outer bounds of the window
   on the screen (`x`, `y`, `width`, `height`, unmaximized) and, when it was scrolled, its `origin`, the point of the
   canvas at the top left of its visible area. A hidden Block Diagram saves its last bounds, as LabVIEW's does.
2. **When:** on every Save, by the main process, which owns the windows (`editor/electron/saved-windows.mjs`).
   Moving, resizing or scrolling a window **never makes the OVI modified** and closing does not ask about it; a
   Save with nothing modified still writes them. Measured in LabVIEW.
3. **Opening:** the windows open at the saved bounds while those still fall on a screen, and otherwise where a new
   OVI's open; each canvas starts at its saved origin.
4. **Format:** `layout` is presentation (spec/02 §2), so the compiler does not read it. The field is optional, but
   the format is frozen ([DT-055](#dt-055)): it raises `solder` to 3, and the migration from 2 only changes the number.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The windows are read and written again unchanged, and satisfy the schema | `test/end-to-end/qvi-round-trip.test.mjs` | Built |
| Moving or scrolling never marks the OVI modified; an edit does | `test/editor/saved-windows.test.mjs` | Built |
| A window opens at its saved bounds only while they fall on a screen | `test/editor/saved-windows.test.mjs` | Built (what LabVIEW does off-screen is **unverified**) |

## DT-079

**Solder is the language and its GUI; libraries are made on it as LabVIEW's are, by whoever wants to. After Core 1,
everything native is completed, then Core 2. The language offers libraries LabVIEW's two doors: a Call Library
Function Node and an add-ons folder, both native. DAQ waits for them and becomes the first library built on them.**

- **Status:** Accepted on 2026-11-06 by the developer, who proposed it ("the libraries can be treated apart: we give
  them the idea, and specialized groups do them, so we focus on the language and the GUI") and chose to build the two
  doors before DAQ, "because there may be groups that can help".
- **Why:** measured in the VM on 2026-11-06, LabVIEW's Mathematics palette is not native: its `.mnu` files are in
  `menus\Categories\Mathematics\`, its functions are 1411 ordinary VIs in `vi.lib\Analysis\*.llb`, and `Mean (DBL).vi`
  is a Call Library Function Node into `resource\lvanlys.dll` (`labview_inspect_vi`); `Mean.vi` is polymorphic over
  `Mean (DBL).vi` and `Mean (CDB).vi`. DAQmx is the same (VIs over `nicaiu.dll`, installed as an add-on in
  `C:\Program Files\NI\LVAddons\nidaqmx`), and so are third-party libraries (`LVAddons\jki-dragon`). Anyone writes a
  library for LabVIEW as VIs in G, or VIs that wrap compiled code through the Call Library Function Node, with `.mnu`
  palette files, installed as a package; LabVIEW itself is not touched. Solder has the first half (OVIs, `ovi.lib`,
  polymorphic OVIs, palette entries: [DT-073](#dt-073), [DT-074](#dt-074)) but not the second: today compiled code
  must go into `native/solder-io` and the core's primitives, so nobody can write a driver or a math library without
  changing Solder.

### Decision

1. **Order of work** (amends [DT-064](#dt-064)'s road; [DT-077](#dt-077)'s 1.0 is unchanged): Core 1 shapes the
   structure (primitives, `ovi.lib`, libraries); after it, **everything native** is completed; then Core 2's lessons
   are checked one by one (most of what Core 2 teaches is native: the Event Structure, queues and notifiers, VI Server,
   configuration files, building executables).
2. **Native** is what LabVIEW has inside itself: the primitives of Programming and Data Communication, VISA's
   primitives, the structures, the types (waveform and timestamp among them), the editor and its GUI, debugging,
   projects and the compiler; and the two doors of §3. **Libraries** are what LabVIEW installs as VIs: Mathematics,
   Signal Processing, DAQ, instrument drivers, IVI and the rest.
3. **The two doors are native**, each with its own DT after measuring LabVIEW:
   - **The Call Library Function Node**, so that an OVI calls compiled code. How it is done when everything compiles
     to WebAssembly ([DT-039](#dt-039)) — a native library called by the I/O process as VISA is today
     ([DT-065](#dt-065)), a WebAssembly module, or both — is decided then.
   - **An add-ons folder**, as `LVAddons`: a library brings its OVIs, palette files, help and compiled code, and is
     installed as a package without touching Solder.
4. **Libraries are made as LabVIEW's are**, by Solder's developers or by groups that specialize in one, on the same
   doors as anyone else. Solder's developers give each library its idea and its first measurements; the libraries
   that ship with Solder stay to LabVIEW's names and API ([DT-035](#dt-035), [DT-071](#dt-071)).
5. **DAQ waits for the two doors** and is then the first library built on them, as an example of how a library is
   made: its instances are OVIs that call a compiled `solder-daq` library through the Call Library Function Node, as
   DAQmx's call `nicaiu.dll`. This replaces [DT-076](#dt-076) §6's primitives in the core; DT-076's measurements,
   types (§5), engine (§7), drivers (§8, §9) and stages (§10) stand. The `daq-name` type is native (§2).

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| LabVIEW's Mathematics is a library of VIs over `lvanlys.dll`, with its own palette files | `labview_inspect_vi` of `Mean (DBL).vi` and the VM's folders, 2026-11-06 | **Measured** |
| A library can be written and installed without changing Solder | A library (DAQ) built on the two doors, installed from the add-ons folder | **Not built** |

## DT-080

**The Call Library Function Node is LabVIEW's, one to one; behind it a library is either native (`.dll`, `.so`,
`.dylib`), loaded and called by the I/O process, or a WebAssembly module (`.wasm`), loaded into the Run itself.**

- **Status:** Accepted on 2026-11-06 by the developer, as proposed the same day after measuring the node
  (`labview-captures/reports/2026-11-06-clfn.md`, `2026-11-06-clfn-run.md`). It is the first of [DT-079](#dt-079) §3's
  two doors.
- **Amended by** [DT-144](#dt-144) (2026-12-21): computed inside the module, the call made by one executor in Rust.
- **Why:** LabVIEW's libraries wrap compiled code through this node (`Mean (DBL).vi` over `lvanlys.*`, DAQmx over
  `nicaiu.dll`). Solder compiles to WebAssembly ([DT-039](#dt-039)) and already runs native code in a separate I/O
  process ([DT-065](#dt-065)): a native library goes there, which also keeps a fault in it from closing Solder; code
  that only computes can be compiled to WebAssembly, which runs in the Run at full speed, on every platform from one
  file, and cannot touch anything outside it.

### Decision

1. **The node, its dialog and its behaviour are LabVIEW's** (measured on 2026-11-06): Functions ▸ Connectivity ▸
   Libraries & Executables; the 40 × 27 node with a row per parameter and the return value, error in/out always and
   path in/out with Specify path on diagram; header #ffaf00 for Run in UI thread and #ffffcc for Run in any thread; the
   dialog "Call Library Function" with Function, Parameters, Callbacks and Error Checking, the same types, data types,
   formats and live C prototype; a library named in the dialog that cannot load breaks the OVI, while a path wired on
   the diagram fails at run time with 7 (not found), 12 (not a library) or 15 (no such function); a fault inside the
   code is error 1097.
2. **Native libraries** are loaded and called by the I/O process through a foreign function interface (in Rust,
   `libloading` and `libffi`), and the node is an external wait ([DT-066](#dt-066) §3). A fault there ends only the I/O
   process, which is restarted, and the node gives 1097, **even with Error Checking Disabled**, where LabVIEW itself
   crashes: Solder departs here on the safe side. Each call crosses processes and copies its arrays, so a tight loop of
   tiny calls is slow; that is the price of the safety.
3. **WebAssembly modules** are instantiated in the Run, sharing its memory, and called directly: for libraries that
   compute (mathematics, signal processing). They cannot reach the operating system or hardware.
4. **LabVIEW's platform wildcard** (`lvanlys.*`) picks each platform's file; a `.wasm` next to them is preferred,
   since it serves every platform.
5. **Threads:** Run in UI thread is one dedicated thread of the I/O process; Run in any thread, a pool. The Reserve,
   Unreserve and Abort callbacks join Solder's Abort.
6. **Open, for its own step:** Adapt to Type hands the data in Solder's own memory layout ([DT-042](#dt-042)), which is
   then documented as public for library authors (LabVIEW hands its handles); a wizard that makes OVIs from a C header,
   as LabVIEW's "Consider using a wizard instead...", comes later.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The node's terminals, prototype and saved configuration are LabVIEW's | `test/core/call-library.test.mjs` | **Built** |
| Numbers, pointers, strings and arrays reach the function and come back; errors 7 and 15 | `test/core/call-library-run.test.mjs` against Linux's C library; `cargo test` in `native/solder-io` (Linux, and kernel32 on Windows) | **Built** |
| A fault that ends the I/O process gives 1097 and the Run goes on | `test/core/call-library-run.test.mjs` with an I/O whose call fails; a real fault in the editor's I/O process | **Built** (the real fault **unverified**; the command line loads the library in its own process, which the fault ends) |
| The palette, the node drawn, its menu and the dialog in the editor, OK as one undo step | `test/editor/call-library-nodes.test.mjs` | **Built** (not compared by eye with LabVIEW yet) |

## DT-081

**Libraries are installed as add-ons, laid out as LabVIEW's `LVAddons`: one folder per add-on and API version, a
manifest, its OVIs, palettes, help, examples and compiled code, with the native parts split by platform; Solder reads
a system folder and a user folder at start-up, and an add-on's OVIs are named by symbolic `<ovilib>` paths.**

- **Status:** Accepted on 2026-11-06 by the developer, as proposed the same day after measuring LabVIEW's add-ons
  (`labview-captures/reports/2026-11-06-addons.md`). It is the second of [DT-079](#dt-079) §3's two doors.
- **Why:** LabVIEW keeps each add-on in `C:\Program Files\NI\LVAddons\<name>\<N>\` with a `lvaddoninfo.json`
  (`AddonName`, `ApiVersion` = "v" + the folder's name, `MinimumSupportedLVVersion`, `SupportedBitness` on the
  bitness parts), its `vi.lib`, `menus`, `help`, `examples` and `resource`; versions sit side by side (`lvai\1`,
  `lvai\26.3`); the parts that differ by bitness go in `<name>32` and `<name>64` under the same `AddonName`; the
  folder's path is a registry value shared by every LabVIEW version; the add-on's `menus` is overlaid on LabVIEW's at
  the same relative path, where NI's own parent palette already names it; NI Packages install it by copying. Solder's
  native code differs by platform rather than bitness, and its `.sdg` files must open on other machines.

### Decision

1. **Layout:** `<addons>/<name>/<api>/sdaddoninfo.json` with `AddonName`, `ApiVersion` ("v" + the folder's name, so
   several API versions coexist) and `MinimumSupportedSolderVersion`; beside it `ovi.lib/`, `menus/`, `help/`,
   `examples/` and `resource/`.
2. **Platforms instead of bitness:** the common part in `<name>`, native binaries in `<name>-<os>-<arch>`
   (`daq-windows-x64`, `daq-linux-x64`, …) under the same `AddonName`, with `SupportedPlatform` in their manifest.
   WebAssembly modules ([DT-080](#dt-080) §3) go in the common part.
3. **Two folders,** read at start-up: the system's (`C:\Program Files\Solder\Addons\` on Windows,
   `/usr/share/solder/addons` on Linux) and the user's (`~/.local/share/solder/addons` on Linux, the user's
   application data on Windows), so that a user can install without administrator rights, which LabVIEW does not offer.
4. **Symbolic paths:** an add-on's OVIs are named `<ovilib>\…` as `ovi.lib`'s are ([DT-073](#dt-073)), resolved over
   `ovi.lib` and every add-on's `ovi.lib/`, so an `.sdg` opens on another machine wherever the add-on is installed.
   LabVIEW reports add-on VIs by absolute path; Solder departs here on purpose. If two folders hold a file with the
   same relative path, ovi.lib's wins, then the add-ons' in the order found (decided 2026-11-07 by the developer); an
   add-on keeps its OVIs under a folder of its own (`DAQ/…`, as NI's `vi.lib\DAQmx`). The main process reads the folders
   once at start-up and hands the page an index of which folder holds each file, because the page cannot ask the disk.
5. **Palettes** (the form is superseded by [DT-086](#dt-086), 2026-11-08): an add-on's `menus/` is overlaid at the same relative path, as LabVIEW's; Solder's own palettes name
   in advance the places of the libraries Solder knows (DAQ in Measurement I/O, as NI's do), and a third party's
   manifest may say under which palette its entry goes.
5b. **The same add-on in both folders** (decided 2026-11-07 by the developer): the user's copy is used, because the
   user put it there on purpose. LabVIEW has a single add-ons folder, so it has no such case (its report
   `2026-11-06-addons.md` shows one folder and one registry path); this is a departure of Solder's, like the user folder.
6. **Installing** is copying the folder for now; a package format and a manager, as NI Package Manager or VIPM, get
   their own DT.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| LabVIEW's add-on layout, manifest and palette overlay are as described | The 2026-11-06 report | **Measured** |
| The manifest, the platform and version filters, and the user's copy winning | `test/core/addons.test.mjs` | **Verified** (2026-11-07) |
| A `<ovilib>` path leads into an add-on's `ovi.lib/`, ovi.lib's own file wins a clash, and nothing changes with no add-on | `test/core/ovi-lib-addons.test.mjs`, `test/editor/installed-addons.test.mjs` (real temporary folders) | **Verified** (2026-11-07) |
| An add-on's palettes appear in the editor | Editor tests with a test add-on | **Not built** |
| Whether LabVIEW needs a restart to see a new add-on | — | **Unverified** |

### Amendment of 2026-11-14: a release carries each add-on packed

Decided by the developer for 0.12.0-beta, the first release with an add-on: an add-on ships apart from the installers, as
DAQmx ships apart from LabVIEW, one zip per platform with the common part and that platform's part at its top
(`Solder-DAQ-0.12.0-beta-linux-x64.zip`), attached to the GitHub release. Installing is unzipping it into the user's
add-ons folder (§3) and restarting Solder, as §6's copying. `scripts/pack-addons.mjs`, run by `npm run dist`, leaves out a
platform part whose library is not built, and with `--for-release` refuses to go on without every one.
`test/scripts/pack-addons.test.mjs` (packing and, unzipped, read as installed). A package format and a manager remain
§6's own DT.

## DT-082

**During the beta, a packaged Solder looks for a newer release when it starts and, if there is one, offers it in a
message; if the user accepts, it is downloaded and installed when Solder closes. Help ▸ Check for Updates comes
later.**

- **Status:** Accepted on 2026-11-06 by the developer ("for now only the message when the app starts; Check for
  Updates later; it is only for the beta; for ovi.lib a warning is enough").
- **Why:** each release had to be downloaded and installed by hand. electron-builder already writes the update
  metadata (`dist/latest.yml`, `dist/latest-linux.yml`), and `electron-updater` 6.8 updates the three packages Solder
  ships: the NSIS installer on Windows (it runs the new installer), the AppImage (it replaces the file) and the `.deb`
  (it installs it with `dpkg`, asking for the administrator's password through `pkexec` or `sudo`). Since Solder's
  version carries `-beta`, it accepts GitHub pre-releases, which is how betas are published. LabVIEW has Help ▸ Check
  for Updates (`docs/schema/inventario-labview.json`, Getting Started's Help menu), whose behaviour is not measured yet.

### Decision

1. **When:** once, when a packaged Solder starts, against the GitHub releases of `anlaco/solder`. Not from the source
   tree, the tests or the captures (`SOLDER_CAPTURAS`), and never when `SOLDER_NO_UPDATE_CHECK` is set.
2. **What the user sees:** a message naming the new version, warning that `ovi.lib` is replaced by the new one (an
   edited OVI of `ovi.lib` is lost, [DT-073](#dt-073)), with Download and Later. Nothing is downloaded without that
   answer. When the download ends, a second message says that the update is installed when Solder closes; Solder never
   restarts by itself, so no unsaved OVI is put at risk. A failed check or download is only logged.
3. **Releases** upload `latest.yml`, `latest-linux.yml` and the AppImage's `.blockmap` next to the packages; without
   them the check finds nothing.
4. **Not signed:** a download is checked against the SHA-512 in the metadata, which catches a damaged file, not a
   forged release; signing the Windows executable is its own decision. *Amended by [DT-167](#dt-167) (2026-12-26): the release is signed, and
   nothing is offered without a good signature.*
5. **Help ▸ Check for Updates** stays greyed until it is measured in LabVIEW and built.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| No check unpackaged or with the opt-outs; the user is asked before downloading; the install waits for closing | `test/editor/update-check.test.mjs` with a fake updater | **Built** |
| A packaged beta finds, downloads and installs the next release on Windows, AppImage and `.deb` | By hand: 0.9.0-beta updated itself to 0.10.0-beta on Windows (2026-11-06, the developer); on Linux, a packaged build found and downloaded a release and started installing it on closing (2026-11-06) | **Verified** on Windows; the AppImage and `.deb` install **unverified** |

## DT-083

**A Case with an error cluster on its selector selects by status and code, and its frames are stored as codes after a
No Error value. Bundle By Name is the mirror of Unbundle By Name (DT-050): it stores the names of its rows and takes
their types from the cluster wired to input cluster.**

- **Status:** Accepted on 2026-11-06 by the developer (the error Case "complete", with frames by code; Bundle By Name
  "a mirror of DT-050"). Brought in by ErrorNoError.vi, built in Solder one to one
  (`examples/error-no-error/ErrorNoError.sdg`).
- **Complements:** [DT-041](#dt-041) (structures), [DT-043](#dt-043) (the error cluster), [DT-050](#dt-050).
- **Measured:** [`labview-captures/reports/2026-11-06-case-error-selector.md`](../../labview-captures/reports/2026-11-06-case-error-selector.md)
  (frames, menus, conversions, the runs of ErrorNoError.vi),
  [`2026-11-06-case-error-selector-2.md`](../../labview-captures/reports/2026-11-06-case-error-selector-2.md)
  (the hatched border, Add Case, frames of codes at run time) and
  [`labview-captures/reports/2026-11-06-bundle-by-name.md`](../../labview-captures/reports/2026-11-06-bundle-by-name.md).

### Decision

1. **The error Case's frames.** LabVIEW names them `No Error` and `Error ..`, and a numeric Case converted to an error
   one keeps its numbers as `Error 0`, `Error 1, Default`, `Error 2`: the codes are written as in a numeric Case after
   the word "Error". So `match` holds `{ "noError": true }` for No Error and, for the rest, integers and ranges
   `{ min, max }` of codes; `Error ..` is the range with neither end, `{}`. `core/model/error-case.mjs` holds the
   rules for the compiler and the editor.
2. **What runs:** No Error when the status is F, a warning included (measured: a warning with code 7 runs No Error,
   not `Error 7`); otherwise the frame whose codes hold the code, and the Default if none does (measured: T 7 runs
   `Error 7`, T 8 and T 0 the Default). `Error ..` never sits beside a frame of codes: Add Case and Duplicate Case
   make the new frame `Error 1` and turn `Error ..` into the Default (measured), which stays so.
3. **Breaking the OVI:** a value that is not No Error or a code (a word typed in the label becomes a string, measured)
   gives "Case Structure: Selector values have wrong type"; no Default and not both No Error and `Error ..` gives
   "Case Structure: No case for some selector values"; another cluster on the selector breaks it.
4. **Conversion:** wiring an error cluster to a Boolean Case turns True into No Error and False into `Error ..`, No
   Error listed first and the frame in view kept in view (measured). A numeric Case keeps its numbers as codes.
   Unwiring keeps the error frames (measured).
5. **Bundle By Name** keeps `config.items` like Unbundle By Name; its ports are `cluster` (input cluster), one
   `element-N` input per named row and `output-cluster`. Input cluster and every named row are required (measured:
   "Contains unwired or bad terminal"); the elements without a row pass through (measured: `[F, 0, "abc"]` with
   status T and code 42 gives `[T, 42, "abc"]`). Its menus are Unbundle By Name's (measured identical).

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| No Error runs with no error and with a warning, `Error ..` with any error; code frames and Default | `test/core/error-case.test.mjs` | **Verified** (2026-11-06) |
| Add Case gives `Error 1` and makes `Error ..` the Default; the border is hatched green (No Error) or red | `test/editor/case-selector-kinds.test.mjs` | **Verified** (2026-11-06); the lean of the hatch's diagonal **unverified** |
| Labels, Boolean conversion, the two-frame menu, typing in the label | `test/editor/case-selector-kinds.test.mjs` | **Verified** (2026-11-06) |
| Bundle By Name: naming, growth, pass-through, required inputs, round trip | `test/core/bundle-by-name.test.mjs` | **Verified** (2026-11-06) |
| Bundle By Name in the editor: 30 × 17 fresh, 55/58 wide, terminals, names, menus, stretching | `test/editor/bundle-by-name.test.mjs` | **Verified** (2026-11-06) |
| ErrorNoError.sdg gives LabVIEW's four runs in a row | `test/end-to-end/error-no-error.test.mjs` | **Verified** (2026-11-06) |

## DT-084

**Solder's VISA opens `TCPIP[board]::host[::LAN device name]::INSTR` resources by speaking VXI-11 itself: the
portmapper, then `create_link`, `device_write`, `device_read` and `destroy_link` over ONC RPC, written from the
VXI-11 specification in `native/solder-io`, with no NI-VISA and no RPC library.**

- **Status:** Accepted on 2026-11-07 by the developer ("users first": a user's OVI that asked a LAN instrument
  `TCPIP0::192.168.1.36::inst0::INSTR` for `*IDN?` failed at VISA Open, and it has to work).
- **Complements:** [DT-065](#dt-065) (Solder's own VISA), [DT-066](#dt-066) (the VISA functions), [DT-070](#dt-070)
  (resources and the port table).
- **Why:** most LAN instruments (oscilloscopes, supplies, meters) are found by NI MAX and written in examples as
  `TCPIP::host::INSTR`, which is VXI-11; the raw socket (`::5025::SOCKET`) is not always open, and it changes the
  OVI. Until now the string was not a resource for Solder and Open gave VI_ERROR_RSRC_NFOUND (VI_ERROR_INV_RSRC_NAME
  before 0.8).

### Decision

1. **Resources.** `TCPIP[n]::host::INSTR` and `TCPIP[n]::host::<device>::INSTR`, keywords in any case. With no device
   name the device is `inst0`, as VISA documents. Resource name out writes `TCPIP0::host::<device>::INSTR`, as it
   writes a socket back with `TCPIP0`.
2. **Protocol** (`src/vxi11.rs`). ONC RPC version 2 with AUTH_NONE and record marking over TCP; XDR by hand. Open asks
   the portmapper on port 111 for program 0x0607AF version 1 over TCP, connects to that port and creates a link
   without a lock; any failure on the way is VI_ERROR_RSRC_NFOUND. Write goes in chunks of the device's
   `maxRecvSize` with END on the last one (VISA's Send End Enable, true by default), so no line feed is added.
   Read asks for the count left and stops on END (VI_SUCCESS), on the termination character when Termination
   Character Enable is true (VI_SUCCESS_TERM_CHAR) or on the count (VI_SUCCESS_MAX_COUNT). Device error 15 is
   VI_ERROR_TMO, 11 VI_ERROR_RSRC_LOCKED, the rest VI_ERROR_IO. Close sends `destroy_link` and lets go.
3. **Attributes.** A new session has a socket's: Timeout Value 2000 ms, Termination Character 10, Termination
   Character Enable false; it has no serial settings, which are refused as on a socket.
4. **Not yet:** HiSLIP (`hislip0` device names, its own protocol on port 4880) gives VI_ERROR_RSRC_NFOUND; the abort
   channel, locks, service requests and VXI-11 over UDP are not used.
5. **Tests.** `ResourceManager::with_portmapper_port` lets a test instrument listen on free ports; the production
   manager always asks port 111.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The resource forms, the default `inst0`, the canonical name, HiSLIP and empty parts refused | `native/solder-io/src/resource.rs` (tests) | **Verified** (2026-11-07) |
| Open through the portmapper, Write `*IDN?\n` and Read 128 end at END with the answer, Close destroys the link; chunks; count; timeout; no portmapper or unknown device is RSRC_NFOUND | `native/solder-io/tests/lan_instrument_session.rs`, against a VXI-11 instrument written apart from the client | **Verified** (2026-11-07) |
| The user's `.sdg`, unchanged, runs from the command line against a VXI-11 instrument at 192.168.1.36 in a network namespace | By hand (`unshare -rn`), 2026-11-07 | **Verified** once; no automatic test |
| Against a real instrument | — | **Unverified** |
| NI-VISA's defaults on a TCPIP INSTR session, its status for each way Open can fail, the code when END and the count come together, how long a refused Open takes | Measurement in the VM against a VXI-11 instrument, pending | **Unverified** |

### Amendment of 2026-12-26: what the instrument sends is not believed

From the security audit of that day. The RPC part is a file of its own, `src/onc_rpc.rs`.

1. **A Read and a Write end by their timeout** (and the second the reply is given past it, §2), whatever the instrument does: says the count is reached with less than it, sends empty fragments or replies
   to other calls without end, or takes a Write by drops.
2. **Memory grows with what has arrived**, never with the length a header announces, up to the largest reply a call asked for. A larger one is VI_ERROR_IO, and more data than a Read asked for is
   VI_ERROR_IO with the bytes asked for.
3. **A reply cut by the timeout is finished by the next call**, which drops it and stays in step. Where step cannot be kept (a call not sent whole, a reply too large) the session answers
   VI_ERROR_CONN_LOST from then on, until it is closed and opened again.
4. **A panic in a VISA, file or library operation of the Node addon fails that operation**, as on wasmtime, and no longer ends the process.

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| 1 to 3 | `native/solder-io/tests/hostile_lan_instrument.rs` | **Verified** (2026-12-26), on Linux and Windows |
| A name with a letter of several bytes at a cut is a resource not found | `resource.rs` (tests), `test/native/solder-io.test.mjs` | **Verified** (2026-12-26) |
| 4: a panic is caught with its text | `native/solder-engine/src/completions.rs` (tests); that each operation of the addon goes through it is read, not tested | **Verified** in part (2026-12-26) |
| NI-VISA's codes for these faults of an instrument | — | **Unverified** |

## DT-085

**Free labels are nodes of the graph with no ports, of the block `free-label`: on the panel (a `panel` place) or on
the diagram (`x`, `y`, and the structure and frame they sit in). The compiler skips them, and the `.sdg` keeps them in
`layout.free-labels`, which raises the format to version 4.**

- **Status:** Accepted on 2026-11-07 by the developer ("implement it properly"), after a user found that a double
  click on empty space did nothing although `coverage.md` had free labels ticked.
- **Complements:** [DT-022](#dt-022) (owned labels), [DT-041](#dt-041) (structures), [DT-055](#dt-055) (the frozen
  format), [DT-078](#dt-078) (the last version raised).
- **Measured:** [`labview-captures/reports/2026-11-07-free-labels-look.md`](../../labview-captures/reports/2026-11-07-free-labels-look.md)
  (creation, typing, look) and [`2026-11-07-free-labels-behaviour.md`](../../labview-captures/reports/2026-11-07-free-labels-behaviour.md)
  (menus, resizing, moving, structures, saving).

### Decision

1. **Model.** A free label is a node like any other, so selecting, moving, deleting, copying, undoing and entering or
   leaving a structure work as for any object. It keeps its text in `label.text` and, once resized, its size in
   `tam`. `core/model/free-label.mjs` tells the panel's from the diagram's; the diagram hides the panel's and the
   panel shows only objects with a `panel` place.
2. **Compiling.** A block with `decoracion` in `blocks.json` is taken out of the graph before compiling: a free label
   changes nothing in the module (tested byte for byte).
3. **File.** `layout.free-labels` = `{ diagram: [ { x, y, text, inside?, frame?, width?, height? } ], panel: [ … ] }`.
   It is presentation (spec/02 §2). The field is optional, but the format is frozen (DT-055): `solder` goes to 4 and
   the migration from 3 only changes the number.
4. **Creating and typing** (measured). A double click on empty space starts one, typed into at once: on the diagram
   its corner is 7 px above the click, on the panel 1 px right and 6 px above. Enter and Shift+Enter start a line;
   Ctrl+Enter, a click away and Enter Text confirm; Escape cancels the whole new label. Confirmed empty, it vanishes.
   A new label cancelled or left empty leaves no step of undo: the graph before it is given back as it was. A double
   click on a free label types into it again with all its text selected.
5. **Look** (measured). Diagram: a 1 px border and a pale yellow fill, typed and confirmed; one line 17 high, and 6 px
   wider than its text. Panel: no border; white while typed, only the text once confirmed; one line 15 high and 2 px
   wider than its text. Empty, 11 × 17 and 7 × 15. Selected: the structures' dashes of 4 px, 1 px outside the box on the
   diagram and 2 px on the panel. The colours are theme tokens (`--free-label-*`).
6. **Resizing** (measured). Eight handles of 6 × 6 px inside the box resize it; from then on it keeps its size
   (`tam`, saved as `width` and `height`), Size To Text is cleared, the text wraps inside it (at words, or inside a
   word that does not fit) and what does not fit is cut. It is never smaller than an empty label. A label that was
   not resized never wraps.
7. **Menus** (measured). Diagram: Visible Items ▸, Quick Change..., Size To Text, Vertical Arrangement ▸, Attach Label
   To Object, Representation ▸, Properties. Panel: the same without Attach Label To Object and Representation ▸, with
   Enable Hyperlinks. Size To Text is done (ticked until a resize; clicking it on a resized label fits it to its text
   again, keeping its corner); the other rows are greyed with their reason (DT-035).
8. **Copy and paste** go through the clipboard as any node does; a free label keeps its text (a control's label is
   numbered to stay unique, a free label's is not) and a panel label gets no diagram place.
9. **Not yet:** a double click on a label selects all its text, where LabVIEW selects the word under the click:
   Solder's text editing has no caret position yet, for any label. The Decorations palette's "Label" (Dialog Font on
   a raised grey box) is a separate object, not done.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Round trip, schema, `inside`, the refused unknown structure, version 3 → 4 | `test/core/free-labels.test.mjs` | **Verified** (2026-11-07) |
| A free label does not change the compiled module | `test/core/free-labels.test.mjs` | **Verified** (2026-11-07) |
| Diagram: place for a click, measured sizes, Enter, confirm, empty and Escape leave no undo step, one undo removes it, editing again, inside a loop, not shown or selected from the panel | `test/editor/free-labels-diagram.test.mjs` | **Verified** (2026-11-07) |
| Panel: place, sizes, white while typed and text only after, empty and Escape, editing again, the diagram's not shown | `test/editor/free-labels-panel.test.mjs` | **Verified** (2026-11-07) |
| Menus, ticks, Size To Text, resizing by the handles on both canvases, the smallest box, wrapping class | `test/editor/free-labels-menu.test.mjs` | **Verified** (2026-11-07) |
| The font is LabVIEW's App Font 15 (read through VI Server); Solder draws it in the editor's font | — | **Verified** for LabVIEW; the editor's widths differ from LabVIEW's by the font |
| In the real editor: creating, typing, cancelling, undo, Ctrl+Enter, look, handles, menus, Size To Text, moving with a loop, save and reopen, Run | By hand under Xvfb ([`2026-11-07-free-labels-solder-editor.md`](../../labview-captures/reports/2026-11-07-free-labels-solder-editor.md)); the marquee inset by `test/editor/free-labels-menu.test.mjs` | **Verified** once (2026-11-07) |
| Pasting places the copy as for any node; LabVIEW's diagram copy lands at (−8, −2) and then +8, +8 | — | **Unverified** against Solder's paste rule; LabVIEW's panel Ctrl+C/V pasted nothing visible |
| Scrolling a resized label to keep the caret in view while typed (LabVIEW shows the last lines) | — | **Not done** |

## DT-086

**Palettes are read from files, not from the inventory: a palette file is JSON that reproduces the structure of
LabVIEW's `.mnu`, a reader of real `.mnu` files will produce the same structure later, and, as a second step, what the
files do not name is not shown in a palette (it is no longer shown greyed).**

- **Status:** Accepted on 2026-11-08 by the developer, in two steps: (1) palettes from files, with add-ons as the
  first user; (2) palettes that show only what the files name, as LabVIEW's. It amends the greyed-out part of
  [DT-035](#dt-035) and of rule 1 of CLAUDE.md for palettes, **when step 2 lands** (until then the rule stands).
- **Complements:** [DT-073](#dt-073) §5 (palette entries and `.mnu`), [DT-081](#dt-081) §5 (the add-on's `menus/`).
- **Measured:** [`labview-captures/reports/2026-11-08-mnu-format.md`](../../labview-captures/reports/2026-11-08-mnu-format.md)
  and [`2026-11-05-palette-files.md`](../../labview-captures/reports/2026-11-05-palette-files.md): a palette is a
  binary `.mnu` (RSRC, type `LMNU`); the parent names the child ahead of time and LabVIEW skips a missing target
  silently, so `root.mnu` already names the FPGA, Real-Time and Robotics palettes of modules that are not installed;
  toolkits are also named through a `.lvlib` that carries the license and the display name.
- **Why:** the developer's principle: *Solder copies LabVIEW but is not LabVIEW*. The tools translate from LabVIEW to
  Solder; whether the way back exists is left open. Keeping the palette model apart from the `.mnu` bytes means that,
  if NI changes the format in a later LabVIEW, only the reader changes. A plugin of LabVIEW could one day be installed
  in Solder directly, once Solder reads `.vi`.

### Decision

1. **One palette model.** A palette is `{ title, entries }`; each entry, in order, is a slot of one kind: a function
   or control (display name, path with a root token, class), a sub-palette (the path of its file), or a spacer. These
   are the contents of the `.mnu` blocks `CPST` (entry names), `LPTH` (paths), `PLM2` (the kind of each slot) and
   `STR#` (display names), in a form of Solder's. Only a pure module (`core/model/palette.mjs`) knows it; the editor
   draws what the model says.
2. **Palette files are JSON of that model**, named like LabVIEW's (`menus/Categories/Measurement/daq.json` for
   `…/daqmx.mnu`), found by the same relative path and compared **without regard to case** (measured: DFDT's folder is
   `categories`).
3. **The parent names the child ahead of time.** Solder's base palettes name the places of the modules it knows, with
   LabVIEW's own relative names (`Categories/FPGA/dir`, …), and a target that does not exist is skipped silently
   (measured). An add-on provides only the child; it cannot replace a base file (none of LabVIEW's 166 does).
4. **Icons.** A palette file stores the icon of a palette (a sub-palette's folder), as a `.mnu`'s `ICON` block does, and
   never that of an item: the icon of a function that places an OVI is the OVI's own, read from the OVI (today the
   standard OVI icon, since an OVI keeps none in its file yet; decided 2026-11-08 by the developer).
   **Paths** in a palette use root tokens as LabVIEW's: `<menus>` and, for an OVI, `<ovilib>` (DT-073); a path into
   `<vilib>` names a `.vi`, which cannot be placed until Solder reads `.vi`.
5. **A reader of `.mnu`** that turns a real file into the model is a later step; it is the only part that knows the
   bytes. Its icons are NI's: whether to draw them or to draw Solder's own is decided then (rule 3 forbids copying NI's
   bitmaps into the repository).
6. **Second step: nothing greyed.** Once the palettes are read from files, an entry that no file names does not appear,
   as in LabVIEW. The inventory (`docs/schema/inventario-labview.json`) stays as the record of what is done and what is
   not (`coverage.md`), no longer as the source of what a palette shows. Solder's own palette files, shipped with it,
   list only what is built. When this step lands, rule 1 of CLAUDE.md and DT-035 are amended to say so.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| LabVIEW names modules' palettes ahead of time and skips a missing target; the `.mnu` layout | The 2026-11-08 report | **Measured** |
| The model, the JSON files, relative paths without regard to case, a missing child skipped, a broken file or a cycle reported and the hole kept | `test/core/palette.test.mjs` | **Verified** (2026-11-08) |
| The add-ons' palette files are read from their `menus/` folders, the user's replacing the system's | `test/editor/installed-addons.test.mjs` | **Verified** (2026-11-08) |
| An add-on's palette fills Measurement I/O, its sub-palette opens and its function is placeable; without it the hole is unchanged | `test/editor/addon-palettes.test.mjs` | **Verified** (2026-11-08); also in the running editor under Xvfb (`labview-captures/reports/2026-11-08-addon-palettes-editor.md`): the folder unfolds, the sub-palette opens, the function places a subOVI that opens the add-on's OVI; without the add-on Measurement I/O is grey as before. Trying it showed that the function was invisible, so it takes its OVI's icon, today the standard one |
| An add-on's folder in a grid has no icon of its own and no name until opened (the hover opens the sub-palette; no tip) | — | **Known gap**: only a palette's folder will carry its icon in the palette file (§4); the OVIs' icons are their own |
| The "(ovi.lib)" label of an add-on's OVI in the hierarchy; saving and reloading an OVI that uses it; running it | — | **Unverified** (Show OVI Hierarchy is greyed for a node placed this way) |
| Spacers (the empty cells of LabVIEW's grids) | `test/core/palette.test.mjs`, `test/editor/daq-palette.test.mjs` | **Verified** (2026-11-14, amendment below) |
| Hooks other than Measurement I/O (`Categories/FPGA/…`, `root.mnu`'s) | — | **Not built**: only Measurement I/O names a file so far |
| Palettes show only what the files name | Editor tests | **Not built** (step 2) |
| Where a real FPGA module installs its palette files; what LabVIEW does when a folder's `dir.mnu` is missing | — | **Unverified** |

### Amendment of 2026-11-14: grids, constants and what is not built, in a palette file

Asked by the developer the same day for the DAQ palette ("as LabVIEW does" for the cells Solder does not have, and the
polymorphic OVIs in the palette as LabVIEW's): a palette file may give its grid's `columns`, and a **spacer** is an empty
cell of it, so the entries keep LabVIEW's places (measured for DAQmx - Data Acquisition: 6 × 4 with three empty cells,
[`daqmx-palette`](../../labview-captures/reports/2026-11-06-daqmx-palette.md)); an item may place a **block** of the
catalog by its name and configuration (a constant, as a `.mnu` names a built-in object), or an OVI with a configuration
(a polymorphic OVI with its selector shown); and an item or a sub-palette with **`missing`** is a cell Solder does not
have yet, shown greyed with that reason and a `labview` sentence written anew. Greying is what CLAUDE.md rule 1 asks until
§6 (nothing greyed) lands; then such entries are dropped from the files. `core/model/palette.mjs`;
`test/core/palette.test.mjs`, `test/editor/daq-palette.test.mjs` (the DAQ add-on's own files).

## DT-087

**DAQ's driver is a native library that stands in, function for function, for the library DAQmx's VIs call: the OVIs of
the DAQ plugin call it through the Call Library Function Node, as DAQmx's VIs call NI's. It is written in Rust now and,
once Solder can compile libraries, it will be written in Solder with the same exports. Which library is imitated
(`nilvaiu.dll`, which the VIs call, or `nicaiu.dll`'s public DAQmx C API) is open: see the measurement below.**

- **Status:** Accepted on 2026-11-08 by the developer, from their words ("the idea is that it replaces NI's one to one, with
  the same API, a `.dll`: replace NI's driver with anlaco's and that is it; now a DLL in Rust and in the future the
  same in Solder"). Measured the same day, which changed §2: the VIs call `nilvaiu.dll`, not `nicaiu.dll`. The developer then chose to imitate nilvaiu "with C in mind" (§2).
- **Amends:** [DT-076](#dt-076) §3, §6, §7 (the engine and the drivers) and [DT-079](#dt-079) §5; they stand where this
  does not say otherwise. DT-076's measurements, the `daq-name` type (§5), the simulated driver (§8) and the stages
  (§10) stand.
- **Measured:** [`labview-captures/reports/2026-11-08-daq-clfn-api.md`](../../labview-captures/reports/2026-11-08-daq-clfn-api.md).
  Every Call Library Function Node of the stage A VIs calls **`nilvaiu.dll`** ("NI LabVIEW DAQ interface", 1209 exports),
  never `nicaiu.dll` (3598 exports, the public `DAQmx*` C API); 20 distinct `DAQ*` functions, one node per instance, calling
  convention C, return `int32`. They take **LabVIEW handles** (`LStrHandle`, `Array1DDouble **`, `Array2DDouble **`),
  a task as `uintptr_t` and, to create one, a `void *` pointer to the refnum plus the application reference. Whether
  nilvaiu sits on top of nicaiu was not traced.
- **Why:** in LabVIEW, DAQmx is two stacked things: the VIs of the palette, which are ordinary diagrams, and a compiled
  library under them that holds the tasks, the clock and the data; the VIs measure nothing, they call its functions. If
  Solder offers the same functions with the same signatures, the day it opens NI's VIs ([DT-076](#dt-076) "Why") they
  run against Solder's driver unchanged.

### Decision

1. **Three layers.** (1) The plugin: the OVIs a user sees, named DAQ as in [DT-076](#dt-076) §1, whose instances hold
   Call Library Function Nodes. (2) The driver: a shared library exporting NI's functions. (3) What it talks to: SCPI
   over VISA (the ESP32 first) and a simulated device, behind the driver ([DT-076](#dt-076) §3, §8, §9).
2. **The contract is what stage A's VIs call** ([DT-076](#dt-076) §10): function names, parameter types and directions,
   return value and error codes, **measured** from the Call Library Function Nodes inside DAQmx's VIs in LabVIEW
   (library, function, calling convention, each parameter), not written from memory. That is `nilvaiu.dll`'s 20
   functions (the report). **Solder imitates nilvaiu** (decided 2026-11-08): only that lets NI's VIs run unchanged. It
   needs the Call Library Function Node to pass LabVIEW's handles (DT-080 §6 hands strings and arrays by address and
   leaves Adapt to Type open), which is its own step. **With a second façade in mind:** the library has two parts, an
   **engine** (tasks, channels, timing, buffers and the backends below, knowing nothing of LabVIEW) and a **façade** of
   exports that only translates (the 20 `DAQ*` functions and LabVIEW's handles into calls to the engine). A façade of
   `nicaiu`'s public `DAQmx*` C API, for programs in C or Python, can later be added over the same engine without touching
   it; it is not built now. The signatures are
   written from that measurement; no NI header, code or text is copied (CLAUDE.md rule 3), and NI's header licence is
   read before anything is taken from it.
3. **Names.** What a user sees is DAQ (OVIs, palette, refnums, Property Node classes). The functions the driver exports
   keep NI's names, because a library that stands in for NI's must be called as NI's is. How a node that names
   `nicaiu.dll` is redirected to Solder's library is decided when NI's VIs can be opened.
4. **Now Rust, later Solder.** The driver is a Rust shared library in `native/`, loaded by the I/O process like any
   library ([DT-080](#dt-080)). When Solder can compile shared libraries it is rewritten in Solder with the same
   exports; nothing above it changes, because the plugin already calls a library.
5. **Branch.** It is built on `feature/daq`, merged into `main` when it works ([DT-062](#dt-062)).
6. **The plugin's OVIs are built in the editor, as a user would** (asked by the developer on 2026-11-08), not written
   as files and not generated: placing the Call Library Function Node, filling its dialog, wiring, making the polymorphic
   OVIs, saving. It is the test of the editor and of the node: every difficulty, missing option or surprise is written
   down as a finding, as `real-programs-0.2.md` did, and fixed before or beside the plugin. As all GUI work, it goes
   through the `labview` skill (a Sonnet subagent drives the editor under Xvfb); the findings come back as text.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| DAQmx's VIs call these functions of `nilvaiu.dll` with these signatures | Inspection of the stage A VIs in LabVIEW | **Measured** (2026-11-08); the value passed as `taskID` and nilvaiu's relation to nicaiu **unverified** |
| The engine reproduces DAQmx's analog-input path on a simulated device: names, the errors -200220, -200170, -200077 (rate at Timing, range at Start), -200479, -200278, -200284 and -200560, finite and continuous reads, waits, the sine with noise | `native/solder-daq/tests/ai_voltage.rs` (`cargo test`, on a virtual clock) | **Verified** (2026-11-08, slice 1) |
| The engine's unmeasured parts: Dev2's profile, the channel count of Dev1 (eight), the continuous sine's period, -200088 for a cleared task and -200478 at Timing (both measured elsewhere on 2026-11-13), Wait Until Done's duration, a continuous wait with no timeout, a read on a stopped task, a rate below the minimum | — | **Unverified**, marked where they are used |
| Analog output on the simulated devices: two lines each, Dev1's write limit the union of the channel's range and ±10 V, Dev2's the range itself and -200077 at Start outside ±10 V, -200082, -200462 on Dev1, -200846, -200288, -200524, -200561 (one sample written beside it), -200459, -200460, -200477 | `native/solder-daq/tests/ao_voltage.rs`, `native/nilvaiu/tests/facade.rs` | **Verified** (2026-11-15) against [`daqmx-ao`](../../labview-captures/reports/2026-11-15-daqmx-ao.md); the outputs' rate limits and ao1-only tasks **unverified**; inputs and outputs in one task measured on 2026-11-15 (-200559) |
| Digital lines on the simulated devices: Dev1's ports of 8, 4 and 1 lines and Dev2's three of 8, -200170 at Create, the groupings and their names (-200376, -200489, -200014, `line0...`), names to assign, one kind of channel to a task (-200559, also AI with AO), -201426 at Start for two devices, the counter masked by the lines that every read gives, an untimed read or write leaving the task as it found it, -200587 only for lines of a task started by Start, -200463, -200523, -200562 (one written beside it), -200524, -200525, -200526, -200459, -200460, -200477, -200478, -200846; Timing -200077 (SampTimingType) on Dev1, a finite count on Dev2, -200462 for a timed output started empty | `native/solder-daq/tests/digital_lines.rs`, `native/nilvaiu/tests/facade.rs`, `test/core/daq-plugin-digital.test.mjs` | **Verified** (2026-11-15) against [`daqmx-dio`](../../labview-captures/reports/2026-11-15-daqmx-dio.md); the naming rule for several names to assign (inferred from three cases), any line grouping but 0 and 1, lines of a range of ports, reservation between two input tasks, and the digital clock's slowest rate **unverified** |
| Start triggers: a simulated device never waits for its edge; the source checked at Start (PFI0–1 on Dev1, PFI0–39 on Dev2, -89120, -89129, -89131, -89136 on Dev1 and -89125 on Dev2 for the other device's terminal, -200797 for an empty one), -200262 with no sample clock, -200452 on Dev1's digital task, -200077 for an unknown edge, -200557 while running or ended without Stop, -200477 on an empty task; None removes it | `native/solder-daq/tests/start_trigger.rs`, `native/nilvaiu/tests/facade.rs` | **Verified** (2026-11-15) against [`daqmx-trigger`](../../labview-captures/reports/2026-11-15-daqmx-trigger.md); which of a bad edge and a task that takes no trigger comes first, the text of each error **unverified** |
| The other reads and writes (waveforms, counters, the other digital formats) | — | **Not built** (stage B) |
| The driver exports the 20 `nilvaiu` functions and a node calls them | `native/nilvaiu/tests/facade.rs` (the library through `solder-io`'s `LibraryCaller`); the plugin's instances: not built | **Verified** for the library (2026-11-13); the plugin **not built** |
| NI's VIs run against the driver unchanged | — (opening NI's VIs is a future goal) | **Unverified** |

### Amendment of 2026-11-13: the façade and the task's identity

Measured the same day ([`daq-taskid`](../../labview-captures/reports/2026-11-13-daq-taskid.md),
[`daq-create-task`](../../labview-captures/reports/2026-11-13-daq-create-task.md)): the data of a DAQmx Task Name wire
is one pointer to a **task record** that LabVIEW keeps (the name's string handle, the number the value shows beside the
name, and a link to the library's own task object). `DAQCreateTask140` writes only that record's address, 8 bytes,
through `taskRefObjectPtr` (Adapt to Type, Handles by Value); `DAQDestroyTask110` is given the same. When the wire goes
to a `uintptr_t` parameter, LabVIEW passes the **address of the library's task object**, read through the record, and 0
for an empty task. `DAQControl` gives -200088 for 0 or for an address that is not a task, and -200478 when Start finds
no channels; the error text begins `<append>`. Decided with the developer the same day, after it was explained to them:

1. **The library is called `nilvaiu`**, as NI's (`nilvaiu.dll`, `libnilvaiu.so`), so that a node naming NI's file finds
   Solder's. It is installed with the DAQ add-on, never in a system folder, and **Solder loads it by its full path** from
   there; LabVIEW, a process apart, keeps finding NI's in `System32`. NI's own `nilvaiu` cannot serve Solder: it needs
   LabVIEW's internal functions (`MGApp`…, [`solder-calls-real-nilvaiu`](../../labview-captures/reports/2026-11-08-solder-calls-real-nilvaiu.md));
   NI hardware will be reached later by an engine backend over `nicaiu`, NI's public C API ([DT-076](#dt-076) §3).
2. **`taskID` is the address of the library's own task object**, as in LabVIEW. Every address is checked against the
   library's table of live tasks before it is used, so a wrong one gives -200088 instead of a crash.
3. **The task record lives in the I/O process**, which plays LabVIEW's part: the library asks the host for a record
   (name and task object) through the memory bridge ([DT-088](#dt-088) §4) and writes its address through
   `taskRefObjectPtr`; destroying the task disposes of it. How LabVIEW builds its record and the meaning of its other
   fields were not seen: Solder's record is its own layout, **not LabVIEW's**. Passing a DAQ task wire to a node (the
   record to an Adapt to Type parameter, the task object to a `uintptr_t` one) is the core's part, built with the
   `daq-name` type.
4. **All 20 functions are exported.** Those the engine cannot do yet (analog output, digital lines, the digital start
   trigger, the writes) return **-1**, Solder's code for "not built in Solder yet" (no LabVIEW code says that; the
   developer chose an own code over leaving them out), with a text that says so.
5. **Errors:** the `int32` return is the code; `extendedErrorInfo` gets `<append>` and the fields the engine knows, with
   sentences written anew ([DT-076](#dt-076) §6). `lvAppReference` is not used.
6. **A wait does not block other tasks:** the engine says how long a read or Wait Until Done must wait, the façade waits
   without holding the engine, and then takes the result.
7. **A task wire in Solder's memory is `{ name: string, number: U32, record: U64 }`** (decided with the developer the
   same day; it amends [DT-076](#dt-076) §5's `{ name, task: U32 }`). LabVIEW keeps only the record's address, with the
   name inside the record; in Solder the record lives in the I/O process, whose memory WebAssembly cannot read, so the
   wire keeps a copy of the name and of the number LabVIEW shows beside it (`["p1", n]`), and the probe, the panel and a
   coercion to a string read them without asking. `record` is the record's address in the I/O process, 0 for an empty
   task. The node passes the wire as LabVIEW does: to an Adapt to Type parameter, Handles by Value, a pointer to a cell
   holding `record`, after which the I/O process answers the record now in the cell with its name and number; to a
   pointer-sized integer by value, the address of the library's task object, which the I/O process reads through the
   record (0 for an empty task or a record it did not make). The other kinds of `daq-name` are strings.
8. **Where Solder finds the add-on's `nilvaiu`** (decided with the developer the same day): a Call Library Function
   Node that names a library without a folder, as NI's DAQ VIs name `nilvaiu.*` (measured,
   [`daq-clfn-api`](../../labview-captures/reports/2026-11-08-daq-clfn-api.md)), is looked for first in the `resource/`
   folder of every installed add-on part ([DT-081](#dt-081)), where NI keeps the binaries of each bitness
   (`nidaqmx64\1\resource\`, measured in [`addons`](../../labview-captures/reports/2026-11-06-addons.md)); the first one
   found, in the order the add-ons were found, is loaded by its full path, and with none the system searches for the name
   as before. `.*` is the platform's extension, and outside Windows the file may carry the `lib` prefix
   (`libnilvaiu.so`). A path is loaded where it says. LabVIEW does not look in an add-on's `resource\` for a library
   name (its `nilvaiu.dll` is in `System32`): this is Solder's, so that a node naming NI's file loads Solder's without the
   add-on writing anything else. The DAQ add-on's source is `addons/daq/` and `addons/daq-<os>-<arch>/`;
   `scripts/build-native.mjs` builds `nilvaiu` into the platform part's `resource/`. The editor's main process reads
   the folders at start-up and hands them to the I/O process, which turns the name into the path before the call.

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A task travels as measured: Create writes the record's address, the other functions get the task object's address, 0 and unknown addresses give -200088, Start with no channels gives -200478 | `native/nilvaiu/tests/facade.rs`, `native/solder-daq/tests/ai_voltage.rs` | **Verified** (2026-11-13) on Linux and, the same day, on Windows in the VM (`nilvaiu.dll` with its `lvrt.dll` imports; the façade's 9 tests) |
| A task wire is `{ name, number, record }`; the node passes it to Adapt to Type as a cell holding the record and gets back the task it then holds, and to a pointer-sized integer as the task object, 0 for an empty task (§7) | `test/core/daq-task-run.test.mjs` (an OVI against `nilvaiu`), `native/solder-io/tests/task_records.rs` | **Verified** (2026-11-13) |
| Every DAQ name kind coerces to a string, a string to every kind, two kinds never meet | `test/core/daq-task-run.test.mjs` (the rule); a task's name read by a string indicator | **Verified** for the rule and task → string; a string into a task **not built** |
| A library named without a folder is looked for in the add-ons' `resource/` folders, in order, with `.*` and `lib` as above, and a node naming `nilvaiu.*` runs the DAQ add-on's copy (§8) | `test/core/addons.test.mjs`, `test/core/daq-task-run.test.mjs` (the repository's add-on copied into a folder, as installing it) | **Verified** (2026-11-13) on Linux and on Windows in the VM (`nilvaiu.dll` from the add-on's `resource\`) |
| LabVIEW's record layout and its other fields | — | **Unverified** (Solder's record is its own) |

### Amendment of 2026-11-13: what the plugin's OVIs hold inside

Decided by the developer the same day ("a diagram of Solder's own, built by hand to see the UX and what is missing, but
imitating LabVIEW so that we see how close we can come in design"), after the shape of the stage A VIs was read from
[`daq-clfn-api`](../../labview-captures/reports/2026-11-08-daq-clfn-api.md)'s `walk.json`:

1. **The outside is LabVIEW's, one to one:** name (DAQ for DAQmx, [DT-076](#dt-076) §1), connector 4833, terminals,
   defaults, errors, and the Call Library Function Node with the measured library, function and parameters (§2).
2. **The inside is Solder's own diagram, drawn anew in the editor, but imitating the layout LabVIEW's has**: an outer
   Case on `error in` (No Error / Error); in No Error, the node, with an empty string constant into its
   `extendedErrorInfo`, and an inner Case on the node's return that, on an error, calls a subOVI of the plugin, **DAQ
   Fill In Error Info**, to build `error out`; in Error, the error passes through. Nothing is copied from NI's diagrams
   (no node-for-node transcription, CLAUDE.md rule 3): the shape is the guide, and how close the drawing comes to
   LabVIEW's (sizes, positions, wire routes, labels) is itself something the work measures.
3. **What Solder lacks to draw it is a finding, not a reason to change the shape.** LabVIEW's VIs use **This
   Application** (into `lvAppReference`) and **Call Chain** (inside Fill In Error Info, for the source); Solder had
   neither. *`lvAppReference` could not stay unwired, which breaks the OVI in LabVIEW too; This Application was built for
   it on 2026-11-14 ([DT-090](#dt-090)).* Call Chain is still missing, and DAQ Fill In Error Info names the
   source with what Solder has; each such gap is written down as a finding (as
   [`real-programs-0.2.md`](real-programs-0.2.md) did) in [`daq-plugin-findings.md`](daq-plugin-findings.md), with
   whether it is fixed before the plugin, beside it or later.
4. **Order:** first DAQ Fill In Error Info and DAQ Start Task (one stage), then the rest of stage A, one family of
   instances per stage. They are saved in `addons/daq/1/ovi.lib/DAQ/`.

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The plugin's OVIs are built by hand in the editor, with the measured shape, and every difficulty is written down | `daq-plugin-findings.md`, the saved `.sdg` files | **Done for stage A** (2026-11-15): Fill In Error Info, Create Task, Create Virtual Channel (AI Voltage, AO Voltage, Digital Input, Digital Output), Timing (Sample Clock), Start Trigger (None, Digital Edge), Start, the four analog reads of doubles, Read (Digital Bool 1Line 1Point, Digital U32 1Chan 1Samp), the three analog writes of doubles, Write (Digital Bool 1Line 1Point), Wait Until Done, Stop and Clear Task; their findings in `daq-plugin-findings.md` |
| A built instance calls Solder's `nilvaiu` and gives LabVIEW's errors | `test/core/daq-plugin-ovis.test.mjs` (the saved OVIs as subOVIs against the add-on's `nilvaiu`: Create Task → Create Virtual Channel → Timing → Start → Wait Until Done → Stop → Clear; -200220, -200170, -200077, -200088, -200278, -200478; Stop given an error still stops; reads auto-start, one value or row per channel) | **Verified** (2026-11-14) for those, and on 2026-11-15 the writes (`test/core/daq-plugin-write.test.mjs`), the digital lines (`daq-plugin-digital.test.mjs`: -200376, -200170, -200559, -200463, -200459, the counter read as a line and as a port, one written) and the triggers (`daq-plugin-trigger.test.mjs`: -89120 and -200262 at Start, None removing an edge); what NI's Clear answers for an empty task **unverified** |
| `lvAppReference` is wired from This Application, as NI's (§3 amended by [DT-090](#dt-090)) | the saved Create Task and Create Virtual Channel | **Verified** (2026-11-14) |

## DT-088

**The Call Library Function Node offers LabVIEW's string and array formats and passes handles as LabVIEW does; Solder
gives the libraries it loads LabVIEW's handle-memory functions under their own names.**

- **Status:** Accepted on 2026-11-08 by the developer, who chose to export the memory functions with LabVIEW's names
  ("A") after it was explained to them. It is needed by [DT-087](#dt-087): the 20 `nilvaiu.dll` functions of DAQ's stage A
  take `LStrHandle` and `Array1DDouble **`.
- **Complements:** [DT-080](#dt-080) §6 (Adapt to Type and handles were left open) and [DT-042](#dt-042) (Solder's own
  memory).
- **Measured:** [`labview-captures/reports/2026-11-08-clfn-formats.md`](../../labview-captures/reports/2026-11-08-clfn-formats.md)
  and [`2026-11-08-daq-clfn-api.md`](../../labview-captures/reports/2026-11-08-daq-clfn-api.md).

### Decision

1. **The formats are LabVIEW's, with its prototype texts.** A String parameter has four: C String Pointer (`CStr`), Pascal
   String Pointer (`PStr`), String Handle (`LStrHandle`) and String Handle Pointer (`LStrHandle *`), each with its
   `const` form; a String return value only the first two. An Array parameter has three: Array Data Pointer (`T *`,
   dimensions ignored), Array Handle (`Array<N>D<TT> **`) and Array Handle Pointer (`Array<N>D<TT> ***`), with `<TT>` as
   measured (`Double`, `Int32_t`, `Uint8_t`, `Float`, …) and dimensions from 1 to 63. Minimum size exists for C String
   Pointer and for Array Data Pointer of one dimension, and names a numeric parameter. Adapt to Type has four formats
   (Handles by Value, Pointers to Handles, Array Data Pointer, Interface to Data with its Allow Resize); LabVIEW's file
   does not keep them apart, Solder stores the one chosen.
2. **What runs, in order:** String Handle and Array Handle first, because DAQ needs them; then Pascal strings; then the
   handle pointers; then Adapt to Type's formats. C strings and data pointers run already. What does not run yet is
   configured and saved, and keeps the node from running, as the kinds Solder does not run yet do today.
3. **A handle** is what LabVIEW's `extcode.h` says: a pointer to a pointer to a block, `{ int32 length; bytes }` for a
   string and `{ int32 dimension sizes[N]; elements }` for an array. The header (read on 2026-11-08) packs its structs to
   one byte only on 32-bit Windows; everywhere else, 64-bit Windows and Linux included, it keeps the compiler's
   alignment, so an array's elements start after its dimension sizes padded to the elements' alignment: a 1D array of
   doubles has four bytes of padding and its first double at byte 8, a 3D one at byte 16, while 32-bit numbers follow the
   sizes directly. (Until that day Solder put every element right after the sizes, which a library compiled with the
   header would have read wrongly for 8-byte elements.) The layout is still to be checked against LabVIEW's own functions
   (`DSGetHandleSize`, `MoveBlock`, which the node reaches by naming the library `LabVIEW`) in a later stage of the
   measurement.
4. **Memory functions.** A library that fills a handle asks LabVIEW to resize it. The process that loads libraries
   exports those functions under LabVIEW's names, a handful at first (`DSNewHandle`, `DSNewHClr`, `DSSetHandleSize`,
   `DSGetHandleSize`, `DSDisposeHandle`, `NumericArrayResize`, `MoveBlock`), more when a library needs them, so that a
   library built for LabVIEW that uses only those runs in Solder unchanged. Their signatures, error codes (`mgArgErr` 1,
   `mFullErr` 2, `mZoneErr` 3) and numeric type codes (`iB` 1 … `cX` 14) are those of LabVIEW 2026's `extcode.h`, read on
   2026-11-08 ([`2026-11-08-labview-memory-manager-imports.md`](../../labview-captures/reports/2026-11-08-labview-memory-manager-imports.md));
   `DSGetHandleSize` answers a `size_t`.
   - **A bridge library** exports them (`native/solder-memory-bridge`, no dependencies and no state): the I/O process
     loads it before any library and gives it its own functions, so the one table of handles is the host's
     (`solder-io/src/memory_manager.rs`); `MoveBlock` needs nothing of the host and is the bridge's own. A handle the
     host did not make is refused with `mZoneErr` (LabVIEW's answer for one was not measured). Its file sits next to
     the addon (`solder-memory-bridge-<platform>-<arch>`), built by `scripts/build-native.mjs` and packed with it.
   - **Linux** (built 2026-11-08): a library leaves the names unresolved and the system looks for them in the process'
     global scope, which the bridge joins by being loaded with `RTLD_GLOBAL`. A library built with LabVIEW's Linux
     tools was not examined.
   - **Windows** (measured): a DLL built with cintools' `labview.lib` or `labviewv.lib` imports none of these names.
     Both are static stubs linked into the DLL that look each function up when it is first called, with
     `GetModuleHandleA` and `GetProcAddress`, in a module named `lvrt.dll` (or `lvffrt.dll`); `nilvaiu.dll` and
     `lvanlys.dll` do the same. The stubs also export `SetLVRTModule`. The exact order of the lookup was not
     disassembled. **Decided on 2026-11-08** (proposed and accepted by the developer): on Windows the bridge's file is
     `lvrt.dll`, in Solder's own folder, loaded by its full path before any library, so that the stub's lookup finds it
     among the modules already loaded; a library that asks it for a function it lacks gets the stub's own error, and
     functions are added as libraries need them. Solder's own `nilvaiu` looks its memory functions up the same way, so
     it can also run inside LabVIEW.
5. **File.** The formats are fields of a parameter that the `.sdg` format already holds (`array-format`, `string-format`,
   `data-format`, `minimum-size`, from the node's first step), so the file changes nothing and the version stays. A
   configuration that names none reads as C String Pointer and Array Data Pointer, as before.
6. **The dialog follows what was measured:** Minimum size only for a C string pointer and for a one-dimensional array data
   pointer (and it is dropped when a change makes it impossible); a returned string offers only C and Pascal; the most
   dimensions is 63. Allow Resize of Interface to Data is not built (its effect on a call was not measured).
7. **A Pascal string** (measured on 2026-11-12,
   [`2026-11-12-clfn-pascal-string.md`](../../labview-captures/reports/2026-11-12-clfn-pascal-string.md)) goes as a
   pointer to its length byte, `min(length, 255)`, with the letters right after it and no ending zero: LabVIEW cuts a
   longer string to 255 letters. After the call the length byte says how many letters come back, more than went in if
   the library wrote more. A returned one is read the same way. LabVIEW gives the library only about the room the
   string came with, so a library that writes a longer one overruns it (LabVIEW crashed at 160 letters written over a
   3-letter input). **Decided on 2026-11-12** (proposed and chosen by the developer): Solder always gives a Pascal
   string 256 bytes, the most one can hold, so a library never writes past it; where LabVIEW does not crash the result
   is the same.
8. **The pointers to handles**, String Handle Pointer (`LStrHandle *`) and Array Handle Pointer (`Array<N>D<TT> ***`)
   (measured on 2026-11-12,
   [`2026-11-12-clfn-handle-pointers.md`](../../labview-captures/reports/2026-11-12-clfn-handle-pointers.md)): the
   library gets the address of a cell that holds the handle. An empty string or array from the diagram (a constant, an
   unwired terminal, a control never set) is a **null handle** in the cell; a full one, a handle as in §2. The library may
   resize the handle, put another one in the cell (made with `DSNewHandle` or `NumericArrayResize`, which makes one from a
   null handle) or leave the cell null, and the node gives what the cell holds then: a null cell is an empty string or
   array, with no error. The Constant box changes the prototype (`const LStrHandle *`) and nothing observable at run time.
   **Decided on 2026-11-12** (proposed and chosen by the developer, on the condition that no library built for LabVIEW
   breaks): an address left in the cell that Solder's memory functions did not make is not read, and the node gives error
   1097 with its outputs as they came in; LabVIEW reads it blindly, but a handle not made by LabVIEW's memory manager is
   already a fault there. A handle the library took out of the cell is not disposed of, since a library may keep it for a
   later call, as LabVIEW lets it. Solder sends a null handle for an empty value always (LabVIEW sends a handle of size 0
   for a value set through ActiveX, which Solder has not); an array with no elements but a size, 0 × 3, unverified.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The formats, their prototypes (strings, arrays of every element type and dimension, Adapt to Type, the return string, two of nilvaiu's functions) are LabVIEW's | `test/core/call-library.test.mjs` | **Verified** (2026-11-08) |
| The dialog offers them with Minimum size where LabVIEW has it, the return string only C and Pascal, 63 dimensions | `test/editor/call-library-nodes.test.mjs` | **Verified** (2026-11-08); Allow Resize **not built** |
| A string and an array reach a function as handles, in place, and what it leaves in them comes back (a string, 1D and 2D arrays) | `native/solder-io/tests/handle_library.rs` (a library compiled with `rustc`), `test/core/call-library-handles.test.mjs` (the blocks) and `test/core/call-library-handles-run.test.mjs` (an OVI through the Run, the addon and the Rust) | **Verified** (2026-11-08) |
| A library resizes a handle's block and the host reads it back resized | `native/solder-io/tests/handle_library.rs` (`DSSetHandleSize` on a string, `NumericArrayResize` on an array of doubles) and `test/core/call-library-handles-run.test.mjs` (an OVI gets the longer string and the filled array) | **Verified** on Linux and, in Rust, on Windows (2026-11-08); an OVI on Windows on 2026-11-13 |
| A Pascal string goes as its length byte and letters cut to 255, in 256 bytes, comes back by its length byte, and is read as a return value | `test/core/call-library-handles.test.mjs`, `test/core/call-library-handles-run.test.mjs` (an OVI), `native/solder-io/tests/handle_library.rs` (the return) | **Verified** on Linux (2026-11-12) and on Windows (2026-11-13) |
| A pointer to a handle: an empty value is a null handle, the library replaces the handle or leaves the cell null and the OVI gets it, an address that is not a handle gives 1097 | `native/solder-io/src/handles.rs` (its tests), `native/solder-io/tests/handle_library.rs`, `test/core/call-library-handles-run.test.mjs` (an OVI) | **Verified** on Linux (2026-11-12) and on Windows (2026-11-13) |
| A format Solder does not know keeps the node from running; every format of LabVIEW's runs | `test/core/call-library.test.mjs` | **Verified** (2026-11-08, every format 2026-11-12) |
| A library calls the memory functions and they work: new, cleared, measured, resized, copied with `MoveBlock`, disposed of, a handle disposed of twice or never made refused | `native/solder-io/tests/handle_library.rs`, `solder-io/src/memory_manager.rs` (its tests) | **Verified** on Linux (2026-11-08) |
| The signatures, error codes and type codes are `extcode.h`'s | Read in LabVIEW 2026's cintools (report above) | **Measured** (2026-11-08) |
| A DLL built with cintools' `labview.lib` finds the bridge on Windows | `native/solder-io/tests/handle_library.rs` (the fixture linked with LabVIEW 2026's `labview.lib` and `user32`, where cintools is installed), run in the Windows VM: [`2026-11-08-memory-bridge-windows.md`](../../labview-captures/reports/2026-11-08-memory-bridge-windows.md) | **Verified** on Windows (2026-11-08) |
| An array's elements start where the compiler's alignment puts them, as in `extcode.h` on a 64-bit system | `test/core/call-library-handles.test.mjs`, `solder-io/src/memory_manager.rs` (its tests) and the fixture of `handle_library.rs`, whose arrays are `#[repr(C)]` structs laid out by the compiler | **Verified** against the compiler (2026-11-08) |
| LabVIEW's handle layout is as `extcode.h` says | `DSGetHandleSize` and `MoveBlock` run from a CLFN in LabVIEW | **Unverified** |

## DT-089

**`core/compiler/compiler.mjs` is split into modules that each do one thing, none longer than about 400 lines, with no
function longer than about 30. It is done once the native compiler is more or less complete and before 1.0, as a step of
its own that moves code without changing what it compiles.**

- **Status:** Proposed on 2026-11-12; the developer asked for it and chose when ("when we finish the current plan, before
  version 1, but after the compiler is more or less finished"). Accepted on 2026-11-16 through [DT-093](#dt-093) §2,
  which brings §1's moment forward: before the first new type. The split below is a first outline, settled when the step
  starts.
- **Why:** on 2026-11-12 `compiler.mjs` had 3,209 lines, more than the other six files of `core/compiler/` together
  (1,926). It holds about twenty unrelated families of node emitters (numeric, bits, strings, 2D arrays, clusters, VISA,
  files, spreadsheet, Property Node, Call Library, subOVIs), the type and memory helpers, the `BLOQUES` table (about 560
  lines, with code written inline), the ordering of clumps and `compileVI`, a single function of about 840 lines. It grew
  one plan step at a time, each adding its family where the others were; no step made it large on its own. Names in
  Spanish and English are mixed, and many are single letters (`e`, `g`, `t`, `cat`). It is hard to read for anyone
  who did not write it, which works against the goal that others can help (DT-079).
- **References:** Robert C. Martin, *Clean Code* (files of about 200 lines, rarely over 500; small functions that do one
  thing); ESLint's `max-lines` default of 300. CLAUDE.md rule 9.

### Decision

1. **When.** After the "everything native" stage of [DT-079](#dt-079) §1 has left the compiler more or less complete, and
   before 1.0 ([DT-077](#dt-077)). If it comes before *inplaceness* (DT-042 §5, a condition of 1.0), that change is
   made in the smaller modules. Until then the file is not reorganised; new code follows the Boy Scout rule as usual.
2. **What, as a first outline.** `core/compiler/` becomes:
   - `types.mjs`: Solder's types in WebAssembly, conversions, layouts (`tipoWasm`, `convertir`, `disposicion`).
   - `memory-ops.mjs`: copies, reservations, handles, atomic loads and stores.
   - `nodes/<family>.mjs`, one per family of nodes (numeric, bits, strings, arrays, clusters, comparison, Boolean,
     VISA, files, spreadsheet, Property Node, Call Library, subOVIs, timing…), each exporting its emitters.
   - `node-table.mjs`: the table from node kind to emitter, which only points to named functions.
   - `compile-ovi.mjs`: `compileOVI` (`compileVI` until 2026-11-16, DT-071), split into small functions (structures, loops, the panel, subOVI calls, clumps).
   - `compiler.mjs`: the entry point only (`compilar`, `assemble`, the module).
3. **How.** Only moves and renames, never a change of behaviour: one module at a time, `npm test` green after each, and
   the WebAssembly the examples compile to the same before and after (compared byte for byte). Names that are moved are
   rewritten in English (CLAUDE.md "Language") and without single letters (rule 9).
4. **Limits afterwards.** No file of `core/compiler/` over about 400 lines, data tables excepted; no function over about
   30 lines, or 50 with a reason written beside it. A new family of nodes gets its own module.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The split changes nothing the compiler emits | The `.wat` of every OVI of the repository (51 files) by `cli/solder.mjs wat`, compared before and after each move | **Verified** (2026-11-16, by hand at each move; no test keeps it) |
| No file of `core/compiler/` grows past the limit | `test/core/compiler-limits.test.mjs`: the files over 400 lines at the end of the split are listed with their size then and may not grow | **Built** (2026-11-16) |
| No function grows past the limit | The same test: the 21 functions over 30 lines at the end of the split are listed and may not grow; the parts of compileOVI (`create…(ovi)`) are measured by their functions | **Built** (2026-11-16) |

## DT-090

**The VI Server Reference constant, This OVI and This Application only, so that the DAQ plugin's create OVIs wire
`lvAppReference` as NI's do; its refnum goes into an Adapt to Type parameter as the address of its 4 bytes.**

- **Status:** Accepted on 2026-11-14 by the developer, who chose "a minimal This Application" over a numeric stand-in or
  an unwired parameter, after being told that LabVIEW breaks a VI with an unwired Adapt to Type input ("Contains unwired
  or bad terminal", [`clfn`](../../labview-captures/reports/2026-11-06-clfn.md)) and that NI's DAQmx VIs wire a This
  Application constant there. It is a first piece of the plan's step 7 (the rest of OVI Server).
- **Amends:** [DT-087](#dt-087) amendment "what the plugin's OVIs hold inside" §3 (`lvAppReference` was to stay unwired
  until This Application existed) and [DT-072](#dt-072) §2 (two more refnum classes).
- **Measured:** [`vi-server-reference`](../../labview-captures/reports/2026-11-14-vi-server-reference.md),
  [`daqmx-name-origin`](../../labview-captures/reports/2026-11-14-daqmx-name-origin.md) Q5–Q6.

### Decision

1. **A block `vi-server-reference`**, LabVIEW's VI Server Reference of Functions ▸ Programming ▸ Application Control
   (row 3, column 4), whose type is its configuration: `{ refnum: "OVI" }` (LabVIEW's VI class, which Solder calls the
   OVI class, [DT-071](#dt-071)) by default, as LabVIEW places it showing This VI, or `{ refnum: "Application" }` after
   Link to ▸ This Application. The class is the only thing saved; the text it shows ("This OVI", "This Application") and
   its label, visible by default and equal to the text, follow from it.
2. **Its value** is a fixed refnum of its class, never 0 (Not A Refnum), as LabVIEW's is never Not A Refnum. LabVIEW's
   numbers belong to its session (0xEFE00000, 0xFBF00026 measured); Solder's are its own and nothing reads them yet.
   Wired to nothing it does not break the OVI (measured).
3. **Into a Call Library Function Node's Adapt to Type parameter**, a refnum is passed as the address of its 4-byte
   value, in-place, for Handles by Value, Pointers to Handles and Array Data Pointer (measured: the same bytes in the
   three); Interface to Data stays unrunnable. The wire has no coercion dot (measured).
4. **Wire names** in an explanation, from LabVIEW's Context Help over the wire: "LabVIEW Application Reference",
   "Generic OVI Reference". The wire is the refnums' teal, 1 px.
5. **What is not built**, greyed and saying why ([DT-035](#dt-035)): Link to ▸ Pane, Create ▸ Property for VI Class ▸,
   Method for VI Class ▸ and Channel Writer…, and the rest of the Application Control palette. Create ▸ Indicator on it
   crashed LabVIEW (measured), so what Solder makes there is not copied from LabVIEW yet.
6. **The DAQ plugin** wires a This Application constant into `lvAppReference` of Create Task and Create Virtual Channel,
   as NI's VIs do; Solder's `nilvaiu` does not read it ([DT-087](#dt-087) §5).

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Placed as This OVI; the wires named as LabVIEW's Context Help names them | `test/core/ovi-server-reference.test.mjs` | **Verified** (2026-11-14) |
| Wired to nothing it does not break the OVI; never Not A Refnum | `test/core/ovi-server-reference.test.mjs` | **Verified** (2026-11-14) |
| Into Adapt to Type it is the address of a U32; `DAQCreateTask140` takes the call | `test/core/ovi-server-reference.test.mjs` | **Verified** (2026-11-14); the bytes the library reads are not checked by a library that echoes them |
| Its look, menu and palette place as LabVIEW's | `test/editor/ovi-server-reference.test.mjs` | **Verified** (2026-11-14) against the report's numbers; not compared by eye with LabVIEW. Unverified: "This OVI" is wider than LabVIEW's "This VI"; the Create ▸ rows' names on This Application |

## DT-091

**Rings: the Text Ring, the Menu Ring and the Ring Constant are plain numerics of their representation whose items are
pairs of a text and a value, saved as pairs from `.sdg` version 5.**

- **Status:** Accepted on 2026-11-15 by the developer, who chose pairs `{ text, value }` and a new format version over a
  parallel array of values. Brought by finding S4-#2 of the DAQ plugin (`input terminal configuration` and `units` need
  NI's values, such as 10106 and -1).
- **Measured:** [`rings`](../../labview-captures/reports/2026-11-15-rings.md).

### Decision

1. **A ring is a numeric, not a type of its own.** Its wire is the plain numeric wire of its representation, U16 by
   default; EXT, DBL, SGL and every integer are allowed, FXP and the complex types are not (measured). A U16 ring into
   an I32 has a coercion dot (measured). Unlike an enum, the items are not part of the type, so a ring into a Case
   selector gives frames named by number (measured).
2. **The items belong to the object:** `config.items` of a `ring-const` node, and of a numeric `control` or `indicator`
   whose `config.style` is `text-ring` or `menu-ring`. Each item is `{ text, value }`; two items may share a text but
   never a value (LabVIEW greys OK, measured). A new ring has one empty item of value 0. `config["allow-undefined"]`
   is Allow Undefined Values (off by default, measured).
3. **Format version 5.** The panel stores a ring control's items as `ring-items` and its option as `allow-undefined`;
   a ring constant stores `items` as pairs. Version 4 saved a ring constant's items as texts whose values were their
   positions, and it was always U16; the migration turns those texts into pairs numbered by position.
4. **Values.** What a ring shows is the text of the item with its value, or `<value>` when none has it; nothing
   coerces such a value, neither a run nor a write (measured). A value typed into Edit Items is clamped to the
   representation's range; changing the representation wraps every integer value modulo 2^n and rounds a float
   (measured). "Sequential values" is not stored: it is ticked when the values are 0, 1, 2… by position (measured: no
   such property, and the dialog opens unticked for non-sequential values).
5. **Not built yet**, greyed and saying why (DT-035): Pict Ring and Text & Pict Ring, Data Entry…, Disable Item, Hide
   Last Item When Running, and the `<Other>...` row of a ring with Allow Undefined Values.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Shown text, `<value>`, duplicates, clamping and wrapping as measured | `test/core/rings.test.mjs` | **Verified** (2026-11-15) |
| A ring is a numeric: coercion dot, value run unchanged | `test/core/rings.test.mjs` | **Verified** (2026-11-15) |
| Pairs round-trip and validate; version 4 texts migrate, also inside structures | `test/core/rings.test.mjs` | **Verified** (2026-11-15) |
| Text Ring, Menu Ring and the constant look, menus and Edit Items as LabVIEW's | `test/editor/rings.test.mjs` | **Verified** (2026-11-15) |

## DT-092

**Replace ▸ on a front-panel object replaces it as LabVIEW does: by any object of the Controls palette that Solder
has, keeping its place in the diagram, its wires, label, representation and value; a change of data type breaks the
wires, as in LabVIEW.**

- **Status:** Accepted on 2026-11-15 by the developer, who chose LabVIEW's rule over allowing only replacements of the
  same data type. Brought by finding S11-#1 of the DAQ plugin (Replace ▸ greyed on a numeric control, so a control is
  changed by adding, deleting and rewiring).
- **Measured:** [`delete-replace`](../../labview-captures/reports/2026-11-15-delete-replace.md) §C.

### Decision

1. **Replace ▸ is on the panel object's menu, not on its diagram terminal's** (measured: the terminal's menu has none).
   It opens the Controls palette as a submenu of the row, with the palette's own folders.
2. **Any object Solder has can be picked.** The replaced object keeps its terminal in the diagram (the same node, so its
   wires stay), its visible label, its representation when the new object has one (I32 kept by a Knob and by a Text
   Ring, measured) and its value (a Text Ring shows `<n>` when no item has it, measured). Its size is the new object's
   and its place moves as LabVIEW's does (unmeasured: kept at the old top-left until measured). **A control stays a
   control and an indicator an indicator** (measured: Replace by a Numeric Indicator leaves a numeric control a control,
   [`terminal-hot-zones`](../../labview-captures/reports/2026-11-15-terminal-hot-zones.md) §3): the object's role is not
   the palette item's.
3. **A change of data type breaks the wires** that no longer fit, as any wire that does not fit; they are not removed.
4. What Solder does not have yet stays in the submenu greyed with its reason (DT-035).
5. Replace on a diagram constant (measured: present, opening the Functions palette) follows the same rule; it is built
   after the panel's.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Replace keeps the node, wires, label, representation and value | `test/editor/panel-replace.test.mjs` (a Text Ring keeps I32, 7 and `<7>`) | **Built** (2026-11-15) |
| A control replaced by an indicator's item stays a control, and the other way round | the same tests | **Measured** (2026-11-15), **built**; the indicator-to-control direction is unmeasured |
| Replace ▸ opens the Controls palette as a submenu; what Solder lacks is greyed with its palette's reason; the diagram terminal's menu has none | the same tests | **Built** (numeric, boolean, enum, ring, path, VISA and DAQ-name objects; not the graphs, the arrays or the numeric indicator, whose panel menu is not captured) |
| A change of data type leaves the wire broken, and it is one Undo step | the same tests | **Built** |
| The place after a replace | kept at the old top-left | **Unverified** |
| A value across kinds of data (a number to a boolean) | the new object's default | **Unverified** (only numerics were measured) |

## DT-093

**The hardware stage closes with DAQ's stage A. No new hardware front is opened until the language has LabVIEW's
everyday types: clusters made by the user, type definitions, time stamp, waveform and variant. The compiler is split
first, because each of those types goes into it.**

- **Status:** Accepted on 2026-11-16 by the developer, as proposed the same day after an external audit of the
  repository at `887a7db` (0.13.0-beta) found the scope open on new fronts while basic pieces of the language are
  missing (its finding H1) and the compiler monolithic where every new type must enter (M1).
- **Why:** [DT-079](#dt-079) §1–§2 already put native work before libraries and counts waveform and time stamp as
  native. DAQ came early to prove the two doors ([DT-080](#dt-080), [DT-081](#dt-081)); stage A, closed in
  0.13.0-beta, is that proof. [`coverage.md`](coverage.md) still has unmarked: clusters made by the user, type
  definitions, time stamp, waveform and variant; Programming ▸ Cluster, Class, & Variant is at 2 of 19. Core 1
  ([DT-077](#dt-077) §1) needs clusters and type definitions (lesson 13, DT-054), and DAQmx Read returns waveforms
  with a time stamp `t0`, so DAQ itself is not LabVIEW's until those types exist.

### Decision

1. **The hardware stage ends here** (amends the plan's hardware steps, [DT-064](#dt-064)). Fixes to what exists
   (VISA, VXI-11, the CLFN, the add-ons, DAQ's stage A) and trying them on real hardware go on as usual. DAQ's later
   stages ([DT-076](#dt-076) §10), new transports and new instrument protocols wait for this decision's step 5.
2. **The compiler is split first** (amends [DT-089](#dt-089) §1, which waited until the compiler was more or less
   complete): before the first new type, as a step of its own that moves code without changing what it emits, with
   DT-089 §2's outline. Checking the types of `core/` with `tsc --checkJs` over the existing JSDoc is tried in the
   same step (audit finding M2) and kept only if it costs little.
3. **Then the types, in this order**, each measured in LabVIEW and with its own DT where it needs one:
   1. Clusters made by the user: cluster control, indicator and constant, Bundle and Unbundle, the cluster's order.
   2. Type definitions and strict type definitions (`.ctl` in LabVIEW): Make Type Def., the control editor, updating
      their instances.
   3. Time stamp: control, constant, Get Date/Time, conversions.
   4. Waveform: the type, Build and Get Waveform Components, waveform charts and graphs fed by it.
   5. **DAQ on waveforms**: DAQmx Read's waveform instances. Here the hardware stage may reopen.
   6. Variant.
4. **The rest of OVI Server** (the plan's hardware step 7) is native ([DT-079](#dt-079) §2) and is placed after the
   types, with Core 2.
5. **A control's file is `.octl`** (*Open Control*), chosen by the developer on 2026-11-16: it stands to LabVIEW's
   `.ctl` as OVI stands to VI ([DT-071](#dt-071)). LabVIEW's words (custom control, type definition, strict type
   definition) are kept, since only "VI" is NI's name for the program unit. LabVIEW puts no `lv` on `.vi` and `.ctl`,
   only on `.lvproj` and `.lvlib`, so the control's file carries no `sd` either. `.ctl` itself is LabVIEW's format,
   which Solder may open some day ([DT-076](#dt-076)); `.ocx` is ActiveX, `.oct` GNU Octave and `.ocl` is taken in
   shared-mime-info. `.octl` is free there (checked on 2026-11-16); other uses are unverified.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| No new hardware front opens before step 5 | the plan's §3b and the CHANGELOG | Unverified (a rule of work) |
| The split moves code without changing what it emits | the whole suite, and the `.wat` of every OVI of the repository compared before and after each move | **Verified** (2026-11-16) |
| `tsc --checkJs` over `core/` is kept | `tsconfig.json`, `test/core/typecheck.test.mjs` (a ratchet over the 48 errors found when it came in) | **Built** (2026-11-16) |
| Each type is LabVIEW's | its own measurements and tests, step by step | Not built |

## DT-094

**An OVI drawn as a diagram is saved as `.ovi`, not `.sdg`. The files take LabVIEW's names with Solder's letter:
`.vi` → `.ovi`, `.ctl` → `.octl` ([DT-093](#dt-093) §5), `.lvproj` → `.sdproj`, `.lvlib` → `.sdlib`. Old `.sdg`
and `.qvi` files keep opening.**

- **Status:** Accepted on 2026-11-16 by the developer, who proposed it ("tengo la idea de cambiar .sdg por .ovi") and
  asked for it to be put in the plan. It amends [DT-051](#dt-051) §1 and §2.
- **Why:** [DT-051](#dt-051) (2026-10-15) left `.qvi` because it "reads as LabVIEW's `.vi`" and chose `.sdg`. Two weeks
  later [DT-071](#dt-071) gave Solder's program unit its own word, the OVI; a file named as that word is now what is
  sought, not a confusion, and it is a name of Solder's, not NI's. With `.octl` for a control the family is LabVIEW's
  one to one: no prefix on the unit and the control, as LabVIEW's `.vi` and `.ctl`; `sd` where LabVIEW puts `lv`. The
  change costs least now: few users, and the format's promise of 1.0 ([DT-077](#dt-077) §3) is not given yet.
- **Checked:** `.ovi` and `.ovt` are not in shared-mime-info (2026-11-16); other uses are unverified.

### Decision

1. **`.ovi`** is the extension Save As writes for an OVI drawn as a diagram. The content, `qvi.schema.json` and
   `core/model/qvi-format.mjs` do not change (as DT-051 §5).
2. **Old files still open**, as DT-051 §4 did for `.qvi`: a `.sdg` or `.qvi` opens, Ctrl+S keeps its name, because its
   callers name it so; Save As offers the same name with `.ovi`. Any of the three extensions calls any other.
3. **What Solder ships is renamed**: `ovi.lib/`, the add-ons (`addons/`, their palette files) and `examples/`, with
   the subOVI paths inside them. So that a user's OVI that calls `<ovilib>/…/X.sdg` keeps running, **an `<ovilib>`
   path whose file is not there is looked for with the other two extensions** (`core/model/ovi-lib.mjs`, through the
   locator built at start-up, now built with or without add-ons), and the caller keeps the path it has. Only `<ovilib>`
   paths need it: Solder renames no file of the user's, so their relative paths stay true. This lookup is Solder's own
   (LabVIEW never renamed its extension); it is kept until 1.0 and its removal is decided then.
4. **The installer** associates `.ovi`, `.sdg` and `.qvi`, and its uninstaller removes all three. The file type's
   name is "Solder OVI" (today "Solder VI", against DT-071).
5. **The textual twin.** *Amended by [DT-140](#dt-140) (2026-12-21): it is `.tovi`; `.sdt` is released and `.ovt` kept
   for OVI templates.* DT-051 reserved `.sdt` as `.sdg`'s pair. The name of a textual OVI's file is decided when that
   language is designed; `.ovt` is free and noted here. `.sdt` stays reserved until then.
6. **Unchanged:** the polymorphic OVI's `.sdp` ([DT-074](#dt-074)), `.sdproj` and `.sdlib`, and each OVI's companion
   stylesheet (`.css`, [DT-058](#dt-058) §2). The words in the living documentation (CLAUDE.md, README, `spec/`, the
   plan) change with the step; this log's history keeps `.sdg` where it was meant then.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Save As writes `.ovi`; `.sdg` and `.qvi` name an OVI file and keep their names on Ctrl+S | "Save As writes .ovi…" and "the three extensions name an OVI file…" in `test/editor/ovi-paths.test.mjs` | **Built** (2026-11-16) |
| An `<ovilib>` path saved with `.sdg` or `.qvi` finds the OVI renamed to `.ovi`, in ovi.lib and in an add-on; a file that has its name is that one | "an <ovilib> path saved with .sdg finds the OVI renamed…" in `test/editor/installed-addons.test.mjs` | **Built** (2026-11-16) |
| Every OVI Solder ships is `.ovi` and every subOVI it calls, by its new name, exists | "every OVI Solder ships is a .ovi…" in `test/editor/ovi-paths.test.mjs` (examples, ovi.lib, add-ons) | **Built** (2026-11-16) |
| The installer associates `.ovi` and removes it on uninstall | `package.json`, `build/installer.nsh` | **Unverified** (not installed in the virtual machine) |
| Files of released betas still open | `test/fixtures/released/` | Kept |

## DT-095

**A cluster made by the user is a container: a panel object (or a diagram constant) that holds other panel objects
(or constants), each a whole object of its own. Its type is its elements' types in cluster order, which is the order
of the elements in the file. The `.ovi` format stores the elements inside the container and goes to version 6.**

- **Status:** Accepted on 2026-11-16 by the developer, as proposed the same day as DT-093's step 2, after measuring LabVIEW 2026 Q3
  ([`cluster-panel`](../../labview-captures/reports/2026-11-16-cluster-panel.md),
  [`cluster-diagram`](../../labview-captures/reports/2026-11-16-cluster-diagram.md)).
- **Why:** Solder already has the cluster type (DT-042), its layout in memory, Bundle and Unbundle in the compiler,
  Bundle and Unbundle By Name (DT-050) and the error cluster; a cluster control today is one panel object whose type
  is written in its configuration and whose look comes from a style (`error-in`). A user's cluster is different: in
  LabVIEW each element is a full control (a Numeric with its representation, a Boolean with its mechanical action, a
  String with its display) with its own label, place and menus, dropped into the shell. Measured: the shell does not
  grow (AutoSizing None), elements sit where dropped and may overlap, the cluster order is the drop order and is
  changed only by Reorder Controls In Cluster..., the value follows that order (VI Server: `Cluster = ["", false, 0]`
  after reversing Numeric, Boolean, String), Change to Indicator turns every element into an indicator, and Bundle
  and Unbundle take as many rows as the wired cluster has elements, in cluster order (proven by a run).

### Decision

1. **The model.** A panel `cluster-control` / `cluster-indicator` gets `elements`: the panel objects inside it, each
   as any panel object (kind, label, configuration, value), with its position relative to the cluster's interior.
   The array's order is the cluster order. Its type is derived from the elements (`{ cluster: [{ name: label, type }] }`)
   and is no longer written by hand; the error clusters keep their style and stored type as today. An element has no
   terminal of its own.
   *Amended on 2026-11-16, accepted by the developer the same day:* **a cluster's value is the list of its elements'
   values, in cluster order**, as LabVIEW gives it over VI Server (`["", false, 0]`), on the panel, in a constant and
   wherever the host reads or writes one (`core/model/cluster-values.mjs`). It was a record by element name, and
   elements of one name were one value: a Cluster Constant, whose elements have no labels, holding 1 and 2 gave 2
   and 2. Solder's own clusters, whose names are fixed and distinct, stay records by name: the error cluster, a VISA
   resource name and a DAQ task in memory, and the clusters of a Property Node (Position, Bounds). A record is still
   taken wherever a value comes in, so a file of version 5 or earlier opens unchanged. The diagram's Cluster Constant (`cluster-constant`) is the same over constants, with no labels
   shown (measured).
2. **The format** (DT-055): version 6 adds `elements` to a cluster panel object and to a cluster constant. A file of
   version 5 or earlier opens unchanged (its clusters have no elements and keep their stored type); a file of version 6
   is refused by an older Solder, as any newer file.
3. **The editor, as measured:** Controls ▸ Modern ▸ Array, Matrix & Cluster ▸ Cluster (row 1, column 2) drops a 100 ×
   100 shell labelled "Cluster" with the measured bevel and #b3b3b3 interior; a control dropped inside becomes an
   element at the drop point, clipped by the shell; resizing the shell by its handle. The terminal is LabVIEW's 38 × 38
   cluster icon (32 × 16 with View As Icon off), magenta #ff00ff for mixed contents and brown #993300 for numbers only,
   and the cluster wire is 3 px of that colour with a dotted core. Functions ▸ Cluster, Class & Variant ▸ Cluster
   Constant: a 100 × 100 white box with the double brown or magenta frame, its menu only from the frame. Bundle and
   Unbundle from the same palette: Bundle unwired shows two element inputs and takes the wired cluster's elements when
   its top input is wired; Unbundle shows one output and takes the wired cluster's elements; their rows carry type
   marks; Unbundle cannot be resized (no resize cursor, measured). An indicator created from an Unbundle output is
   named after its element.
4. **Reorder Controls In Cluster...** is built as measured: the darkened panel, the two-cell badges (new, current),
   ✓ and ✗ and "Click to set to" in the toolbar, live renumbering; it is one undo step. *Measured on 2026-11-17
   ([`cluster-reorder`](../../labview-captures/reports/2026-11-17-cluster-reorder.md)) and built the same day (spec/05
   rule 139): the field advances and stops at the last number; ✗ restores the order and stays in the mode; Escape and
   Enter do nothing; ✓ applies the order.*
5. **Change to Indicator / Change to Control** on the shell changes every element. *Built on 2026-11-17 (spec/05 rule
   138); LabVIEW does the same from an element's menu and from the terminal's, and on an empty cluster
   ([`cluster-indicator`](../../labview-captures/reports/2026-11-17-cluster-indicator.md)).*
   *Amended on 2026-11-17 after measuring the constant
   ([`cluster-constant-geometry`](../../labview-captures/reports/2026-11-17-cluster-constant-geometry.md),
   [`cluster-constant-elements`](../../labview-captures/reports/2026-11-17-cluster-constant-elements.md)): the constant's
   output terminal is drawn only while the pointer is over its frame (not while placed or selected); a constant holding
   only Booleans or only strings is magenta, brown only when empty or all numeric; a constant becomes an element when its
   box's centre lands in the interior, centred there and clipped, never pushed in; an element has its own menu. Built the
   same day (spec/05 rules 140–142).*
6. **Left greyed with their reason** (DT-035): AutoSizing other than None, Cluster from Selection, Make Type Def.
   (step 3), Change to Array of a cluster, View Cluster As Icon on the constant, Bundle with fewer rows than the
   cluster (unmeasured).

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A cluster's type is its elements' types in the file's order, and reordering changes the value's order | a core test over a version-6 file, compiled and run | Not built |
| A version-5 file opens unchanged; a version-6 file is refused by version-5 rules | `test/fixtures/released/`, `qvi-round-trip` | Not built |
| Bundle and Unbundle take the wired cluster's elements, in cluster order | an editor test and a run: Numeric 3, Boolean TRUE, String "hi" reversed give "hi", TRUE, 3, as LabVIEW | Measured (2026-11-16), not built |
| The shell, terminal, constant, wire and menus look as measured | editor tests on the measured sizes and colours (`cluster-panel`, `cluster-constant`, `cluster-constant-menus`); a comparison under Xvfb | **Verified** for the shell and the constant by editor tests (2026-11-17); the Xvfb comparison of the constant is a hand try |
| ✗ restores the order on entry and stays in the mode; the field stops at the last number | `test/editor/cluster-reorder.test.mjs` | **Verified** (measured and built, 2026-11-17) |
| Elements of one name, or of none, keep each its own value | `test/core/user-clusters.test.mjs` (a Cluster Constant of two unlabelled numbers; a control of two elements labelled alike) | **Verified** (2026-11-16) |

## DT-096

**A type definition is a property of the object that follows it, not a type of its own: the type on a wire stays
structural, and a control, indicator or constant made from an `.octl` file carries a link to it and a copy of what it
defined.**

- **Status:** Accepted on 2026-11-16 by the developer, as proposed the same day, **subject to one measurement** in
  LabVIEW 2026 Q3 (below): if a type definition and an equal cluster that is not one did not wire as one type, this
  decision was to be amended before step 3 of "The language's everyday types" ([DT-093](#dt-093) §3.2) started.
  Measured on 2026-11-17: they wire as one type, so §1 holds, amended with the red dot LabVIEW draws.
- **Why:** every comparison of types in the resolver (`iguales`, `comun`, the coercions of [DT-038](#dt-038)) and in
  the compiler (`inMemory`, the layouts of [DT-042](#dt-042)) is structural today. A type with a name of its own
  would have to be known by each of them, and by every function of the catalog that takes "a cluster". What a type
  definition gives in LabVIEW is elsewhere: one file that many objects follow, and an editor that updates them. That
  is a relation between an object and a file, and it can be kept there.

### Decision

1. **On wires the type is structural.** Two clusters with the same element types in the same order are one type
   whether or not either comes from a type definition, and whatever their elements are named; no function, tunnel or
   subOVI call refuses the wire (measured 2026-11-17,
   [`typedef-wiring`](../../labview-captures/reports/2026-11-17-typedef-wiring.md): a type definition to an equal
   plain cluster, either way, to one with other element names, to another `.ctl` with equal elements, and strict to
   non-strict, all run). Two enums still need the same items ([DT-049](#dt-049)): a type definition of one wired to
   an enum with other items is a broken wire, "enumeration conflict", as between two plain enums.
   *Amended on 2026-11-17 by that measurement:* the wire is not broken, but LabVIEW draws a **red dot at the
   destination** whenever the two ends do not follow the same file in the same kind (type definition to plain, plain
   to type definition, one file to another, strict to non-strict); two ends that follow the same file as the same
   kind, and two plain ends, draw none. The dot is a mark of the editor, decided from the links of §2 and §5, never
   from the type; it is a **coercion dot**: NI's help on coercion dots says LabVIEW places one on the terminal that receives an
   instance of a type definition from an object not linked to the same one, to warn that editing the definition
   could break the VI (read 2026-11-17, ni.com "coercion dots"; no tip shows on hover, measured).
2. **The link lives on the object.** A panel object or a constant that follows a type definition has, in its
   configuration, `typedef: { path, strict }`: the `.octl` file ([DT-093](#dt-093) §5), by a path resolved as a
   subOVI's is ([DT-045](#dt-045)), and whether it is a strict type definition. A cluster's elements
   ([DT-095](#dt-095)), an enum's items ([DT-049](#dt-049)) or a ring's ([DT-091](#dt-091)) are still stored in the
   object: they are the copy of what the file defined when the object was last updated.
3. **The copy keeps the OVI whole, but a missing `.octl` breaks it.** An `.ovi` whose `.octl` is missing opens with
   the copy and says which file it did not find; nothing of the `.octl` is needed to read or draw it. *Amended on
   2026-11-17 by measurement* ([`typedef-update`](../../labview-captures/reports/2026-11-17-typedef-update.md)):
   LabVIEW first asks for the file (a file dialog titled `Find the Control Named "Name.ctl"`, in the OVI's folder);
   on Cancel the VI opens **broken**, each instance drawn greyed with its stored value, Context Help still naming
   the file, and the Error list says per instance "Type definition not found or contains errors", fixed by finding
   the file or by Disconnect from Type Def. Solder does the same: the copy keeps the object, but the OVI does not run
   until the link is found or removed. (Unlike a missing subOVI, which has no copy, the OVI stays editable.)
   *Amended on 2026-11-17 by the developer, after measuring Make Type Def.*
   ([`typedef-editor-entry`](../../labview-captures/reports/2026-11-17-typedef-editor-entry.md)): LabVIEW links an
   object at once to a type definition that has no file yet ("Control N"). Its `path` is then an untitled key,
   `untitled:…`, as an OVI that was never saved has one (`editor/src/common/ovi-paths.mjs` `untitledKey`); saving the
   `.octl` moves every link to its file, stored relative to each OVI, as a subOVI's path moves on its first save. What
   LabVIEW asks when an OVI is saved while its type definition is still untitled is measured with the editor stage.
4. **Updating is the editor's work, when an OVI is loaded and when the `.octl` is applied** (measured 2026-11-17, same
   report). Saving or File ▸ Apply Changes in the control editor shows no dialog. Each object that follows the file
   takes its definition again, keeping its label, place and size:
   - **Silent:** an element added (empty value), elements reordered (values follow the element, not the index), an
     enum item added or moved (the held item is followed). The OVI is not marked modified.
   - **Review:** an element removed, a representation changed, an enum item renamed or the held one removed, on an
     object whose stored default would change: the object does not update and the OVI is broken, "cannot update from
     type definition without incorrectly preserving default values", until Review and Update from Type Def... (its
     window: Instance / VI Name, Previous and New Default Value, Approve All, Approve, Apply Changes, Cancel)
     approves the new default. LabVIEW proposes 3.7 → 4 for DBL → I32 and, for a removed enum item, the item now at
     the same value. An object whose default would not change (an indicator at 0) updates silently.
   - **Strict and non-strict:** a cosmetic change (an element's size) reaches a strict instance and not a non-strict
     one; a strict `.ctl` saved but not applied breaks the OVIs that follow it ("This type definition has unapplied
     changes"). A non-strict instance has ✓ Auto-Update from Type Def. in its menu; a strict one has not.
   Unverified: values followed by name or by an element's identity (no rename measured), colour as a cosmetic change,
   ties of the rounding, the strict cases of Review.
   *Built in the core on 2026-11-17* (`core/model/type-definition-update.mjs`, `test/core/type-definition-update.test.mjs`):
   elements are matched by label; the definition's data (`type`, ring `items`, `allow-undefined`, `elements`) reaches
   every instance and the rest of its configuration (look: places, styles) only a strict one; a loss is a held default
   that is not the type's zero (0, FALSE, empty) and would be removed or changed, which generalizes the measured
   indicator at 0. The block an element takes in an indicator or a constant is given by the editor.
5. **The type's name is shown, not compared.** The Context Help of a wire and of a terminal names the type
   definition when its source object has one, in a line before the type, `(typedef 'Name.ctl'[non-strict])` or
   `[strict]` in LabVIEW (measured). It is found by following the wire back to its source through what keeps the
   cluster whole (a structure's tunnel, a Bundle wired at the top, measured); a cluster built anew (Unbundle then
   Bundle) follows nothing, though its elements keep their names. The same walk gives the source end of §1's dot.
   *Built in the core on 2026-11-17* (`core/model/type-definition-wires.mjs`): the walk goes back through tunnels (not
   indexed) and a Bundle wired at the top, and through a Case's output tunnel only when every wired frame brings the
   same definition (unverified); a shift register, an indexed tunnel and a subOVI's terminal carry none (unmeasured).
   The coercion dot of §1 is drawn on a wire entering a panel object or a constant whose link differs from it.

6. **A `.octl` file** holds one panel object as an `.ovi` holds it, with the format's version ([DT-055](#dt-055)), and
   which of the three it is: control, type definition or strict type definition. Its schema is written with step 3.
   *Written on 2026-11-17* (`docs/schema/octl.schema.json`, `core/model/type-definition.mjs`, spec/02 §4.4): the object
   is stored as a user's cluster stores an element (its block as `kind`, label, configuration, place), the kind is the
   ring's `control`, `type-def` or `strict-type-def`, and the link of §2 goes into the `.ovi` as format version 7. An
   object made from a plain `control` file follows nothing, as in LabVIEW.

### What is measured before step 3

| Question | Why it decides |
|----------|----------------|
| A cluster type definition wired to an equal cluster that is not one: one type, a coercion dot, or a broken wire? | §1 |
| Two different type definitions with equal elements, wired to each other | §1 |
| A strict type definition wired to a non-strict instance of the same file | §1 |
| An enum type definition wired to an equal enum that is not one (enums already compare by items, [DT-049](#dt-049)) | §1 |
| What an OVI shows and whether it runs when its `.ctl` is missing | §3 |
| What Context Help says of a wire that leaves a type definition, and of one that has passed through a function | §5 |
| What an instance keeps (label, value, size) when the definition gains, loses or reorders an element | §4 |

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A type definition and an equal type that is not one are one type on a wire | measured 2026-11-17, then a test over `tipos` | Measured, not built |
| A red dot where the ends follow different files or kinds | measured 2026-11-17, then an editor test | Measured, not built |
| An OVI whose `.octl` is missing opens with its copy, broken | measured 2026-11-17, then a test over a fixture with the file absent | Measured, not built |
| Updating keeps what the new definition still has; a changed default waits for Review | measured 2026-11-17, then editor tests | Measured, not built |

## DT-097

**A Time Stamp is a type of its own, kept in memory as LabVIEW keeps it: 16 bytes, an I64 of seconds since 1904-01-01
UTC and a U64 fraction. A Waveform is `{ waveform: T }`, kept as a cluster of its four components, the attributes'
place reserved from the start. Both live by reference and are laid out as clusters, so what already copies, passes
and shows a cluster serves them.**

- **Status:** Accepted on 2026-11-16 by the developer, as proposed the same day for steps 4 and 5 of "The language's
  everyday types" ([DT-093](#dt-093) §3.3–§3.4). The Time Stamp is measured
  ([`time-stamp`](../../labview-captures/reports/2026-11-16-time-stamp.md)); the Waveform's own behavior is not, and
  is measured with its step (below).
- **Why:** WebAssembly has no value of 128 bits, and the compiler gives every type one value ([DT-039](#dt-039)): a
  Time Stamp cannot travel as a scalar. A cluster already travels as the address of its block ([DT-042](#dt-042)), is
  copied where a shift register, a tunnel or a subOVI call keeps it, and is read and written by the panel. A VISA
  resource name ([DT-066](#dt-066)) and a DAQ task ([DT-087](#dt-087)) are already "a type of their own on wires, a
  cluster in memory" (`inMemory`). DAQmx Read gives waveforms ([DT-076](#dt-076)), whose attributes are a variant:
  leaving that place out now would change the layout, and every compiled reader of it, when the variant comes.

### Decision

1. **The type.** `"timestamp"`, a scalar name in the catalog, on wires and in the `.ovi`, as `"path"` is. In memory
   (`inMemory`) it is the cluster `{ seconds: I64, fraction: U64 }`, 16 bytes: whole seconds since 1904-01-01
   00:00:00 UTC and the fraction in units of 2^-64 s, split by floor (−1.5 s is −2 and one half), which is LabVIEW's
   flattened form field by field (measured). It is one of Solder's own clusters, read and written by name
   ([DT-095](#dt-095) §1). Its default value is 0.
2. **It never coerces.** A Time Stamp wired where a number is expected, or the reverse, is a broken wire, except in
   the functions of §3. The conversions are functions: To Time Stamp takes any number (a NaN or +∞ gives the largest
   Time Stamp, −∞ the smallest); To Double Precision Float and To Quad Integer take a Time Stamp; To Long Integer
   breaks (measured). The other integer conversions are measured with step 4.
3. **The arithmetic is what was measured, and nothing else resolves:**

   | Function | Inputs | Output |
   |----------|--------|--------|
   | Subtract | Time Stamp − Time Stamp | DBL, in seconds |
   | Add | Time Stamp + number, number + Time Stamp | Time Stamp |
   | Subtract | Time Stamp − number | Time Stamp |
   | Increment | Time Stamp | Time Stamp, one second later |
   | Round To Nearest | Time Stamp | Time Stamp, a half rounded toward +∞ (not to even, as a DBL's is) |
   | Equal?, Less?, Greater Or Equal? and the other comparisons | two Time Stamps | Boolean |
   | Equal To 0? | Time Stamp | Boolean |
   | Max & Min, Select, In Range and Coerce | Time Stamps | Time Stamp |

   Number − Time Stamp, Time Stamp + Time Stamp, any product or quotient, Negate and Absolute Value are broken wires.
   Decrement and the comparisons not in the report are measured with step 4.
4. **Its arithmetic is exact.** A sum or a difference is computed over the two integers, with the carry between them,
   and only Time Stamp − Time Stamp ends as a DBL: through a DBL a date of today keeps about half a microsecond.
5. **The Waveform.** `{ waveform: T }`, with T a numeric type; in memory, the cluster
   `{ t0: timestamp, dt: DBL, Y: array of T, attributes: handle }`. `attributes` is a variant's place: 4 bytes that
   hold 0, "no attributes", until the variant exists (DT-093 §3.6); nothing reads or writes it before then, and Get
   and Set Waveform Attribute stay greyed out with that reason ([DT-035](#dt-035)). Arrays of waveforms are arrays of
   clusters, as today. The digital waveform is not part of this decision.
6. **What is measured before step 5:** Build Waveform's defaults (t0, dt, an empty Y); the types Get Waveform
   Components gives; a waveform flattened to a string, to check the order and sizes of §5; which arithmetic and
   comparison functions take a waveform (waveform + number, waveform + waveform with different dt or lengths) and what
   they give; what a Waveform Chart and a Waveform Graph draw from one, and from an array of them.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A Time Stamp is an I64 of seconds since 1904 UTC and a U64 fraction, split by floor | `test/core/time-stamps.test.mjs` | Verified ([DT-158](#dt-158)) |
| Only the functions of §3 take a Time Stamp, with those outputs | `test/core/time-stamps.test.mjs`, for each row and each broken case | Verified |
| Round To Nearest of a Time Stamp rounds a half toward +∞ | the measured cases, in the same file | Verified |
| A sum of a Time Stamp and a number is exact | the same file, by both integers | Verified |
| The Waveform's layout is LabVIEW's flattened order | the measurement of §6, then a test | **Unverified** in LabVIEW |

## DT-098

**Bundle and Unbundle keep in `config.type` a copy of the type of the cluster wired to them, refreshed by the core
after each change of the diagram; their rows are that copy's elements, named by index, so a wire stays on its row
when the cluster changes, as in LabVIEW.**

- **Status:** Accepted on 2026-11-17 by the developer, between the two options proposed the same day (a copy in the
  configuration, or terminals derived from the wired type while types are resolved), for stage (d) of
  [DT-095](#dt-095) after measuring LabVIEW 2026 Q3
  ([`bundle-unbundle`](../../labview-captures/reports/2026-11-17-bundle-unbundle.md)).
- **Why:** an Unbundle, and a Bundle wired at the top, have as many rows as the wired cluster has elements and
  reshape at once when an element is added to or removed from the source; a wire stays on its row's index, not on the
  element, so removing the first element leaves row 0's wire on what was the second, broken if its type no longer
  fits (measured). A node's terminals come from its configuration alone today (`cat.puertos`): Index Array keeps its
  dimensions in `config.dims` the same way, and DT-096 keeps a copy of a type definition on the object.

### Decision

1. **The copy.** `config.type` of a Bundle wired at the top, or of a wired Unbundle, is the wired cluster's type. The
   terminals come from it (`core/model/cluster-node-ports.mjs`): rows `campo-0`, `campo-1`… in cluster order, an
   Unbundle's named after their elements. Without it an Unbundle has no rows, and a Bundle has `config.rows` element
   inputs (two by default, as measured), each taking the type wired to it.
2. **The refresh.** `followWiredClusters` (`core/model/wired-clusters.mjs`) sets each copy from what is wired, repeating
   until nothing changes (a change reaches an Unbundle fed by a Bundle). The editor calls it after each change of the
   graph; the compiler never does. Wires of rows that no longer exist go away, as Index Array's do (unverified for
   Bundle and Unbundle).
3. **A stale copy breaks, it is never read.** The cluster terminal's type is the copy, so a wire whose cluster differs
   from it (an `.ovi` edited by hand) is a broken wire instead of a read with the wrong layout.
4. **Bundle's two modes, as measured.** Wired at the top, every row is optional: the cluster is copied and each wired
   row's element written over (3, TRUE, "hi" with row 2 wired to "yo" gives 3 True yo). Unwired at the top, every row
   is required and the output is a cluster of the rows' types in row order with unnamed elements; while one is unwired
   the output has no type ("Contains unwired or bad terminal").
5. **The format.** Nothing new: `config.type` and `config.rows` are configuration the `.ovi` already stores.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| An Unbundle takes one output per element of the wired cluster, in cluster order | `test/core/bundle-unbundle.test.mjs` | **Verified** (2026-11-17) |
| A Bundle wired at the top passes its unwired rows through: 3 True yo | the same, a run | **Verified** (measured and built, 2026-11-17) |
| An unwired Bundle's output is its rows' cluster in row order; one row unwired, no type | the same | **Verified** |
| Wires stay on their row's index when the source changes | the same | **Verified** (measured and built) |
| A copy that does not match the wired cluster breaks the wire | the same | **Verified** |
| Wires of rows that vanish go away | — | **Unverified** in LabVIEW |

## DT-099

**Projects come now, before the editor of type definitions: the Project Explorer is cloned one to one, and a project
is saved as `.sdproj`, LabVIEW's `.lvproj` copied one to one in JSON.**

- **Status:** Accepted on 2026-11-17 by the developer ("vamos a pensar en hacer ya el Project Explorer y el archivo
  sdproj"; "creo que el lvproj es texto, podemos copiarlo pero en JSON"). It moves "Projects" from "Afterwards" in the
  plan to the step after the core of type definitions ([DT-096](#dt-096)); the editor stages of type definitions
  follow it. The time stamp and the waveform ([DT-097](#dt-097)) stay after both.
- **Why:** NI's Core 1 starts from a project (lessons 3 and 4), and Core 2 organizes one (lessons 3 and 4); every
  `.sdproj` waits on it since [DT-051](#dt-051). A `.lvproj` is XML text (read on 2026-11-17 from LabVIEW 2026 Q3's
  examples): its structure can be read, and so copied, without guessing.

### What a `.lvproj` is (read on 2026-11-17, LabVIEW 2026 Q3's `examples/`, 182 files)

- A `Project` holds `Property` rows and one `Item` tree. Each `Item` has a `Name`, a `Type` and, when it is a file
  or a folder on disk, a `URL` relative to the project file itself (`../Word Finder.vi` for a VI beside it).
- The tree's top item is the target, `Type="My Computer"`, with its OVI Server settings as properties. Under it come
  the user's items, then always `Dependencies` (`Type="Dependencies"`) and `Build Specifications` (`Type="Build"`),
  in that order.
- Item types seen: `VI`, `Document` (any other file), `Folder` (virtual; with the property `NI.DISK` true and a `URL`
  it is an auto-populating folder that mirrors a folder on disk), `Library`, and under Build Specifications `EXE` and
  `Packed Library` with their many properties. Real-time targets appear in two examples.
- The examples are saved "source only" and their `Dependencies` are empty: what LabVIEW stores there for a project
  that calls `vi.lib` and the user's subVIs is measured first (below).

### Decision

1. **The file.** A project is a `.sdproj`, JSON indented by two spaces like an `.ovi`, with its own version and schema
   (`docs/schema/sdproj.schema.json`), read and written by the core (`core/model/project.mjs`). It holds what the
   `.lvproj` holds, in the same tree and order: the project, its target `My Computer`, the user's items, Dependencies
   and Build Specifications.
2. **One to one, in Solder's words.** Each item keeps LabVIEW's kind, written in the file as Solder writes keys
   (kebab-case): `my-computer`, `ovi` (for LabVIEW's `VI`, [DT-071](#dt-071)), `document`, `folder`, `dependencies`,
   `build`, and later `library` ([DT-051](#dt-051)'s `.sdlib`), `exe`. A property is written only when Solder does
   something with it, under a name of its own (`NI.DISK` is `"auto-populating": true`); NI's property names are not
   copied, as NI's texts are not (CLAUDE.md rule 3).
3. **Paths.** An item's path is stored relative to the `.sdproj`'s folder, as a caller stores a subOVI's
   (`editor/src/common/ovi-paths.mjs`), and `<ovilib>/…` for Solder's library; LabVIEW's form relative to the file
   (`../X.vi`) is an encoding detail that is not copied, so one rule serves every Solder file.
4. **Dependencies and Build Specifications** are in the file as in LabVIEW. What Dependencies holds, and when it is
   refreshed, is written after the measurement; Build Specifications is empty and greyed until the Application Builder
   exists (DT-035), its place in the file reserved.
   *Since 2026-12-22 it holds the build specifications, items of kind `exe` ([DT-145](#dt-145), step 9).*
   *Amended on 2026-11-17 by measurement*
   ([`project-explorer-s1`](../../labview-captures/reports/2026-11-17-project-explorer-s1.md)): LabVIEW never writes
   Dependencies' contents; the element stays empty, and the tree computes it on load as the transitive closure of the
   items' callees (subOVIs, type definitions), Solder's library grouped in one folder item (LabVIEW's "vi.lib"). Solder
   does the same: `dependencies` is an empty item in the file, filled by the core from the hierarchy
   (`core/model/hierarchy.mjs`), `ovi.lib` and the add-ons' libraries in a folder item of their own. The user's items
   are written sorted by name, as LabVIEW writes them, before Dependencies. Saving with no change gives the same text.
   LabVIEW's side files (`.aliases`, the window's place in `.lvlps`, a `.UserState` folder) are not copied: where a
   project's window was is kept as an OVI keeps its windows ([DT-078](#dt-078)), decided with the window.
   *Decided on 2026-11-18 by the developer:* the `.sdproj` holds it, as `"window": { "x", "y", "width", "height" }`
   beside `items`, written when the project is saved; a project without it opens where LabVIEW opens a new one
   (measured: 374 × 434). The expand state of the tree is not kept (LabVIEW does not keep it, measured).
4b. **Folders and order** (measured on 2026-11-17,
   [`project-explorer-s2`](../../labview-captures/reports/2026-11-17-project-explorer-s2.md)): a virtual folder (New ▸
   Virtual Folder, named "New Folder") has no path; Add ▸ Folder (Snapshot)... is stored exactly as a virtual folder
   holding the folder's files; Add ▸ Folder (Auto-populating)... has the folder's path and `"auto-populating": true`
   and its contents are not written, being read again from the disk (LabVIEW shows a new file within 3 s). Items are
   written and shown folders first, then the rest, each by name whatever the case (Arrange By ▸ Name, the default). A
   file already in the project is refused ("Unable to Add Items", "An item with this path already exists in the
   project.") and the others are added. A control is an `ovi` item, as LabVIEW writes a `.ctl` `Type="VI"`. Built in
   `core/model/project.mjs`, `docs/schema/sdproj.schema.json`, `test/core/project.test.mjs`.
5. **Targets.** Only `My Computer` for now. Other targets (an ESP32 DAQ, Solder's own hardware, [DT-064](#dt-064)) take
   their place beside it later; the file keeps the target level from the start so that adding one changes nothing.
6. **The window.** The Project Explorer is measured and cloned one to one (menus, toolbars, the Items and Files
   tabs, each item's right-click menu); what is not built yet is greyed with its reason. An OVI opened from a project
   belongs to it, as in LabVIEW (its window title and the paths it resolves): measured with the window.

### What is measured first

| Question | Why it decides |
|----------|----------------|
| The window of a new blank project: size, tabs, tree, menus, toolbars | §6 |
| The `.lvproj` of a saved project with an OVI, a subVI of the user's, a `vi.lib` VI, a `.ctl` and a text file | §1, §4 |
| Each item's right-click menu (project, My Computer, a VI, a folder, Dependencies, Build Specifications) | §6 |
| Add ▸ File / Folder (Snapshot) / Folder (Auto-populating), New ▸ VI and Virtual Folder, Save and Close | §1, §6 |
| What an OVI opened from a project shows (title, Context Help, its paths) | §6 |

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A `.lvproj` is an `Item` tree under My Computer, with Dependencies and Build Specifications last | read from 182 example files | **Measured** (2026-11-17) |
| A `.sdproj` holds the same tree, round trip exact | `docs/schema/sdproj.schema.json`, `test/core/project.test.mjs` | **Built** (2026-11-17) |
| Dependencies is not written; it is computed from the items' callees | measured 2026-11-17, `test/core/project.test.mjs` (`dependencyKeys`) | **Built** in the core |

## DT-100

**Solder's files stay JSON, and before the format is promised in 1.0 ([DT-077](#dt-077) §3) it is reshaped where it
serves diffs, merges and readers: stable ids, one element per line, a move touching only the layout, English keys,
and a `comment` any object may carry.**

- **Status:** Accepted on 2026-11-18 by the developer as the list of changes to make before 1.0 ("vamos a hacer
  decisiones de modificaciones no compatibles antes de la versión 1 oficial del estándar, así que apunta todo esto"),
  with §6 decided by them ("yo pondría una etiqueta comment… que por lo general será ignorada o usada en ciertos
  sitios", after a user asked to comment OVIs). Each of §2–§5 is designed and asked about before it is built; §6 can be
  built at once.
- **Why:** the format came from the Red stage in JSON and no decision ever said why; this one does. LabVIEW's VIs are
  binary and cannot be compared or merged; Solder's files can, and the format should make the most of it before 1.0
  freezes it. Until then a change may reshape the structure, but [DT-055](#dt-055) still holds: it raises the version
  and comes with a migration, so every beta's file keeps opening.

### Decision

1. **JSON stays** for `.ovi`, `.octl`, `.sdp` and `.sdproj`. JavaScript reads and writes it with nothing added; JSON
   Schema 2020-12 is the normative check (spec/02 §1); the writer's text is canonical, so an unchanged file saves
   identical. Not chosen: XML (heavier, a parser in JS, nothing JSON Schema lacks), YAML (meaningful indentation,
   `no` read as false, parsers that disagree: ambiguity in a format machines and AIs write), binary (CBOR,
   MessagePack, SQLite: files that cannot be diffed or merged, LabVIEW's flaw), a textual language as the saved form
   (a diagram's places and bends do not belong in it; the textual twin stays separate, [DT-094](#dt-094) §5).
2. **Stable ids.** Today a node's `name` (`add_1`) is reassigned and the graph renumbered on reading, so a small
   edit can rename many lines. Each node, structure and wire gets a short id that never changes once given; wires
   refer to ids.
3. **One element per line.** The writer puts each node, wire and panel item on one line, so adding a wire is a
   one-line diff and two people editing different things do not collide in a merge. Today two-space indentation spreads
   each object over many lines.
4. **A move touches only the layout.** The `.ovi` already splits `block-diagram` from `layout`; it becomes a rule,
   checked by a test, that moving, resizing or bending changes nothing outside `layout` (and `windows`).
5. **English keys.** The keys that cross into the runtime or the file in Spanish (`tam`, `campos`, `dentro`,
   `marcos`… listed in the plan's style debts) are renamed in the same version change.
6. **Comments.** Any object of any Solder file — the file itself, a front-panel item, a node, a structure, a wire, a
   cluster element, a project item, an `.octl`'s object, a polymorphic instance — may hold `"comment": "<text>"`. It is
   the user's: readers ignore it for meaning (the compiler never reads it), the writer keeps it where it was, and a round
   trip leaves it unchanged. The editor may show it where it helps (Context Help, a tooltip, a Description field);
   where, is decided when each place is built. It is a field of the file, not LabVIEW's free labels ([DT-085](#dt-085)),
   which stay what the diagram draws. The schemas allow it everywhere.
7. **When:** §6 in the next version change of each format. §2–§5 together in one version change of the `.ovi`, before
   the first release candidate of 1.0, with a migration from the version before; their design (the id's shape, the
   line layout's exact form) is proposed first.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A `comment` on any object survives a round trip and changes nothing compiled | `test/end-to-end/comments.test.mjs`: a round-trip test per format (an `.ovi` with a comment on every object, against its schema), the compiled module compared with and without comments, a node's comment going with the node; `test/end-to-end/format-versions.test.mjs` for the versions | Built (2026-11-19) |
| An edit of one element changes one line of the file | a test that adds one wire and diffs the text | Not built |
| A move changes only `layout` | a test that moves a node and compares everything else | Not built |
| Ids do not change across save and open | a round-trip test | Not built |
| Every beta's file still opens after §2–§5 | `test/end-to-end/format-versions.test.mjs` | Built (the mechanism) |

## DT-101

**Besides LabVIEW's floating windows, Solder has its own docked view: one window with the Project Explorer on the left
and the open OVIs in the middle, one tab each. A switch on the Project Explorer turns it on and off, live; it is marked
experimental.**

- **Status:** Accepted on 2026-11-19 by the developer, who asked for it now (the note that it waited for 1.0 is
  withdrawn): "la idea es distanciarnos de LabVIEW y esta es la vista de Solder", a single window like Eclipse's, Capital's
  or Xpedition Designer's, "un poco parecido a VB6", so that not everything floats. The choices below were asked about
  and answered on the same day.
- **Why:** LabVIEW's floating windows suit who comes from LabVIEW; who starts from scratch is used to one window. Both
  stay: the switch says "If you come from LabVIEW, use the floating windows; if you start from scratch, use the docked
  view", with "Experimental" in red. It is the one place where Solder departs from [DT-035](#dt-035) on purpose, and the
  floating view stays LabVIEW's, one to one.

### Decision

1. **Live, with nothing reloaded.** Every Front Panel, Block Diagram and Project Explorer is a page that can move from a
   window of its own to the docked window and back (Electron's `WebContentsView` in a `BaseWindow`), so switching keeps
   undo, unsaved edits and everything typed. The rest of the main process sees each page as it saw its window.
2. **The docked window:** the Project Explorer on the left (the active project's, if several are open; none, if no
   project is open) and, in the middle, a row of tabs, one per open OVI, the newest last. The active OVI shows one of its
   two windows, Front Panel or Block Diagram, chosen by a switch at the top left of the middle; **Ctrl+E** changes it, as
   it changes window in LabVIEW, and **Ctrl+T** splits the middle in half, the Front Panel left and the Block Diagram
   right, and joins it again. Opening an OVI brings its tab forward; closing the tab closes the OVI, asking first if it
   has unsaved changes, as closing its Front Panel does.
3. **What stays floating:** Getting Started, the dialogs, the polymorphic OVI's window and the palettes. Where each one
   docks, if it does, is decided when it is built.
4. **Remembered** as an application preference (`preferences.json` in the user's data folder), not per project.
5. **Experimental:** the layout of the docked window (the left column's width, no splitter yet) is a first version.
   *Amended on 2026-12-10 by the developer ("como tiene Siemens, todo se puede redimensionar en principio, y que cuando
   tienes el FP y el BD separados también se pueda"): every division of the docked window has a splitter that is
   dragged to resize the parts beside it, the Project Explorer's column against the middle and, split (Ctrl+T), the
   Front Panel against the Block Diagram, as the tiled Context Region index already has (DT-131 §6). The sizes are
   the application's preferences, kept beside the layout, never in an `.ovi`; each part keeps a minimum so that none
   can be dragged away.*
6. **The switch** sits in a strip of Solder's own at the foot of the Project Explorer, under the tree: LabVIEW's toolbar
   is wider than the explorer's default 374 px and is clipped, so at its end the switch could not be seen.
7. **One menu bar and one toolbar** (amended on 2026-11-19, after the developer tried it: "no quiero que cada ventana
   tenga una fila de tools… que haya una sola… y el botón de run pasa a estar en la toolbar", with Eclipse as the
   reference). Docked, no page draws its own menus or toolbar: the docked window has a native menu bar with the menus of
   the active window (the shown Front Panel or Block Diagram, or the Project Explorer when it was clicked last), built
   from the same inventory as LabVIEW's, and under it one toolbar row with the whole toolbar of that window, Run
   included. Both change when another window becomes active, and each command is run by its page as if it had been
   clicked there; a row not done yet is explained when chosen, as in the page. Both were chosen by the developer on the
   same day (native menus; the whole toolbar, not only execution).

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The docked window's layout (left column, tabs, one window or split) | `test/editor/dock-layout.test.mjs` | Built |
| Which OVI is active after opening and closing tabs | `test/editor/dock-layout.test.mjs` | Built |
| The preference is read back, and a bad file falls back to floating | `test/editor/dock-layout.test.mjs` | Built |
| Switching keeps an OVI's unsaved edits and undo | tried in the editor under Xvfb on 2026-11-19: the edits stay, Ctrl+Z undoes after switching back | Tried by hand |
| Closing a docked tab asks "Save changes?" as closing a Front Panel does, and Cancel keeps it | tried in the editor under Xvfb on 2026-11-19 | Tried by hand |
| Docked, one native menu bar and one toolbar row, of the active window; pages hide their own; menu rows and buttons run on their page | `test/editor/docked-chrome.test.mjs`; tried in the editor under Xvfb on 2026-11-19 (Run from the row ran the OVI, File ▸ New OVI and a "not yet" row's explanation from the native menu, the row following FP, BD and explorer) | Tried by hand; Edit ▸ Undo from the native menu unverified |
| The docked and floating windows fill their content area after docking, maximizing, unmaximizing and restoring from minimized | On Linux "resize" comes before the content area's new size and the menu bar takes its room with no event (measured on 2026-11-19 under Mutter with a throwaway script: 900 × 573 at the maximize's "resize", 1920 × 984 some 800 ms later); the parts are laid out on the content view's "bounds-changed". `test/editor/docked-chrome.test.mjs`; tried on the desktop under Mutter on 2026-11-19 with captures | Tried by hand |
| Quitting, docked or floating, closes at once: the docked window and each page's own window do not turn the close into a later one | The editor hung on quitting, docked (main process at 100 % inside `app.quit()`, paused with the inspector on 2026-11-19). `test/editor/docked-chrome.test.mjs`; tried on the desktop on 2026-11-19: docked or floating, with unsaved changes or a project, the application quits 0.14–0.29 s after Don't Save, and Cancel keeps everything open | Tried by hand |
| Electron 40 crashes when a window goes in the task its message box returned, so pages go a tick later | a throwaway script (SIGSEGV 3/3 at once, 0/3 deferred), and `test/editor/dock-layout.test.mjs` pins the deferral | Built |

## DT-102

**A subOVI behaves in memory as LabVIEW's subVI: reserved while a caller runs, held in memory by its open callers with
Defer Decision, and, after 0.14, breaking its callers when its connector changes unsaved.**

- **Status:** Accepted on 2026-11-19 by the developer, after the checks of release 0.14's step 2 measured LabVIEW
  (labview-captures/reports/2026-11-19-subvi-checks-0.14-labview.md): "Igualarlo ya" for §1, "Antes de la 0.14" for §2,
  "Igualar a LabVIEW" for §3, whose option said it is done in a later version.
- **Why:** #20 made callers use an open subOVI's unsaved edits (DT-045 §8); what LabVIEW does around that had not been
  measured, and Solder differed in three places without failing.

### Decision

1. **Reserved while a caller runs.** While an OVI runs, every open OVI its hierarchy calls is in run mode: its windows
   refuse every edit silently, as LabVIEW's do, and its own Run and Abort do nothing; it is editable again when the
   caller stops (`editor/electron/run-reservations.mjs`).
2. **Defer Decision.** Closing an OVI with unsaved changes that another open OVI calls offers LabVIEW's Save, Defer
   Decision and Cancel, with "<name> has unsaved changes that will remain in memory until all references to it are
   closed." Defer Decision closes its windows and keeps its changes in memory, where callers go on using them and from
   where it opens again. When the last caller closes (or Close All, or Exit), it is about to leave memory and is asked
   about with Save, Don't Save and Cancel (`editor/electron/deferred-close.mjs`).
3. **A changed connector breaks the caller (after 0.14).** LabVIEW does not grow the caller's node when a subVI's
   connector changes unsaved: the caller breaks with "SubVI '<name>': Bad linkage to subVI" until the subVI is saved.
   Solder grows the node at once (#20). Matched in a later version; how the relinking after a save looks is measured
   first.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The OVIs a running caller calls are reserved until it stops | `test/editor/run-reservations.test.mjs`; tried in the editor under Xvfb | Built |
| Defer Decision keeps a subOVI in memory for its callers, and the last caller's close asks with Don't Save | `test/editor/deferred-close.test.mjs`; tried in the editor under Xvfb | Built |
| A changed connector breaks the caller | — | Not built (after 0.14) |

## DT-103

**A compiled Solder application is one executable of our own, the Solder Runtime: it runs the compiled OVI in
wasmtime and is at the same time a web server and a desktop application. Its interface is the same HTML/CSS/JS
front panel the editor draws, shown in its own window and reachable from any browser with a URL and a key.**

- **Amended by** [DT-145](#dt-145) (2026-12-21): the first version is a folder with three processes and no web server; the
  system's web engine draws the window.
- **Status:** Accepted on 2026-11-20 by the developer as the end result to aim at · **not built**. It is written down
  now so that what is built before it does not close the way; the details are decided when the Application Builder is
  built, and much of it will probably be options of its build specifications ("es probable que todo esto vaya como
  opciones de compilación en App Builder, ya veremos, pero deja este resultado final apuntado").
- **How it was decided:** in a conversation with the developer on 2026-11-20, step by step: whether LabVIEW builds
  DLLs and what Solder could do; which runtime (wasmtime was chosen: "elegiremos wasmtime"); then that a compiled
  application must not be an Electron or Tauri application ("quiero que Solder sea Solder… nos da todo el control que
  creo necesario para una aplicación industrial… si te viene un cliente… ¿Tauri, se partiría usted un brazo por él?");
  then that its interface must be web technology, so that a tablet with a USB-Ethernet adapter and Chrome reaches the
  test bench's application with a URL and a key ("nos basamos en la tecnología web llevada a la industria"); and
  then that it is a real desktop application, an executable packaged like Solder, server and application at once; and
  last, that the build also gives a viewer-only executable for the remote PCs, for end-to-end security ("que Solder
  expulse tanto el ejecutable del PC industrial como un ejecutable que solo sirva para visualización"), with SCADA as
  the industrial reference.
- **Revisits:** [DT-039](#dt-039) §3 ("wasmtime leaves the project") **for compiled applications only**: the editor
  keeps running OVIs in its worker until something else is decided (Open d).
- **Amended by** [DT-113](#dt-113) (the editor runs on the same engine, closing Open d), [DT-114](#dt-114) §4 (waits
  stay stackless, no fibers), [DT-115](#dt-115) (a WebApp kept as a later target) and [DT-126](#dt-126) (the Runtime is
  the host of three of six targets; WAMR is the embedded one's engine).

### Why

1. **Who vouches for what is deployed.** An industrial customer asks the supplier to answer for everything inside the
   application. An application framework (Electron, Tauri) cannot be answered for; the Runtime can, because it is
   ours, and what it carries is a few libraries we can read, pin and maintain (§8).
2. **Remote access is the point of web technology.** Because the panel is HTML served by the application itself, any
   browser on the plant's network, or on a tablet wired straight to the bench, sees and operates the same panel, with
   nothing installed on it. Industrial HMIs have gone this way (Ignition Perspective, WinCC Unified, CODESYS
   WebVisu, B&R mapp View; NI had Remote Panels and later WebVI): *unverified, from memory, not measured*.
   **SCADA is the industrial reference** for the whole shape: a server next to the process, and thin clients on other
   PCs that only show and operate it (§6). Ignition, for one, wraps its web interface in a desktop application of its
   own (*unverified, from memory*).
3. **One drawing.** The panel of a compiled application is the editor's own HTML/CSS (DT-058: Plain is the only
   drawing, styles are CSS over it), not a second renderer that would drift from it.
4. **Like LabVIEW.** A LabVIEW application is an executable plus its run-time engine, with NI answering for both;
   LabVIEW also builds shared libraries and packed libraries (§7). Solder keeps that shape with its own pieces.
5. **The hardware from native code.** Serial, VISA and DAQ are called from Rust in the Runtime, with native threads
   and steadier timing than a browser's event loop; in the editor that needs a separate process today.

### Decision

1. **The Solder Runtime**, written in Rust, ours. No application framework (Electron, Tauri, CEF as a framework) is
   what a compiled application *is*; a web engine appears only as the window's content (§4).
2. **wasmtime runs the compiled `.wasm`.** Compared on 2026-11-20 with WAMR and with a runtime of our own:
   - wasmtime: Rust like the Runtime; asynchronous host functions that suspend the guest's stack on a fiber, the
     equivalent of the JSPI the core relied on (DT-039 d) (*not used:* DT-114 §4 keeps external waits stackless, so
     neither JSPI nor fibers are needed); epoch
     interruption for Abort; ahead-of-time compilation; shared memory and threads for the clump pool (DT-061); the
     Bytecode Alliance's reference runtime. Costs 10–20 MB and does not reach microcontrollers.
   - WAMR: tiny (≈100 KB–1 MB), runs on ESP32 and Zephyr, but its asynchronous suspension and threads are less mature.
     **Kept as a later second target** for small boards, in the spirit of LabVIEW Real-Time: the same `.wasm`.
   - Our own runtime: rejected. A serious one is a native code generator per architecture with threads, memory safety
     and stack switching; an interpreter would be slow and against the spirit of rule 4. What is "ours" is already the
     encoder.
3. **A web server inside the Runtime:** HTTPS and WebSocket, serving the front panel's HTML/CSS/JS and carrying
   control and indicator values. TLS with a memory-safe, audited library (`rustls` is the candidate).
4. **A desktop application at the same time.** Double-clicking the executable opens its own native window, whose
   content is a webview loading the panel from the Runtime's own server: the window is the first client, with more
   privileges than a remote one (file dialogs, printing, local hardware, no key). The Runtime does not know what shows
   it; a *window host* has three implementations:
   - **the system's webview** (WebView2 on Windows, distributed in its *Fixed Version* mode so the engine is pinned;
     WebKitGTK on Linux; WKWebView on macOS) — the default: small and light;
   - **CEF** (Chromium inside): ≈150 MB and Electron-like memory, but the same pinned engine everywhere — for the
     customer who demands it, or for Linux if WebKitGTK does not draw the panel faithfully;
   - **headless**: no window, server only (a PC with no screen in a cabinet).
   The window layer is thin and ours, or the `wry` library pinned and vendored (it is Tauri's window layer, not its
   framework); decided when built.
5. **Remote clients** reach the panel with a URL and a key: the plant network, or a tablet with a USB-Ethernet adapter
   wired straight to the bench.
6. **A remote viewer executable.** The same build gives a second executable that only shows: the Runtime without
   wasmtime and without hardware, its window and webview alone, for the PCs that watch or operate the bench from
   elsewhere (SCADA's thin client). Built together with the application, it starts with trust already set up, and the
   two speak mutual TLS end to end with no plant CA and no QR:
   - it carries only the **fingerprint of its application's certificate** (pinned: no other server is accepted) and an
     **enrollment code that expires**, never a client key: a key inside the file would let any copy of the file in;
   - on its first run it **makes its own key on that machine** and keeps it in the system's secure store (TPM or
     keychain), where it cannot be copied, and asks to be enrolled; the application **approves it** (for example on its
     own screen: "New viewer: PC-Quality-2. Allow?"), and can **revoke** one viewer without touching the others;
   - it **does not carry the panel**: it fetches it from the application on every connection, so rebuilding the
     application with a changed panel leaves the viewers valid; a new viewer is needed only when trust or the protocol
     change;
   - devices are not users: the login with roles and the audit log (Open b) still apply.
   It runs on PCs and Windows tablets. Android and iPad would need a packaged app (stores, device management), so the
   **browser stays** as the less strict way in (§5). The application's master key, which signs everything, lives where
   the project is built: it is protected, and can be renewed without redoing the installation.
7. **Libraries for other programs** come from the same Runtime, as LabVIEW's Application Builder makes them
   (*unverified in the virtual machine*; to be measured before building: LabVIEW builds a *Shared Library* — `.dll`,
   `.so`, `.framework` — with a `.h`, each exported VI a C function whose prototype comes from its connector pane,
   needing the LabVIEW Run-Time Engine; and a *Packed Project Library*, `.lvlibp`, for other LabVIEW programs):
   - **Shared library:** a native library with wasmtime and the `.wasm` inside, exporting C functions and a generated
     `.h`, with no separate run-time to install. How strings, arrays, clusters and the error cluster cross the C ABI
     follows what LabVIEW's `.h` does.
   - **Packed library:** the `.wasm` with its interface (connectors and types), for other Solder programs.
   - Later options, not chosen: translating the `.wasm` to C (`wasm2c`) for a library with no runtime; a WASI
     component with a WIT interface.
8. **Dependency policy:** small libraries that can be read, pinned to a version, vendored and, if needed, maintained by
   us; never a framework that cannot be opened. wasmtime passes it (to verify: its long-term-support releases).
9. **Build options of the Application Builder.** Which of the above are options of which build specification (window
   host, headless, remote access on or off, the remote viewer, library kinds) is decided when the Application Builder is cloned, from its
   dialogs measured in LabVIEW.

### Open: what has to be solved before it is built

a. **The same look in every browser.** A tablet may be an iPad (WebKit) and someone will open Firefox: the panel's CSS
   keeps to standard features (nothing Chromium-only), Solder serves its own fonts (Segoe UI is not on a tablet, and
   the metrics change with the font), and the panel is tested on Chromium, WebKit and Gecko (Playwright does all
   three). Pixel-identical antialiasing is not reachable; identical layout and behavior is.
b. **Security.** HTTPS always; on a local network self-signed certificates warn on tablets, so pairing is needed (a QR
   on the bench's screen with the certificate's fingerprint, or our own CA installed on the clients). Users and roles
   (view or operate), sessions that expire, lock-out after failed keys, an audit log of who pressed what and when
   (required in regulated sectors), IEC 62443 as the reference; remote access off by default and listening only on the
   interface chosen. In levels, all of them standard: a key; pairing plus passkeys (WebAuthn, keys in the tablet's
   security chip, immune to phishing); mutual TLS with client certificates on managed devices; the remote viewer (§6).
   Across sites, the plant's VPN and network segmentation, never the Runtime open to the Internet; if access ever goes
   through a relay outside the plant, it is end-to-end encrypted so the relay cannot read it (WebRTC does it in a
   browser). No cryptography or protocol of our own.
c. **Several clients at once.** One operates and the others watch, as LabVIEW's Remote Panels had "request control";
   decided explicitly.
d. **One execution engine.** If the editor runs OVIs in V8 and applications in wasmtime, they will drift. Either the
   editor's Run also goes through the Rust host with wasmtime, or a test battery runs on both (rule 5).
   **Closed by [DT-113](#dt-113) (2026-11-28):** the editor's Run goes through the Rust engine on wasmtime too, and
   while bridges remain `npm test` runs the core's tests on both engines.
e. **Safe state.** A heartbeat between client and Runtime; losing the network or unplugging the tablet takes the bench
   to a defined safe state; an emergency stop never depends on a remote panel (that is hardware).
f. **Data rate.** A chart at kHz is not sent value by value: the Runtime batches and decimates to the screen's refresh
   rate, binary over WebSocket, as LabVIEW decouples execution from panel updates. A cheap tablet has little CPU.
g. **The direct cable.** Wired point to point there is no DHCP server: a fixed address, or the Runtime hands out one,
   plus a QR with the URL; `.local` names (mDNS) do not resolve alike on every tablet.
h. **The desktop window's life.** Whether closing the window stops the program or the server keeps serving the tablets
   (probably configurable, with a warning when clients are connected); one instance only (opening the executable again
   brings its window forward rather than starting a second server on the same port).
i. **wasmtime, proved first** by a prototype: WasmGC (the core uses it, DT-039 §3), asynchronous host functions and
   shared memory between threads together; the library's size on Windows and Linux.

### Noted, not proposed

- The same architecture (Runtime, server and a window with a webview) could someday host the editor itself, so that
  Solder and its applications share a base and Electron is no longer needed. That would revisit [DT-037](#dt-037); it is
  only noted.
- `~/Proyectos/ovi-viewer` (outside the repository, 2026-11-20) is a small prototype of the idea: a local server that
  serves Solder's own panel and diagram to the system browser, read-only.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| wasmtime runs Solder's compiled modules (WasmGC, async imports, shared memory) | a prototype (Open i) | Not built |
| LabVIEW's Shared Library and Packed Library build specifications, and the `.h` it generates | measured in the virtual machine | Unverified |
| The panel looks and behaves the same on Chromium, WebKit and Gecko | Playwright on the three engines (Open a) | Not built |
| A remote client needs the key, and a viewer cannot operate | tests of the Runtime's server (Open b) | Not built |
| Losing the client takes the program to its safe state | a test on the virtual host (Open e) | Not built |
| The remote viewer accepts only its application's certificate, and the application only enrolled viewers | tests of the Runtime and the viewer (§6) | Not built |
| A copied viewer cannot get in without being enrolled, and a revoked one is refused | tests of the Runtime and the viewer (§6) | Not built |

## DT-104

**The control editor (Open Type Def., Customize...) is the Front Panel page editing one panel object, not a page of its
own: an entry of the OVI registry of its own kind, whose file is an `.octl` and whose only window is a Front Panel.**

- **Status:** Accepted on 2026-11-22 by the developer ("Front Panel page"), proposed the same day with the other
  option, a page of its own as the Polymorphic OVI window is · being built with step 3, stage (a), of "The language's
  everyday types" ([DT-093](#dt-093)).
- **Why:** in LabVIEW the control editor is a front panel holding the one control it edits, with the panel's tools,
  menus and right-click menus (measured: labview-captures/reports/2026-11-17-typedef-editor-entry.md,
  2026-11-17-typedef-update.md Q4). Everything an object can be edited with on a panel (its size, its properties, a
  cluster's elements, an enum's items, its styles) is already the Front Panel page's; a page of its own would repeat
  it or lag behind it.

### Decision

1. **An entry of its own kind.** The registry of open documents (`editor/electron/ovi-registry.mjs`) gets a kind for
   an `.octl`, beside the OVI and the polymorphic OVI. Its key is its path, or an untitled key `untitled:…` for a
   type definition made by Make Type Def. and not saved yet ([DT-096](#dt-096) §3), named "Control N" from LabVIEW's
   counter, which Customize... shares (measured).
2. **One window, the Front Panel page.** The page (`editor/src/window/editor-window.mjs`) opens it as a panel of one
   object, read from and written to the `.octl` (`core/model/type-definition.mjs`); there is no Block Diagram, and
   what an OVI has that a control has not (Run, the connector pane, the icon's OVI parts) is drawn as LabVIEW draws it
   in the control editor, measured before it is built.
3. **The ring and the file.** The toolbar's ring sets the file's kind (`control`, `type-def`, `strict-type-def`) and
   the title ("PointTD.ctl Type Def", measured; "Control N Type Def *" untitled). Save names the file ("Name the
   Control (Control N)") and moves every link from the untitled key to it; File ▸ Apply Changes and Save update the
   open OVIs that follow it, as [DT-096](#dt-096) §4 says (stage b).

### How it is verified

| What | Test | State |
|------|------|-------|
| An `.octl` opens as a panel of one object and is written back unchanged | a round trip of the page's model and the file | Built: `test/core/control-editor.test.mjs` (2026-11-22), and stage (a1)'s window over it in `test/editor/control-editor-window.test.mjs` (2026-11-22) |
| Save moves the links of every open OVI from the untitled key to the file | an editor test of the registry | Not built (stage a3) |


## DT-105

**From 2026-11-23 the work goes in order of importance for programming: what every program needs first, what organises
large programs after, the libraries of VIs and what only some users touch last. Seven phases, measured against the
count of what is missing (`programming-gap.md`); the goal stays 100 % of LabVIEW. A fault reported in an issue goes
before the phase's next step.**

- **Status:** Accepted on 2026-11-23 by the developer ("nos olvidemos del plan actual … lo más esencial primero"; and
  "cuando lleguen issues no propios de peticiones de implementación los vamos adelantando"). It replaces the order of
  "The language's everyday types" ([DT-093](#dt-093)) and the place of Core 1 and Core 2 in [DT-064](#dt-064) and
  [DT-079](#dt-079) §1; what those decided about how things are built stays. [DT-077](#dt-077) (1.0 is what a
  developer certified on Core 1 and Core 2 does) is unchanged: phases 1 and 2 reach it.
- **Amended by** [DT-136](#dt-136) (2026-12-19): the hidden dialog of 0.17, DT-135's step 4.3, the bridges removed,
  the Event Structure's stage A and then 1b go before the rest of this order.
- **Amended on 2026-12-25** by the developer ("cambia el orden", asked when classes would come): Solder libraries and classes, in that order, leave phase 4 and go right after phase 2, as 2b, before phase 3
  (measurement data and files). Classes need libraries (a class is one with private data) and, for dynamic dispatch, phase 2's recursion and shared clones; nothing of phase 3. Malleable OVIs stay in phase 4.
- **Why:** on 2026-11-23 the whole Functions palette was counted from LabVIEW's palette files
  ([`programming-gap.md`](programming-gap.md); labview-captures/reports/2026-11-23-programming-palettes-gap.md,
  -other-palettes-gap.md): about 2,272 unique functions, about 198 in Solder; in Programming 1,007, about 190 done.
  The order kept until then followed fronts (hardware, then types) and left out things every program uses (sine and
  cosine, local variables, the Feedback Node, regular expressions, queues, the Event Structure). Counting what is
  missing showed where a user is stopped first.

### Decision

0. **Close what is half done.** Type definitions' stages (a3) and (b) (saving, closing, Apply Changes, updating the
   instances), the cosmetic list of the next MINOR, release 0.15.
1. **The core of the language** (≈ 200 functions). The structures left: Feedback Node, local and global variables,
   the For Loop's conditional terminal, concatenating and conditional tunnels, stacked shift registers, Formula Node,
   Diagram Disable and Conditional Disable. Mathematics ▸ Elementary & Special Functions (trigonometric, exponential,
   logarithmic, hyperbolic first). The rest of Array, String (Match Pattern, Match Regular Expression, Additional
   String Functions, Format/Scan Value, byte arrays, UTF-8, Type Cast, binary Flatten/Unflatten) and Comparison. The
   time stamp with date and time ([DT-097](#dt-097)). Errors: General Error Handler, Find First Error, Error Ring,
   automatic error handling. *Milestone: every lesson of Core 1 but the hardware ones.*
2. **Concurrency and events** (≈ 130). Synchronization (queues first, then notifiers, occurrences, semaphores,
   rendezvous); the Event Structure with timeout, dynamic registration and user events; Variant with attributes and
   Data Type Parsing; Map and Set; the user dialogs; control references, Invoke Node, Open/Close Reference, Call By
   Reference and asynchronous calls, recursion and shared clones; the panel controls an interface needs (Listbox,
   Table, Tree, Tab Control). These are built together because a producer/consumer or a queued message handler needs
   all of them, and because they touch the core's base (state shared by the pool's threads, the scheduler waiting on
   events): they come before more is built on it. *Milestone: Core 2's lessons 1 to 3.*
3. **Measurement data and files** (≈ 250). Waveform (the type, its functions, charts and graphs, basic signal
   generation), with DAQ's waveform reads ([DT-076](#dt-076) stage B); File I/O (binary, Format Into / Scan From File,
   configuration files, folders, datalog, then TDMS); type definitions' stages (c) and (d).
4. **Organising large code.** Solder libraries (`.lvlib`'s namespace, scope and palette) first, then Solder classes
   (LVOOP: private data, inheritance, dynamic dispatch, To More Specific/Generic, Call Parent Method), malleable OVIs
   (`.vim`) and the Type Specialization Structure. A library first because a class is a library with data; classes
   after phase 2 because they need Variant, references and asynchronous calls. *Milestone: Core 3.*
5. **Communication** (≈ 340). TCP, UDP, HTTP Client, Network Streams, Shared Variables, the rest of VISA and Serial,
   GPIB; then SMTP, FTP, SFTP, WebSockets; the Actor Framework.
6. **Mathematics and Signal Processing** (≈ 870). Almost all VIs over primitives in LabVIEW, so written as OVIs of
   `ovi.lib` in Solder itself ([DT-073](#dt-073)), in volume. Order: statistics, linear algebra, fitting and
   interpolation, filters, FFT and windows, Point By Point, the rest.
7. **The rest.** Report Generation, Graphics & Sound, Express VIs, Connectivity (Python and Database first; .NET and
   ActiveX decided then), VI Scripting, Application Builder with the Solder Runtime ([DT-103](#dt-103)).

**Alongside every phase:** one or two of the editor's tools that weigh most when programming (Create SubOVI from
Selection, Clean Up Diagram, Quick Drop, Find and Replace), so they do not all wait for the end.

**Issues.** A fault reported in an issue (something the beta does wrong or differently from LabVIEW, CLAUDE.md "Fix or
feature?") is fixed before the phase's next step, and released as [DT-057](#dt-057) §7 says. A request to implement
something new goes to the phase it belongs to; if it blocks a user, bringing it forward is asked.

**Releases** stay as [DT-062](#dt-062) says: each phase goes out in several MINORs, and each milestone is tried by hand
before its release.

### How it is verified

| What | Test | State |
|------|------|-------|
| The count of what is missing stays true | `node scripts/coverage.mjs --check` in `npm test`, over the inventory | Built for the palettes in the inventory; the palettes counted on 2026-11-23 are not in it yet |
| Each milestone is reached | every lesson of the course done in Solder, tried by hand | Not built |

## DT-106

**While the Front Panel is edited, a user's cluster is unfolded: each of its elements is a panel object of its own,
marked with the cluster it is inside (`inside`), at its place on the panel. After each edit the panel is folded back:
the objects marked inside a cluster become its elements again, in their order. The model and the `.ovi` keep the
elements inside the cluster (DT-095).**

- **Status:** Accepted on 2026-11-23 by the developer ("lo más parecido a LabVIEW"), between this and the other option,
  teaching every panel operation an element's address (`<cluster>.elements.<index>`), as the diagram's Cluster Constant
  does for its values · being implemented with step 2b of phase 0 ([DT-105](#dt-105)).
- **Why:** in LabVIEW an element is a whole control: it is selected alone with its handles, operated, moved within the
  cluster and out of it, deleted, cut, copied and pasted, nudged with the arrow keys, and its menu is its control's
  (measured: labview-captures/reports/2026-11-23-cluster-elements.md). Solder's panel already does all of that for its
  objects; unfolded, an element gets it whole, and a function of the panel built later reaches elements with nothing
  more to do. Before this, an element could not be selected or edited at all, so a type definition's contents could not
  be edited in Solder (reports/2026-11-23-typedef-b-editor-try.md).

### Decision

1. **Unfold** (`editor/src/front-panel/cluster-unfolding.mjs`): every panel cluster with elements, nested ones too,
   gives one object per element, after the cluster in the graph's order, with `inside: <cluster id>`, its place on the
   panel (the cluster's interior plus the element's place in it), its current value (the cluster's current value at its
   index) and the id `<cluster id>.elements.<index>`, which stays the same until the next unfolding.
2. **Fold:** the objects inside a cluster, in the graph's order, are its elements again (the cluster order), with their
   places relative to its interior and their current values gathered into the cluster's; the innermost clusters first.
   Putting an object in a cluster or taking it out is setting or removing its `inside`; a new object put inside comes
   last in the order (measured).
3. **Where:** the Front Panel page works on the unfolded graph and folds what it publishes; what it receives (opening,
   the other window, undo) it unfolds. The Block Diagram, the compiler and the file see only the folded graph.

### How it is verified

| What | Test | State |
|------|------|-------|
| Unfolding and folding give back the same graph, nested clusters, places and current values included | round trips in `test/editor/cluster-unfolding.test.mjs` | Built (2026-11-23) |
| Each measured interaction on an element (select, operate, move in and out, delete, clipboard, palette) | `test/editor/cluster-elements.test.mjs` (each fails with its code put back); not yet tried under Xvfb | Built (2026-11-23) |

## DT-107

**A new control is created the ways LabVIEW creates one, and an `.octl` holds the control editor's whole panel: zero,
one or more objects (format version 10, `objects`). Only an `.octl` with exactly one object can be placed or followed.**

- **Status:** Accepted on 2026-11-25 by the developer ("Yes, all of it"), before release 0.15.0-beta: a LabVIEW user told
  that Solder makes `.octl` files goes to New, not to Make Type Def. · built as step 3c of phase 0 ([DT-105](#dt-105)) on 2026-11-25.
- **Why:** until now a type definition could only be made from an object already on a panel (Make Type Def., DT-104),
  an `.octl` could not be placed on a panel at all, and a second control dropped in the control editor was lost
  silently on Save (the file held one object). In LabVIEW 2026 Q3 (labview-captures/reports/2026-11-25-project-new-type-definition.md,
  -new-custom-control.md, -empty-and-multi-control.md, -placing-a-control.md):
  - the control editor starts empty from My Computer's or a virtual folder's New ▸ Type Definition, and from File ▸
    New... ▸ Other Files ▸ Custom Control or Type Definition; Edit ▸ Customize Control... and Advanced ▸ Customize...
    open an unlinked copy of the one selected control;
  - a `.ctl` saves with zero, one or several controls, with no message; Select a Control... places a file's control only
    when it holds exactly one, and with zero or several places nothing, silently.

### Decision

1. **Format 10:** an `.octl` stores `objects: [...]` (each as a cluster element is stored, DT-095), zero or more, in the
   panel's order. A file of versions 1 to 9 with its one `object` is read as `objects: [object]`. The definition's
   *object* (what is placed, followed, and what Make Type Def. links) is the one object of a file with exactly one;
   otherwise there is none: Select a Control... does nothing, and an instance that follows such a definition does not
   match it (*unverified*: LabVIEW's instances of a definition edited to hold 0 or 2 controls were not measured).
2. **The ways in** (measured):
   - My Computer ▸ New ▸ Type Definition and a virtual folder's: an empty editor, ring Type Def., titled "Control N
     Control" until it holds an object, then by its ring; an item "Control N" at once in that place of the tree, the
     project modified. Saved, the item becomes the file; closed unsaved, it leaves the tree.
   - File ▸ New... ▸ Other Files: Custom Control (ring Control) and Type Definition (ring Type Def.); the other rows
     greyed with their reason. Add to project is enabled and ticked when the dialog is opened from a project, which then
     gets the item as above.
   - Edit ▸ Customize Control... (enabled with exactly one panel object selected; greyed on the Block Diagram) and the
     object's Advanced ▸ Customize...: an unlinked copy, ring Control, modified at once, an item of the OVI's project.
   - One "Control N" count for all of them and Make Type Def.; a number is never given twice.
3. **Windows:** a new or customized control's editor is 1092 × 697, cascaded +49, +30; Open Type Def.'s stays 616 × 413.
   An empty editor closes with no question; one with objects asks "Save changes before closing?".
4. **Placing:** Select a Control... (Controls palette) and dragging an `.octl` from the Project Explorer, as measured in
   -placing-a-control.md: a plain control is copied, a type definition linked (DT-096 §2).

### How it is verified

| What | Test | State |
|------|------|-------|
| Format 10 reads and writes 0, 1 and 2 objects; version 9's `object` still reads | `test/core/type-definitions.test.mjs`, `test/core/control-editor.test.mjs`, `test/end-to-end/format-versions.test.mjs` | Built (2026-11-25) |
| The ways in, their titles, rings, sizes and project items | `test/editor/new-controls.test.mjs`, `project-new-control.test.mjs`, `new-dialog.test.mjs`, `customize-control.test.mjs`; tried under Xvfb | Built (2026-11-25) |
| Placing: Select a Control..., Select an OVI... of a type definition, dragging from the tree | `test/editor/customize-control.test.mjs`, `dropped-file.test.mjs`; tried under Xvfb | Built (2026-11-25) |

## DT-108

**A number that JSON cannot hold, Inf, -Inf or NaN, is written in Solder's files as the text LabVIEW shows for it:
`"Inf"`, `"-Inf"`, `"NaN"`. A numeric value read as one of those three texts is that number.**

- **Status:** Accepted on 2026-11-26 by the developer ("Como texto \"Inf\""), found while fixing issue #22 · built the
  same day.
- **Why:** JSON has no Inf or NaN, and `JSON.stringify` writes them as `null`, which reads back as nothing and runs as 0.
  A Numeric Constant set to Inf gave Inf until the OVI was saved, and 0 after it was opened again, with no message: a
  wrong result. LabVIEW shows these values as Inf, -Inf and NaN (Solder's `formatear` and `leerNumero` already use
  those words), so the file says what the user sees.

### Decision

1. **Writing:** every file written through the OVI and type definition writers (`aTexto`, `typeDefinitionText`) turns a
   non-finite number, wherever it is, into `"Inf"`, `"-Inf"` or `"NaN"`. No other field of these files holds such a number,
   and before this one it was lost anyway. The editor's clipboard, which carries graph fragments between windows as JSON, tags them as
   objects instead (`clipboardText`, `clipboardPacket`), because a string there may be any text.
2. **Reading:** only where a value is read with its type (a constant's or a control's value, an array's elements, a
   cluster element's value) is one of the three texts, exactly so spelt, turned into its number; the same text in a
   string stays text. Any other text where a number is expected is refused by the check of issue #22, naming the object.
3. **Older files:** a `null` written before this decision cannot be told apart (Inf, -Inf or NaN) and keeps reading as
   before (the block's default, 0). No format version is raised: a file of this version that holds no such number is
   unchanged, and an older Solder reading `"Inf"` was already as wrong as with `null`.

### How it is verified

| What | Test | State |
|------|------|-------|
| Inf, -Inf and NaN in a constant, a control, an array and a cluster element survive saving and opening, and run with their value | `test/core/special-numbers.test.mjs` | Built (2026-11-26) |
| A fragment copied into another OVI keeps them: the clipboard's JSON carries each as `{ "solder-non-finite-number": "Inf" }`, since there a string may be any text | `test/core/special-numbers.test.mjs` | Built (2026-11-26) |

## DT-109

**The Feedback Node is one node, `feedback-node`, in the file and in the editor. The compiler splits it into two halves:
the one that gives the stored value, ordered with no wire before it but its initializer's, and the one that stores the
incoming value, ordered after its input and after the first half. Its memory lives in the OVI's data space, as an
uninitialized shift register's does.**

- **Status:** Accepted on 2026-11-26 by the developer ("Sí, adelante"), from the measurements of the same day
  (`labview-captures/reports/2026-11-26-feedback-node-behavior.md`).
- **Why:** LabVIEW itself keeps the node in two parts (scripting lists a companion node holding the input terminal), so
  a wire from the node's output back to its own input is not a cycle. Splitting it only inside the type resolution and
  the compiler keeps one object to select, move and save, while the ordering, the clumps and the types stay the generic
  ones. The memory is the shift register's (DT-045): kept in the data space, it survives from one Run to the next while
  the OVI stays loaded, and a reentrant clone has its own.

### Decision

1. **The node.** Inputs `input`, `initializer` (optional) and `enable` (optional, TRUE unwired; the editor shows it
   only when Show Enable Terminal is on); output `output`. Its type is the initializer's or, unwired, the type of what
   comes into `input`. Config: `delay` (an integer ≥ 1, default 1; LabVIEW ignores 0 and less) and
   `initializerLoopsOut` (0 on the node; n after Move Initializer One Loop Out n times).
2. **What it does (measured).** The output is the value stored `delay` executions ago; before that, the initializer,
   which fills every slot. With `enable` FALSE the output is the same and the incoming value is not stored.
3. **When it initializes (measured).** Unwired and on the node: never again while the OVI stays loaded (the type's
   default first). Wired and on the node ("Initialize On First Call"): at the first execution of each Run, also in a
   subOVI and in nested loops. Moved n loops out: each time the n-th enclosing loop starts.
4. **The halves.** `withFeedbackHalves` (core/model/feedback-node.mjs) adds an internal `feedback-store` node beside each
   Feedback Node and moves the wires of `input` and `enable` to it; the type resolution and the compiler work on that
   graph, and the types are given back under the Feedback Node's own terminals. Each store half is ordered after its
   node's first half by an edge that is not a wire.
5. **The memory.** A ring of `delay` slots, its position and an "initialized" flag, in the data space. A string, an
   array or a cluster is copied into a slot of the node's own and out of it into the node's output place: a wire
   carries a value, never a place. The flags of the nodes that initialize on first call are cleared by the runtime
   at the start of every Run (`firstCallFlags`, as the parked frames are).

6. **The editor (accepted on 2026-11-26, "Yes, go ahead", from `reports/2026-11-26-feedback-node-look.md`).** What only
   changes the look is config of the node and never reaches the compiler: `direction` (`"left"`, the palette's, scripting's
   and the automatic insertion's when the closing wire goes leftwards, or `"right"`, the automatic insertion's when it
   goes forwards; `reports/2026-11-26-feedback-node-insert.md` Q1–Q2), `showEnable` (false) and `header`
   (`"arrow"` or `"z-transform"`). An initializer moved out keeps its wire on the node's `initializer` terminal in the
   file; the editor only draws that wire's end on a terminal of the n-th enclosing loop's left border. "Compile or
   load" is shown as LabVIEW shows it, greyed, saying it is not built yet.

### Not decided or not measured yet

Initialize On Compile Or Load; `enable` with a delay above 1 (built as: the ring does not advance);
an unwired initializer moved out of a loop (built as: the type's default at each start of that loop); the look, the
palette, the menus and the automatic insertion when a wire closes a cycle (the editor stage, measured first).

### How it is verified

| What | Test | State |
|------|------|-------|
| The measured sequences: 0..4; 5..9 and 10..14 on later Runs unwired; delay 3; enable; a wired initializer per Run; nested loops with the initializer on the node and moved out; strings, arrays and clusters; no loop; a non-reentrant subOVI; saved and opened as one node | `test/core/feedback-node.test.mjs` | Built (2026-11-26) |
| The two halves in different clumps of the pool keep one memory | `test/core/pool-runtime.test.mjs` | Built (2026-11-26) |
| Random diagrams fed back through a Feedback Node of delay 1 to 3 give the reference evaluator's values | `test/core/compiler-properties.test.mjs` | Built (2026-11-26) |
| Its palette place, look (sizes per delay, enable, header and moved initializer; colors per type), terminals, menu and Properties dialog | `test/editor/feedback-node.test.mjs` | Built (2026-11-26) |
| The automatic insertion when a wire closes a cycle (place, direction, no wire cut, one step of undo); Replace with Feedback Node and Replace with Shift Register, their wires, the broken ones, nested loops and the round trip; the runs of each ([0..4], [7..11]) | `test/editor/feedback-node-insertion.test.mjs` | Built (2026-11-26) |

## DT-110

**A Solder string keeps every byte. Its value is still JavaScript text (DT-042 §6), but each byte that is not part of
valid UTF-8 travels as one lone surrogate, U+DC80 plus the byte (Python's "surrogateescape"). On that, a string
constant, control and indicator can show their value in '\' Codes Display, as LabVIEW shows and reads it.**

- **Status:** Accepted on 2026-11-27 by the developer ("Lossless"), for issue #23, from the measurements of the same
  day (`labview-captures/reports/2026-11-27-string-codes-display.md`).
- **Why:** issue #23 sent `*IDN?\n` to an instrument with a backslash and an `n` instead of a line feed, because Solder
  had no '\' Codes Display: what LabVIEW users type to end a command was taken literally. '\' Codes can write any byte
  (`\FF`), and an instrument can answer any byte, but DT-042 §6 turned bytes that are not UTF-8 into U+FFFD on the way to
  the panel. Escaping them keeps every byte through the panel, the `.ovi` (JSON writes `"\udcff"`), the pool's
  messages and the runtime, while every valid UTF-8 string stays the same text it always was.

### Decision

1. **The codec** (`core/model/string-bytes.mjs`): `textToBytes` writes a text's UTF-8, each escaped byte as itself and any
   other lone surrogate as U+FFFD (as `TextEncoder`); `bytesToText` reads strict UTF-8 and escapes every byte outside a
   valid sequence. Every byte sequence goes to text and back unchanged. It replaces `TextEncoder`/`TextDecoder` where a
   string value meets bytes: string constants in the static zone, the runtime's string cells, the format engine's
   binary strings and the text file functions. Paths and DAQ names stay plain UTF-8.
2. **'\' Codes Display** (`core/model/backslash-codes.mjs`), measured: the bytes 0x08, 0x09, 0x0A, 0x0C, 0x0D, 0x20 and
   0x5C show as `\b \t \n \f \r \s \\`; `!` to `~` as themselves; every other byte as `\XX`, two uppercase hex digits.
   Typed text: after a backslash, one or two uppercase hex digits are a byte, a lowercase letter code or a second
   backslash its byte, any other character is kept without the backslash, and a backslash at the end is kept. A
   newline shows as `\n` on the same line. The display style never changes the value.
3. **Where it is kept:** the config key `display`, `"codes"` for '\' Codes and absent for Normal Display (LabVIEW's
   default); in the `.ovi`, `display` on the panel object and on a string constant's config. Saved, as LabVIEW saves it.
   The format goes to version 11; a file of version 10 opens unchanged.
5. **The menus** of the String Constant, the String Control and Indicator on the panel and their terminals are LabVIEW's
   (`reports/2026-11-27-string-menus.md`). Normal Display and '\' Codes Display are a radio group on the constant and the
   panel objects (a terminal has no display rows); Data Operations and View As Icon work as on other objects; every other
   row is greyed with its reason.
4. **Departure:** LabVIEW's bytes for text are the system's ANSI code page (`é` is `\E9`); Solder's are UTF-8 (`é` is
   `\C3\A9`), the departure DT-067 §3 and §4 already make for files. Password Display and Hex Display are shown greyed, not built.

### How it is verified

| What | Test | State |
|------|------|-------|
| Every byte's code, the space, the newline, the 60 typed cases of the report, switching both ways, the codec's round trip over random bytes | `test/core/backslash-codes.test.mjs` | Built (2026-11-27) |
| A byte that is not UTF-8 stays one byte through a constant, a control, Concatenate, String Length and an indicator | `test/core/strings.test.mjs` | Built (2026-11-27) |
| Typing `*IDN?\n` in '\' Codes gives a line feed; a control, an indicator and a constant show and read codes; the menus, their ticks and the display rows; saved and read back, valid against the schema | `test/editor/string-codes-display.test.mjs` | Built (2026-11-27) |
| A file of version 10 opens as version 11 unchanged | `test/end-to-end/format-versions.test.mjs` | Built (2026-11-27) |

## DT-111

**A Local Variable is one node, `local-variable`, linked to a control or indicator of its own OVI by the object's node
name and set to read or write. It reads and writes the very data the object's terminal reads and writes: in the
top-level OVI, the object's record in the panel memory (DT-063 §10); in a subOVI, the instance's storage of that object.**

- **Status:** Accepted on 2026-11-28 by the developer, from the measurements of the same day
  (`labview-captures/reports/2026-11-28-local-variable-behavior.md`). Step 1.1 of DT-105's order.
- **Why:** LabVIEW's local writes a control so that its terminal, its panel and the next Run see the new value (Q1), and
  reads an indicator's last value, never reset at the start of a Run (Q2). In a subVI the local and the terminal share
  one value: 8 written to the local of a connector input is what its terminal reads, whatever the caller wired (Q4).
  The panel memory already holds each object of the top-level OVI with its lock, so a local is a second door to it.

### Decision

1. **The node.** `local-variable`, config `link` (the panel object's node name, as an implicit Property Node's, DT-072;
   `null` while no item is selected) and `write` (`true` for Write, LabVIEW's default for a local placed from the
   palette). A writing local has one input `value`, a reading one one output `value`, of the linked object's type
   (`type-from: link`). It links only a whole object (Select Item offers no cluster element, Q5). A new kind of node, as
   the Feedback Node was (DT-109): the format's version stays.
2. **Top-level OVI.** A read of a control's local is the read of its terminal (one atomic load, or a copy under the read
   lock). A write to a control's local stores into the control's record (a lock where the value is by reference, as an
   indicator's write) and counts the write; the runtime, walking the panel, sends the value to the editor as a control
   the diagram changed, and keeps it as the control's value for the next Run (Q1c). An indicator read by a local has its
   record filled with the value its panel shows before the Run starts (Q2: not reset); a write to an indicator's local is
   the write of its terminal, so a chart's local appends to its history (Q8). A chart's local reads the last value written
   (Q8: a scalar of the chart's element type).
3. **SubOVIs.** A connector input's local reads and writes the input's slot of the instance, so the terminal and its
   locals see one value; an unwired input still takes its default at each call (Q4). Any other object with a local, and
   a connector indicator read by one, gets a cell of the instance's data space, which keeps its value from one call to the
   next (LabVIEW's "Clear indicators when called" is off by default, Q2); a control's cell starts at its default, a
   scalar as the module's data and a string, array or cluster at its first access, under its lock. A scalar is one atomic
   load or store and anything else is copied under a reader-writer lock, since two clumps of one call may reach it at
   once; a read never hands on the place itself, which a later write would change under it.
4. **Errors**, with LabVIEW's words for the item and our own for the details:
   - a Boolean with a Latch mechanical action and a local, read or write, is a Front Panel error: "Boolean '<label>':
     Boolean latch action is incompatible with local variables" (Q6; Switch actions are allowed);
   - a local with no item, or whose item is not on the panel: "Local Variable '<OVI>': No item with this name" (Q7);
   - a local with nothing wired: "Local Variable '<OVI>': This variable is not connected to anything." (Q7).
   `core/model/local-variable.mjs` finds them, for the compiler and the Error List alike.
5. **Order.** Nothing orders a local against its object's terminal but the wires and structures, as in LabVIEW (Q9).
6. **Not in this decision:** "Clear indicators when called" (a VI property) and global variables.
7. **The editor** (amended on 2026-11-28 by the developer, from `reports/2026-11-28-local-variable-look.md` and
   `-local-variable-menus.md`):
   - **Drawn as measured:** 16 px tall, fill #ffffff, a black 8 × 8 house, an arrow and the linked object's label in the
     type's colour (DBL #ff7f00, integers #0000ff, Boolean #007f00, string and mixed cluster #ff00ff, error cluster
     #7f7f00); a writing local has a 1 px border and its arrow on the left, a reading one a 2 px border and its arrow on
     the right; the width is the text's advance plus 24 px, never cut. With no item, or an item no longer on the panel,
     it is 29 × 16, black, with "?". It follows its object's label and type at once (they are read, never copied).
   - **The text's font** is not one Windows names; Solder uses **Liberation Sans** (SIL Open Font License), bundled with
     the editor so that a local is as wide on every system, at 11.7 px: its capitals are 8.1 px tall (measured 8) and
     its widths are within 0.7 px a text on average of the nine measured.
   - **Placed** from Structures (row 5, column 2) or with Create ▸ Local Variable on a control's or indicator's terminal
     or panel object: it hangs from the cursor and drops centred on the next click, always as a writing local; from the
     panel the Block Diagram comes forward first.
   - **Its menu** is LabVIEW's. Built: Visible Items ▸ Label (hidden by default; its text is the OVI's file name),
     Find ▸ Control and Terminal, Select Item ▸ (the panel's labelled controls and indicators, sorted by character code,
     the linked one ticked), Change To Read / Change To Write and a change of item (the centre stays; a wire that no
     longer fits is left broken), the palette row of its type, Create ▸ Constant, Control and Indicator (wired beside
     it), Open Front Panel and Remove and Rewire. Greyed with their reason: Find ▸ Local Variables (no Search Results
     window yet), Properties (no Object Properties dialog yet), Channel Writer..., All Controls and Indicators, All
     Constants, Help, Examples, and the rows Solder has for no node yet.
   - **The Error List** shows §4's errors with the OVI's name, and a Run hands the core the value each indicator a local
     reads is showing (§2).

### How it is verified

| What | Test | State |
|------|------|-------|
| Q1, Q2, Q3, Q5, Q8 on the top-level OVI, on one thread and on the pool | `test/core/local-variable.test.mjs` | Built (2026-11-28) |
| Q4 in a subOVI: wired and unwired inputs, a value kept between calls, defaults, a string never changed under its reader | `test/core/local-variable.test.mjs` | Built (2026-11-28) |
| The three errors and their texts | `test/core/local-variable.test.mjs` | Built (2026-11-28) |
| Saved and read back, valid against the schema | `test/core/local-variable.test.mjs` | Built (2026-11-28) |

## DT-112

**The Application Builder's basics come right after phase 1 of DT-105: an OVI built into a desktop application, the
Solder Runtime's executable running it and showing its front panel in a window of its own. Version 1.0 has no date:
Solder stays in beta until it is ready.**

- **Status:** Accepted on 2026-11-28 by the developer ("vamos a adelantar application builder pero ya sacaremos la
  versión 1 más adelante… freecad ha estado muchos años en fase beta"; "después de la 1, lo básico, una aplicación de
  escritorio"). Amends DT-105's order, which had the Application Builder last, in phase 7.
- **Amended by** [DT-136](#dt-136) (2026-12-19): the basics come after the bridges are removed and the Event
  Structure's stage A, brought forward from phase 2.
- **Why:** the goal is that Solder makes final applications, and an application is delivered as an executable that runs
  without the editor. With phase 1, acquisition and control programs with polling loops can already be applications;
  the Runtime built for them is also the base of ANLACO's own instruments, programmed in Solder.

### Decision

1. **Phase 1b of DT-105** (amended by DT-113: when the engine has no bridge left): a build specification (Build Specifications ▸ New ▸
   Application, as LabVIEW's, measured when it is built) that makes one executable of the Solder Runtime (DT-103) for
   Windows and Linux. It runs the compiled OVI in wasmtime and shows the OVI's front panel, the editor's own HTML/CSS
   (DT-058), in its own window. Instrument I/O, files and the native libraries come from Rust in the Runtime.
2. **Not in 1b**, kept for phase 7: the web server and remote access from a browser, the viewer-only executable, the
   installer, shared and packed libraries, and the rest of DT-103.
3. **Version 1.0** is not tied to a phase or a date. Releases stay `0.MINOR.PATCH-beta` (DT-062) until the developer
   decides Solder is ready; until then the format stays frozen as DT-055 says.

## DT-113

**Solder has one execution engine, the Solder Runtime in Rust on wasmtime, for the editor, the tests and the built
applications alike. It is reached by messages and grown inside Node first: from stage 0 on, every OVI the editor and
the tests run executes in wasmtime, each host function is either native Rust or a bridge to today's JavaScript, and
the bridges are ported family by family until none is left. The compiler stays in JavaScript, in the editor.**

- **Status:** Accepted on 2026-11-28 by the developer ("a partir de ya todo lo nuevo corre en el nuevo host Rust… ir
  aumentando el porcentaje de host en Rust wasmtime y reduciendo el de V8 hasta que solo quede core en Rust; entonces
  podremos sacar la Application Builder sin problemas"; the compiler's place was left to the main session, which keeps
  it in JavaScript). Revisits [DT-039](#dt-039) §3 (the editor ran OVIs in its own worker) and makes DT-103's Runtime
  the editor's engine too; amends [DT-112](#dt-112): the Application Builder's basics come when no bridge is left.
- **Why:** two hosts, JavaScript in the editor and Rust in the applications, would mean every host function written
  twice and programs that run in the editor and fail as applications. LabVIEW runs a VI on one engine in the
  development environment and in its Run-Time Engine, and with LabVIEW Real-Time the editor shows and debugs a VI that
  runs on another machine by messages (*from memory, not measured*): one engine reached by messages is that shape. The
  engine in its own process also keeps the editor alive when an OVI's native code fails.
- **Amended by** [DT-120](#dt-120) (pure functions inside the module) and [DT-126](#dt-126) (one protocol and one
  contract with several engines: the JavaScript runtime stays as the browser's host, not a reference to drop).

### Decision

1. **One engine, one protocol.** The messages between the editor and its run worker (`editor/src/window/run-worker.mjs`:
   run, control, abort, answers, debugging; written values, chart series, dialogs, debug events, end) become the
   engine's protocol, versioned, JSON for control and binary for large data, at the display's pace. The editor, a built
   application's window and, later, a remote browser are its three clients.
2. **The engine owns the panel's state** (values and properties): a Property Node asks the engine, never a client, and
   every client draws what the engine says.
3. **Grown inside Node (the strangler).** A napi addon (`native/`, as solder-io's) embeds wasmtime and runs the compiled
   module. Each import of the module (today about 55: `tiempo`, `cad`, `arr`, `dep`, `math`, `io`, `pth`), the clump
   scheduler, the pool and the panel walk is native Rust or a bridge to the JavaScript that does it now. A script counts
   native against bridged, as the coverage script counts what is built. *Amended by [DT-120](#dt-120): `cad`, `arr`,
   `math` and `pth` are not ported to Rust but computed inside the module; only what talks to hardware, the computer or
   the user stays an import.*
4. **The rule from stage 0 on:** host code for anything new is written in Rust only. The JavaScript runtime stays as a
   reference while bridges remain: the core's tests run on both engines, and a difference is a failing test.
5. **The compiler stays in JavaScript.** It runs in the editor; the engine only executes wasm, as LabVIEW's Run-Time
   Engine does not compile. A built application carries its compiled module.
6. **Stages.** 0: the addon runs real OVIs with every import bridged, an engine switch, the core's tests on both, and a
   performance comparison with LabVIEW on the same programs (a compute loop, arrays and strings, Value, chart updates).
   1: the editor runs on wasmtime by default. 2 to n: the families ported (or, by [DT-120](#dt-120), moved inside the
   module). Last: with no bridge left, the engine leaves
   Node and is the Solder Runtime's executable; the Application Builder's basics (DT-112) follow.

## DT-114

**The engine of DT-113 is a Rust library, `native/solder-engine`, built on wasmtime 48 (LTS) and linked into the one
addon Solder already ships, `solder-io-node`. In stage 0 a bridged import calls the JavaScript of today synchronously
on the same thread that runs the clump, so the shape of a Run (one coordinator, N pool threads) does not change. The
memory belongs to wasmtime; JavaScript sees it directly in Node and through calls to the addon in Electron.**

- **Status:** Accepted on 2026-11-28 by the developer ("si no afecta al rendimiento me parece bien el Acceso por
  llamadas"; "hay que asegurar poder compilar todo a un solo release con .exe .deb y appimage como ahora"; "dale me
  parece bien" to the engine process being the I/O process, one addon, and this DT). It details stage 0 of
  [DT-113](#dt-113) and builds on [DT-063](#dt-063) §8–11 and [DT-065](#dt-065). **Amended on 2026-12-19** by the
  developer ("Sí, añádela"): §1 says how the pinned wasmtime and the Rust toolchain are kept patched, after 48.0.0 had
  gone four months without twelve patch releases of its LTS, one of them for a critical fault in Cranelift.

### What was tried first (2026-11-28, a throwaway addon in the scratchpad)

- wasmtime 46 compiles a real module of the compiler (Temperature Monitor: shared memory, 153 atomic instructions,
  96 imported functions) unchanged.
- wasmtime 48 inside Node 24.19: an external `ArrayBuffer` over the `SharedMemory`'s base is accepted; an atomic add
  done by wasm on the main thread and on a `worker_thread` (each with its own `Store` over the same memory) is seen by
  `Atomics.load` from both; `memory.grow` keeps the base; epoch interruption stops an infinite loop from another
  thread. A wasm loop calling one JS import a million times: ~320 ns a call, not optimized yet.
- The same under Electron 40 (`ELECTRON_RUN_AS_NODE`): the external `ArrayBuffer` is refused (`napi` status 22,
  `napi_no_external_buffers_allowed`: Electron's V8 sandbox); the import calls work (~480 ns).
- wasmtime's `SharedMemory::new` always maps its own memory (source of wasmtime 50, `runtime/vm/memory/shared_memory.rs`);
  a custom memory creator is not used for shared memories, so V8 cannot own the memory and lend it to wasmtime.
- wasmtime's stability tiers (docs.wasmtime.dev, read 2026-11-28): the threads proposal is Tier 2, "supported",
  missing for Tier 1 only fuzzing and API quality; every release that is a multiple of 12 is an LTS, supported for 24
  months.

### Decision

1. **Crates.** `native/solder-engine`: the engine, no Node in it: one `Engine` per process (Cranelift, threads,
   shared memory, epoch interruption; no WASI, no components), a registry of Runs (each a compiled `Module` and its
   `SharedMemory`, found by id from any thread of the process), and the host functions, each native or a bridge. The
   imports are linked from the module's own import section, so they cannot drift from `HOST_IMPORTS`.
   `native/solder-io-node` links it and exposes it to Node next to VISA, files and the Call Library Function Node:
   one `.node` per platform, so the release still packs one addon (Linux built here, Windows in the virtual machine,
   `requireReleaseAddons` failing when one is missing or lacks the engine). wasmtime is pinned to an exact LTS version.
   *Amended 2026-12-19:* an exact pin says which release is built, not that it stays the right one, so it is kept
   patched as [DT-133](#dt-133) keeps Electron:
   - **Patches every release.** Every Solder release, MINOR or PATCH, moves the pin of both crates to the latest patch
     of the LTS in use (`=48.0.N`) and runs `cargo update` for the other crates; a patch that breaks a test is reverted
     to the previous one, and the release says so. A wasmtime security advisory rated high or critical that touches
     what Solder uses (Cranelift, threads, shared memory; not WASI, components or Winch) is a serious fix
     ([DT-057](#dt-057) §7): it goes out at once, without waiting for a release.
   - **The LTS.** Kept while wasmtime supports it (every twelfth release, for 24 months: 48 until about August 2028).
     Before it falls out of support it jumps to the newest LTS, skipping the releases between; the jump is a feature
     ([DT-062](#dt-062)), in a MINOR, after the whole suite passes on both engines.
   - **The Rust toolchain** (`rust-toolchain.toml`), which Rust patches only in its newest stable release, moves to the
     newest stable one at least two weeks old in every release, and never below the `rust-version` the LTS in use asks
     for (1.95 for 48). The CHANGELOG names wasmtime's version and Rust's whenever they change.
2. **Control passes on one thread.** The JavaScript thread that today instantiates the module (the coordinator, each
   pool worker) asks the addon instead; wasmtime runs on that thread and a bridged import calls its JavaScript
   function synchronously, inside the same native call. No thread hop and no threadsafe function. The pool keeps its
   workers: each instantiates the Run's module over the Run's memory in its own `Store`. Native pool threads come
   when no bridge needs JavaScript.
3. **The memory belongs to wasmtime** (its reservation is the module's 65536 pages, so the base never moves). The
   JavaScript runtime reaches it through one seam, `MemoryAccess`, with three implementations: over a
   `WebAssembly.Memory` (the V8 engine, unchanged), over an external `ArrayBuffer` of wasmtime's memory (Node), and
   over calls to the addon (Electron, where external buffers are refused). The V8 engine's speed does not change; in
   the editor on wasmtime every memory access of a bridge is a call, the price of a bridge while it lasts, measured in
   the performance comparison. A family whose bridge is too slow is ported to Rust first.
4. **External waits stay stackless** (DT-063 §8): an import that waits parks its clump (`park_external`) and the
   coordinator wakes it (`wake_external`). wasmtime's async support and stack switching are not used.
5. **Abort of last resort is the epoch.** A worker cannot be terminated while wasmtime runs native code on it, so
   where the editor ended the worker the coordinator increments the engine's epoch, and every clump traps at its next
   loop back edge or call.
6. **One error text.** A trap of wasmtime is reported with the text V8 gives for the same trap, so a Run fails with the
   same words on both engines.
7. **The switch.** `ejecutar(…, { engine: "v8" | "wasmtime" })`, `SOLDER_ENGINE` for the tests and the command line,
   and a setting in the editor; V8 by default until wasmtime passes the core's tests. `npm test` runs the core's
   tests on both engines.
8. **In the editor the engine runs in the I/O process,** chosen with `SOLDER_ENGINE=wasmtime` or `--engine=wasmtime`
   while it is experimental (a Solder setting with no LabVIEW counterpart, so not a menu of LabVIEW's). The `utilityProcess` that loads `solder-io-node` (DT-065 §3)
   becomes the engine process: on wasmtime it coordinates the Run (what `run-worker.mjs` does in the page today) and
   the page speaks the run worker's protocol to it over a `MessagePort` (DT-113 §1); VISA becomes a call inside the
   same process.

### Amendment of 2026-11-28: a family ported with every new step, and when the editor changes engine

Decided by the developer the same day ("por cada implementacion de algo nuevo hacemos un refactor a wasmtime"). It
amends [DT-113](#dt-113) §4 and §6, which said the families are ported alongside the phases without a pace.

1. **Every plan step that brings something new** writes its host code in Rust only (`native/solder-engine`, never a
   bridge) **and ports one unit of what is still bridged**: the family the step touches, if it touches one (Boy Scout);
   otherwise the next of this list, by weight in the benchmark: the clocks (`tiempo`), strings (`cad`), the Property
   Node, arrays (`arr`), paths (`pth`), files and VISA, the Expression Node's `math`. A large family (`cad`) is split
   and a step ports one part of it. *Amended by [DT-120](#dt-120): `cad`, `arr`, `pth` and `math` are moved inside the
   module, not ported to Rust; the clocks, the dialogs, the debugger, the Property Node, files and VISA are ported.*
2. **A step closes** with the tests green on both engines, `scripts/engine-coverage.mjs` counting more native, and
   `scripts/engine-benchmark.mjs` measured again and written in the plan.
3. **Stage 1 of DT-113** (wasmtime the editor's default) comes when the editor on wasmtime, its memory reached by
   calls, equals or beats V8 in the four programs of `engine-benchmark.mjs`, with the tests green. Until then V8 is the
   default and wasmtime is asked for with `--engine=wasmtime`.
   *Amended on 2026-12-08 by the developer: the editor runs on wasmtime by default whatever the benchmark says, so that
   whoever uses the editor runs the engine applications ship on and finds its faults before a build does ("wasmtime va
   a ser el destino predilecto por mucho tiempo… la gente que use el editor puede cazar fallos que no hemos visto sin
   compilar"). It is the first step on `main` after the merge, once the editor is tried on wasmtime under Xvfb (Run,
   Stop, Abort, the debugger, dialogs, files, Property Nodes, the pool, a failing native library), Windows' addon is
   built from this code, and `--engine=v8` stays as the way back.*
4. **The branch** (decided by the developer the same day: "en cuanto todo el engine este en rust fusionamos"):
   `feature/rust-engine` is merged into `main` when no bridge is left, not when it works, an exception to DT-062's
   short feature branches. Until then the work of the plan goes on in that branch; a fix released from `main` is merged
   into it so the two do not drift apart.
   *Amended on 2026-12-08 by the developer ("commit… y fusiona"): the branch is merged now, with the tests green on both
   engines and V8 still the editor's default. [DT-126](#dt-126) keeps the JavaScript host for good, so an engine with
   bridges left is no half-migrated state to keep off `main`; the bridges left are removed on `main`, as steps of the
   plan.*
5. **Why wasmtime and not V8 as the end** (asked again on 2026-11-28 and kept): a built application is one Rust
   executable without Electron (DT-103, DT-112), where wasmtime is a library and V8 a large C++ dependency; wasmtime
   compiles ahead of time, so a control loop runs at one speed from its first turn, as LabVIEW compiles a VI before it
   runs; native threads and the hardware without processes in between; one engine for the editor and the
   applications. V8 is faster today only because of the bridges of this stage (2026-11-28 numbers in the plan, §3b 0b).

### Amendment of 2026-12-09: two memories, and the calls path tested where buffers are refused

Decided by the developer the same day ("Sí, hazlo"), after three independent opinions
(labview-captures/reports/2026-12-09-memory-architecture-opinions.md) on the fault the editor's try found: the second Run
of any OVI failed in the editor on wasmtime, because restoring the first Run's memory (DT-045) grew it and `grow()` asked
the addon for an external buffer, which Electron refuses (reports/2026-12-09-engine-editor-try-2.md, F1). It amends §3.

1. **Two memories, chosen once.** wasmtime's memory is two classes, one per way of reaching it: over an external buffer
   (Node) and by calls (Electron). `wasmtimeEngineOver` picks one for the process; no method asks which mode it is in. The
   memory by calls has no `buffer` and is built over a narrowed addon without `engineMemoryBuffer`, so asking for a
   buffer there cannot be written by mistake. Both keep `engineMemoryId` and `engineSizeCell`, which the addon reads.
2. **Growing goes through the seam.** `MemoryAccess` has `grow(pages)`; the runtime grows a memory, as it reads and
   writes it, only through its access (V8's `WebAssembly.Memory` included). Every engine memory brings its own access;
   whether the coordinator shares the memory with threads is asked of the memory by a method, not by a field's presence.
3. **The calls path is tested where buffers are refused.** `npm test`'s third pass runs under Electron's own binary as
   Node (`ELECTRON_RUN_AS_NODE=1`), with `SOLDER_ENGINE_MEMORY` unset: the probe decides, as in the editor, and V8's memory
   cage refuses external buffers as it does there. `SOLDER_ENGINE_MEMORY=calls` stays only as a quick override in plain
   Node. *Why:* the old pass chose the editor's path but kept the capability the editor lacks, so a stray call for a
   buffer passed every test (the same fault sharp#3384 met; Electron's "V8 memory cage" says the refusal is a property of
   its V8 build).
4. **One contract for the three memories.** A test runs the same cases over V8's memory, wasmtime's by buffer (where the
   host gives buffers) and by calls: grow, then read and write past the old end; byte length after growing; a snapshot
   restored into a fresh memory. And the property test runs each random diagram twice with its state kept, since a second
   Run is a lifecycle no test covered.
5. **Left open:** dropping the buffer mode and reaching wasmtime's memory by calls everywhere (one path, the tests equal to
   the editor). Measured again with `engine-benchmark.mjs` when DT-126 has emptied the bridges; it needs its own decision.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Every core test gives the same result on both engines | `npm test` runs `test/core`, `test/end-to-end` and `test/native` again with `SOLDER_ENGINE=wasmtime` (`scripts/run-tests.mjs`) | **Verified** (2026-11-28: 822 of 822; a test that the engine asked for is the one that runs) |
| An import's exception reaches the caller as the same object; an import may call the exports again; a trap is a `RuntimeError` in V8's words; an i32 result is taken by ToInt32 | `test/native/engine.test.mjs`, on both engines | **Verified**; the exception's test was shown to fail with its handling removed |
| A bridged import sees the memory the clump wrote, through each `MemoryAccess` | `npm test` runs the same tests a third time with `SOLDER_ENGINE_MEMORY=calls`, Electron's path; `test/native/engine.test.mjs` compares the calls with a DataView | **Verified** (826 of 826 by calls) |
| Abort of last resort stops a running clump on wasmtime | `test/native/engine.test.mjs`: an infinite loop killed from another thread; `test/end-to-end/engine-session.test.mjs`: a window's session whose loop never parks ends at once, its pool's sleeping threads woken by `request_abort` in a store of the killer's own | **Verified** |
| The release packs the engine for Linux and Windows | `requireReleaseAddons` reads each addon for the engine's export | **Verified** (2026-12-09: Windows' addon built from `main` in the virtual machine, 12.5 MB, carries the engine) |
| The editor's path is tested where external buffers are refused (amendment of 2026-12-09) | `npm test`'s third pass runs under Electron's binary as Node, the probe choosing calls (`CallsMemory`) | **Verified** (2026-12-09: 930 pass, the 5 buffer cases of the contract skipped there). The old "by calls" pass in Node had not seen the second-Run failure |
| The three memories keep one contract: grow, past the old end, a snapshot restored, another thread's growth, the maximum | `test/native/memory-contract.test.mjs`; a planted call for a buffer in the calls access fails four of its cases | **Verified** |
| Every Run after the first of a loaded OVI gives what the first gives | `test/core/second-run.test.mjs` (a memory the first Run grew); `compiler-properties` runs each placement's panels as successive Runs; a restore shifted by 8 bytes fails it | **Verified** |
| The pinned wasmtime is its LTS's latest patch, and Rust a recent stable one, at each release (amendment of 2026-12-19) | — (a step of the release, in the main session's local `CLAUDE.md`, not a test: patches come out by date) | **Unverified**; 48.0.12 and its advisories checked by hand on 2026-12-19 |
| A Run that is over leaves nothing behind: the engine holds the imports' functions weakly and the exports keep them alive, so the ring they make with the instance is collected (2026-12-23; before, every Run's memory stayed) | `test/core/run-released.test.mjs`: 20 Runs, no more than 2 instances left | **Verified** on both engines; in a pool's threads by hand (1200 Runs: 342 → 378 MB, where it passed 1600) |
| The editor runs on wasmtime by default, V8 asked for with `--engine=v8` | `test/editor/run-engine.test.mjs` (fails with the old default); tried under Xvfb (reports/2026-12-09-engine-editor-try-2.md, -3.md) | **Verified** |

## DT-115

**Solder keeps open a later build target, the WebApp: the OVI's `.wasm` runs in the user's browser, with the same
HTML/CSS front panel. Nothing of it is built now. What keeps the way open is one rule for the Rust host of DT-113: the
host functions that need no operating system live in a crate of their own that also compiles to WebAssembly, and reach
the OVI's memory only through one interface, so the browser can run the same Rust code instead of a second host in
JavaScript.**

- **Status:** Accepted on 2026-11-29 by the developer ("Sí, escríbelo", to the proposal of the main session) · **not
  built**. It comes from a conversation the developer had the same day in a cloud session, which saw only `main` and not
  `feature/rust-engine`; most of what it concluded was already decided by [DT-113](#dt-113) and [DT-114](#dt-114), and
  this DT keeps only what was new. Adds to [DT-103](#dt-103) a fourth way of delivering an OVI, after the desktop window,
  the remote browser and the remote viewer.
- **Amended by** [DT-120](#dt-120) (no pure crate) and [DT-126](#dt-126) (the WebApp is one of six targets; its host
  is the JavaScript host, not a companion module in Rust).
- **Why:** with DT-113 the JavaScript host leaves the project once no bridge is left. A WebApp would then have nobody to
  answer the OVI's imports in a browser, and a second host in JavaScript is the "every host function written twice"
  that DT-113 exists to avoid. Rust code without the operating system compiles to `wasm32-unknown-unknown`, so the same
  source can serve both. The panel already is HTML/CSS ([DT-058](#dt-058)) and talks to the engine by messages
  (DT-113 §1), so it needs nothing new; that is also why the editor's interface stays in the DOM, with a `<canvas>`
  only inside a control that draws much (graphs, a future 3D picture), never for the whole interface.

### Decision

1. *Replaced by [DT-120](#dt-120): there is no pure crate; these functions are computed inside the module.*
   **The pure families in a crate apart.** When the first family is ported to Rust (DT-114, amendment §1), the host
   functions that touch no file, thread, clock of the system or device (strings and Format/Scan, arrays, numeric
   conversions, the Expression Node's `math`, the error cluster's texts) go into `native/solder-pure`, with no
   dependency on wasmtime, Node or `std::fs`/`std::thread`/`std::time`. `native/solder-engine` links it and exposes its
   functions as imports. Everything that needs the system (files, VISA, DAQ, the Call Library Function Node, the clocks,
   the pool) stays in `solder-engine`.
2. **One door to the OVI's memory.** A pure function never holds a raw pointer into the module's memory: it reads and
   writes through one trait (named when it is written, as `MemoryAccess` in JavaScript, DT-114 §3), implemented over
   wasmtime's `SharedMemory` natively and, in the browser, over whatever the WebApp decides.
3. **The `.wasm` of an OVI stays standard WebAssembly:** shared memory and atomics, no WASI, no components, no
   wasmtime extension (as DT-114 §1 already says), and external waits stackless (DT-114 §4), so a browser's worker runs
   it with `Atomics.wait` and needs neither JSPI nor fibers.
4. **What the WebApp is, left for when it is built:** how the pure crate's `wasm32` build meets the OVI's memory (a
   companion module whose own stack and heap need a place of their own, since a Rust module keeps them in its linear
   memory), how Abort works without wasmtime's epoch, how hardware nodes show (greyed out, or broken with a reason), and
   which build specification makes it. It comes after the Application Builder's basics ([DT-112](#dt-112)); it has no
   date and is not in DT-105's phases.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| `solder-pure` compiles to WebAssembly | A test that builds the crate for `wasm32-unknown-unknown`, added with the first ported family | **Unverified** (the crate does not exist yet) |
| `solder-pure` depends on no system crate | The same build: `std::fs`, threads and system clocks do not link for that target | **Unverified** |

## DT-116

**A global is an `.ovi` of kind `global`: a front panel with no block diagram. A `global-variable` node links to one by
its path and to one of its panel objects by the object's label, and reads or writes it. The values of every global
live in the engine's store of globals (Rust, `native/solder-engine`), shared by every Run, subOVI and clone, loaded
from the global's saved defaults and dropped when nothing in memory uses it.**

- **Status:** Accepted on 2026-11-29 by the developer ("Sí, apruébala"), from the measurements of the same day
  (`labview-captures/reports/2026-11-29-global-variable-behavior.md`, `-global-variable-errors-races.md`) · core
  built 2026-11-29; editor (§9) built 2026-11-30 from `2026-11-30-global-variable-look.md` and `-global-variable-window.md`;
  a global's open panel showing its values live (§6) and a global dropped with its last user (§5) built 2026-12-03
  (amendment of 2026-12-03). Step 1.1 of DT-105's order; the host code is new, so it is Rust only ([DT-114](#dt-114), amendment §1).
- **Why:** in LabVIEW a global written by one VI is read by another VI that is not its caller, by a subVI and by
  reentrant clones alike (stage 1 Q3, stage 2 Q5), and keeps its value from one Run to the next while it stays in memory
  (Q5). Two Runs in Solder have separate memories ([DT-063](#dt-063)), so the value cannot live in a module's memory: it
  lives in the engine, which every Run of the process reaches.

### Decision

1. **The file.** An `.ovi` with `"kind": "global"` holds a front panel and no block diagram (format version 12; a file
   of version 11 opens unchanged, with no kind, as a standard OVI). It has no connector pane and no Run: its window's
   corner shows the global's icon, a globe, whose menu is Global Properties, Edit Icon..., Set Icon to OVI Name | Find
   All Instances (stage 2 Q6). LabVIEW's `VIType` is 3 for a global, 1 for a standard VI (stage 1 Q1).
2. **The node.** `global-variable`, config `global` (the global's path, relative to the caller's file as a subOVI's;
   `null` for a node with an untitled global of its own), `item` (the **label** of a top-level panel object, control or
   indicator, `null` while none is chosen) and `write` (`true`, LabVIEW's default for a new node, stage 1 Q7). A writing
   node has one input `value`, a reading one one output `value`, of the item's type. The item is found by its label at
   compile time: a renamed or deleted item is no longer found, as LabVIEW does not follow a rename (stage 2 Q1c), unlike
   a local (DT-111). Select Item lists every top-level object, controls and indicators, sorted by character code (stage
   1 Q2).
3. **The store.** `native/solder-engine` keeps one store per process, keyed by the global's file and the item: a scalar
   as an atomic cell; a string, array or cluster as its flattened bytes under a reader-writer lock, copied into the
   reading Run's memory on read and out of the writing Run's on write, so a read is never torn (stage 2 Q4: no torn read
   in about 25000). A read-modify-write is not atomic: two loops that increment a global lose updates, as LabVIEW's do
   (stage 2 Q3: 10019 to 18085 of 20000).
4. **Each engine reaches it** through two imports of the module, a read and a write of one item. On wasmtime they are
   native calls. On V8, still the editor's default engine, they are requests to the process that holds the engine, as
   VISA's are today (`core/runtime/io-protocol.mjs`), the clump parked while it waits; in Node the addon is called at once.
   The store is not written twice in JavaScript (DT-113 §4).
5. **Its life.** A global enters the store with its saved **default** values, never its saved current ones (stage 1
   Q4), when the first OVI that uses it is loaded, or its front panel is opened; it leaves when nothing in memory uses it
   (Q5: the value was back to the default once no reference was left), and its next load starts from the defaults again.
   It is not reset when a Run starts (Q5). In `solder run` it lives as long as the process.
6. **Writes do not modify the global:** no asterisk, no Save prompt (stage 1 Q6). An open global's front panel shows its
   values live, as a client of the engine (DT-113 §2).
7. **Latch is allowed** in a global and a read does not reset it (stage 2 Q2), unlike a local's error (DT-111 §4).
8. **Errors**, with LabVIEW's words for the item and our own for the details: "Global Variable '<file>': This variable
   is not connected to anything." (an unbound node names its untitled global, "Global N"); "Global Variable '<file>': No
   item with this name"; "Global Variable '<file>': Global OVI is missing" (LabVIEW's "Global VI is missing", in Solder's word, DT-071;
   the caller opens with no dialog, broken, stage 2 Q1d). A caller that holds an untitled global cannot be saved until the global is named.
9. **The editor**, built after the core and measured first: File ▸ New ▸ Global Variable (New dialog, Other Files);
   Structures, row 5, column 3; a new node is unbound, writing, shown with "?", and Open Front Panel gives it an untitled
   "Global N"; closing a global's panel while something uses it offers Save / Defer Decision / Cancel; the node's menu
   as measured (stage 1 Q8).
10. **The family ported with this step** (DT-114, amendment §1): globals touch no bridged family, so the clocks
    (`tiempo`: `reloj`, `ahora`, `reloj_real`) go to Rust with it; its dialogs (`error_automatico`, `dialogo_error`)
    stay bridged, they need the editor. The module's scheduler sets its deadlines with `ahora` and JavaScript arms its
    timer against the host's clock, so Rust's clock must be the host's. Two F64 cells of the scheduler's header say
    which: `clockOrigin` and `virtualNow` (`pool-scheduler.mjs`), written by the runtime as each Run starts.
    - **Real clock:** `virtualNow` is NaN and Rust gives the time since the epoch, monotonic within the process, less
      `clockOrigin`: `performance.timeOrigin` on one thread (so it is `performance.now()`), 0 on a pool (the shared
      clock of its threads).
    - **Virtual clock** (`createVirtualHost`, DT-061 §6): the host tells the runtime of every change of its time
      (`watchTime`) and the runtime writes it into `virtualNow`, which `reloj` and `ahora` give; `reloj_real`, which
      times a loop's budget, stays real, as it was on V8.
    - V8 keeps its JavaScript clocks; the cells are read only by Rust, and by a page's own clocks when a WebApp
      bridges them (DT-115).

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Two Runs and a subOVI see one value; a Run on V8 and one on wasmtime share the store | `test/core/global-variable.test.mjs`, on both engines and by calls | **Verified** (2026-11-29); clones not tested |
| A global loads with its defaults and is not reset at Run start | The same tests | **Verified**; being dropped with its last user is the editor's (`global_forget`, Rust test only) |
| Scalars, strings, arrays and a cluster with a string go through whole | The same tests; shown to fail with the string's bytes not copied | **Verified** |
| Two incrementing loops on the pool may lose updates and never fail | The same tests, on the pool | **Verified**; a torn read is excluded by the store's lock, not by a test |
| A store that answers later (a page's, through the I/O process) parks the clump and wakes it | The same tests, with a store of promises | **Verified** on V8; the I/O process itself not tried |
| A missing item, a missing global and an unwired node give §8's errors | The same tests | **Verified** |
| A file of version 11 opens unchanged | `test/end-to-end/format-versions.test.mjs` | **Verified** |
| The node is drawn as measured (width = text + 27, globe, colours by type, black for a missing item, faded for a missing file) | `test/editor/global-variable.test.mjs`, shown to fail with the local's width rule and a 7 px arrow | **Verified** (2026-11-30) |
| Its menu has LabVIEW's rows; Select Item lists the global's items by character code | `test/editor/global-variable-menus.test.mjs` | **Verified** |
| A global's window is a Front Panel alone, "Global N", Ctrl+E and Ctrl+T doing nothing | `test/editor/ovi-registry.test.mjs`, `global-variable.test.mjs` | **Verified** |
| A caller of an untitled global saves it first and follows its file; Save As moves the global's relative path | `test/editor/unsaved-definitions.test.mjs`, `ovi-paths.test.mjs` | **Verified** |
| On wasmtime the clocks are Rust's and follow the host's: one thread's real clock is `performance.now()`, a virtual host's time is exact | `test/core/clocks.test.mjs` and every test of times on the virtual host, on wasmtime; each shown to fail with its cell ignored | **Verified** (2026-11-29); a pool's epoch clock against its threads' not compared |
| An item whose type the compiled flattening and the JavaScript codec lay out differently is found | `test/core/flat-value-codec.test.mjs`: random types and values, byte for byte both ways, 2000 tried; shown to fail with an I8 element read unsigned | **Verified** (2026-12-03) |
| An open global's panel shows what Runs write, copies bytes only when the count of changes moved, writes what is typed, never overwrites the store before its first look, and keeps a value typed while a look waits | `test/editor/global-panel-store.test.mjs`; the last shown to fail without its guard | **Verified** (2026-12-03) |
| A global leaves memory when no entry and no open OVI's hierarchy refers to it, and not before | `test/editor/global-memory.test.mjs`; the store's count of changes in `globals.rs`'s Rust test | **Verified** (2026-12-03) |

### Amendment of 2026-12-03: the open panel as a client of the store, and when a global leaves memory

Measured the same day (`labview-captures/reports/2026-12-03-global-panel-store.md`); the codec chosen by the developer
("Dale A", after a table of both ways: a codec in JavaScript or a wasm module of the panel).

1. **The flat form has a JavaScript codec** (`core/runtime/flat-value-codec.mjs`) beside the compiled one
   (`core/compiler/flat-values.mjs`), for clients that show values: an open global's panel now, and the Solder Runtime's
   HTML panels later, which receive binary data from the engine (DT-113 §1). The compiled flattening is the reference;
   a property test runs random types through both and fails at the first byte that differs.
2. **An open global's panel is a client of the store** (`editor/src/window/global-panel-store.mjs`,
   `global-panel-link.mjs`): over a port to the I/O process it looks at each item every 50 ms (LabVIEW's pace
   unmeasured), asking only the item's count of changes (`globalChanges`, a counter per slot in `globals.rs`, raised
   under the slot's write lock) and copying its bytes when the count moved. An item with no value gets the panel's,
   as a global enters memory when its panel opens (Q2, §5); one with a value is shown (Q2: opened after a write, the
   panel shows 11, not its default 3). What is typed or operated there, Reinitialize Values to Default included, is
   written into the store and a running caller reads it on its next read (Q1, Q5); it never marks the global modified
   (Q1). Nothing is written before the panel's first look, so opening a panel never overwrites what a Run wrote.
   While a caller runs, the global's panel is locked as a running OVI's (it already was: a caller's Run reserves its
   hierarchy); Reinitialize Values to Default still writes the defaults, as values, not as an edit, and Make Current
   Values Default is greyed (Q1, Q5).
3. **A global leaves memory at once** when no entry of the registry (open, or closed with Defer Decision) and no open
   OVI's hierarchy refers to it (`editor/electron/global-memory.mjs`): LabVIEW unloaded it as soon as its last panel
   closed (Q4; the one to two minutes of 2026-11-29 Q5 were ActiveX references), and an open panel alone keeps it
   (Q3). The main process tells the I/O process the keys that left, and its store forgets them.
4. **Found on the way and fixed:** a cluster control with an array inside lost the array when a Run started (the
   runtime wrote the panel's value of the array as a number over its handle; `test/core/clusters.test.mjs`).
5. **Not done:** Undo of a typed value and the store (unmeasured); a global saved under a new key starts its items from the values its panel
   shows, while a caller's next Run follows the new key (LabVIEW unmeasured).

## DT-117

**Every contributor signs a Contributor License Agreement (`CLA.md`) once, before their first pull request is merged.
They keep the copyright in their code and give anlaco a perpetual, irrevocable licence to use it, sublicense it and
license it under any terms, proprietary ones included, besides a patent licence. Solder stays AGPL-3.0-only, and anlaco
always keeps it available under an OSI-approved licence. A GitHub Action signs and checks it.**

- **Status:** Accepted on 2026-12-03 by the developer ("que la gente que colabore me dé los derechos sobre su código";
  of the options put to them, a broad licence over copyright assignment or a DCO, signed through a GitHub Action over
  cla-assistant.io or a document alone). Numbered 117 because DT-114 to DT-116 are taken on `feature/rust-engine`.
- **Why:** anlaco holds every line of Solder today (256 commits, no outside pull request), which leaves it free to offer
  the Solder Runtime and built applications (DT-103, DT-112) under other terms than the AGPL. Code from others under
  the AGPL alone would end that. A licence that allows relicensing keeps it with less to ask of contributors than an
  assignment: moral rights cannot be transferred in the EU, and an assignment puts more people off. A DCO only certifies
  the right to contribute under the AGPL and gives no relicensing. The Action keeps the signatures in this repository,
  with no third-party service.
- **Unverified:** the CLA's wording is our own and has not been reviewed by a lawyer.
- **Amended by [DT-177](#dt-177)** (2026-12-11): the holder is a person, not "anlaco", and version 1.1 replaces the
  right to license under any terms by additional licences only, with the AGPL for ever and a reversion clause.

### Decision

1. **`CLA.md`**, version 1.0: a copyright licence, the right to license under other terms, a patent licence that ends
   for whoever sues over Solder's patents, what the contributor states, moral rights left with the author and not
   asserted, no warranty. A change of its terms is a new version, signed again.
2. **Signing:** `.github/workflows/cla.yml` runs `contributor-assistant/github-action` v2.6.1, pinned by commit, on
   `pull_request_target` and on comments. A pull request whose authors have not all signed fails its CLA check; the
   author signs by commenting the exact sign phrase. Signatures go to `signatures/cla.json` on the unprotected
   `cla-signatures` branch, so `main` gets no bot commits. anlaco and the bots are on the allow list.
3. **`CONTRIBUTING.md`** says this and the project's rules in short. `test/scripts/cla.test.mjs` fails when the phrase
   the documents give and the one the workflow waits for differ.

## DT-118

**A For Loop may have a conditional terminal, added and removed by its border's Visible Items ▸ Conditional Terminal.
With one, the loop turns min(N, the length of each auto-indexed input, the first iteration whose condition stops it)
times; the condition is read at the end of each iteration, so the iteration that stops runs. N stays required.**

- **Status:** Accepted on 2026-12-03 (proposed the same day, from the measurements of the same day
  (`labview-captures/reports/2026-12-03-for-loop-conditional-run.md`, `-for-loop-conditional-look.md`)) · core and
  editor built 2026-12-03, tried in the editor (`-for-loop-conditional-editor-try.md`). Step 1.1 of DT-105's order. Numbered 118 because DT-117 is on `main`.
- **Why:** LabVIEW's For Loop stops early this way (run report Q1–Q8), and Solder's While Loop already has the same
  terminal, so the model, the compiler and the editor reuse it rather than add a second kind.

### Decision

1. **The model.** The terminal is the While Loop's `loop-condition` node, inside the For Loop, with the same modes
   (Stop if True by default, Continue if True). `setConditionalTerminal(g, cat, forId, on)` adds it unwired or removes
   it with its wires; `conditionalTerminalOf` finds it.
2. **The file.** A For Loop that has it says `"conditional": true` (format version 13); its mode and its wire are
   written as a While Loop's (`condition-mode`, `<loop>.condition`). A file of version 12 opens unchanged.
3. **The compiler.** A For Loop turns again while i < N and, with the terminal, while its condition does not stop it;
   N ≤ 0 runs nothing, so the condition's code never runs then (Q2). Output tunnels hold only the iterations that ran
   and a Last Value tunnel the last one's value, or the default when none ran (Q8).
4. **Errors**, with LabVIEW's words: "For Loop: Conditional terminal is not wired" (Q7) and, for an unwired N with no
   indexed input, conditional terminal or not, "For Loop: N is not wired, and there are no indexing inputs." (Q5; this
   replaces Solder's general words for that case).
5. **The editor** (look report): the row is in Visible Items ▸, checked while the terminal exists and greyed while it
   is wired (it cannot be removed then, Q4); the terminal is 16 × 16 and ends 15 px before the frame's right and
   bottom lines, 36 px from the loop's box corner, and keeps that place on resize (Q2, Q5); it is drawn and menued as the While Loop's (Q3); the N terminal
   shows a smaller "N" with a stop mark at its lower right while the terminal exists (Q2).

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Iterations are the minimum of N, the indexed inputs and the stopping iteration, which runs; N ≤ 0 runs none; Continue if True | `test/core/for-loop-conditional.test.mjs`; half of it shown to fail with the condition ignored | **Verified** (2026-12-03) |
| An unwired terminal and an unwired N give LabVIEW's words | The same tests | **Verified** |
| The file keeps the terminal, its mode and wire, valid against `qvi.schema.json`; version 12 opens unchanged | The same tests, `test/end-to-end/format-versions.test.mjs` | **Verified** |
| Random diagrams compute the same inside a For Loop its conditional terminal stops at once | `test/core/compiler-properties.test.mjs`, placement of its own (500 diagrams tried) | **Verified**; it does not check where the loop stops |
| The Visible Items row is unchecked, ticked, greyed while wired; adding and removing are one undo step each; the terminal's place and its keeping on resize; N's glyph; the Error List rows | `test/editor/for-loop-conditional.test.mjs`; each shown to fail with its piece removed | **Verified** (2026-12-03); the place's 36 px not tried again by hand |


## DT-119

**A loop's output tunnel has LabVIEW's three modes, Last Value, Indexing and Concatenating, and, on top of any of them,
Conditional: a Boolean terminal that makes the tunnel take an iteration's value only when it is true.**

- **Status:** Accepted on 2026-12-03 (proposed the same day), from the measurements of the same day
  (`labview-captures/reports/2026-12-03-tunnel-modes-run.md`, `-tunnel-modes-look.md`) · core and editor built 2026-12-03.
  Step 1.1 of DT-105's order.
- **Why:** LabVIEW keeps the mode and the condition apart (scripting: `IndexMode` 0–2 and a separate `IsConditional`),
  and its menu lets the four rows combine that way (look report L1, L2); Solder keeps them the same way.

### Decision

1. **The model.** The output tunnel's config says `indexado` (Indexing, the key it always had), `concatenating` or
   neither (Last Value), and `conditional`. The condition is an input port of the tunnel, `condition`, inside the loop:
   in LabVIEW it is the lower half of the same 9 × 18 object, and follows it (L2, L6). `core/model/loop-tunnels.mjs`.
2. **Types.** Concatenating takes an array inside and gives one of as many dimensions; a scalar inside can be chosen
   and breaks the wires on both sides (L4).
3. **Results** (run report R1–R8): Concatenating joins the 1D arrays of every iteration, an empty one adding nothing;
   2D arrays add their rows, the shorter ones padded with the default on the right; N = 0 gives an empty array.
   Conditional takes the value only in the iterations whose condition is true: Indexing and Concatenating gather only
   those, Last Value gives the last one taken or the type's default when none is. A While Loop's stopping iteration
   counts. A value kept by reference taken by a Conditional Last Value tunnel is copied into a place of the tunnel's
   own, since later iterations rewrite their buffers (a wire carries a value, never a place).
4. **Errors.** An unwired condition breaks the OVI with LabVIEW's words, on the tunnel: "Loop Tunnel: Condition
   terminal is not wired." (R9). An unwired N with no indexed input keeps its words, whatever the tunnels (R10).
5. **The file** (format version 13, with DT-118, still unreleased): a tunnel says `"concatenating": true` and
   `"conditional": true`; its condition's wire is `<loop>.<tunnel>.condition`. Not both `indexed` and `concatenating`.
6. **The editor** (look report): Tunnel Mode ▸ Last Value, Indexing, Concatenating, —, Conditional, all enabled, one
   check on the mode and one on Conditional; picking Conditional again removes the terminal and leaves its wire broken,
   with a loose end where it was (L3). Glyphs and the 9 × 18 tunnel as measured (L2, L5).

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Concatenating 1D, 2D, ragged and N = 0; Conditional with each mode, never true, on a While Loop | `test/core/loop-tunnel-modes.test.mjs` | **Verified** (2026-12-03) |
| A Conditional Last Value string survives later iterations | The same file; shown to fail without the copy ("4" for "1") | **Verified** |
| Random diagrams compute the same through Conditional Last Value tunnels that take one iteration of five | `test/core/compiler-properties.test.mjs`, placement of its own (2000 diagrams); shown to fail with the condition ignored | **Verified** |
| The unwired condition's words; a scalar Concatenating breaks both wires; removing leaves a loose broken wire | `test/core/loop-tunnel-modes.test.mjs` | **Verified** |
| The file keeps modes and the condition's wire, valid against `qvi.schema.json`, and reads them back | The same file | **Verified** |
| The Tunnel Mode rows and their ticks; one undo step each; the 9 × 18 tunnel and the condition's place, following the tunnel and the loop; removing leaves a loose broken wire; glyphs; the Error List row | `test/editor/loop-tunnel-modes.test.mjs`; each piece shown to fail when removed (but the undo one) | **Verified** (2026-12-03); glyph pixels read from 8× crops, not measured |
| Concatenating with Conditional's glyph; Concatenating on an input tunnel; the scalar case's error text | — | **Unverified** |

## DT-120

**What Solder compiles leaves its module only to talk to hardware, to the computer it runs on or to the user.
Everything a computer would just compute —mathematics, strings and Format/Scan, arrays, paths, conversions, random
numbers— is computed inside the module, in WebAssembly, on whatever engine runs it.**

- **Status:** Accepted on 2026-12-03 by the developer ("la idea es que algo compilado por solder solo salga al
  exterior del host para hablar con hardware o interaccionar con el PC o el usuario… que todo lo que de normal lo haría
  un ordenador aquí lo haga wasmtime"), when porting the `math` imports to Rust showed that a Rust library and V8's
  `Math` differ in the last digit (reports in the conversation: `exp(1)`, `2**2.5`, `log10(π)`, `tanh(0.52)`; none of
  V8, Rust's `libm` and glibc rounds correctly every time). **Being built:** `arr` moved inside on 2026-12-03
  (`core/compiler/array-functions.mjs`, written as WebAssembly by hand; `test/core/array-functions.test.mjs` checks it
  against a reference on both engines), `pth` the same day by the runtime library ([DT-121](#dt-121)). Amends [DT-113](#dt-113) §3 and §6,
  [DT-114](#dt-114)'s amendment of 2026-11-28 §1 and [DT-115](#dt-115) §1 and §4; extends [DT-039](#dt-039)'s "pure
  WebAssembly" and replaces [DT-042](#dt-042) (b)'s string and array functions in JavaScript.
- **Why:** WebAssembly's instructions give the same bits on every engine and system, so a function computed inside the
  module gives the same result in V8, in wasmtime, on Linux, on Windows and in a built application, by construction.
  A host function gives what its library gives, which differs between libraries (the case that started this) and
  must be written and kept in every host. Inside, a function also costs no crossing of the boundary, and the Solder
  Runtime is left with only what needs the outside.

### Decision

0. **The rule in the developer's words** (2026-12-03, the same conversation): "por lo general algo generado se ejecute
   directamente en wasmtime si no tiene UI. Y lo que no se puede ejecutar en el host ya se saca fuera". What follows
   applies it.
1. **The boundary.** A module imports a function only for:
   - **hardware**: VISA, DAQ, the Call Library Function Node;
   - **the computer**: files and their dialogs, the clocks and waits that need the host's time, the store of globals
     shared by every Run of the process;
   - **the user**: dialogs, the debugger, the panel and its Property Nodes.

   Everything else is computed by the module.
2. **What moves inside**, family by family: `math` (Random Number, Power, the Expression Node's functions), `cad`
   (strings, number to text and back, Format Into String, Scan From String, spreadsheet strings), `arr` and `pth` (the
   path rules; which system's rules apply is a datum of the Run).
3. **What the computer gives is a datum, not a call.** What depends on the computer but is fixed for a Run —the
   decimal separator, which system's path rules apply, the seed of the random numbers— is written by the host into
   the module's memory when the Run starts, as the clock's origin already is (`core/runtime/run-clock.mjs`). Random
   Number is a generator inside the module, seeded that way.
4. **How a function gets inside** is chosen per family, in its own DT: emitted by the compiler as WebAssembly, as the
   clump scheduler is (`core/compiler/pool-scheduler.mjs`), or taken from a library already compiled to WebAssembly
   and joined into the module by Solder's own encoder, which renumbers its functions, memory and constant tables
   (rule 4 of CLAUDE.md: our own encoder, no interpreter). A module holds only the functions its OVI uses.
5. **The host keeps the rest, in Rust.** The imports left (the clocks, the dialogs, the debugger, `io`, `glb`) are
   answered in Rust by the Solder Runtime ([DT-113](#dt-113)), as before.
6. **Counting.** `scripts/engine-coverage.mjs` counts an import that is gone, moved inside, as done; the bridges left
   are only the imports of point 1.

### Amendments to earlier decisions

- **DT-113 §3 and §6:** the families `cad`, `arr`, `math` and `pth` are no longer ported to Rust: they leave the host
  and go into the module. "No bridge left" means the imports of point 1 answered in Rust and the rest inside the
  module.
- **DT-114, amendment of 2026-11-28, §1:** the unit a step brings is moving a family inside (the four of point 2) or
  porting to Rust one of the imports that stay (the dialogs, the debugger, `io`).
- **DT-115 §1:** there is no `native/solder-pure` crate; what it was to hold is computed by the module. **§4:** a
  WebApp needs no companion module for pure functions, only for what point 1 leaves to its host.
- **DT-042 (b):** the string and array functions in JavaScript are a bridge while they last, not the design.

### Open

- The algorithm of the mathematical functions: **correctly rounded** (as CORE-MATH computes them), chosen by the main
  session on the developer's standing rule of the most powerful option nearest LabVIEW: the closest to the true value
  and so, presumably, to LabVIEW's (unverified). V8's fdlibm and Rust's `libm` each miss the last digit somewhere.
  Built by [DT-123](#dt-123).
- Whether a library compiled to WebAssembly is joined or the functions are emitted by the compiler: decided per family.

## DT-121

**What a compiled OVI computes inside its module ([DT-120](#dt-120)) and is too large to write as WebAssembly by hand
—paths, Format/Scan and number to text, spreadsheet strings, the mathematical functions— is written in Rust as
Solder's runtime library, compiled once to `wasm32`, and joined function by function into each module by Solder's own
encoder.**

- **Status:** Accepted on 2026-12-03 by the developer ("Si", to installing the `wasm32` target and going this way, with
  "en un futuro si vemos que queremos hacerlo instrucción a instrucción… se podrá"); the design below is the main
  session's. **Being built:** the pipeline and `pth` on 2026-12-03: `native/solder-library` (paths in Rust, its own
  allocator over the module's heap), `scripts/build-library.mjs`, `core/compiler/library-join.mjs` and
  `library-calls.mjs`; `test/core/path-library.test.mjs` checks it against `core/model/paths.mjs` on both engines and
  both systems' rules, and `test/scripts/runtime-library.test.mjs` that the committed bytes are what the crate builds.
  The library's table (core's formatting, address-taken by panic messages a trap never formats) is not joined: a
  joined function that calls through it is refused.
- **Why:** writing these by hand, instruction by instruction, as `arr` was (`core/compiler/array-functions.mjs`), is
  slow and hard to read for code of hundreds of lines; Rust is written with types, loops and tests, and LLVM optimizes
  it. At run time nothing changes: the functions are WebAssembly inside the module, the same bits on every engine.

### Decision

1. **The library** is a `no_std` Rust crate, `native/solder-library`, built for `wasm32-unknown-unknown` with LTO, its
   memory imported, its static data at a fixed address and a panic that traps. Its exports are the functions a module
   may call, each with a fixed signature over the module's memory (cells and handles, as the imports had).
2. **Its bytes travel with the compiler**, committed as a generated JavaScript module, so building and testing Solder
   needs no Rust `wasm32` target; `npm run build:library` makes them again, and a test checks the committed bytes are
   what the crate builds where the target is installed.
3. **Joining** (`core/compiler/library-join.mjs`): the compiler decodes the library once, takes the functions an OVI
   calls and every function they reach, renumbers their calls, globals and types into the module's, and places the
   library's table entries and static data where the library expects them: a fixed region of the memory map after the
   scheduler's header, reserved in every module, filled by the module's passive data only when used.
4. **The library's stack** is one per thread of the pool: its stack pointer starts at 0 in every instance, and a call
   into the library first gives the thread a stack from the heap if it has none.
5. **What it calls of the module** (the allocator, `redimensionar`, `nuevo_array`) it imports by name, and the join
   wires those imports to the module's own functions.
6. **Interchangeable by function.** Each function has a fixed signature and a test against a reference; a function may
   be rewritten by hand in the compiler (as `arr`'s are), or the other way round, without its callers changing. Rust
   for what is large; by hand what is small and called often, decided function by function.

## DT-122

**An I64 or U64 is a JavaScript BigInt wherever Solder holds it outside the module: on the panel, in constants, in
probes, between windows and on the clipboard. The `.ovi` file writes it as a JSON number with all its digits, and Solder
reads its files so that no number is rounded.**

- **Status:** Accepted on 2026-12-03 by the developer ("Si hazlo con BigInt me parece un error grave en este tipo de
  herramientas"); the file first wrote the decimal text, then, the same day, its exact digits as a number ("Si", to the
  main session's recommendation). Built the same day: `core/model/wide-integers.mjs` and `core/model/file-json.mjs`,
  tested by `test/core/wide-integers.test.mjs` and `test/editor/front-panel.test.mjs`.
- **Why:** a JavaScript number holds integers exactly only up to 2^53. The module computed 64-bit integers right, but
  the runtime handed them to the panel as numbers: an I64 9007199254740993 showed …992, the largest U64 showed
  18446744073709552000, which no U64 holds, and typing into a 64-bit control or a constant, or compiling a U64 array
  constant past I64's range, rounded them as well. LabVIEW shows every digit (measured: an I64 9007199254740993 is not
  equal to 9007199254740992, `test/core/compiler.test.mjs`). For an instrument a counter, a timestamp in ticks or a
  register read whole must not change on its way to the screen.

### Decision

1. **The runtime** gives a BigInt for every I64 and U64 it reads (`fromWasm`, arrays, clusters, probes, globals) and
   takes a BigInt, a number or a decimal text for one it writes (`wideIntegerBits`).
2. **The model** (`types.mjs`) reads typed text digit by digit (`leerNumero`), shows a BigInt whole (`formatear`),
   makes a value 64-bit as a BigInt saturated in its range (`convertirValor`, rounding half to even as for the other
   integers), and steps it by exactly one (`steppedValue`). Every other representation keeps JavaScript numbers.
3. **Files.** JSON's numbers may have any number of digits; it is JavaScript's `JSON.parse` that rounds them to doubles.
   So every file of values (`.ovi`, type definitions) is written by `fileJsonText`, which gives a BigInt its exact
   digits (`JSON.rawJSON`), and read by `parseFileJson`, whose reviver takes an integer a double cannot hold from its own
   text (`context.source`) as a BigInt; Node 24 and Electron 40's Chromium have both. A 64-bit value is written as a
   BigInt whether it is held as one or as a number (`valueToFile`), so a file reads back to the same text, and a number,
   a BigInt or a decimal text reads back as a BigInt (`valueFromFile`). What rewrites a file (its windows, its links)
   goes through the same two functions. A DBL is never written with an integer's many digits unless it holds that
   integer exactly, so it reads back as the same double. Rust's `serde_json` and Python's `json` read these numbers
   exactly too; a JavaScript tool with a plain `JSON.parse` rounds them, and is the one to change.
4. **Reading text.** Decimal, Hexadecimal and Octal String To Number into an integer read it exactly in the runtime
   library (`read_integer`), never through a double, with LabVIEW's rules for saturation, bit patterns and signs
   (measured, `labview-captures/reports/2026-12-04-read-integers.md`; `test/core/read-integers.test.mjs`).
5. **JSON elsewhere.** `BigInt.prototype.toJSON` writes the decimal text, as MDN suggests, so the editor's many
   comparisons of graphs by their JSON text keep working; it never reaches a file. The clipboard tags a BigInt, as it
   tags Inf and NaN, so it comes back a BigInt.
6. **Ring items** keep their values as numbers, as the schema has them; a ring compares them with a BigInt value by
   its number (`holdsValue`).

## DT-123

**The mathematical functions a compiled OVI calls are CORE-MATH's, correctly rounded, compiled from its C sources into
Solder's runtime library with wasi-sdk's clang.**

- **Status:** Accepted on 2026-12-03 by the developer ("Si dale", to installing wasi-sdk and compiling CORE-MATH, the
  main session's recommendation over porting CORE-MATH to Rust by hand or using Rust's `libm`). Built the same day.
- **Why:** [DT-120](#dt-120) chose correct rounding: the result is the double nearest to the exact value, the same on
  every engine and the closest to any other correct implementation. CORE-MATH (Inria, MIT) is the reference
  implementation of it; it is C, and nothing in pure Rust covers these functions (Rust's `libm` has only `cbrt`
  correctly rounded). Rust has no C compiler for wasm32; wasi-sdk is the WebAssembly project's own clang with C's
  headers.

### Decision

1. **The sources** of the 19 functions used (acos, acosh, asin, asinh, atan, atanh, cos, cosh, exp, expm1, log, log1p,
   log10, log2, sin, sinh, tan, tanh, pow) are vendored unchanged in `native/solder-library/core-math/`, upstream
   commit `85430b3e` as `core-math-sys` 1.4.0 vendors it, with their licence.
2. **The build** (`native/solder-library/build.rs`) compiles them with wasi-sdk's clang (`WASI_SDK_PATH`, by default
   `~/.local/share/wasi-sdk`; wasi-sdk 34 was installed there on 2026-12-03) for `wasm32-wasip1`, whose objects are
   plain wasm32, and for the host with its own compiler so the library's tests run. Only who rebuilds the library
   needs wasi-sdk: its bytes are committed (DT-121).
3. **No C library in the module.** WebAssembly rounds to nearest and keeps no exception flags: `core-math/wasm/fenv.h`
   gives the other modes and flags values the branches never meet, and `core-math/wasm/libc.c` the few functions
   named (the rounding mode is always to nearest; pow's report of a worst case its proofs exclude traps). `fma` and
   `round` come from Rust's `compiler_builtins`, and the 128-bit integer helpers too.
4. **The exports** (`src/math_exports.rs`) are named as the imports they replace (`fn_<name>`, `fn_pow` for `**`);
   the compiler calls them through the library (`callRuntimeLibrary`). `fn_pow` gives NaN for a NaN in either
   argument (NaN ** 0 included) and for (±1) ** ±Inf, where C's pow gives 1, as LabVIEW does (measured for the
   Expression Node and Power Of X, `labview-captures/reports/2026-12-03-pow-edges.md`). cot, csc and sec are reciprocals of the
   correctly rounded tan, sin and cos (rounded twice); sinc is sin(x)/x; mod and rem are `fmod`, exact; getexp and
   getman split the double's bits (the JavaScript split gave a mantissa of 0 for the largest double). Only `random`
   stays an import: its entropy is the computer's.
5. **Tested** by `test/core/math-library.test.mjs` against `test/core/exact-math.mjs`, a reference in 400-bit BigInt
   fixed point independent of CORE-MATH and V8: every result is the nearest double, on both engines; V8's Math is
   shown to miss it on some arguments, and a non-correctly-rounded sinh put in for a moment fails the test.

### Open

- The library's static data (228 KB, mostly CORE-MATH's tables) is joined whole into any module that calls any
  library function, a path function included; joining only the data of the functions reached would make those modules
  smaller.

## DT-124

**On the virtual host a loop's budget of iterations is timed by each clump's own time, counted in the iterations it
ran, never by the real clock: the virtual host's trace is the same in every run.**

- **Status:** Accepted on 2026-12-04 by the developer ("Sí, hazlo", to the main session's proposal). Built the same day.
- **Why:** a loop yields its turn every ~8 ms of the clock that times its budget ([DT-041](#dt-041)), and that clock was
  the real one even on the virtual host (`clocks.rs`: "even on a virtual host"). A stall of the process (a garbage
  collection, the system taking the CPU) made a loop yield where it did not in other runs; the other loop then made its
  wait first, and two waits that end together resumed the other way round. `reference-traces.test.mjs` "two loops
  whose waits end together" failed so under the whole suite's load, against DT-061 §8 (the same OVI and the same
  instants give the same trace). Reproduced by making the real clock jump once at its 3rd reading.

### Decision

1. **`budget_clock(record, iterations)`** (`core/compiler/loop-budget.mjs`), called by `yield_point` and when a clump
   resumes from a yield, gives the real clock (`tiempo.reloj_real`) on the real host; on the virtual host (`virtualNow`
   of the scheduler's header is not NaN, run-clock.mjs) it gives the clump's own time: its last budget call plus 1 µs
   for each iteration it ran since. The budget then settles at ~1000 iterations a call and a loop yields every ~8000
   iterations, the same in every run and on both engines; `prepare_run` starts that time at 0.
2. **It lives in the module**, as DT-120 asks: nothing new is imported and Rust's clocks are unchanged.
3. **The real host is unchanged.**
4. **Tested** by `reference-traces.test.mjs` "a stall of the real clock at any moment": the real clock is replaced by one
   that moves 1 ms a reading and jumps 20 ms once, at each of its first 12 readings; before this the jump at the 3rd put
   b=30 before a=30, and with the virtual branch removed it fails again.

### Open

- A module driven without the runtime (some tests call `prepare_run` themselves) reads a `virtualNow` of 0, not NaN, and
  so times its budget as the virtual host does, as Rust's `ahora` already took it for virtual time.

## DT-125

**A file function is computed inside the module, by the runtime library, as a sequence of steps; between two steps the
clump parks on one request to the host, `io.file_request`, which does one thing on the disk or asks the user one
thing. The host keeps only those requests.**

- **Status:** Accepted on 2026-12-04 by the developer ("Sí, opción A", to the main session's choice between this and
  porting `core/runtime/file-io.mjs` to Rust as it is). Being built.
- **Why:** [DT-120](#dt-120) leaves files to the host because they talk to the computer, but most of what the file
  imports did was computing: reading their arguments, a Solder path into the system's name of the file and back, the
  measured error sources, the outputs written on each path of each function, Read Delimited Spreadsheet's row steps.
  In the host that work would be written twice (JavaScript for V8, Rust for wasmtime and the Solder Runtime) and kept
  equal; inside the module it is written once and gives the same on every engine. The disk itself was already Rust
  (`native/solder-io/src/files.rs`).

### Decision

1. **The requests** are what only the computer or the user can do: open a file by its system name with an operation and
   access, close, write bytes, write lines, read bytes, read a line, read lines, get the size, move to the end, delete,
   give the name of an open refnum, choose a file in a function's dialog, confirm a replace or a delete, and show File
   Dialog. Each travels in a **request record** of the node (its place, as its outputs have): the request's code, its
   numbers and the cells of its texts, and below them the answer the host writes back (an error code, a refnum, a
   size, a Boolean, a text or a list of texts).
2. **The compiled node** is a loop: `file_<function>_begin(record, inputs…, error in, outputs…, chain index)` stores its
   inputs in the record and runs the first step; while a step answers that a request waits, the clump calls
   `io.file_request(record)`, a parking import, and then `file_<function>_step(record)`. The step's state lives in the
   record, not on the stack, so a clump parked between two steps holds nothing of Rust's.
3. **Inside the module:** the paths and their rules, which error and source each case gives (with the call chain,
   `error_out.rs`), every output, and Read Delimited Spreadsheet's rows, mark and EOF?, read on bytes as a LabVIEW
   string is.
4. **In the host:** the disk through `io` (the addon in Node, the editor's I/O process in Electron) and the dialogs,
   whose words the host writes (`core/runtime/file-dialogs.mjs`); the request names the function whose dialog it is.
   The host also keeps which files the Run opened, from its open and close requests, and closes them when the Run
   ends (measured, DT-067): they are the computer's, not the diagram's.
5. **Built in stages**, each one green: the record, the import and the loop with Close File and Get File Size first;
   then Open/Create/Replace File and Delete; Write to and Read from Text File; the Delimited functions; File Dialog.
   The JavaScript of each function leaves `file-io.mjs` when its stage lands. The tests check the new path against
   the measured behaviour the existing tests already pin.

### Open

- `io.file_request` is still answered by JavaScript on wasmtime, which hands the disk to the addon's Rust: answering it
  in the engine needs a native import that parks, which comes with the pieces of a Run.

## DT-126

**Solder builds an OVI for six targets with one compiler, one contract between the module and its host, and three
engines served by two hosts. The browser's WebAssembly engine (V8 among them) stays for good beside wasmtime; the editor
runs OVIs through the same swappable engine interface the built applications use.**

- **Status:** Accepted on 2026-12-08 by the developer ("Sí, escríbelo", to the main session's proposal) · **being
  built**: the contract with its capabilities and version (§4) on 2026-12-08. It comes from the developer's own idea ("con appbuilder vamos a tener destinos de compilación para desktop
  que es nuestro principal público, vamos a usar wasmtime. pero claro también quiero appweb y ahí sí o sí tengo que
  usar v8… que toda la aplicación esté en un único html… ya que estamos haciendo la migración aprovechar para mantener
  v8 y wasmtime y gastar ahora un poco de seso para hacer una arquitectura de compilación sencillamente intercambiable
  que la use también el editor"), and the targets are the developer's list ("appweb, desktop, desktop + servidor web,
  embedded (ejemplo esp32), android y PWA"). Amends [DT-103](#dt-103), [DT-113](#dt-113) and [DT-115](#dt-115).
- **Why:** DT-113 meant to leave one engine, wasmtime, and drop the JavaScript host once no bridge was left, so that no
  host function was written twice. [DT-120](#dt-120) has since moved everything a computer just computes inside the
  module: what the host still answers (`HOST_IMPORTS`, `core/compiler/host-imports.mjs`: 19 imports on 2026-12-08, the
  clocks, the debugger, the error dialogs, VISA, the file requests, the Property Node, the Call Library Function Node,
  the globals) is what differs from one platform to another by nature: a file in a browser is not a file on a disk, a
  dialog in the DOM is not a native window. Writing that part once per platform is not the duplication DT-113 wanted
  to avoid, it is unavoidable, and a web target needs the browser's engine whatever Solder does. Keeping the browser's
  engine beside wasmtime is then cheap, and the targets the developer wants need three engines anyway; what keeps
  them from drifting is one contract and tests that run the same OVIs on each.

### Decision

1. **The six targets.**

   | Target | Engine | Host | Threads | Front panel | Hardware |
   |---|---|---|---|---|---|
   | WebApp (and one self-contained HTML file, a variant of it) | the browser's | JavaScript | only when served cross-origin isolated (§7); none in the single HTML | the DOM | none, or later what the browser allows (WebSerial, WebUSB) |
   | PWA | the browser's | JavaScript | yes, its service worker can isolate the page on a static host (*unverified*) | the DOM, offline | as the WebApp |
   | Desktop | wasmtime | Rust (the Solder Runtime, DT-103) | yes | its own window | VISA, DAQ, libraries |
   | Desktop + web server | wasmtime | the same Runtime with its server (DT-103 §3) | yes | its window and remote browsers, clients of the protocol | as Desktop |
   | Android | wasmtime for aarch64-android (*unverified*) | the same Runtime | yes | the system's WebView | USB serial through Android's API |
   | Embedded (ESP32 first) | WAMR (DT-103 §2's second target) | Rust on esp-idf | none at first | served by the board to a browser | GPIO, ADC and the like, new capabilities |

   Desktop comes first (DT-112). The others have no date and no place in DT-105's phases yet.
2. **Three engines:** the browser's WebAssembly engine (V8, SpiderMonkey, JavaScriptCore; Node runs it for the tests
   and the editor's worker), wasmtime, and WAMR.
3. **Two hosts.**
   - **JavaScript**, over standard web APIs only, so the same code serves every browser, Node in the tests and the
     editor's worker; what reaches the system (the disk, VISA, libraries) goes out through one port, answered in the
     editor by its I/O process and in a browser by what the browser allows.
   - **Rust**, whose imports are written once over the one door to the module's memory (DT-115 §2, kept), with a thin
     adapter for wasmtime and one for WAMR. The ESP32's host is the same Rust without the operating system's crates.
4. **One contract.** `HOST_IMPORTS` becomes the versioned ABI between a module and any host. Each import names the
   **capability** it belongs to (clock, waits, files, dialogs, VISA, libraries, globals, debugger, panel, and later
   the board's I/O). A **contract test** runs over every host: each import is answered, or the host declares its
   capability absent; anything else fails. A new import is written in both hosts or declared absent in one, in the
   same step. DT-120's boundary is what keeps this cheap, so it stays as narrow as it is.
5. **A target profile at compile time.** The compiler is one; a build is the compiler plus a profile: whether memory is
   shared and the pool's threads exist, which capabilities exist, and the memory's maximum (the ESP32 has about 520 KB
   of SRAM, *from memory*). A node that needs an absent capability is broken with its reason, as Solder already shows
   what is not built. How LabVIEW shows a function its target lacks (the targets of the Project Explorer) is measured
   when the first target other than My Computer is built, not written from memory. A module still holds only the
   functions its OVI uses (DT-120 §4), which is what makes the small boards possible.
6. **The pieces of a Run go inside the module, not into Rust.** The turn driver of one thread, the pool coordinator's
   decisions, the panel walk, the controls written into the panel and the state kept between Runs
   (`scripts/engine-coverage.mjs`, "Pieces of a Run") are computed by the module, as the clump scheduler already is:
   the module writes what the clients must draw into an **outbox** in its memory and reads what they wrote from an
   **inbox**; the host carries those bytes. A host is then only: instantiate the module, start its threads, answer the
   imports of its capabilities, carry the messages. That is a few hundred lines per host, and what moves inside
   serves every engine at once.
   *Amended on 2026-12-08 by the developer ("déjala una vuelta y si no se te ocurre algo evidentemente mejor lo
   hacemos"), when the code was read: only the panel walk and the controls written into the panel are computing and
   move inside. The turn driver (an event loop's timers and Abort), the pool coordinator (starting threads, carrying
   their external waits, the display's pass) and the state kept between Runs (a memory copied into the next instance)
   are what a host is by nature, which WebAssembly cannot do itself; their decisions (which clump runs, when the next
   wait ends) are already the module's. They stay in each host. Rejected on the way: a client reading the whole panel
   zone at once (strings and arrays are handles into the heap, so they must be flattened anyway), and the module
   writing the outbox at each write (a loop writing a million times a second would flatten a million values, where
   LabVIEW's panel skips them).*
   **The outbox, built on 2026-12-08** (`core/compiler/panel-outbox.mjs`): the exported `panel_outbox` walks the
   top-level OVI's indicators and appends to one block, for each indicator written since the last walk, its index, how
   many values follow (one, or each write a chart's history still holds) and those values in the flat form of
   `flat-values.mjs`; a word per indicator keeps the writes the last walk saw, cleared by the host when a Run starts. The
   host reads the block in one read (`core/runtime/panel-outbox-reader.mjs`, over `FlatReader` of
   `flat-value-codec.mjs`).
   **Value inside the module, built on 2026-12-08** (`core/compiler/nodes/property-node-value.mjs`), when the outbox
   made every Value write a call into the module and the developer found 599 ms for 10⁴ writes on wasmtime
   inadmissible ("nuestra punta de lanza va a ser wasmtime"): a Property Node of Value rows alone, implicitly linked to
   an object of the top-level OVI that is not a chart or a graph, writes and reads the object's record as a Local
   Variable does (DT-111). A write waits for the drawing (DT-072 §6) through the new import `io.panel_draw` only when
   the host has set the module's draw flag, which it does when a window draws the panel. The contract is version 2.
   Any other Property Node is still run by the host row by row. *Amended 2026-12-09 by [DT-127](#dt-127) §3: the write
   no longer waits and the draw flag is gone; `io.panel_draw` stays in the contract for DT-127 §4.*
7. **The single HTML file** holds the panel's HTML/CSS, the JavaScript host and the module's bytes. A page opened from
   the disk or from a host that does not send the cross-origin isolation headers (COOP/COEP) has no
   `SharedArrayBuffer`, so its profile has no threads: every clump runs on one thread, cooperatively, the host's event
   loop resuming the module at each wait, which works because external waits keep no stack (DT-114 §4). Same compiler,
   one setting of the profile.
8. **The editor uses the same engine interface.** One function (the name is chosen when it is written; today's seed is
   `core/runtime/engines.mjs` and `editor/src/window/engine-run-worker.mjs`) creates an engine for a target and gives
   run, write a control, abort and the messages of DT-113 §1's protocol, which is unchanged. Its implementations: the
   browser engine's worker (Node, Electron, a browser), wasmtime in the Node addon, and later the Runtime's executable
   and a board reached over the network, which the editor runs and debugs as LabVIEW's development environment runs a
   VI on a Real-Time target (*from memory, not measured*). The editor's default engine stays as DT-114's amendment
   says.
9. **Tests on every engine, for good.** The core's tests run on the browser's engine and on wasmtime, as they already
   do while bridges remain, and keep doing so: a difference between engines is a failing test. WAMR joins when it is
   built.
10. **Order.** Now, before the Application Builder: the contract with its capabilities and its test; the pieces of a
    Run inside the module; the engine interface in the editor. Then the bridged imports answered in Rust, their
    JavaScript kept as the browser's host instead of deleted; then DT-112's desktop build. The other targets after it,
    each a profile and, where its engine is new, a host adapter.

### Amendment of 2026-12-13: §8 in two layers, the session as the unit

Accepted by the developer on 2026-12-13 ("Sí, así"), after a proposal by a Mistral worker
(`.claude/mistral/runs/2026-12-13-engine-interface-proposal/report.md`) reviewed by the main session, which changed its
layering:

1. **Two layers, as a language client over its connection** (LSP's JSON-RPC connection under its client is the pattern).
   An **engine connection**, one per engine and small: send a message of DT-113 §1's protocol, receive them, kill (each
   host's own hard stop: a worker's `terminate()`, wasmtime's `engineKillGroup`, a remote channel closed) and close. It
   owns what is its engine's alone: the browser pool and the instrument I/O port for V8; the session's pool and I/O
   for wasmtime. A **run client**, written once over any connection: one named operation per message that goes in
   (run, write a control, answer, the debugger's three, abort), one stream of events for every message that comes
   out, and the abort of last resort (abort, then kill after 500 ms, today in `editor-window.mjs`) kept there once.
   No generic `send` beside the named operations, no promise beside the `fin` event: one way for each thing.
2. **The session is the unit, viewers attach to it.** The client is shaped so that zero, one or several viewers can
   attach and detach (DT-127 §2, §7), though the editor still has one per Run. Moving the session out of the window that
   pressed Run, into a service the windows attach to as viewers, is the step after this one, not this one.
3. **Names:** `createEngine` and the client in `core/runtime/engine-interface.mjs` (not `run-engine.mjs`, which is
   already `editor/electron/run-engine.mjs`); engines keep the core's names, `v8` and `wasmtime`; a remote target adds
   its address when one is built.
4. **Not now:** a remote connection (WebSocket) is designed for, not built, until the Runtime's executable or a board
   is at its other end. The tests and the command line keep calling `ejecutar`; the interface is for clients that see
   a Run from outside. A contract test runs one OVI through the interface on both engines and expects the same events.
5. The protocol of DT-113 §1 is unchanged. The `{ orden: "kill" }` that the wasmtime port carries today is the
   connection's kill, not a message of the protocol, and is documented as such.

### Amendments to earlier decisions

- **DT-113:** "one execution engine" becomes one protocol and one contract, with several engines. The JavaScript
  runtime is not a reference to be dropped when no bridge is left: it is the browser's host. §4's rule ("host code for
  anything new is written in Rust only") becomes §4 here: in both hosts, or declared absent in one. §6's last stage
  ("no bridge left") means every import answered in Rust *and* in JavaScript, or declared absent.
- **DT-115:** the WebApp is one of the six targets. Its §4 is answered: the browser's host is the JavaScript host, not
  a companion module in Rust; §2's door to the memory stays, now for wasmtime and WAMR.
- **DT-103:** the Solder Runtime is the host of three targets (Desktop, Desktop + web server, Android), not the only
  way an OVI is delivered; WAMR, kept there as a later second target, is the embedded one's engine.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Every host answers every import or declares its capability absent | `answerContract` at every Run and on every pool thread (`core/runtime/host-contract.mjs`); `test/core/host-contract.test.mjs` | In use since 2026-12-08 for the JavaScript host; the Rust host is checked by its version and its native imports, its bridges by the JavaScript host's check |
| A module and a host of different contracts never run together | The custom section `solder.host_contract`, checked before every Run and when the addon loads; the same test | In use since 2026-12-08 |
| The same OVI gives the same results on the browser's engine and on wasmtime | The core's tests on both engines (`SOLDER_ENGINE`) | In use since DT-113's stage 0 |
| A module built without threads runs every clump on one thread | A test of the profile `threads: off` | **Unverified** (not written) |
| A node of Value rows alone never reaches the host but to wait for the drawing, and keeps the host's rules (error in, warnings, the wait, Value (Signaling)) | `test/core/property-node-value.test.mjs` on both engines and `property-node-run.test.mjs`; three planted faults caught | In use since 2026-12-08 |
| The outbox reports what the walk in JavaScript reported: a value written twice between passes once, a chart's held writes oldest first, every panel type | `test/core/panel-outbox.test.mjs` on both engines, and every test that reads an indicator | In use since 2026-12-08 |

### Open

- Whether wasmtime runs on Android as well as on the desktop; how mature WAMR's threads are on the ESP32; what f64
  costs on the ESP32's Xtensa, which has no double-precision unit. All *unverified*, none needed before the desktop
  build.
- Whether a PWA's service worker gives cross-origin isolation on any static host.
- Abort without wasmtime's epoch, in the browser and in WAMR: a flag in the module's memory read at each yield is the
  likely way, decided when built.
- Which build specifications of the Application Builder make each target, measured in LabVIEW when it is built.

## DT-127

**The running OVI owns its panel; every window is a viewer. A compiled OVI keeps the panel's state (values and the
properties a Property Node changes) in its own memory, with one writer; viewers read what changed at their own pace
and write only through a bounded inbox that the runtime checks. A Value write never waits for a screen; only what needs
pixels waits for a viewer, and with a time limit.**

- **Status:** Accepted on 2026-12-09 by the developer ("Me gusta esta arquitectura", to the main session's proposal of
  a runtime that does everything and a screen that is only a viewer with "small windows and doors"). **Being built:**
  §3 on 2026-12-09 (Value never waits, in the module and in the host); §1 for the host's property rows on 2026-12-09
  (`core/runtime/panel-model.mjs`: Visible, Disabled, Key Focus, Label.Text and Position answered by the Run, each
  change handed to the window in order; Bounds still the window's); §6 on 2026-12-09 for values (while an OVI runs the
  window repaints only the objects whose value changed, `paintChangedValues`, falling back to the whole window when
  one is not drawn as it was); §2 in part on 2026-12-09 (a viewer gets the newest value of each property and control
  written, coalesced between two messages, and paints once a frame: a loop writing Visible each turn had frozen the
  window); §5 on 2026-12-09 (the inbox, checked by the module, and Disabled in the record: amendment of 2026-12-09
  below). Amends [DT-072](#dt-072) §6 and
  [DT-126](#dt-126) §6.
- **Carried on by** [DT-143](#dt-143) (2026-12-21): the properties are in the module's memory too, `io.panel_draw` is gone, and
  `core/runtime/panel-model.mjs` with it.
- **Why:** measured on 2026-12-09 (labview-captures/reports/2026-12-09-value-writes-editor.md): once the window
  answered a Value write's draw without waiting a frame (commit `91a1136`), 10 000 writes still took 16–18 s in the
  editor on wasmtime (8–9 s on V8) against ≈ 3.2 s in LabVIEW, because each write is a round trip through three
  threads and two processes (0.72 ms measured alone in Electron, 0.19 ms more on the pool) answered only in the time
  the window leaves free after repainting itself whole each frame (~7.3 ms of 16.7). Patching the round trip or the
  paint keeps the program's speed tied to a window's. With the state in the runtime, a Run does the same with no
  viewer, the editor's window or a browser on another machine (DT-103's remote viewer), its time does not depend on the
  display or the machine's load, and a viewer, the surface that loads HTML, cannot stop or corrupt it.

### Decision

1. **The panel model is the runtime's.** Each object of the top-level OVI's panel has its record in the module's
   memory, as values already do (DT-063 §10), plus a version counter; the properties a Property Node writes (Visible,
   Disabled, Label.Text, …) join it. The module is the only writer. A read after a write gives what was written.
2. **Viewers pull.** A viewer asks "what changed since version N" and gets the changes and the new version: the outbox
   of DT-126 §6, read at each viewer's pace instead of a single walker's. A slow viewer sees the newest state and skips
   values between, as LabVIEW's asynchronous display does; it never sees them out of order. Zero, one or several
   viewers change nothing in the Run. The host carries the changes: a message port in the editor, a WebSocket for a
   remote viewer, the same bytes.
3. **A Value write does not wait.** It lands in the record and bumps its version, inside the module (DT-120); the
   draw flag and `io.panel_draw` leave Value. Properties that LabVIEW runs in its user interface thread keep their
   order through an ordered queue of the model, never by waiting for a window.
4. **Only what needs pixels waits for a viewer:** Synchronous Display (Advanced ▸ Synchronous Display, ≈ 0.82 ms a
   write in LabVIEW, DT-063 §6) and the methods that read the drawn panel (Get Panel Image and its kind). The clump
   parks until a viewer says it has painted version ≥ N, or a time limit passes; with no viewer it does not wait.
5. **The doors:** a viewer's changes to controls go to the inbox (DT-126 §6), bounded; the runtime checks each one
   (the object exists, is a control, is operable, the type and range) and applies it at defined points of the Run. A
   viewer never writes into the module's memory.
6. **The editor draws retained.** During a Run each indicator is bound to its record and a frame updates only the
   objects whose version changed (a text, a part of a canvas); the whole window is redrawn only when it is edited.
7. **The editor is a viewer like any other:** the same protocol a built application's remote viewer uses.

### Before building

Measured in LabVIEW first (rule 2), with the `labview` skill: whether anything observable depends on Value waiting
for the user interface thread besides its cost (Value then Get Panel Image; Visible then Value then a read; Value with
the panel minimized and closed against open, ≈ 100 µs and ≈ 277 µs in DT-063 §6). Solder will be faster there: a
difference of time, not of behavior, unless that measurement says otherwise.

*Measured on 2026-12-09 (labview-captures/reports/2026-12-09-value-semantics.md): nothing but cost depends on it.
Visible=FALSE, Value=W, Visible=TRUE in one node, two or three chained by error wires, then a read by local variable:
the read is W in 12 of 12 runs (10 000 writes each, panel open and closed). Value then Get Panel Image (depth 24): the
image shows the new value 140 of 140 tries, which §4 keeps. A Value write costs 59–72 µs with the panel closed, 219–248
open, 288–322 minimized (37–41, 105–121 and 115–128 on an indicator with Visible FALSE); a held menu halves a loop of
Value writes and a window drag slows it 20 %, never stopping it. Found on the way: on a visible panel LabVIEW queues
a local variable's redraws without bound (10 000 writes: the Run returned after 2.3 s; 500 000: LabVIEW unanswering
for ~9 min); §2's viewers, which skip to the newest value, do not copy that.*

### Amendment of 2026-12-09: the inbox, and Disabled in the record

Decided by the developer on 2026-12-09 ("Sí, opción a"), against a patch that filtered the viewers' writes in the
host's JavaScript model: **Disabled lives in the object's record**, so the module itself refuses a write to a disabled
control and a remote viewer's bytes meet the same check.

1. **The record** gains a word, `disabled` (0, 1 or 2, the enum measured in DT-072), after `released`; the value moves
   8 bytes on. The Run's panel model (`panel-model.mjs`) reads and writes Disabled there for every object that has a
   record (a control on the diagram, an indicator, any object a Property Node or a reference links); an object with
   none keeps it in the model. When a Run starts, the window's state is written into the records after the controls'
   first values, so a control disabled before the Run still starts with its value.
2. **The inbox** is a block of the module's memory, as the outbox (DT-126 §6): for each entry the control's index in
   the table of controls (I32), the byte count of its value (I32) and the value in its flat form (`flat-values.mjs`).
   The exported `panel_inbox` applies the block at each pass over the panel and answers how many entries it refused.
   An entry is refused, and skipped by its byte count, when the index is not a control's (an indicator is not in the
   table, so it can never be written), the control is disabled, or the value does not fill exactly its byte count
   (every length inside it is checked against the block before anything is written, so no entry can read past it or
   trap). A string, array or cluster is written under the record's write lock, a scalar in one atomic store. A viewer's
   write does not count as the diagram's: the record's write count is left alone, so the outbox never echoes it back.
3. **The host only carries it.** It keeps, between two passes, the newest value each viewer wrote to each control (so
   the inbox is bounded by the number of controls) and turns a value the window holds into its flat form, refusing one
   whose shape is not the control's type (a text for a number, a number for an array). A remote viewer will hand the
   flat bytes themselves (§2).
4. **What the diagram writes to a control goes out through the outbox:** a Local Variable's or Value's write and a
   Latch's release (the record's write and release counts), after the indicators, with the control's index counted
   after the last indicator. The host's walk of the controls (`syncControls`, `readBackWrittenControls`) goes away.

*Unverified:* whether LabVIEW refuses, rather than ignores, a value set from outside the panel on a disabled control
(Solder's only outside writer is a viewer, which LabVIEW's Disabled 1 stops, DT-072).

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| The Run answers Visible, Disabled, Key Focus, Label.Text and Position without asking the window, hands it each change in order, and starts from the state the window hands it | `test/core/property-node-run.test.mjs` (a window that fails if asked; the old path planted, two tests fail) | In use since 2026-12-09 |
| One object's markup in a paint of values is exactly what the whole panel draws for it; one element is brought to its markup in place | `test/editor/front-panel.test.mjs` (objectHtml), `test/editor/dom-morph.test.mjs` (morphElement) | In use since 2026-12-09; the window's wiring is checked in the editor, not by a test |
| A Value write costs the same with no viewer, one or several | A test on the virtual host timing a Run of 10⁴ writes with 0, 1 and 2 viewers | **Unverified** (not built) |
| A slow viewer skips values but never reorders them | `test/end-to-end/engine-session.test.mjs` (2000 Visible writes reach the window as at most the 7 flips, the newest last); a viewer that reads at its own pace is not built | In part since 2026-12-09 |
| A viewer cannot write outside the inbox, and the runtime refuses an invalid entry | `test/core/panel-inbox.test.mjs`: a missing object, an indicator and wrong shapes refused by the host; a disabled control and hand-written malformed bytes (bad indices, negative and overlong counts, a cut cluster, an overrun, a short block) refused by the module without trapping, on one thread and on the pool; a viewer's write never echoed back (each check planted out, its test fails) | In use since 2026-12-09 |
| Synchronous Display and Get Panel Image wait for a painted version, with a time limit | A test with a viewer that answers late and one that never answers | **Unverified** (not built) |

### Open

- How several viewers keep their versions (a version per viewer in the host, or a log of changes in the module),
  decided when built.
- Which properties go in the model and which stay host rows (references, Position and Bounds, which depend on the
  drawing).
- Why a paint of the editor costs more while wasmtime runs (7.3 ms against 5 ms a frame), not measured.

## DT-128

**A host import of hardware or the computer does only its I/O and answers a status; the module itself decides what LabVIEW
does around it (an error in that stops the work, the resource name passed on, the defaults, the error cluster and its
source). Every external wait parks its clump and completes through one queue of finished operations, which the Run's
driver drains with one call; in Rust no thread of a Run ever blocks on the outside.**

- **Status:** Accepted on 2026-12-09 by the developer ("Sí, apruébala"), after asking whether it was the best in the long
  term; the queue was widened from VISA to every external wait on the main session's answer. Being built on
  `feature/visa-rust`, VISA first: stage 1 done on 2026-12-09, stages 2 and 3 on 2026-12-10 (below). Applies [DT-120](#dt-120) §1 and §5 and [DT-126](#dt-126) §3–§4 to the `io` family;
  amends [DT-065](#dt-065) §4 (who writes a VISA function's outputs).
- **Why:** read on 2026-12-09 (`core/runtime/instrument-io.mjs`): besides talking to the instrument, each VISA import
  passes an error in through, copies the resource name, gives the defaults and composes the error cluster with its
  source ("VISA Read in x.ovi") from the call chain. That is computing, which DT-120 puts inside the module; ported as it
  is, it would be written in JavaScript, in Rust and later for WAMR, each copy free to drift from LabVIEW. And a native
  import of wasmtime is a synchronous call: answering VISA there by waiting would block a thread of the Run on an
  instrument, which DT-065 §4 forbids and which makes Abort wait for a timeout.

### Decision

1. **Narrow imports, as the file functions already do (DT-125).** A VISA function is computed by the runtime library
   (`native/solder-library/src/visa.rs`) as a `_begin` and a `_step` around one request in the node's request record
   (`visa_record.rs`): the module checks the error in, passes the resource name, writes the defaults and composes the
   error out from the status, the function's name and the call chain in memory (`error_out.rs`, shared with the file
   functions). The four VISA imports become one, `io.visa_request(record)`: Open, Write, Read or Close of the resource,
   answering VISA's status and a count. The host contract goes to version 3; the addon is rebuilt for Linux and
   Windows.
2. **One queue of finished operations.** A native import that has to wait calls the module's `park_external`, starts
   the operation on an I/O thread of Rust and returns at once. When the operation ends it is queued, with its results,
   as finished for its Run, and the Run's driver is told (today the addon's JavaScript, through a thread-safe function
   that asks for a turn; later the Solder Runtime's own driver). The driver calls one function of Rust that, on the
   coordinator's instance, writes each finished operation's outputs (growing blocks with the module's `redimensionar`)
   and calls `wake_external`. The driver knows nothing of VISA. The queue is for every external wait: VISA, files,
   libraries, later DAQ and the dialogs.
3. **A resource's open sessions are found by its name in the process' resource manager** (`solder-io`), from any Run
   and on both hosts. *Amended on 2026-12-10, measured* (labview-captures/reports/2026-12-10-visa-session-lifetime.md,
   -visa-open-on-open-name.md); it said "a table per Run, emptied when the Run ends", which LabVIEW contradicts. With
   "Automatically close VISA sessions" unchecked (LabVIEW's default) a session stays open when the VI stops, is aborted
   or leaves memory; an Open of a name already open gives its session (the same refnum, one connection), and duplicate
   session TRUE gives another (a second connection, its name out suffixed " (1)"); Write, Read and Close on a name whose
   wire carries no live session use the one open on it, from another VI (Close by name closed the first of two, seen
   once); Write and Read on a name with none open it (labview-captures/reports/2026-10-26-visa-edges.md). The state of a
   session is the hardware's, so it belongs with the host, and keeping the decision there spares the module one wait
   per operation; one table per process is NI-VISA's own shape, which also keeps `solder-io` usable as a library alone.
   Not built yet: duplicate session TRUE (the compiler does not pass it; `ResourceManager::open_duplicate` exists
   without the suffix) and the option "Automatically close VISA sessions", which closes a VI's sessions when it stops,
   after an Abort too, and not when it leaves memory (measured).
4. **The JavaScript host answers the same narrow imports** for V8 and the browser (DT-126 §4: in both hosts, or declared
   absent in one).

### Stages

1. The error composer and the narrow VISA imports, in the compiler and the JavaScript host; contract version 3.
   *Done on 2026-12-09: `visa.rs`, `visa_record.rs`, `core/compiler/nodes/request-steps.mjs` (the steps loop shared
   with the file functions), `io.visa_request` answered by `core/runtime/instrument-io.mjs`, the engine's contract 3.
   Found on the way: `importIndex` gave −1 for a name no longer in the contract, which the list of parking imports
   kept silently (the clump then never parked); it now throws. The VISA tests pass unchanged; three faults planted in
   the library each fail them.*
2. The queue of finished operations in Rust and its driver call, exercised by a test operation.
   *Done on 2026-12-10, in `native/solder-engine`: `completions.rs` (a queue per Run, found by its memory's id;
   `start_external` parks the clump through `park_external` and runs the operation on an I/O thread; `drain`, the
   driver's one call, writes each finished operation's outputs, bytes at an address or a string block through
   `redimensionar`, then calls `wake_external`; a Run's queue is closed when it ends and what finishes later is dropped;
   an operation that panics fails the drain instead of leaving its clump parked) and `io_threads.rs` (a pool that grows
   whenever a job finds no idle thread, so an operation that never ends holds back no other, and lets a thread idle for
   30 s end). The memory helpers moved to `memory_cells.rs`, shared with the store of globals. Exercised by
   `native/solder-engine/tests/completions.rs`: a test operation over a small module with the scheduler's three
   exports, the import on one thread's instance and the drain on another's over one shared memory. Four faults planted
   (waking before writing, a pool of one thread, no catch of a panic, a closed queue that keeps what finishes): each
   fails its test. The addon's side (a thread-safe function that asks the JavaScript driver for a turn, and the drain
   as a function on the coordinator's exports) comes with stage 3, where VISA is the first real operation to try it.*
3. VISA answered natively in wasmtime (`native/solder-engine` over `solder-io`), on one thread and on the pool.
   *Done on 2026-12-10: `native_visa.rs` answers `io.visa_request` (the request read from its record on the Run's
   thread, the I/O on an I/O thread, the answer, the session and the data written back by the drain); the sessions by
   name, first kept per Run, moved to the resource manager the same day (§3 amended, `test/core/visa-sessions.test.mjs`:
   a session a Run left open closed by another Run's Close of the name, a Write on that name using it, an OVI that
   opens twice leaving one session; the reuse and the lookup each planted out, they fail on both engines). `solder-io` now owns the process' one resource manager
   (`default_resource_manager`), which the addon's JavaScript operations share, so the VISA Property Node, still
   answered in JavaScript, finds the sessions the native requests opened. The addon opens a Run's queue with a
   thread-safe function (`engineOpenFinishedQueue`) and gives the coordinator's exports `drain_finished(thread)`; the
   runtime drains between turns on one thread, and on the coordinator on a pool. An import of a Run whose driver opened
   no queue fails at once instead of parking for ever. Tests: `test/core/visa-waits.test.mjs` (a Read waiting for a
   silent instrument while a loop beside it counts, then Abort; on one thread it fails with the I/O done inside the
   import; on the pool the other thread runs the loop, so there it checks only Abort with a native wait pending), the
   VISA tests unchanged on wasmtime, and the queue left unopened planted: they fail at once. Two VISA tests are now
   the JavaScript host's only (a Run with no `io`, and the I/O process ending), skipped on wasmtime, where VISA does not
   go through `io`. Unverified: on Windows (the committed addon predates the queue and answers through the bridges until
   stage 4); a Read still waiting when its Run is aborted keeps an I/O thread until its timeout.*
4. The addon rebuilt on Windows in the VM, and VISA tried against `tools/visa-bench` on both systems.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| The module gives LabVIEW's error out around a VISA function (error in passed, Close running with one, warnings, source with the call chain) | `test/core/visa.test.mjs` against the test instrument, on one thread, on the pool and through the I/O port (an error in worked, a warning of its own dropped, half the bytes read: each planted, the tests fail) | In use since 2026-12-09 (stage 1) |
| A native wait never blocks a thread of the Run | In the queue: `tests/completions.rs` (the import returns while its operation waits; an operation that never ends holds back no other). In a Run: `test/core/visa-waits.test.mjs`, a Read waiting while a loop beside it counts, then Abort ending the Run at once (the I/O inside the import planted, it fails on one thread) | In use since 2026-12-10 (stages 2 and 3), on Linux |
| A finished operation's outputs are written before its clump runs again | In the queue: `tests/completions.rs` (what the clump sees when `wake_external` runs; waking first planted, it fails). In a Run: `test/core/visa.test.mjs` on wasmtime, each function's outputs read right after its wait, on one thread and on the pool | In use since 2026-12-10 (stages 2 and 3), on Linux |
| A resource's open session outlives its Run and is found by its name (Open, Write, Close), on both hosts | `test/core/visa-sessions.test.mjs` on V8 and wasmtime, one thread and pool; `native/solder-io/tests/socket_session.rs` (the reuse and the lookup each planted out, they fail) | In use since 2026-12-10, measured the same day |

### Open

- Whether WebAssembly's own async (the component model's) replaces the queue some day: not stable now, and it does not
  fit a memory shared by the pool's threads.


## DT-129

**While Solder grows, every release brings something new: at least one node or piece of LabVIEW, preferably pulled
forward from a later phase of [DT-105](#dt-105) because it helps people now and shows how fast Solder moves, even when it
does not fit the phases' order. A release with only fixes is the exception (a serious fix that goes out at once,
[DT-057](#dt-057) §7).**

- **Status:** Accepted on 2026-12-10 by the developer ("las releases … siempre vengan con algo nuevo no solo mejoras …
  algo en la fase 2 pero ahora puede ayudar a gente y crear impacto … lo atraemos a ya aunque no case con el plan"; and,
  for the release of 2026-12-11, "vale las colas"). Amends [DT-105](#dt-105) (its order still rules the rest of the
  work) and [DT-062](#dt-062)'s "When to publish" for MINOR releases.
- **Why:** a release is what users see of Solder. Fixes and internal work (the engine in Rust, DT-128) matter but do not
  show growth; a function a LabVIEW programmer uses every day does.

### Decision

1. **Before each MINOR release** the main session proposes one or two candidates from later phases: much used in real
   LabVIEW programs, doable before the date, and measurable in LabVIEW first. The developer picks.
2. **The rules do not bend for it:** measured in LabVIEW before it is written (rule 2), tests green, nothing released
   that may give a wrong result. A candidate that is not solid by the date stays out and the fallback goes in.
3. **What is pulled forward is marked in the plan** at its phase ("brought forward to release X") so the phase knows it
   is done.
4. **First case, release of 2026-12-11:** Queue Operations (phase 2, step 1), the base of the producer/consumer pattern;
   the user dialogs (One, Two and Three Button Dialog) were the fallback.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| Each MINOR release after 2026-12-10 brings something new | The CHANGELOG's section of the release lists a new function or piece of LabVIEW | Not checkable by a test; read at each release |

## DT-130

**LabVIEW's queues live inside the compiled module: a queue refnum is a handle into a table of queues in the Run's
memory, kept by Solder's runtime library in Rust; an element is stored as its flat bytes, so a queue holds any type; a
Dequeue on an empty queue or an Enqueue on a full one parks its clump in the scheduler, woken by the other side or by
its timeout. Named queues are shared by every OVI of one Run.**

- **Status:** Accepted on 2026-12-10 by the developer ("Sí, apruébalo"), to the main session's proposal; brought forward
  from phase 2 for the release of 2026-12-11 ([DT-129](#dt-129)). Applies [DT-120](#dt-120) (computing stays inside the
  module) and [DT-121](#dt-121) (the runtime library in Rust).
- **Why:** a queue is pure computing on the Run's memory, so nothing of it leaves the module (DT-120): the same code
  serves the editor, the browser and built applications, with no call to the host per element. Flat values
  (`core/compiler/flat-values.mjs`) already give every type's bytes. Parking in the scheduler is how every other wait of
  a clump works (subOVI locks, timers), so a queue wait never blocks a thread of the pool.

### Decision

1. **The table of queues** is in the Run's memory, behind one lock of the scheduler's kind, so the threads of a pool
   share it safely. A refnum is an index with a generation, so a released queue's refnum is invalid, never another
   queue's.
2. **Elements** are flat bytes in blocks of the module's own (`redimensionar`), in a ring per queue; Obtain Queue's
   element data type fixes the type of the refnum's wire and of Dequeue's element.
3. **Waits:** a waiter record per parked clump (Dequeue/Preview on empty, Enqueue on full), with its deadline in the
   scheduler's timer heap; whichever comes first (the other side or the timeout) wins the waiter by an atomic exchange,
   so a clump is woken exactly once.
4. **Names:** a named queue is found by name in the Run's table; an unnamed one is never found. Sharing a named queue
   between two OVIs run at the same time (two top-level Runs) is not built yet (Open).
5. **The nine functions** of the palette, with LabVIEW's terminals, defaults, errors and behaviour as measured
   (labview-captures/reports/2026-12-10-queue-terminals.md, -queue-behaviour.md). Tested with numbers and strings; clusters,
   arrays, paths and refnums go through the same flat form, not yet tested as elements (**unverified**).

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| Each function behaves as measured in LabVIEW: order, opposite end, timeouts, full and lossy, status, preview, released and unknown refnums (error 1, timed out TRUE), error in (Release still destroys), named queues (two refnums, 1100, 1094), size 0 (1548), a waiter released (1122) | `test/core/queues.test.mjs`, on V8 and wasmtime, one thread and a pool; `native/solder-library/src/queue_table_tests.rs` | In use since 2026-12-10, measured the same day (reports/2026-12-10-queue-terminals.md, -queue-behaviour.md) |
| No element is lost or duplicated between a producer and a consumer on two threads | `test/core/queues.test.mjs`: 2000 elements through a queue of size 1, every one once and in order, on a pool | In use since 2026-12-10 |
| A waiting Dequeue is handed the element enqueued later | the same file (planted: an Enqueue that does not serve its waiters, the test hangs and fails) | In use since 2026-12-10 |
| A timed-out wait is claimed by its timer | the same file (planted: a timer that never claims, two tests fail) | In use since 2026-12-10 |
| A clump is woken exactly once when its timeout and the other side race | — | **Unverified**: argued (both claims under the timers' lock), no test that races them on the pool yet |

**Measured and built as LabVIEW:** a queue ends with the Run that obtained it, named ones too (measured: a refnum or a name
from an earlier VI is invalid); the table of the last Run is let go by the first queue function of the next (the memory
is kept between Runs). An invalid refnum reports max queue size 0; an unlimited queue -1; a negative size is no limit,
reported as given. The memory map moved: the scheduler's header grew to 160 bytes for the queues, and the runtime
library's static data now starts at 304.

### Open

- Named queues shared across two Runs at once (LabVIEW shares them within an application instance).
- A queue refnum control, indicator and constant on the panel and diagram.

## DT-131

**Solder's own extensions to the diagram live behind the Experimental switch, and can leave before 1.0. The first is
the Context Region: a frame with a name that groups part of a block diagram into a chapter, free or of a fixed size,
listed in an index that brings it to the centre of the window. It is a decoration: the compiler never sees it.**

- **Status:** Accepted on 2026-12-10 by the developer, after discussing it in the main session ("Vamos a empezar con
  solo la estructura region algo como Context Region y más adelante haremos que cualquier estructura pueda convertirse
  de alguna forma en región contextual"). Being built on `feature/context-region`. §5 amended the same day by the
  developer after trying it: only Free and Fixed, and a Fit to Visible Area command instead of a Screen mode ("lo que
  ves": the visible area changes when the diagram is tiled beside other panels, and between computers).
- **Amendment accepted on 2026-12-25** ([DT-164](#dt-164)): in the file, what is in a region hangs from it (§7); a region is made from a selection; what is over a region without belonging to it has a shadow (§8); a region becomes a SubOVI.
- **Why:** a large diagram is written as chapters (a producer loop, a consumer loop, the acquisition, the user
  interface), and the rule of thumb of LabVIEW programmers is that a diagram that leaves the screen is too big. When a
  diagram cannot help being big, a region sized to the screen gives that rule back inside it: each region is one screen.
  LabVIEW has nothing for this: its Bookmark Manager lists `#tags` written in comments, reminders without size or
  extent, and its decorations have no name and own nothing. So it is not a clone ([DT-035](#dt-035)): it is Solder's
  own, and rule 1 of the repository is kept by putting it where LabVIEW users do not meet it unasked.

### Decision

1. **Experimental.** Solder's own extensions are offered only while the Experimental switch is on: today that is the
   switch of the docked view ([DT-101](#dt-101)), which the developer called "the experimental tab"; one switch for
   all of Solder's own ways of working, LabVIEW's floating windows staying the faithful clone. An extension can be
   removed before 1.0 if it is not liked or not used; what stays becomes part of Solder at 1.0. A file is never
   damaged by the switch: an `.ovi` that holds an extension opens, shows it, runs and saves it the same with the
   switch off; only creating one needs it on.
2. **The Context Region is a decoration with an extent** (block `context-region`, `decoracion` as the free label of
   [DT-085](#dt-085)): a node with a place, a size and a name, no ports, filtered out before compiling. It sits in one
   scope (the OVI's diagram, or a frame of a structure) and wires cross its border freely: it makes no tunnels and
   orders nothing, unlike a Flat Sequence.
3. **Membership is stored, not seen.** A node, a structure, a free label or another region of the same scope that
   belongs to a region carries `region` (its id in the graph, its name in the file). It is decided when an object is
   dropped, placed or pasted, as the scope of a structure is decided ([DT-041](#dt-041)): the innermost region of the
   object's scope that holds the centre of its box (since [DT-164](#dt-164), when it is dropped, the one under the pointer). A structure's contents belong to the structure, and through it to
   the structure's region; a region inside a structure belongs to that structure's scope. The index's tree follows
   from that: a region's parent is the nearest region above it through `region` and `dentro`.
4. **Moving and deleting** a region take its members with them, as a structure's contents go with the structure.
5. **Size.** Each region is **free** (the default: it grows to hold its members, as a structure with Auto Grow) or
   **fixed** (its size does not change; a drop, a stretch or a paste that would leave a member outside it, or make a
   region inside it outgrow it, is refused and undone). **Fit to Visible Area**, a command of its menu, gives it once the
   size of what the Block Diagram's canvas shows at that moment (with the index panel open, the narrower canvas),
   keeping its top-left corner and its mode; refused when its members would not fit. There is no mode that follows the
   screen: a size that depends on the screen or on the tiling would make the same file look different on another
   computer. A region is never smaller than its members' extent, so a fixed region holds only what fits.
6. **Index.** A panel tiled at the right of the Block Diagram's canvas (the canvas narrows to make room) lists the
   regions of the OVI as a tree; a click selects the region and brings it to the centre of the canvas, or to its
   top-left corner when it is bigger (LabVIEW's diagram has no zoom, so there is none).
7. **File** *(replaced by [DT-164](#dt-164) §1 since format version 22: the members hang from their region)* (format version 14): `layout.context-regions` lists them, each `{ name, label, x, y, width, height, size,
   inside, frame, region }`, `size` being `{ mode: "fixed" }` or absent for free; a member's entry in
   `layout.diagram` (or its free label) says `region` with the region's name. Older files have none, so the migration
   only raises the number.
8. **Later, not now:** any structure turned into a region (its Label as the region's name), a shortcut to jump to a
   region by name, Clean Up Diagram keeping the modes, and the shadow of a region on top of another without belonging.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| A region and membership round-trip the file; an older file opens; the compiled module does not change with regions | `test/core/context-regions.test.mjs`, `test/end-to-end/format-versions.test.mjs` | **Verified** (2026-12-10) |
| Membership by the innermost region of the scope; moving, deleting, putting into a structure and pasting keep members right; a fixed region refuses, a free one grows; Fit to Visible Area refused when members or a fixed parent do not fit | `test/core/context-regions.test.mjs` (the region left out of `conContenido`, or of the layout, planted: they fail) | **Verified** (2026-12-10) |
| The editor offers it only with Experimental on, encloses what it is drawn around, refuses a drop or a size that does not fit a fixed region, refuses stretching a fixed one | `test/editor/context-regions.test.mjs` (each planted out once: it fails) | **Verified** (2026-12-10); tried by hand on 2026-12-10 (the index panel then tiled); the window's glue otherwise **unverified** |
| The index lists the regions as a tree (collapsible), a click selects the region, shows the Case or Stacked frame that hides it and brings it to the centre (to its top left when bigger than the canvas); the View row only with Experimental on | `test/editor/context-region-index.test.mjs` (each planted out once: it fails) | **Verified** (2026-12-10); the real scroll and the panel's layout **unverified** until tried by hand |

## DT-132

**Every file the core reads (`.ovi`, `.octl`, `.sdp`, `.sdproj`) is validated against its JSON schema when it is read,
after its version is migrated, by a validator generated from the schema ahead of time and kept in the repository. A file
that does not validate is refused with a message that names the object and the rule; the rules a schema cannot say get
checks of their own beside it.**

- **Status:** Accepted on 2026-12-12 by the developer ("Sí, adelante"), to the main session's proposal; closes issue #14.
  Builds on spec/02 §1 (a file that does not validate is not a conforming file) and keeps [DT-046](#dt-046): a broken
  wire is valid, so a file the editor saves always opens again.
- **Why:** the schemas were normative but applied only in tests, so the reader accepted names, connectors, frames and
  types the specification forbids, and the compiler met shapes it was never meant to see (issues #12, #14). One validator
  per format, made from the schema itself, is the only check that cannot drift from it.
- **Alternatives not taken:** Ajv compiling the schema at run time (a runtime dependency in every package, the schema
  compiled at each start, and code made with `new Function`, which a strict Content Security Policy and the web target
  refuse); checks written by hand (they drift from the schema, the fault this DT closes).

### Decision

1. **Generated validators.** `scripts/build-schema-validators.mjs` compiles each schema with Ajv's standalone code
   generation (draft 2020-12, a development dependency only) into a plain ES module under `core/model/schema/`, one per
   format, committed. They import nothing at run time but what Ajv's standalone output needs, bundled with them.
2. **No drift.** A test regenerates every validator and fails if the committed one differs from what its schema gives.
3. **Where.** Each reader validates the file after `migrar` (or its format's migration) and before reading anything
   else: the schema describes the current version, and an older file is first brought up to it. A newer version is
   still refused first, by its own message.
4. **The message.** The first error is turned into a sentence that names the object (its `name`, or the item, node,
   structure or frame that holds the failing path), the schema path, and what was expected, in the style of issue #5's
   messages. Never a JavaScript stack.
5. **Beyond the schema.** What JSON Schema cannot say is checked beside the validation, in the same reader: a connector
   names a panel item that exists, no item twice, one terminal per cell (issue #14), plus the checks the reader already
   has (repeated names, issue #5; wrong-side wires and arrays of arrays, issue #12).
6. **The negative corpus.** `docs/schema/examples/casos-no-validos.json` runs in `npm test`: every case must be refused.
7. **Real files win over a wrong schema.** Every file in the repository (examples, test fixtures, files saved by older
   releases) and every file the editor writes must validate. Where one written by Solder itself does not, the schema
   is what is corrected, and the correction is listed; a file the editor can save is never refused on reading.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| Each committed validator is what its schema generates | `test/core/schema-validation.test.mjs` (`sdp.schema.json` edited without regenerating, planted by the main session: it fails) | **Verified** (2026-12-12) |
| Every row of issue #14 is refused, naming the object | `test/core/schema-validation.test.mjs`, one case per row (46 of its cases fail with the validation unwired) | **Verified** (2026-12-12); an empty cluster `{cluster: []}` is not refused, see the amendment |
| The negative corpus is refused, case by case | the same suite over `casos-no-validos.json` (33 cases, brought to today's format) | **Verified** (2026-12-12) |
| Every file in the repository and every file the editor writes validates | `test/core/schema-validation.test.mjs` over every such file in the repository, and the round-trip tests | **Verified** (2026-12-12) for the repository and the writers the tests exercise; files saved by users' older releases **unverified** beyond the repository's own |
| Reading costs little more than before | — | **Measured** once (2026-12-12): 51 `.ovi` files, 983 → 1150 µs a file (+17 %); no test holds it |

### Amendment of 2026-12-12: what the files Solder writes taught the schemas

Built by a Mistral worker (Mistral Large 4) and reviewed by the main session. Applying §7, the schemas were corrected
where Solder's own writers disagreed with them: an empty user cluster `{"cluster": []}` is valid (the editor saves a
new cluster control so, and 0.16's files must open; Rule 2b's bare `"cluster"` stays refused); the node `config` keys the
writer emits from `blocks.json` (Feedback Node, File Dialog, the text-file functions, global variables) are allowed; a
Case frame needs `match` or `default` (spec/02 §5.2), but a Case needs no Default frame (a Boolean selector's two frames
cover it, as the repository's examples show); an `.octl` object needs only `kind`; an `.sdproj` item may carry
`unsaved-ovi` instead of `path`. The generated validators (`core/model/schema/*.mjs`, `npm run schemas`) import
nothing; the message picks Ajv's deepest error and names its object (`core/model/schema-errors.mjs`). The connector
rules of §5 and a subOVI output marked `required` are the `.ovi` reader's own checks. The doc example
`docs/schema/examples/escalar-array.qvi.json`, a stale version-1 file then, was brought up to date on 2026-12-31 and is now run by a test, as the other two.

### Amendment of 2026-12-24: a file the editor saves always opens

From 0.17.0 to 0.18.1 the check refused whole files that the editor itself had written, found by trying Settings Bench in the Windows
virtual machine: saved, it did not open. Four rules of the schema were narrower than the editor:

| What the editor writes | What the schema asked for | Now |
|------------------------|---------------------------|-----|
| the type of a cluster names each element by its label: `Target (bar)`, `Presión`, or nothing | an identifier | any text; two may be the same, since a cluster is positional |
| `rows` of a Bundle with nothing wired to its top, a number (DT-098) | the list of a Property Node | a number for a Bundle, a list for any other node |
| a case whose selector is still empty has neither `match` nor `default` | one of the two | it reads, and the OVI does not run: unfinished work is saved like any other |
| a wire to `2d-data` or `1d-data` of Write Delimited Spreadsheet | a terminal's name that begins with a letter | it may begin with a digit |

They were found by saving and reopening every diagram that the editor's tests make (a throwaway copy). What stays is
`test/core/saved-files-open.test.mjs`: every block of the catalog placed, and again with a cluster of such names wired to each input that
takes it, is saved, opened and saved again as the same file. A field of the format that a new edit writes needs its case there.


## DT-133

**The editor always ships an Electron major that Electron still patches. Each release takes the latest patch of its
major; the major is changed rarely and in one jump, to the newest stable one that has had a few weeks out, before the
one in use falls out of support. Because Solder's users include defence installations that update seldom and often
offline, the editor never relies on its Chromium being recent: it shows only its own pages, and what goes to the field
is the Solder Runtime (DT-103), whose OVIs run in wasmtime, not in a browser.**

- **Amended by** [DT-145](#dt-145) §4 (2026-12-21): the open point of §4 is closed, with the system's web engine.
- **Status:** Accepted on 2026-12-15 by the developer ("si dale"), to the main session's proposal, with the remark that
  Solder works in the defence sector, where it is likely not to be updated often, "es la razón de que appbuilder no
  funcione con chromium en un futuro". Amends [DT-037](#dt-037) (Electron is the editor's shell) with how its version
  is kept, and restates the reason behind [DT-103](#dt-103) §1.
- **Why:** on 2026-12-15 Solder 0.16.1 still shipped Electron 40 (Chromium 144), which Electron stopped patching on
  2026-07-01, when 43 came out; `npm audit` listed high-severity faults of Electron 40 in sandboxing, popups and
  protocol handlers, fixed only in 41 to 45. Electron releases a major about every eight weeks and patches the newest
  three, so a major lives about six months. Pinning a major ships an unpatched Chromium within months; following every
  major brings a new Chromium and V8 every two months for nothing a user sees.
- **The pattern:** VS Code's (from `microsoft/vscode`'s history of 2026, read on 2026-12-15): patches of its major every
  week or two, reverted when one breaks; majors skipped and jumped late (39 until May, then 42 on 27 May, 43 on 16
  September, still 43 at the end of November while 45 was out), a few weeks to two and a half months after each was
  released. Solder releases far less often, so it jumps to the newest stable major, which gives the most months of
  support from one jump.
- **Alternatives not taken:** following every major as it comes out (churn without a gain); pinning a major until
  something breaks (what happened with 40); a long-term-support Electron (Electron offers none); the system's webview
  instead of Electron (WebKitGTK on Linux and WebView2 on Windows behave differently, while DT-037 chose one engine
  that draws the editor the same everywhere).

### Decision

1. **Patches every release.** Every Solder release, MINOR or PATCH, moves Electron to the latest patch of its major
   (`npm install electron@<major>`); a patch that breaks a test or the editor is reverted to the previous one, and the
   release says so.
2. **The major.** Kept while Electron patches it. Before a release after which the major in use would be out of support,
   it jumps to the newest stable major released at least three weeks earlier (never an alpha or beta), skipping the
   ones between. The jump is a feature (DT-062): it goes out in a MINOR, after the whole suite passes under the new
   binary (the third pass of `npm test`, DT-114 §3) and the editor is tried by hand; the change of Chromium is listed in
   the CHANGELOG.
3. **Seen in each release.** The CHANGELOG names the Electron and Chromium versions whenever they change, so a
   customer's security office can tell what an installed Solder carries without running it.
4. **Installations that do not update.** A defence installation may keep one Solder, and its Chromium, for years and
   with no network. So:
   - the editor shows only its own pages: everything comes from the `solder://` scheme, with `contextIsolation`,
     `sandbox` and a Content Security Policy on every window, and no window navigates to, or opens, a page that is not
     Solder's: `editor/electron/navigation-guard.mjs` cancels every `will-frame-navigate` and `will-redirect` that
     leaves `solder://editor/`, and denies every window a page asks to open, on every web contents from the first one
     on. The preload gives `window.solder` to whatever page a window shows, so without the guard a foreign page would
     hold the bridge to files, Runs and instruments;
   - every package Solder publishes is a whole installer, not one that downloads Solder (the NSIS installer, the
     `.deb`, the AppImage; whether the `.deb`'s system dependencies are all present on an offline machine is
     unverified), and the update check of DT-082 only logs a failure offline and can be turned off
     (`SOLDER_NO_UPDATE_CHECK`);
   - what is deployed to the field is a compiled application on the Solder Runtime (DT-103), whose OVIs run in
     wasmtime and whose dependencies are few and pinned (DT-103 §8), so its computing does not age with a browser.
     **Open:** DT-103 §4 shows the Runtime's own window in a webview (WebView2 on Windows, which is Chromium in a pinned
     *Fixed Version*, or CEF), while the developer's remark here says the App Builder's applications will not run on
     Chromium; the developer has not decided it yet (2026-12-15): it is decided when the first App Builder is built,
     after an exposition of the options with what each brings, and DT-103 §4 is amended to match.
5. **Install scripts.** npm 11 runs a dependency's install script only when `allowScripts` in `package.json` names it,
   each with its exact version, so a new version is reviewed when it is installed (`electron-winstaller` today).
   Electron has no install script since 42: its binary is downloaded the first time `require("electron")` asks for its
   path, so scripts ask for the path that way and never hard-code `node_modules/electron/dist`.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| The OVIs run the same under the editor's Electron | the third pass of `npm test`, under Electron's binary (DT-114 §3) | **Verified** for 45.7.0 (2026-12-15) |
| The editor works on the new major | — | 45.7.0 starts on Linux with no visible screen, its start window renders and logs no error (2026-12-15); **unverified** by hand, on Windows, and with OVIs open and running: tried before the release |
| The major in use is still patched | — (a release checklist item, not a test: support ends by date) | **Unverified** |
| No window leaves Solder's own pages | `test/editor/navigation-guard.test.mjs` (fails with the cancel, the host check, the denial or the call in `main.mjs` taken out, each tried) | **Verified** (2026-12-15). In the running editor (Electron 45, headless, over the DevTools protocol): unguarded, `location.href = "https://example.com/"` took the Getting Started window there with `window.solder` defined, and `window.open` opened a window; guarded, the window stayed and `window.open` gave `null`. `file://` and `data:` were already stopped by Chromium. A file dropped from the desktop **unverified**: a drop sent over the DevTools protocol navigated neither with nor without the guard |

## DT-134

**A Run lives in a run service of its own process, never in a window. Every window, the editor's included, is a viewer
that attaches to a Run's session and detaches from it, and the session's life follows LabVIEW's rule for a VI in
memory: it lives while something holds its OVI. A window is one holder and a reference is another (a remote viewer,
later a VI Server reference). Closing the Front Panel of a running top-level OVI that nothing else holds aborts it and
takes it out of memory, as in LabVIEW; held by something else, it runs on with no window and File ▸ Open shows the same
Run again. No Run is ever left without an owner.**

- **Amended by** [DT-145](#dt-145) §3 (2026-12-21): the foreign library host comes with the first built application.
- **Status:** Accepted on 2026-12-18 by the developer ("Me parece bien"), to the main session's proposal, with the
  instruction to find out how LabVIEW lets a user back to a running VI with no window and to copy it. The proposal said
  a session lives with no viewer, from a first measurement that a held reference had spoiled; the second measurement
  the developer asked for showed LabVIEW's real rule, and §2 and §3 follow it (CLAUDE.md rule 2: LabVIEW wins). Carries
  out what [DT-126](#dt-126)'s amendment of 2026-12-13 §2 left as the next step, and [DT-127](#dt-127) §7 (the editor
  is a viewer like any other). Plan §3b, step 3b.
- **Why:** measured on 2026-12-18.
  - **Solder today** (`.claude/mistral/runs/2026-12-18-window-close-trial/report.md`): the Run lives in the window that
    pressed Run. Closing the Front Panel takes the OVI out of memory: on V8 the Run dies with the page (LabVIEW's
    result, by accident); on wasmtime the session goes on in the I/O process with no window and no port to abort it
    through (29 threads, about 340 MB and 5 % of a core each time, adding up). The Block Diagram's close only hides it,
    so a Run started there survives in a hidden page. The other window learns the Run's state through a
    `BroadcastChannel` that the launching page relays.
  - **LabVIEW 2026 Q3** (`labview-captures/reports/2026-12-18-window-close-labview-2.md`, which corrects
    `…-window-close-labview.md`): with no outside reference, closing the Front Panel of a running top-level VI (X,
    Ctrl+W or File ▸ Close) closes both windows, aborts the VI and takes it out of memory; Getting Started comes back.
    With a reference held, the VI runs on with no window, and File ▸ Open or Recent Files shows its panel on the same
    Run. Closing the Block Diagram closes only it. Exit with a VI running asks "Abort Running VIs" (Quit / Cancel);
    with unsaved changes, "Save changes? (Exit)" (Save / Don't Save / Cancel).
- **The pattern:** a server with attached viewers, the shape of the Solder Runtime (DT-103, DT-127): one process owns
  the sessions; viewers speak one protocol to it over a port. Holders counted as references, as LabVIEW counts the
  references that keep a VI in memory.

### Decision

1. **A run service in its own process** (an Electron `utilityProcess`), started with the editor. It holds the sessions
   by OVI and owns every engine connection (DT-126 §8: V8 and wasmtime alike, so V8's Runs leave the page too). Each
   window attaches over a `MessagePort` it is given by the main process. The protocol is the run client's operations
   and events (DT-126's amendment of 2026-12-13 §1) plus attach and detach; a remote viewer will speak the same over a
   WebSocket (not built now).
2. **A session lives while its OVI is held.** Holders: its windows, and references (a remote viewer, later VI Server's
   Open VI Reference). When the last holder goes while it runs, the service aborts the Run and the OVI leaves memory,
   as LabVIEW does. While another holder keeps it, it runs with no window, and opening the OVI (File ▸ Open, Recent
   Files) attaches its windows to the same session.
3. **Closing windows as LabVIEW does:** the Front Panel (X, Ctrl+W, File ▸ Close) closes both windows of its OVI; the
   Block Diagram closes only itself (*amended 2026-12-18, stage c2: it stays hidden, as before; see "How it is built
   (stage c)"*).
4. **Quitting as LabVIEW does:** with OVIs running, "Abort Running VIs" with its list and Quit / Cancel (Cancel leaves
   them running); with unsaved changes, "Save changes? (Exit)" with Save / Don't Save / Cancel. Texts written anew
   (CLAUDE.md rule 3).
5. **No Run without an owner:** every session is the service's, so every one can be aborted, and the wasmtime orphan
   of today cannot happen.
6. The engines, the protocol of DT-113 §1 and the run client are unchanged; what moves is where the client lives.

### Before building

Tests on the virtual host (DT-061 §6) for: the order of events to every viewer; an Abort in every gap (before the
first event, while a viewer attaches, after the end); an engine that dies; viewers that attach and detach in mid-Run;
the last holder leaving mid-Run (the Run aborted, the OVI unloaded) and a reference keeping it alive. Then the hand
trial of the window cases on both engines, by a Mistral worker (decision 1 of `.claude/mistral/notes.md`).

### How it is built (stage b, 2026-12-18)

- `core/runtime/run-service.mjs`: the OVIs in memory by key, each with its holders, its viewers and one run client
  (DT-126 §8) created at its first Run. `open(key, { onEvent })` holds an OVI and gives the operations of a Run and
  `close()`; `inMemory()` lists them (Exit's list of running OVIs); `closeAll()` is Quit. Any viewer may run, abort,
  answer or debug, not only the one that pressed Run; a second Run while one is in progress is refused.
- `core/runtime/run-record.mjs`: what a viewer that attaches in mid-Run needs (indicators' last values, controls,
  Property Node changes, charts' writes, the questions that wait, where the debugger holds it). It outlives the Run,
  as a VI in memory keeps its indicators, and goes when the OVI leaves memory (reopened, it is idle with i = 0).
- Besides the engine's messages a viewer gets `{ session }` first, `{ runStarted }` (the BroadcastChannel's
  `ejecutando`), `{ answered: id }` (the first answer to a question wins; the others take it down) and
  `{ controlesEscritos }` for a control another viewer changed.
- `core/runtime/run-service-port.mjs`: one holder per message port, speaking DT-113 §1's messages plus
  `{ orden: "close" }`; the port's own close lets go too, so a crashed window leaves no Run without an owner.
- The run process (amendment of 2026-12-18), the same day: `editor/electron/run-host.mjs` holds the service in the
  engine process (`io-process.mjs`), on the engine the editor was started with (`SOLDER_ENGINE`, given by the main
  process); the main process's `holdInRunService(key)` (`instrument-io-process.mjs`) gives a port that holds an OVI
  there. Both engines are reached through `editor/electron/session-thread-connection.mjs`, a session thread of
  `engine-session.mjs`, which the window's wasmtime relay and the contract test now share; its sessions are numbered
  from 1 000 000 000 so they never meet the windows' own while both paths live.
- Not yet: the windows as viewers (stage c); until then no window asks for that port and the editor runs as before.

### How it is built (stage c, decided 2026-12-18)

Accepted by the developer on 2026-12-18 ("Sí, empieza (c1)"), to three points the main session found reading the
editor before building:

1. **The main process holds every OVI in memory; windows are viewers.** A page that reloads, or moves between the
   docked view and its own window, closes its port: had it been the only holder, the Run would be aborted. So the main
   process holds one port per OVI in its registry for as long as the OVI is in memory (LabVIEW's VI in memory, as the
   registry already is), and lets it go when the OVI leaves memory: closing the Front Panel takes it out of the registry,
   and that release, not a page's port, aborts a Run nothing else holds. A deferred subOVI (DT-102) stays held while it
   stays in memory. The main process's port is a holder that does not view (`{ runHolder, view: false }`), so no event
   is sent to it. Each window attaches its own viewer port; it holds too, which changes nothing while the main process
   holds. If the run process ends, the main process holds every OVI again in the new one and the windows attach again.
2. **The service's key is the registry's id of the OVI**, not its path: an untitled OVI's key changes when it is saved,
   and the state between Runs (run-worker.mjs, by `clave`) would be lost; the id stays while the OVI is in memory and is
   new when it is opened again, which is the identity of a VI in memory. The main process gives a window the port of
   its own entry; a window never names the key.
3. **The Front Panel answers the Run's questions** (`dialogo`, `archivo`, `panel`) and tells the main process the Run's
   hierarchy for the reservation of subOVIs (DT-102); the Block Diagram only shows the Run. Two windows answering would
   put two system dialogs up, which no code can take down. With §3 a Block Diagram never lives without its Front Panel,
   so a window that has questions always answers them. **Open:** a Run held only by a reference (no window) has no one
   to answer; decided when references are built.

Stages: (c1) the windows as viewers on both engines, the window's own engine and the BroadcastChannel relay of the Run
removed; (c2) closing as LabVIEW does (§3, the modified running OVI of "Open"); (c3) quitting (§4).

(c1) built on 2026-12-18: `editor/electron/run-holds.mjs` (the main process's holds, `test/editor/run-holds.test.mjs`),
`run:attach` and `editor/src/window/run-viewer.mjs` (a window's operations reach the engine as the run client's, and
one attached in mid-Run takes the Run in as the engine's messages: `test/editor/run-viewer.test.mjs`), a holder that
does not view (`test/core/run-service.test.mjs`). Tried in the editor under Xvfb on both engines by a Mistral worker
(`.claude/mistral/runs/2026-12-18-run-viewers-trial/`): Run, Stop and Abort from either window, the debugger from the
Block Diagram seen in both, ten Runs in a row, no engine thread left per Run. **Unverified:** a Run's file dialog
shown once (no example OVI has one), a window attached in mid-Run in the editor, the run process ending in mid-Run.

(c2) decided and built on 2026-12-18. **§3 amended** (accepted by the developer, "Si", to the main session's
proposal): the Block Diagram's close keeps hiding it. §3 asked for a real close for two reasons, the BroadcastChannel
relay and the hidden page that owned a Run, and (c1) removed both: no page owns a Run. Hidden or closed looks the same
as LabVIEW to the user; hidden, Ctrl+E shows it at once with its scroll, selection and probes, where a new page would
flash for 100–300 ms and lose them. The cost is the hidden page's memory, tens of MB per OVI whose diagram was closed;
reopen this if that is ever measured to matter. The rest of §3 already held after (c1): closing the Front Panel of a
modified running OVI asks "Save changes before closing?" while the Run goes on in the run process; Cancel leaves both;
Don't Save closes the windows, the main process lets go of the OVI and the service aborts its Run. Added: the run
service tells a holder that does not view `{ running }` each time the OVI starts or stops running
(`run-service.mjs` `onRunning`), so the main process knows which OVIs run (`run-holds.mjs` `running()`, for (c3)'s
"Abort Running VIs" list too), and the Front Panel's title while it runs drops "Front Panel" and the asterisk
(`ovi-registry.mjs` `windowTitle`), in the window and in the Window menu. **Unverified:** the Block Diagram's title
while it runs, and an OVI in a project while it runs (both kept as they were); Save in the close dialog of a running
OVI (never pressed in LabVIEW). Tried under Xvfb on wasmtime by a Mistral worker
(`.claude/mistral/runs/2026-12-18-run-close-trial/`): the titles, the Block Diagram closed and shown again in Run
mode, the save dialog with the Run going on, Cancel, Don't Save (the file untouched, the session thread gone), an
unmodified close. **Unverified:** the same on V8, two OVIs running, the window manager's X button (none under Xvfb).

(c3) built on 2026-12-18, §4 as measured: File ▸ Exit asks "Abort Running OVIs" (the running top-level OVIs as the
run service last said, `run-holds.mjs` `running()`; Quit / Cancel) before any save question, and Quit is only a step;
then every modified item that leaves memory, the open OVIs created last first, the deferred subOVIs and the projects,
in one "Save changes? (Exit)" sequence that can answer for the rest; a Cancel anywhere ends the Exit with every Run
alive, and the application quits, which ends the run process and its Runs, only after the last answer
(`editor/electron/exit-flow.mjs`, `test/editor/exit-flow.test.mjs`). The apply-to-all questions of Close All, Close
Project and Exit are one module now (`save-questions.mjs`, `test/editor/save-questions.test.mjs`), and the box counts
every affected item as LabVIEW does (it said one fewer) and is shown only on the first question, with the affected
items listed under its text. **Unverified** (never pressed in LabVIEW): whether Save writes at once or after the last
answer (here at once, so a later Cancel leaves it saved); whether the Run counts on behind "Save changes? (Exit)" (here
it does); Quit as the default button; the order of the items (consistent with the one measured).
Tried under Xvfb on both engines by a Mistral worker (`.claude/mistral/runs/2026-12-18-exit-trial/`): Abort first with
only the running OVIs listed, the Run going on behind it, Cancel, Quit then the save questions, their Cancel, one
dialog for two OVIs (the box checked, N = 2, the list), unchecked then Cancel on the second, Don't Save - All quitting
with the files untouched, no question when nothing is modified or running, one dialog for a repeated Ctrl+Q.

(d) tried by hand on 2026-12-19, under Xvfb on both engines, by three Mistral workers
(`.claude/mistral/runs/2026-12-19-dt134d-{v8-windows,attach-kill-threads,wasmtime-dialog-exit}/`):
- (c2)'s cases on V8, as on wasmtime: the titles while running ("A.ovi" in the window and the Window menu, back after
  STOP), the Block Diagram closed and shown again in Run mode, a modified running OVI's close (the save question with
  the Run going on behind it; Cancel keeps both; Don't Save closes both, ends the Run, the file's hash unchanged), an
  unmodified close with no question. Two OVIs running on both engines: closing one ends only its Run, its session's
  threads go (104 → 75 on wasmtime, 76 → 47 on V8), the other runs on.
- A window attached in mid-Run: a reload of either page (CDP `Page.reload`) and the docked view switched on and off
  while it runs; after each the windows show the same Run and Abort or STOP from them ends it, on both engines.
- The run process killed (`kill -9`) in mid-Run: one warning ("The OVI stopped with an error." / "The process that
  runs OVIs ended."), both windows out of Run mode, a new run process started; the next Run and a newly opened OVI
  run, on both engines.
- Threads over ten open/run/close cycles per engine (STOP then close, and close while running): constant (74 ↔ 103
  on wasmtime, 47 ↔ 76 on V8). The ~29 extra threads are the `WorkerThread`s of one OVI's engine session, made at its
  first Run, kept while the OVI is in memory (STOP or Abort leaves them) and gone when it leaves: a pool per OVI in
  memory, not a leak. The "28 threads left after an OVI left memory" of (c1)'s trial did not reproduce.
- A Run's file dialog (Open/Create/Replace File unwired, on both engines): one chooser, from either window.
- File ▸ Exit on V8 with A running and modified and B running: "Abort Running OVIs" lists both; Cancel keeps both
  Runs; Quit then the save question for A only; its Cancel keeps everything; Don't Save quits with the files untouched.
- **Found, not fixed:** a Run pressed on the Block Diagram that asks the user something drawn in the page (the
  automatic error dialog, DT-043 §3: error 43 after the chooser's Cancel) draws it in the Front Panel's page, since
  only the Front Panel answers (stage c §3); with the Block Diagram in front the user sees no dialog and the Run looks
  hung until the Front Panel is raised. Before (c1) the window that pressed Run drew it. The developer's choice
  (2026-12-19): measure first what LabVIEW does (whether the panel comes forward, where its dialog appears) and decide
  then. The system dialogs (file chooser, save questions) are windows of their own and are seen. *Fixed by [DT-137](#dt-137) the same day:
  the dialog is a window of its own and the automatic one brings the Block Diagram forward, as LabVIEW does.*
- Found in passing, not of DT-134: the editor's message boxes with no `buttons` show GTK's "Ok", where LabVIEW says
  "OK". **Unverified:** the window manager's X button (none under Xvfb); the Electron port's `close` event of a
  crashed page (a reload closes it cleanly).
- After the recap (2026-12-19) the developer parked §3b's next steps, the foreign library host in Rust and the bridged
  imports answered in Rust ("aparcamos el Rust, seguimos el orden de DT-105"); next is DT-105's first item not done,
  phase 1 step 1, stacked shift registers (plan §3b).

### Alternatives not taken

- The session in Electron's main process: one engine that blocks freezes every window of the application.
- The session in a hidden window: a page kept only to hold state, and Chromium slows the timers of pages not shown.
- Keeping the Run in the launching window and only ending the orphan: a patch; the Run's life would stay tied to a
  page, and DT-127 §7's viewer and the remote viewer would never exist.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| The last holder leaving aborts the Run; a reference keeps it alive with no window | `test/core/run-service.test.mjs` on the virtual host | Verified |
| Every viewer sees the same events in the same order; one that attaches in mid-Run gets the Run as it stands | `test/core/run-service.test.mjs` | Verified |
| An Abort in every gap (while the engine is created, after the end), an engine that dies or cannot start, Quit waits for every engine | `test/core/run-service.test.mjs` | Verified |
| A window whose port closes without a word (a crash) lets go of its OVI | `test/core/run-service.test.mjs`, over a fake port | Verified; the Electron port's `close` event unverified |
| No engine thread or process is left after a session ends | `test/end-to-end/run-host.test.mjs` counts the session threads on both engines (Node); thread counts over ten cycles per engine in stage (d)'s hand trial (Electron) | Verified under Node; measured by hand in Electron on 2026-12-19 (constant) |
| A real Run on V8 and on wasmtime: two windows see it, the last one closing aborts it, a reference keeps it going | `test/end-to-end/run-host.test.mjs` | Verified |
| The window cases in the editor (closing, two OVIs, a page reloaded or the docked view switched in mid-Run, the run process killed, Exit) on both engines | stage (d)'s hand trial, `.claude/mistral/runs/2026-12-19-dt134d-*` | Measured by hand on 2026-12-19; a Block Diagram's Run's in-page dialog hidden in the Front Panel: **open** |

### Open

- Measured on 2026-12-18 with no reference held (`labview-captures/reports/2026-12-18-window-close-labview-3.md`),
  for stage (c) to build; LabVIEW's behavior, which §3 and §4 follow:
  - **Closing the Front Panel of a modified running VI** (X or Ctrl+W) does not abort it at once: a modal "save
    changes before closing" dialog (Save / Don't Save / Cancel) comes up and the Run goes on behind it. Cancel leaves
    the window and the Run untouched; Don't Save aborts the Run and takes the VI out of memory, the edit lost. The
    Save / Defer Decision / Cancel dialog of the first measurement belonged to the held reference.
  - **Exit with a modified running VI:** "Abort Running VIs" first (Quit / Cancel; Cancel leaves it running). Quit is
    only a step: "Save changes? (Exit)" follows, and its Cancel cancels the whole Exit with the Run still alive.
    Nothing is aborted or unloaded until every save question is answered; Don't Save then quits.
  - **Several modified VIs on Exit:** one save dialog with an "apply the same action to the remaining items" checkbox,
    checked by default (Save - All / Don't Save - All), and the list of affected items; unchecked, one dialog per item,
    and a Cancel at any of them cancels the Exit with nothing applied.
  - While a VI runs, its title loses "Front Panel" and the " *"; the modified state stays.
- Still not measured: the Save answers (never pressed on scratch VIs), whether the Run counts on behind "Save changes?
  (Exit)", and what "List unsaved changes…" shows.

### Amendment of 2026-12-18: the run process, and foreign libraries in a host of their own

Accepted by the developer on 2026-12-18 ("escribe la enmienda de DT-134"), to be put to the test as soon as there are
means (the measurements below). §1 said "a run service in its own process" but not which one, nor where native code
lives. Asked of four advisors with no context and one neutral brief (two Opus subagents, two GLM 5.3 workers,
`.claude/mistral/runs/2026-12-18-hosting-opinion-glm-{a,b}/`); all four chose this layout. The brief was written by
the main session and described every option, so the agreement is weighed by the facts below, not by the vote.

**Why.** Solder runs two kinds of native code. Its **own** (wasmtime, its VISA in Rust, files, the globals store) is
written and tested here, in a memory-safe language. **Foreign** code (the libraries a Call Library Function Node loads
with `libloading` and `libffi`, `native/solder-io/src/library.rs`, and vendor drivers such as `nicaiu.dll`) can write
through a bad pointer, which ends the whole process with nothing to catch it, or hang in a call no thread can be taken
out of. Facts that decide it:

- [DT-080](#dt-080) §2 promised that a fault in a library ends only the I/O process, which is restarted, and the node
  gives 1097. Since [DT-114](#dt-114) §8 put the wasmtime sessions in that same process, **that promise is not kept
  today**: a crashing library ends every wasmtime Run with it. Putting the run service there too (option A) would
  make it end every Run of every engine.
- A library call that hangs can be ended only by ending its process. In a host of its own, Abort can do it; LabVIEW
  cannot, and a crashing DLL takes all of LabVIEW down. For a bench left running for days this is the difference
  between one Run failing and the bench stopping.
- The globals store is one per process and shared by every Run ([DT-116](#dt-116) §4), and Solder's VISA keeps one
  resource manager for every Run: the Runs and Solder's own native code belong in one process.
- A library call already crosses a message port as copied bytes (`core/runtime/io-protocol.mjs`, `callLibrary`;
  `engine-session.mjs` serves it over a `MessageChannel`), and nothing a library is given points into a module's
  memory: another process makes that hop longer, not a new kind of boundary. The handle table of [DT-088](#dt-088) §4
  lives where the libraries are loaded, so it moves with them and no handle crosses processes.

**Decision.**

1. **The run process.** Today's engine process (`editor/electron/io-process.mjs`, DT-065, DT-114 §8) becomes the run
   process: the run service of §1, both engines (V8 runs there through `engine-session.mjs`, which can already run it),
   and Solder's own native code (VISA, files, globals). DT-134 §1's "own process" is this one; no relay process is
   added between the service and its engines.
2. **The foreign library host.** The Call Library Function Node's libraries, the handle table and memory bridge of
   DT-088 §4, and any vendor driver go to a separate process: a small **Rust executable**, not an Electron process, so
   that the standalone Runtime of [DT-103](#dt-103) starts the same host. It is reached over the I/O port protocol. When
   it dies, every Run waiting on it gets 1097 (DT-080 §2) and so does every later call of a Run that used a library
   (what the library kept between calls is gone); the next call starts a new host; the other Runs and the editor go
   on. Abort of a Run whose library call does not return ends the host, as the abort of last resort ends an engine.
3. **One host shared by every library**, as LabVIEW loads every library into one process and some vendors' libraries
   share state between them. A host per library (or an "isolate" setting per node) is added only when a real case asks
   for it: with one host, a faulty library also takes down the state of every other one (a DAQmx task, say).
4. **Two steps, in this order.** First the run process (this is what is left of stage b); then the library host, as a
   plan step of its own, after the measurements below. The run process is still a single point of failure for Solder's
   own code: the windows survive its end, say which Runs ended, and start a new one (stage c).

**Timing in data acquisition** (reasoning, **unverified** until measured). The host adds one hop to each call of a
foreign library, estimated at tens of microseconds. Hardware-timed acquisition reads many samples per call and its
timing is the board's clock: not affected. Software-timed single-point reads already carry the operating system's
jitter, about a millisecond on Windows: not affected in practice. Hardware-timed single-point control loops at 1 to
10 kHz are the one sensitive case (100 µs a turn at 10 kHz); NI runs them on LabVIEW Real-Time or FPGA, not on desktop
Windows, and Solder's own drivers in Rust ([DT-076](#dt-076)) live in the run process with no hop (those with nodes of
their own; `nilvaiu` goes to the host, amendment of 2026-12-21 §8). Should it ever
matter, the fix is a ring of shared memory between the two processes for the stream of samples, not the library back
in the run process.

**To measure** before step 2 is built: the round trip of a call to a trivial library in the same process and in
another, with its jitter, on Windows and Linux; a DAQmx Read of 1000 samples in a loop through each layout; whether the
`lvrt.dll` bridge of DT-088 §4 behaves the same in a second executable; how an Electron `utilityProcess` reports its
end on Windows.

*Measured on Linux on 2026-12-21* (Ubuntu 26.04, kernel 7.0, Xeon E5-2683 v3, 28 threads, Node 26.15, idle machine;
throwaway benches, not kept: a Rust executable over `solder-io`'s `LibraryCaller` calling libc's `abs`, 100 000 calls
after 2 000 to warm up, three runs; and an OVI whose For Loop calls libm's `cos` through the node, 5 100 calls minus
100). Times are one call's round trip:

| Layout | p50 | p99 | p99.9 | max |
|--------|-----|-----|-------|-----|
| libffi in the calling thread (the floor) | 0.6–0.9 µs | 0.8–1 µs | 1–12 µs | 21–55 µs |
| another thread of the same process (a channel each way) | 18–21 µs | 24–29 µs | 32–41 µs | 106–307 µs |
| another process, over a Unix socket | 17–23 µs | 23–34 µs | 30–41 µs | 123–163 µs |
| another process, 8 000 bytes back (a Read of 1 000 DBL) | 30–36 µs | 54–60 µs | 68–72 µs | 136–146 µs |
| today: the addon's `callLibrary` from Node (release build) | 134 µs | 167 µs | 2.7 ms | 8.5 ms |
| today: the same, debug build (what `npm test` and the CLI load) | 214 µs | 258 µs | 2.5–2.8 ms | 7.8–8.9 ms |
| today: inside a Run, the node in a loop (debug build) | ≈ 200 µs on wasmtime, ≈ 230–270 µs on V8 (mean) | | | |

What it says: **another process costs what another thread costs**, since both are waking a thread that sleeps; the
call itself is under a microsecond. Every layout here hands the call to an I/O thread already (the clump parks), so
the host adds a few microseconds over today's hop, not tens. Today's path costs ten times the host's, nearly all of it
in the bridge to JavaScript (a promise answered from libuv's pool, Buffers made for every argument), with spikes of
milliseconds; answering `io.call_library` in Rust (step 4 of phase 0) removes it. A Read of 1 000 samples adds the
copy of its bytes, about 15 µs. The estimate above holds on Linux: **hardware-timed single-point loops at 1 to 10 kHz
are no worse off with the host than today, and better off.** The `lvrt` bridge of DT-088 §4 works in an executable that
is not Node: `native/solder-io/tests/handle_library.rs` (18 tests) and `native/nilvaiu/tests/facade.rs` (14) install
it in a plain Rust test binary, green on 2026-12-21.
*Measured on Windows on 2026-12-21* (the Windows 11 VM: QEMU, 8 virtual processors of the same Xeon, Rust 1.100.1
MSVC; the same bench with `msvcrt.dll`'s `abs` and a named pipe, byte mode and synchronous, in place of the socket;
run by a Mistral worker, `.claude/mistral/runs/2026-12-21-win-library-host-measure/`, and one run repeated by the
main session with the same result):

| Layout | p50 | p99 | p99.9 | max |
|--------|-----|-----|-------|-----|
| libffi in the calling thread | 2.2–3.1 µs | 5–13 µs | 14–16 µs | 34–463 µs |
| another thread of the same process | 44–51 µs | 117–170 µs | 173–211 µs | 2.8–6.8 ms |
| another process, over a named pipe | 56–70 µs | 146–171 µs | 213–217 µs | 6.3–6.7 ms |
| another process, 8 000 bytes back | 67–68 µs | 168–171 µs | 231–237 µs | 6.4–7.5 ms |

The same shape as Linux, about three times slower, in a virtual machine: another process costs a little more than
another thread (≈ 10–20 µs at the median, nothing at the 99th percentile), and both carry the VM's spikes of ~6–7 ms
(unverified whether a real Windows machine has them). Today's path through JavaScript was not measured on Windows. The
`lvrt` bridge works from a plain Rust executable on Windows too: `handle_library.rs` (19 tests) and `facade.rs` (14)
green in the VM; the bridge is loaded by its full path as `lvrt.dll`, and a library linked against `lvrt.dll`
resolves its memory functions to that loaded module.
*How an Electron `utilityProcess` reports its end on Windows* (the same VM and worker, Electron 45.8.2, one child per
case, headless; the log read in the VM by the main session). This is the run process's end (§1), which the editor
watches through the child's `exit` event (`editor/electron/instrument-io-process.mjs`); the library host is a Rust
executable and is watched by the run process instead.

| How the child ends | `exit` event | `app`'s `child-process-gone` |
|--------------------|--------------|------------------------------|
| its script returns | **never**: the child stays alive (its ports keep it up) | none |
| `process.exit(0)` | code 0 | none within 10 s |
| `process.exit(3)` | code 3 | `reason "crashed"`, `exitCode 3`, 7 ms later |
| `process.crash()` | code 4294930435 | `reason "crashed"`, `exitCode -36861`, within 1 ms |
| an access violation in native code | code 4294930435 | the same |
| `child.kill()` from the parent, running or hung in a loop | code 0, within 5 ms | none within 10 s |

What it means for the design: the `exit` event comes in every case, within milliseconds, so it is enough to know the
run process ended, as the editor does now; **a kill reads exactly like a clean exit (code 0)**, so the main process must
remember that it killed the process itself (Abort's last resort) to tell that from a crash; any other nonzero code is a
crash. The code of a crash, 0xFFFF7003, is what Electron's crash reporter leaves with no crash server running (stderr:
"not connected"); with one, it may differ (unverified). An access violation in plain Node exits with 0xC0000005.
**Still to measure:** a DAQmx Read through NI's own
`nicaiu.dll` (a board or NI's simulated devices; the 8 000-byte row stands for it); the round trip on a real Windows
machine, not a VM.

**Targets for removing the bridges** (accepted by the developer on 2026-12-21: "vamos a quitar los puentes y a ver si
mejoramos suficiente"). DT-136's step 3 is done when, on wasmtime, an idle machine:

1. **A Call Library Function Node's call** (through the host, inside a Run): median ≤ 30 µs on Linux and ≤ 60 µs on a
   real Windows machine; 99.9th percentile ≤ 250 µs; **no call over 1 ms**. The spikes are what spoil a loop, so the
   last two weigh more than the median. Why these: a software-timed loop at 1 kHz has 1 000 µs a turn, and a Read of
   many samples is not affected; a 10 kHz single-point loop is out of reach on desktop Windows for LabVIEW too, and its
   answer would be the ring of shared memory above, not the library back in the run process.
2. **The panel's writes** (Value, the Property Node): no slower than LabVIEW, measured as 10 000 Value writes, ≈ 3.2 s
   in LabVIEW (DT-127, "Why"). Solder took 16–18 s on wasmtime and 8–9 s on V8 on 2026-12-09, before DT-127 moved the
   panel into the Run; not measured since.
3. **The dialogs, the debugger and the file requests:** the import's own round trip under 1 ms; they wait for a person
   or a disk, so only a delay a person would notice counts.

They are checked by a bench in `scripts/` (not in `npm test`: a test on the wall clock fails under load, rule 6), run
when each part of step 3 is closed and before each release, on Linux and on a real Windows machine besides the VM.
Missing a target leads first to how a waiting thread is woken (a short spin before it sleeps, say), before the
architecture is reopened. LabVIEW's own cost for the same library call is not measured (asked and put off by the
developer on 2026-12-21).

**Open.** Callbacks from a library into the diagram and Interface to Data (DT-080 §6) need a way back across
processes; whether LabVIEW users pass a raw pointer from one library to another (it works within one host, not across
two) is not known.

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A crashing library ends only the host; the calling Run gets 1097, the others go on | `native/solder-library-host/tests/host.rs`: a library that writes nowhere, called from two Runs | Holds on Linux and Windows (2026-12-22), where a host is used: not the editor's Runs yet |
| The extra hop costs tens of microseconds | The round-trip measurement above | **Measured** (2026-12-21: Linux 17–23 µs, the same as a hop between threads; the Windows VM 56–70 µs, 10–20 µs over one) |

### Amendment of 2026-12-21: how the foreign library host is built

Accepted by the developer on 2026-12-21 ("si la dos es la mejor solución y la más segura en cuanto a aislamiento,
dale"), after the measurements above, an honest comparison with the other layouts, and a measurement in LabVIEW of a
VISA session handed to a library. It fills in §2 of the amendment of 2026-12-18 and corrects one sentence of it.

**Why this layout and not another.** Three were weighed. (A) The libraries inside the run process, as today and as in
LabVIEW: the fastest (1–3 µs a call) and the simplest, but a library that faults ends every Run and one that hangs
cannot be aborted. (B) Inside, catching the fault with signal handlers or SEH: no isolation, since the process is left
corrupt. (C) A host process of its own: real isolation, Abort works, a bench left running for days survives a bad
library, at ~20–60 µs a call and a copy of the data; the same answer Windows gives with its COM surrogate
(`dllhost.exe`) for foreign DLLs. (C) is kept for the desktop. Its limits, accepted: targets without processes
(WAMR, DT-126) cannot use it, hence point 1; a large array is always copied (a ring of shared memory if a measured case
asks for it); a library's callbacks into the diagram (DT-080 §6) need a way back, hence point 5.

1. **One request, any executor.** The call is a message that does not depend on how it travels. An **executor**
   answers it: the **host** (the desktop's, by default) or **in the process** (for targets with no processes, and
   nowhere else unless a measured case asks for it). The browser has none. The rest of Solder sees only the message. Until the
   host is built, the desktop uses the in-process executor too ([DT-136](#dt-136), amendment of 2026-12-21).
2. **The node's computing inside the module** ([DT-120](#dt-120), as VISA in [DT-128](#dt-128) and the files in
   [DT-125](#dt-125)): reading the parameters, laying them out as C expects (numbers, the four string formats, arrays,
   handles, DAQ tasks), the error in and out, the empty path, and writing the outputs back move from
   `core/runtime/call-library.mjs` into the runtime library (`native/solder-library`, compiled to wasm), once for every
   engine. One import is left, `io.library_request(record)`. The module writes the request **already encoded as it
   travels**, and reads the answer as it comes:

   ```
   CALL    library (u16 length, bytes) · function (u16, bytes) · return kind (u8) · flags (u8: UI thread)
           · argument count (u16) · each argument: kind (u8: i8…f64, buffer, handle, handle pointer, task) · length (u32) · bytes
   ANSWER  status (i32: 0, or LabVIEW's 7, 12, 15, 1097) · the returned bytes · each argument's bytes after the call
   ```

   So the run process copies bytes between the memory and the connection and understands nothing of the call.
3. **The host, `native/solder-library-host`**, a Rust executable (not an Electron process, so the Runtime of
   [DT-103](#dt-103) starts the same one): `solder-io`'s library caller (libffi), the handle table and `lvrt` bridge of
   [DT-088](#dt-088) §4, the DAQ task records of [DT-087](#dt-087), all moved out of the run process. A small crate shared
   by both ends holds the frames: a length first, the kind, the body; a handshake with the protocol's version. The run
   process's native code starts the host at the first library call (wasmtime's import and V8's, through the addon, use
   the same Rust client).
4. **One connection per calling thread, no extra hop.** Each I/O thread of the run process ([DT-128](#dt-128) §2) that
   calls a library opens its own connection, served in the host by a thread of its own that makes the call itself: one
   wake each way, the layout measured above. Run in UI thread calls go over one connection served by the host's one UI
   thread (which pumps the window messages of Windows between calls, for a library that opens a window).
5. **Requests back, over the same connection** (the developer's choice of 2026-12-21, option (ii)). While a call is out,
   the I/O thread that made it waits on its connection, so it can answer a request the host sends back before the call's
   answer and go on waiting. Measured in LabVIEW (`labview-captures/reports/2026-12-21-clfn-visa-session.md`): a VISA
   wire into a U32 or I32 parameter by value gives the library NI-VISA's real `ViSession`, which `viGetAttribute` of
   `visa64.dll` accepts. So a vendor's driver may use the diagram's session; Solder's VISA sessions **stay in the run
   process** and a bridge named `visa64.dll`/`visa32.dll` in the host (as `lvrt.dll` is) would send each of its calls
   back. A faulting library then never closes an instrument's session. The frame kind for a request back is in the
   protocol from the start; the VISA bridge is built when a real driver needs it, and until then a VISA wire into a
   library's parameter is refused with the reason said (DT-035). Callbacks into the diagram use the same way back, later.
   Rejected: Solder's VISA in the host (a faulting library would close every instrument's session of every Run).
6. **Nobody else may talk to the host**, since it calls any function it is told to. On Linux a Unix socket in a folder
   of the user's with mode 0700; on Windows a named pipe whose ACL names only the current user, first instance only,
   remote clients refused. In both, a random token given to the host on its standard input (never on its command line,
   which other users can read) and required in the handshake.
7. **Its life.** The host ends with the run process (Linux `PR_SET_PDEATHSIG`; Windows a job object that kills on
   close), so none is left behind. Its end is seen as the end of every connection: each call out gets 1097. Every host
   has a generation; a Run that used a library of a generation that ended gets 1097 on its later calls without calling
   (what the library kept is gone, §2 of the amendment of 2026-12-18), and the next Run's first call starts a new host.
   An Abort whose Run has a call that does not return ends the host after the Abort's grace, as the kill of last resort
   ends an engine; the main process remembers it killed it, since a kill reads as a clean exit (measured above for a
   `utilityProcess`; for the host's own executable, to be checked).
8. **Correction.** "Solder's own drivers in Rust live in the run process with no hop" (the amendment of 2026-12-18,
   timing) holds for the drivers with nodes of their own (VISA, serial). **`nilvaiu`**, Solder's DAQ driver reached
   through Call Library Function Nodes as `nicaiu` ([DT-087](#dt-087)), **goes to the host like any library**: one rule,
   the handles and task records in one place, ~20 µs a call that a Read of many samples does not notice.

*As built on 2026-12-22 ([DT-145](#dt-145), "The libraries' process"), where it differs:* (§3) the frames are
`solder-link`'s, the screen's too. (§5) No request back is defined yet: an unknown kind of message can be added with the
VISA bridge, and raises the protocol's version. (§7) `PR_SET_PDEATHSIG` is not used: it fires when the *thread* that started
the host ends, and an I/O thread ends after 30 s idle. The host watches its standard input, whose end is the end of the run
process on either system; it then lets the libraries close what they hold for half a second, or ends at once if one is in a
call. There is no generation number: each Run keeps the host it called first. (§4) (§4) Since step 8 of
DT-145 there is no connection for the UI thread: a call that wants it is handed to it inside the host. (§7) There is no job object: the
host's own watch over its input is enough, and a job would end it before its libraries close what they hold.

**Stages.** (a) The host, the protocol and the client, with Rust tests of a library that faults, one that hangs, a
kill, two Runs and the token refused, on Linux and Windows. (b) The node's computing inside the module and
`io.library_request` answered on wasmtime and through the addon on V8; `core/runtime/call-library.mjs` keeps only the
forwarding. Today's tests of the node, of handles and of the DAQ wrappers pass unchanged on both engines. (c) The bench
of the targets above in `scripts/`, and a trial in the editor with the DAQ wrappers over `nilvaiu`.

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| A VISA wire into a U32 by value gives a library NI-VISA's real session | `labview-captures/reports/2026-12-21-clfn-visa-session.md` | **Measured** in LabVIEW (2026-12-21) |
| Only the user's own processes holding the token reach the host | `native/solder-library-host/tests/host.rs`: a wrong token and a short one | Holds for the token on Linux (2026-12-22); another user and a remote pipe client **unverified** |
| The host never outlives the run process | `host.rs`: its input closed, idle and in a call that does not return | Holds on Linux (2026-12-22); on Windows tried by hand, with the application closed |
| A request back is answered while the call is out | A test library that calls back during its call | **Unverified** (not built) |

## DT-135

**Solder's code is written in TypeScript, in its erasable subset only: type annotations that can be deleted, never
syntax that has to be transformed into other JavaScript (`enum`, `namespace`, parameter properties). Nothing is built
to run it: Node and Electron's Node run `.ts` as they find it, and the `solder://` scheme deletes the types of what it
serves to the windows. TypeScript only checks, in strict mode, inside `npm test`. Files move from `.mjs` to `.ts` one
at a time, the core's model first, and a file that has moved never goes back.**

- **Status:** **Accepted** on 2026-12-19 by the developer ("Sí, acéptalo"), as the main session proposed it the same
  day at the developer's request ("redacta el DT con .ts erasable"). **Step 4.1 built on 2026-12-19**: from then on
  new files are `.ts`; **step 4.2 (`core/model`) built the same day**; **step 4.3 (`core/compiler`) built on
  2026-12-20**; the moves of steps 4.4 and 4.5 are not done. DT-134's messages moved from step 4.3 to step 4.4 on
  2026-12-20 by the developer ("Si pásalo al punto 4.4"): both their ends are in `core/runtime` and `editor/`. Amends [DT-039](#dt-039) (the core is written in JavaScript:
  it is written in TypeScript, and still runs with no step between the source and the engine) and extends
  [DT-093](#dt-093) §2 (`tsc --checkJs` over `core/`, non-strict, with a ratchet).
- **Why:** DT-093 §2's check finds little, because it has almost nothing to check: measured on 2026-12-19 at `b8871b5`,
  `core/` carries 27 JSDoc tags for about 20,000 lines and `editor/` 12 for about 36,000, so TypeScript infers `any`
  nearly everywhere. Turned strict over `core/` it gives about 4,600 errors: 3,704 parameters with no type (TS7006),
  and 136 properties that do not exist on the type TypeScript inferred (TS2339), some of which may be real faults (not
  read one by one). `editor/`, not checked today, gives 324 errors without strict mode. Three things make types worth
  more here than in most projects:
  1. the compiler's data (nodes, wires, terminals, LabVIEW's types) are tagged shapes; the types DT-093 §3 brings
     (clusters, type definitions, time stamp, waveform, variant) each widen them, and a discriminated union makes the
     compiler fail where a case or a renamed property was missed, not an OVI months later;
  2. the code is written by models ([Mistral workers](../../.claude/mistral/), Sonnet subagents): types are the
     contract they cannot step around, and a reviewer reads signatures instead of running;
  3. [DT-134](#dt-134) put the Runs in their own process: the messages between the run process, the engines and the
     windows are where a shape most easily drifts between its two ends, and one type shared by both ends stops it.
- **What types do not catch:** the wrong results found in the audit of 2026-11-16 (a value kept by reference and
  rewritten, state shared between threads of the pool, an `i32` narrower than it should be, an instruction of
  WebAssembly that traps) are all `number` to TypeScript. The property tests and the adversarial reading stay the net
  for those; this decision is not one.
- **Where the platforms go** (measured on 2026-12-19 in this repository's machine; what Node and TypeScript intend is
  from their documentation, as known by the main session, unverified against releases after mid-2026):
  - Node runs `.ts` by default by deleting its types, and refuses what would need transforming: on Node 26.15.0, and on
    Electron 45.7.0's Node 24.23.0, `process.features.typescript` is `"strip"`, a `.ts` with types runs, and one with an
    `enum` fails with `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`. Electron 45.7.0's main process starts from a `main.ts` that
    imports another `.ts`. Node never checks types and never reads `tsconfig.json`; imports name the `.ts` file.
  - TypeScript follows it: `erasableSyntaxOnly` refuses what Node cannot delete, `allowImportingTsExtensions` lets
    imports name `.ts`. TypeScript 7, the compiler rewritten in Go and already pinned here, only has to check.
  - A browser runs no TypeScript. TC39's *Type Annotations* proposal (types a JavaScript engine would ignore) has been
    at stage 1 since 2022; should it ever land, it would accept the erasable subset and nothing more. So the erasable
    subset is where Node, TypeScript and, if it comes, the language itself meet.
- **Alternatives not taken:**
  - *A build* (`tsc`, esbuild, Vite): the whole of TypeScript, but a step between the source and what runs, its
    configuration and its source maps, and the code that runs is not the code written. Erasable TypeScript gives up only
    `enum`, `namespace` and parameter properties, which a union of literals, a module and a plain field replace.
  - *Strict JSDoc over `.mjs`* (DT-093 §2, carried on): no step either, but the types live in comments, where
    generics, discriminated unions and `satisfies` are awkward, and with almost no JSDoc today they would all have to
    be written anyway, in the worse notation.
  - *Node's `--experimental-transform-types`*: the whole syntax, but experimental and not Node's default.
  - *Bun or Deno*, which run the whole of TypeScript: they are not the engines Solder runs on (DT-114).

### Decision

1. **The language.** New code and every file that moves are `.ts` (`.mts` is not used: the package is `"type":
   "module"`). Only erasable syntax: no `enum` (a union of string literals, or an object `as const` with its type
   derived), no `namespace` (a module), no parameter properties, no decorators. Types are imported with
   `import type`. `any` is written only with a comment saying why (Clean Code: say why, not what).
2. **The check.** `tsconfig.json` has `strict`, `noEmit`, `erasableSyntaxOnly`, `verbatimModuleSyntax`,
   `allowImportingTsExtensions` and `module`/`moduleResolution` `nodenext`, over `core/`, `editor/` and `cli/`, with
   the DOM's types for the windows' code. TypeScript stays pinned in `devDependencies` and runs inside `npm test`
   (`test/core/typecheck.test.mjs`): every `.ts` file has no error under strict mode; the `.mjs` files keep DT-093 §2's
   non-strict ratchet until they move.
3. **Running it, with no build.**
   - The CLI, the tests, Electron's main process and the run process (an Electron `utilityProcess`, DT-134) load `.ts`
     through Node's own type stripping. That a `utilityProcess` does is **unverified** and is tried first.
   - The windows are Chromium: the `solder://` handler (`editor/electron/main.mjs`) deletes the types of every `.ts` it
     serves and serves it as `text/javascript`. Node's stripping puts spaces where the types were, so every line and
     column of the code the window runs is the one written and no source map is needed (checked on 2026-12-19: same
     length, same positions). The same path serves the packaged editor and the development one.
   - Node 26 still marks `module.stripTypeScriptTypes` experimental (it warns when called). The handler calls it in one
     function of its own; if Node changes or drops it, that function moves to `amaro`, the package Node uses inside,
     pinned, and nothing else changes.
4. **Order of moving**, each step with the whole suite green and the `.wat` of every OVI of the repository the same
   before and after (as DT-093 §2's split did), since moving a file must change no code that runs:
   1. the infrastructure: `tsconfig.json`, the handler, the test runner's patterns, a `.ts` loaded in each process;
      *built 2026-12-19:* DT-093's non-strict check of the `.mjs` moved to `tsconfig.checkjs.json`, its ratchet
      unchanged (29 errors under TypeScript 7.1.2 as under 7.0.2); the test runner needed no change, since tests stay
      `.mjs`; `@types/node` 24, the Node of Electron 45, pinned with TypeScript 7.1.2; the editor's packages leave
      `tsconfig.json` out. A finding on the way: an Electron main process that waits with a top-level `await` for
      `app.whenReady()` never gets ready, since Electron fires it only after the main module has finished loading,
      `.ts` or `.mjs` alike; Solder's main process does not, and a new `.ts` one must not either;
   2. `core/model`, whose types everything else imports; *built 2026-12-19:* every file moved with `git mv`, the
      model's shapes as types in `core/model/graph-shapes.ts` and `core/model/catalog-shapes.ts`, LabVIEW's types a
      discriminated union in `types.ts`, `any` only on JSON not yet checked, each with a comment; `qvi-format` renamed
      `ovi-format.ts`, its `ErrorQvi` and `QviFile` `ErrorOvi` and `OviFile` (DT-094: old `.qvi` files still open). The ratchet of the
      `.mjs` now counts only `.mjs` files (it also checks, not strict, the `.ts` they import) and imports `.ts`
      (`allowImportingTsExtensions`); the compiler and the runtime gained 7 errors on it from the model's types being
      exact (a Case's `marcos` is a list, a Case tunnel's a number; `Value` is wider than what they take), none a wrong
      result, left to step 4.3. One wrong result found: Split Number and Join Numbers threw on an enum, fixed with a
      test (the enum is its U16, as `representacion` takes it; unverified in LabVIEW);
   3. `core/compiler`, taking DT-093 §3's new types as discriminated unions as they come; *built 2026-12-20*: every file moved with `git mv` and typed strict, the shapes of a
      compilation in `compiler-shapes.ts` and `ovi-compilation.ts` (the parts that `compileOVI` mixes in each export
      its interface, `OviCompilation` their intersection), a body of WebAssembly in `stackless-tree.ts` a discriminated
      union of structures, branches and instructions. No new type of LabVIEW came, so none of DT-093 §3's. Where a
      value could be missing the code now throws a clear error instead of emitting an invalid module or a TypeError
      (an opcode built from text goes through `opcode()`, a scalar's WebAssembly type through `valueTypeOf`, an array's
      or a cluster's layout through `arrayTypeOf` and `clusterLayout`); none was reached by a test, and the emitted
      code is the same. Three files over DT-089's size were split rather than let grow: the scheduler's memory map and
      tables into `scheduler-layout.ts`, the body's tree and its liveness into `stackless-tree.ts`, the runtime
      library's shapes into `library-shapes.ts`; `test/core/compiler-limits.test.mjs`'s ratchet was lowered to the
      sizes left;
   4. `core/runtime` and `cli/`, and DT-134's messages as one module of types both ends import (moved here from step 3
      on 2026-12-20: both its ends are in `core/runtime` and `editor/`);
   5. `editor/`, file by file when a task touches it (the Boy Scout rule, rule 9): no separate move of the whole editor.
   Tests may stay `.mjs`; they import `.ts` like any other module.
5. **Words of the repository.** Once accepted, `CLAUDE.md` ("Everything is JavaScript"), `AGENTS.md`, the editor's
   `CLAUDE.md` and Solder's contract for Mistral workers say TypeScript, erasable, and DT-039 gets a line saying it is
   amended here.

### How it is verified

| Statement | Mechanism | Status |
|-----------|-----------|--------|
| Node and Electron's Node run `.ts`, a worker thread included | `test/core/typescript-loading.test.mjs`, which `npm test` runs under Node and under Electron's binary as Node | **Verified** (2026-12-19) |
| Electron's main process, a `utilityProcess` and a Node worker thread start from `.ts`, in a folder and from an `app.asar` as the packages carry them | `test/end-to-end/typescript-processes.test.mjs` (folder); the `app.asar` by hand, packed with `@electron/asar` | **Verified** (2026-12-19) in a folder; from an `app.asar` measured by hand, on Linux; on Windows **unverified** |
| A window runs a `.ts` served with its types deleted, imports another and starts a Web Worker from one, and an error thrown in it names the line written | `test/end-to-end/typescript-processes.test.mjs` (a scheme serving through `typescript-source.mjs`, as `solder://` does; fails, each tried, with the stripping taken out); `test/editor/typescript-source.test.mjs` (lengths and columns kept) | **Verified** (2026-12-19). `main.mjs`'s own `solder://` branch for `.ts` is **unverified** in the running editor until the first `.ts` of `editor/src` |
| Every `.ts` file is free of errors under strict mode; `.mjs` files gain none | `test/core/typecheck.test.mjs` (fails, tried, with a wrong assignment in a Node `.ts` and in a window's) | **Verified** (2026-12-19) |
| Moving a file changes no code that runs | the whole suite, and the `.wat` of every OVI compared before and after | **Verified** for `core/model` (2026-12-19: the `.wat` of the 51 OVIs of the repository identical, the suite green) and `core/compiler` (2026-12-20: the `.wat` of the same 51 OVIs identical on one thread and on a pool of four, the suite green, 2,000 random diagrams of the property test); steps 4.4 and 4.5 to come |
| No non-erasable syntax enters | `erasableSyntaxOnly` in `test/core/typecheck.test.mjs` (fails, tried, with an `enum`); the stripping refuses such a file with an `ERR_` code (`test/editor/typescript-source.test.mjs`), which `main.mjs` answers with an error, not as missing | **Verified** (2026-12-19); `main.mjs`'s answer **unverified** in the running editor |

## DT-136

**The next work goes in this order: the dialog that 0.17.0-beta shows behind the Block Diagram, fixed in a 0.17.1;
step 4.3 of [DT-135](#dt-135) (`core/compiler` to TypeScript); the bridges to JavaScript removed, §3b's Rust steps
parked earlier the same day; the Event Structure, brought forward from phase 2 of [DT-105](#dt-105) in two stages;
then the Application Builder's basics ([DT-112](#dt-112), phase 1b). Stacked shift registers and the rest of phase 1 fill the gaps, as each release's
something new ([DT-129](#dt-129)).**

- **Status:** Accepted on 2026-12-19 by the developer ("vale, ese orden: diálogo, 4.3 y luego eventos … quiero los
  eventos porque me parece básico para desarrollar apps. Y app builder justo después. Por lo menos una opción ya"), on
  the main session's proposal of the same day; told that 1b needs an engine with no bridge left ([DT-113](#dt-113)),
  the developer put the bridges first ("primero quitamos los puentes"), after step 4.3 and before the events. Amends [DT-105](#dt-105)'s order (the Event Structure was phase 2,
  step 2, after phase 1), [DT-112](#dt-112) (the Application Builder's basics came right after phase 1) and the
  parking of §3b's Rust steps decided earlier the same day ("aparcamos el Rust, seguimos el orden de DT-105").
- **Step 3 built** on 2026-12-21: [DT-141](#dt-141), [DT-142](#dt-142), [DT-143](#dt-143), [DT-144](#dt-144). Step 4 is [DT-145](#dt-145), which
  brings step 6's foreign library host forward.
- **Why:** an application of acquisition and control answers its user through events: an Event Structure that takes
  the panel's events and a queue that hands the work to another loop (producer/consumer, Core 2's pattern). Queues are
  done ([DT-130](#dt-130)); without events an interface is a polling loop. The Event Structure's wait is the same
  machinery as a queue's (the scheduler parks it, [DT-128](#dt-128)), and its events come in through the run service
  and its viewers built in [DT-134](#dt-134), now tried by hand. An application is what the developer wants to deliver,
  hence the Application Builder right after. The fault comes first because DT-105 puts a released fault before the
  next step, and it lives in the same windows the events come through. Step 4.3 comes before the events so the
  Event Structure's compiler code is written typed from the start, instead of written in `.mjs` and moved again. The
  bridges come before the events so the Event Structure is built on the engine the applications will carry, with
  nothing of it answered only by the editor's JavaScript, and 1b follows the events with no engine work left.

### Decision

1. **The hidden dialog (0.17.1).** A Run started from the Block Diagram draws its automatic error dialog in the Front
   Panel, behind the diagram (DT-134, "(d)"). Which window LabVIEW brings forward is measured first, then fixed with a
   test that fails without the fix, and released as a PATCH ([DT-062](#dt-062)), with other small fixes if ready.
2. **Step 4.3 of DT-135**, `core/compiler` to TypeScript, as DT-135 describes it; no new feature touches
   `core/compiler` meanwhile.
3. **The bridges removed**, §3b's steps after 3b: foreign libraries (Call Library Function, the DAQ driver) in a Rust
   host process, once the round trip is measured; then the bridged imports answered in Rust (VISA, the Property Node,
   the dialogs, the debugger, the file requests), their JavaScript kept as the browser's host ([DT-126](#dt-126)).
   Done when the wasmtime engine answers every import without the editor.
4. **The Event Structure, in two stages**, each measured in LabVIEW before it is written (run-time behavior, look, the
   Edit Events dialog), with an architecture decision of its own before code: how an event travels from a viewer
   window through the run service to the structure that waits in the module, on wasmtime and V8, with several
   structures and threads (a test on the pool, property tests).
   - **Stage A:** static events of the panel's controls and the OVI (Value Change with OldVal and NewVal, the basic
     mouse and keyboard events, Panel Close?), Timeout, several events per case, the event data node, the Edit Events
     dialog. Milestone: a producer/consumer with events and enum or string messages, built in Solder and in LabVIEW.
   - **Stage B:** dynamic registration, user events and Flush Event Queue, after the references they need (phase 2,
     step 5); Variant (phase 2, step 3) right after stage A, so a queued message handler can carry data.
5. **Then the Application Builder's basics (1b)**, on the engine with no bridge left ([DT-113](#dt-113)). The
   developer wants "at least one option" soon: what the first build specification offers is decided in 1b's own DT,
   proposed to the developer before it is built.
6. **Stacked shift registers** and the rest of phase 1 go in as each release's something new (DT-129) when they fit.

### Amendment of 2026-12-21: what an application needs first, and 1b before the 31st

Accepted by the developer on 2026-12-21 ("Sí, cambia el orden"), after the host's design (DT-134, amendment of
2026-12-21) showed step 3 is large. The developer wants the Application Builder **before 2026-12-31**, and keeps the
bridges before it: "si vamos a tener que poner que muchas cosas necesarias no compilen a app no me vale" (a first
build that refuses OVIs using files, the Property Node or the error dialogs was proposed and turned down). Steps 3 to 5
become, in this order:

3. **The bridged imports an application needs, answered in Rust**: the error dialogs (`tiempo.error_automatico`,
   `tiempo.dialogo_error`), the file requests (`io.file_request`), the Property Node and the panel's draw
   (`io.property_node`, `io.panel_draw`), and Call Library (`io.call_library`) through DT-134's **in-process executor**,
   its computing moved into the module (DT-134, amendment of 2026-12-21, points 1 and 2). Each keeps its JavaScript as
   the browser's host. Done when a built application needs no JavaScript to answer any import its OVIs use, and the
   targets of DT-134 ("Targets for removing the bridges") hold for what is built.
4. **The Application Builder's basics (1b), before 2026-12-31**, with everything an application needs: the Solder
   Runtime's executable ([DT-103](#dt-103)) with its own Run driver in Rust and its window, the build specification, the
   packages. Its scope is decided in 1b's own DT, proposed to the developer first. The Runtime is the largest and least
   measured piece: if its DT shows it does not fit before the 31st, the developer is told that same day.
5. **The Event Structure**, as point 4 above (stage A, then Variant, then stage B).
6. **Left for after the Event Structure**, nothing an application needs: the debugger's imports (`dep`) answered in
   Rust (a built application is not debugged; the editor keeps its JavaScript meanwhile), and the foreign library
   **host** of DT-134 (the isolation). **Debt left until the host:** a library that faults ends every Run of the
   process, or the application, as it does today since [DT-114](#dt-114) §8.

Rough sizes given to the developer (unverified): the imports 5–7 days, 1b 4–6 days, against ten days to the 31st;
the parts with no asynchronous code (the builder's window, the packages, the Windows trials) go to Mistral workers
in parallel.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| The order is followed | The plan's §3b marks each step done in this order | Not checkable by a test; read at each step |
| A built application answers every import its OVIs use without JavaScript | 1b's tests: a built OVI with files, a Property Node, an error dialog and a library call, run by the Runtime | **Unverified** (not built) |

### Amendment of 2026-12-24: back to phase 1

Decided by the developer ("ya habia un plan que llevamos tiempo saltandonoslo a la torera"; then "sí, apúntalo en el plan"). Steps 1 to 5 are done, but for the 72
hours of [DT-145](#dt-145)'s step 10, the Event Structure's stage B and the editor on the Rust host. **Point 6 was not kept: nothing of phase 1 went in after
2026-12-03.** So phase 1 of [DT-105](#dt-105) goes on now, in its order, with nothing in between but a fault reported in an issue. What is left of this decision
(the editor on the Rust host, the debugger's imports in Rust, the slow loop with unwired error outs, the look of an application's window, building for another
system) comes after phase 1. The releases it is split into are in the plan, at the top of §3b.

## DT-137

**A Run's error dialogs (the automatic one and Simple Error Handler's) are windows of their own, opened by the main
process over the OVI's windows, as LabVIEW's are: centred on the work area, modal over the OVI's windows; the
automatic one brings the Block Diagram forward first. The Front Panel still hears the question and passes the answer
back to the Run.**

- **Status:** Accepted on 2026-12-19 by the developer ("sí, ventana propia con su DT"), on the main session's proposal
  of the same day, against a patch that drew the dialog in the Block Diagram's page. Amends [DT-043](#dt-043) §3 (where
  the dialog is drawn) and closes what [DT-134](#dt-134) left found and not fixed after stage (d). Step 1 of
  [DT-136](#dt-136); released in 0.17.1-beta.
- **Why:** 0.17.0-beta drew the dialog as HTML inside the Front Panel's page, the one window that answers a Run's
  questions since DT-134 stage c §3. A Run pressed on the Block Diagram then waited on a dialog hidden behind it and
  looked hung. Measured in LabVIEW on 2026-12-19 (labview-captures/reports/2026-12-19-error-dialog-window.md, by window
  enumeration): the dialog is a top-level window of its own (class `LVDChild`, empty title, the program's icon and ×),
  owned by the application's hidden frame like the VI's windows, not topmost; centred on the work area (rect
  466,254,814,499 on a 1280 × 752 work area); modal (clicks on the Front Panel and the Block Diagram are refused). The
  automatic dialog raises the Block Diagram above the Front Panel, even when Run was pressed on the panel, and the
  Block Diagram stays in front after Continue or Stop; a minimized Front Panel stays minimized. Simple Error Handler's
  dialog is the same kind of window but raises nothing.
- **The pattern:** the one a Run's file dialogs and confirmations already follow ([DT-067](#dt-067)): the page that
  answers for the Run asks the main process, which owns the windows, and passes the answer back. Drawing it in a page
  ties a window-manager matter (which window is on top, what is modal) to one page; any page could be hidden or
  docked behind another. Considered and not taken: drawing it in the Block Diagram's page as a patch (not a window,
  not centred on the screen, not modal over the other window); the main process as a viewer of each Run, hearing the
  questions itself instead of the Front Panel. That is the shape a Run with no window at all will need (the Solder
  Runtime, [DT-103](#dt-103)); when it comes, every question of the Run moves there together, file dialogs included,
  not this one alone.

### Decision

1. **A window of its own.** `editor/electron/run-error-dialogs.ts` opens `run-error-dialog.html` in a `BrowserWindow`
   with the system's frame and no title, not resizable, modal over its parent. The page draws the dialog
   (`editor/src/run-error-dialog/error-dialog-view.ts`, the HTML that was `window-view.mjs`'s `dialogoError`, without
   the title bar it drew for itself) and tells the main process the size it drew at; the window takes that content
   size, is centred on the work area of the screen its parent is on, and only then shows.
2. **What comes forward.** The automatic dialog shows and focuses the Block Diagram first when it is open (not closed,
   which hides it, and not minimized; docked, its tab is shown even when the Front Panel's was in front, as a window
   behind is raised) and is modal over it; Simple Error Handler's is over the OVI's window that has the focus, else the Front
   Panel. The OVI's other window is disabled while the dialog is up (an Electron modal window blocks only its parent);
   docked, both pages share the dock, which the modal window already blocks. After the answer its parent has the
   focus, so the Block Diagram stays in front after the automatic dialog.
3. **The answer.** The Front Panel hears the question as before (DT-134 stage c §3), asks the main process
   (`run:error-dialog`) and gives the button pressed to the Run. Enter presses the button with the focus, the default
   one at first. One dialog at a time per OVI: a second question waits for the first. The same question asked again
   (a Front Panel reloaded in mid-Run hears the pending questions again) gets the window already open. When the Run
   ends or is aborted (the run service says the OVI stopped), its dialogs close unanswered.
4. **Closing it.** The title-bar × is enabled; closing the window (×, Esc, Alt+F4) answers Stop for the automatic
   dialog and Continue for Simple Error Handler's (measured the same day: "Closing it" in the report). The page's
   client area is 332 px wide, LabVIEW's (348 with its frame); the height follows the text.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| The automatic dialog raises the Block Diagram, is modal over both windows, centred on the work area, and leaves the Block Diagram focused | `test/editor/run-error-dialogs.test.mjs` (shown failing with the raise and the disabling removed) | Tested |
| Simple Error Handler's raises nothing | the same file | Tested |
| One dialog at a time per OVI; a repeated question reuses the window; a Run that ended closes it unanswered | the same file | Tested |
| Closing it answers Stop (automatic) or Continue (Simple Error Handler) | the same file | Tested |
| The dialog's text and buttons | `test/end-to-end/error-cluster.test.mjs` | Tested |
| The window on screen, on both engines, floating and docked | hand trial under Xvfb, `.claude/mistral/runs/2026-12-19-dt137-*` | Tried by hand on 2026-12-19 |
| Multi-monitor placement (the parent's screen; LabVIEW's unmeasured), a hidden or closed Block Diagram, the other OVIs' windows while it is up | — | Unverified |

## DT-138

**LabVIEW is measured by default in LabVIEW 2026 Q3 Community for Linux, in an Ubuntu 24.04 container on the
development machine; the Windows virtual machine is started only for what depends on Windows.**

- **Status:** Accepted on 2026-12-20 by the developer ("me parece que nos puede valer linux también para esto, se ve
  muy parecido", then "sí, escríbelo"), on the main session's proposal of the same day. Amends where
  [`capturing-labview.md`](../reference/capturing-labview.md) and the `labview` skill measure: until now, always in the
  Windows 11 virtual machine.
- **Why:** since the development machine lost its SSD, the virtual machine runs from a hard disk and starving the rest
  of the machine to run it gives trouble; the SSD will take a while to arrive. NI publishes LabVIEW 2026 Q3 Community
  for Linux (version 26.3.3), and on 2026-12-20 it was installed, activated and run there. Compared the same day (the
  start window, the Front Panel and Block Diagram of the shipped example `Comparison/Max and Min.vi`, against captures
  of the virtual machine): what LabVIEW draws itself is the same on both systems (the toolbar's icons, terminals,
  wires and their colours, nodes, free labels, the panel's grid, the menus, the layout of the windows). What differs is
  what each system draws: the frame of the system-style numeric controls, the font and its metrics, and the windows'
  title bars and borders (none at all under Xvfb, which has no window manager).
- **Why a container:** NI ships packages for Ubuntu 22.04 and 24.04 only; the development machine runs 26.04. A
  24.04 container measures on a system NI supports, so an odd result is LabVIEW's and not a mix of libraries; it keeps
  NI's repository, services, Wine and .NET out of the host; it can be rebuilt by a script and frozen in a snapshot, so
  no host update changes the LabVIEW being measured. Considered and not taken: installing the 24.04 package directly on
  the 26.04 host (unsupported, and its dependencies may break with an update of the host).

### Decision

1. **Where.** [`scripts/labview-linux.sh`](../../scripts/labview-linux.sh) builds a distrobox `labview` (Ubuntu
   24.04 with systemd, rootless podman) with its own home in `~/.local/share/labview-box/home`, installs
   `ni-labview-2026-community` from NI's repository, starts LabVIEW on the desktop or on the virtual display `:77`
   (Xvfb, 1920 × 1080), and saves snapshots (`snapshot`: the image by podman and the home as a tarball, because the
   activation is a file of the home, `natinst/.config/LabVIEW-2026/.lvce.2026.lc`). The script carries what NI's
   packages lack, each measured on 2026-12-20: `desktop-file-utils`, `libglu1-mesa` and `libnss3` are not declared;
   the box has no browser, so its `xdg-open` asks the desktop's OpenURI portal to open a page, which Community's
   activation needs (an OAuth sign-in at auth.ni.com that returns to LabVIEW at `127.0.0.1:23520`).
2. **What is measured in Linux:** everything by default. Behaviour (numeric results, format strings, files, the
   order of execution, errors), building and running VIs, and the look of what LabVIEW draws itself: icons, terminals,
   wires, nodes, structures, menus and their items, dialogs and their layout, palettes.
3. **What is measured in the Windows virtual machine:** what each system draws or only Windows has. The system-style
   controls and indicators, font metrics (text widths that size labels, controls and nodes), title bars and window
   borders, and ActiveX, .NET and the parts of DAQmx that Linux lacks.
4. **Every measurement says where it was taken** (the report's header: Linux or Windows). When a measurement in Linux
   disagrees with what is already built from Windows, Windows wins, and the case is measured in Windows before
   anything changes.
5. **The tools follow.** labview-mcp talks to LabVIEW through ActiveX and its desk server through PowerShell, neither
   of which exists in Linux. It gains a way that works on both systems: a server VI over TCP that runs its orders
   through VI Server and VI Scripting, built in that project's own sessions. In Linux the screen is driven with
   `xdotool` and captured with ImageMagick on `:77`, as Solder's editor already is under Xvfb. The `labview` skill and
   `capturing-labview.md` say how once the tools exist; until then a capture in Linux is done by hand from the main
   session's brief.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| The script builds a box where LabVIEW installs, starts and is activated | A run of `scripts/labview-linux.sh` from a clean machine | Tried by hand on 2026-12-20 (install, activation, start on the desktop and on `:77`); the dependencies added after the first run, not yet in one clean run |
| What LabVIEW draws itself is the same in Linux and Windows; system controls, fonts and window frames differ | Captures compared side by side | Compared on 2026-12-20 on one start window and one example VI, the Windows side from older captures of other VIs; unverified across the rest of LabVIEW |

## DT-139

**Solder is inspired by LabVIEW, not a clone of it. Every public text says so, and says that LabVIEW is a trademark
of National Instruments and that Solder is not affiliated with NI.**

- **Status:** Accepted on 2026-12-20 by the developer ("ahora es inspirado no clonado por tema legal"). Amends the
  wording of [DT-035](#dt-035) and of the repository's rule 1 (`CLAUDE.md`).
- **Why:** a legal matter, the developer's own call: calling Solder a clone of a commercial product invites trouble
  that "inspired by" does not. [Rule 3](../../CLAUDE.md) already keeps NI's bitmaps and texts out of the repository;
  this decision is about how Solder describes itself.

### Decision

1. **Public texts** say "inspired by LabVIEW", never "clone", "clones" or "cloned": `README.md`, `ROADMAP.md`,
   `CONTRIBUTING.md`, `docs/README.md`, `package.json` (the description and the package's synopsis), the site, the
   release notes, and the program's own texts. `README.md` says that LabVIEW is a trademark of National Instruments
   and that Solder is not affiliated with or endorsed by NI.
2. **The rest of the documentation** (specifications, design, plans) is reworded when it is touched, as the code's
   Spanish is translated (`CLAUDE.md`, "Language"); the CHANGELOG's released entries are history and stay as written.
3. **The way of working does not change with the word:** a LabVIEW user's habits keep working in Solder, behaviour is
   measured in LabVIEW and never written from memory (rule 2), and what is not done yet is shown greyed out and says
   why. How closely the windows, palettes and names follow LabVIEW's from now on, and whether the legal reason asks
   for more than the word, is not decided here: it is proposed to the developer in a DT of its own when they bring it.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| No public text calls Solder a clone | `grep -i -E '\bclon(e\|es\|ed)\b'` over the files of §1 | Checked by hand on 2026-12-20 |

## DT-140

**An OVI written as text will be saved as `.tovi` (*text OVI*). `.sdt` is no longer reserved, and `.ovt` is kept for
OVI templates.**

- **Status:** Accepted on 2026-12-21 by the developer, who asked for it ("al igual que cambiamos sdg por ovi hay que
  buscar algo para sdt como tovi o algo así"). Amends [DT-094](#dt-094) §5 and, through it, [DT-051](#dt-051) §2.
- **Why:** `.sdt` was the last name left of DT-051's `sd` family after [DT-094](#dt-094) gave the files LabVIEW's names
  with Solder's letter. `.ovt`, which DT-094 §5 noted as free, is the name that family gives LabVIEW's VI templates
  (`.vit` → `.ovt`, as `.vi` → `.ovi`), so taking it for text would make it read as "OVI template". LabVIEW has no
  textual VI, so there is no LabVIEW name to follow; `.tovi` says what the file is and keeps the word OVI
  ([DT-071](#dt-071)).
- **Checked:** `.tovi` is not in shared-mime-info (2026-12-21, Ubuntu 26.04); its uses on other systems are
  unverified. That LabVIEW 2026 Q3 still saves VI templates as `.vit` is from memory and **unverified**: measured
  before `.ovt` is used.

### Decision

1. **`.tovi`** is the extension of an OVI written as text, the textual twin of `.ovi`. Nothing reads or writes it
   yet: a `.tovi` is not an OVI file to the editor or the CLI until the language exists.
2. **`.sdt` is released.** It was never written by any version, so nothing has to keep opening it.
3. **`.ovt` stays free for OVI templates**, should Solder make them as LabVIEW's `.vit`; that is decided, with a
   measurement, when templates come.
4. **The language itself is not decided here**: its semantics, its syntax, its name and when it is made. The
   candidates compared on 2026-12-21 (Python, a typed subset of Python, a Verilog-like HDL, a synchronous dataflow
   language such as Lustre) are in [`docs/ideas/textual-language.md`](../ideas/textual-language.md).

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| A `.tovi` or `.sdt` is not taken for an OVI file | "the three extensions name an OVI file…" in `test/editor/ovi-paths.test.mjs` | **Built** (2026-12-21) |
| `.tovi` collides with no known type | shared-mime-info on Ubuntu 26.04 | Checked by hand on 2026-12-21; other systems unverified |
| LabVIEW 2026 Q3 names VI templates `.vit` | a measurement in LabVIEW for Linux | **Unverified** |

## DT-141

**The error dialogs are computed inside the module, and the host only shows them: automatic error handling and the
Simple Error Handler decide the error, compose its message and write their outputs in the runtime library; one import,
`io.dialog_request`, asks the host to show a dialog and answers which button was pressed. The texts of the error codes
have one source, from which both the runtime library and the editor are built.**

- **Status:** Accepted on 2026-12-21 by the developer ("Sí, apruébalo"), on the main session's proposal of the same
  day. First of the imports an application needs ([DT-136](#dt-136), amendment of 2026-12-21, step 3). Built on
  2026-12-21: `native/solder-library/src/error_message.rs` and `error_dialogs.rs`, `core/compiler/nodes/error-dialogs.ts`,
  `core/runtime/dialog-requests.mjs`; the texts' one source is `core/model/error-texts.ts`.
- **Why:** the two imports of today, `tiempo.error_automatico` and `tiempo.dialogo_error` (`core/runtime/runtime.mjs`),
  do in JavaScript much more than show a window: they read the error cluster, decide which error stands (error in's,
  or the one of the code and source), compose the message with the table of `core/runtime/error-codes.mjs`, write the
  Simple Error Handler's outputs, and only then ask the editor for the dialog. A built application runs on the Solder
  Runtime with no JavaScript ([DT-103](#dt-103)), so that computing would have to be written again in Rust and kept
  equal to the JavaScript. Inside the module it is written once and gives the same on V8, wasmtime and the Runtime:
  [DT-120](#dt-120)'s rule, as VISA ([DT-128](#dt-128)) and the files ([DT-125](#dt-125)) did. Rejected: porting the
  JavaScript to the Runtime as it is (two copies of the same computing).

### Decision

1. **Inside the module** (`native/solder-library`, compiled to wasm): automatic error handling reads the node's error
   out; the Simple Error Handler decides its error (error in, else its code and source, as today), composes the
   message, and writes error out, source out and message as today. Their behavior does not change: what DT-043 and
   [DT-137](#dt-137) measured stays.
2. **One import, `io.dialog_request(record)`**, parking its clump (DT-128 §2): the record says which dialog
   (automatic, or the Simple Error Handler's type), the error's code, source and composed message, and where the host
   writes the button pressed. The host shows the panel's last state before the dialog, as `walkPanel` does today.
   Automatic error handling's Stop ends the Run, as today.
3. **Each host answers it with little code**: the editor through today's windows of DT-137 (the run service and its
   viewers); the Solder Runtime through its own window, in Rust; the command line with no dialog, as today (an
   automatic error stops the Run; the Simple Error Handler does not wait).
4. **The texts of the error codes have one source**, a data file (DT-089: a table may pass 400 lines). The runtime
   library's table is generated from it when the library is built (`scripts/build-library.mjs`), and the editor reads
   the same file for its dialogs and Explain Error; `core/runtime/error-codes.mjs` keeps only how a message is laid
   out until that moves inside too. The texts stay Solder's own (rule 3).
5. The two old imports leave the host contract, whose version rises.

### Verification

| Claim | What fails when it breaks | Status |
|---|---|---|
| Automatic error handling and the Simple Error Handler behave as before, on V8 and wasmtime | Today's tests of both, unchanged, on both engines | **Unverified** (not built) |
| The message composed inside the module is the one of today, code by code | A test over every code of the table and an undefined one, against `error-codes.mjs`'s message | **Unverified** (not built) |
| The runtime library's table and the editor's never differ | Both read from one file; a test that the generated table matches it | **Unverified** (not built) |

## DT-142

**A file function's requests are of two kinds, and each has its own import: `io.file_request` for the disk, answered
by the Rust engine on wasmtime, and `io.file_dialog_request` for the questions to the user, answered by whoever has a
window.**

- **Status:** Accepted on 2026-12-21 by the developer ("si dale"), on the main session's proposal of the same day.
  Second of the imports an application needs ([DT-136](#dt-136), amendment of 2026-12-21, step 3). Built on 2026-12-21.
- **Why:** the file functions compute inside the module ([DT-125](#dt-125)) and their disk operations are Rust already
  (`solder-io`'s `FileManager`), but their one import mixed the disk (open, read, write, close, size, delete, name)
  with the user (Choose, the confirmations of Replace and Delete, File Dialog). The disk can be answered in Rust as VISA
  is ([DT-128](#dt-128)); the user needs a window, the editor's today and the Runtime's in 1b. One import for both
  would make the Rust engine hand half of its requests back to JavaScript, and in the Runtime there is no JavaScript to
  hand them to. Rejected: the engine answering the disk and passing the questions on through the bridge.

### The decision

1. **Two imports.** `io.file_request(record)`, capability "files", for requests 1–11 of
   `native/solder-library/src/file_record.rs`; `io.file_dialog_request(record)`, capability "dialogs", for 12–15. A
   host with no dialogs answers each question Cancel ([DT-067](#dt-067), amendment of 2026-10-29). The record is the
   same for both.
2. **A step says what it waits for:** 0 done, 1 the disk, 2 the user. The loop the compiler emits
   (`core/compiler/nodes/request-steps.ts`) calls the import of each; the functions that never ask the user (VISA, the
   error dialogs) never answer 2.
3. **The host writes no arrays.** Read Lines' answer comes as one block in a cell of the record of its own, each line
   its length (4 bytes, little-endian) and its bytes; the library makes the array of strings from it. So every disk
   answer is numbers and string blocks, which both hosts write the same way.
4. **The Rust engine answers `io.file_request`** (`native/solder-engine/src/native_files.rs`): it reads the request on
   the Run's thread, does it on an I/O thread through the process' one `FileManager` (shared with the addon's file
   functions, so a refnum names the same file in every Run of the process), and writes the answer through the Run's
   queue of finished operations ([DT-128](#dt-128) §2).
5. **A Run's files left open are closed when it ends**, as LabVIEW closes them (measured,
   labview-captures/reports/2026-10-28-file-io-gaps.md Q6): the engine keeps the refnums each Run opened and closes
   them when it forgets the Run; an Open that finishes after its Run has ended closes its file at once.
6. **The contract's version is 5.** V8, the browser and the editor answer both imports in JavaScript
   (`core/runtime/file-requests.mjs`).

### Verification

| Claim | What fails when it is broken | Status |
|---|---|---|
| Every file test gives the same on V8 and wasmtime | `test/core/file-io.test.mjs` and the file tests of `test/end-to-end` on both engines | Holds: 76 tests on both engines (2026-12-21) |
| A Run's open files are closed at its end, Abort included | a test in `test/core/file-io.test.mjs` | Holds: both tests fail on wasmtime with the close taken out (2026-12-21) |
| Read Lines' packed answer gives the array the editor gave | the Read Lines tests | Holds: the Read Lines tests on both engines (2026-12-21) |

## DT-143

**The Property Node runs inside the module. What it reads and writes of a control or an indicator is state in the Run's
memory, so its rows need no import at all; the attributes of a VISA session are asked over the import VISA already
has. `io.property_node` and `io.panel_draw` leave the host contract.**

- **Status:** Built on 2026-12-21 by the main session, under the developer's word to do everything up to the App Builder
  without stopping ("quiero que hagas todo de seguido del plan hasta poder hacer el appbuilder"). The design below was
  **not shown to the developer before it was built**: it is theirs to review. Third of the imports an application needs
  ([DT-136](#dt-136), amendment of 2026-12-21, step 3).
- **Amends** [DT-072](#dt-072) §5–6 (who runs the rows) and carries [DT-127](#dt-127) §1–2 to its end: the panel's state
  belongs to the Run, and a viewer gets the newest of each value, never every one.
- **Why:** the node was 200 lines of JavaScript that walked the rows, gave the defaults, composed the errors and spoke
  to VISA, over a model of the panel in JavaScript too. Answering the import in Rust would have kept that computing
  twice ([DT-120](#dt-120) §1), and there was nothing to ask: since DT-127 the Run owns the panel's state, so a row is a
  read or a write of memory. Rejected: a second copy of the panel's model in the Rust engine, called through the
  import.

### The decision

1. **The panel's state is in the module's memory** (`core/compiler/panel-state.ts`): for each object a Property Node or
   a control reference links, Visible, Label:Text, Position and Bounds, beside its record's Value and Disabled; for the
   panel, which object has the Key Focus and whether a panel is open. The host writes it as each Run starts
   (`core/runtime/panel-state.mjs`) from what the window hands it, Bounds included, which only the window can measure
   and nothing a Run does changes.
2. **The rows run in the runtime library** (`panel_property_node.rs`, `property_rows.rs`), at once and with no wait. A
   refnum is an index in a table of the module; Not A Refnum and any other number are 1055.
3. **What changed reaches the viewers through the panel's outbox** ([DT-126](#dt-126) §6), after the values, at each
   pass over the panel: the newest value of each property that changed, in the order of the properties. A write of what
   the object already shows is no change. Before, every write was a message, in the order written.
4. **A VISA session's rows** (`instr_property_node.rs`) run as steps between requests over `io.visa_request`
   ([DT-128](#dt-128)): the live session once, then one attribute at a time (requests 5 to 7). Both hosts answer them
   from their session's attributes. Resource Name and Resource Class need no request.
5. **`io.panel_draw` is removed.** No node has called it since DT-127; Synchronous Display and Get Panel Image will add
   the wait they need when they are built. The capability "panel" goes with it: the panel is in the memory.
6. **The contract's version is 6** (with [DT-144](#dt-144), the same day).

### Verification

| Claim | What fails when it is broken | Status |
|---|---|---|
| The rows behave as LabVIEW's, measured (errors, defaults, Ignore Errors, Key Focus, latches) | `test/core/property-node-run.test.mjs`, `property-node-value.test.mjs`, `control-reference-run.test.mjs` and the VISA tests | Holds on both engines (2026-12-21) |
| A Run starts from the window's state, not from what the last one left in memory | a test of two Runs in `property-node-run.test.mjs` | Holds: fails with the label's start taken out |
| Bounds is the size the window measured | the Position and Bounds test there; `test/editor/panel-changes.test.mjs` | Holds: fails with the width taken out |
| A value of any numeric type goes through unchanged, at its edges | the ten scalar tests there | Holds |
| Whether LabVIEW shows every one of several writes to a property in a row | — | **Unverified** |

**Found on the way and fixed:** the editor handed a Run the value an indicator shows only when a Local Variable read it,
so a Property Node reading an indicator's Value before anything wrote it got 0. The compiler already marked every
indicator the diagram reads; the editor now follows that mark (`run-values.mjs`).

## DT-144

**The Call Library Function Node is computed inside the module. One import, `io.library_request(record)`, carries the
call already encoded, and one executor in Rust makes it for both engines.**

- **Status:** Accepted on 2026-12-21 as points 1 and 2 of [DT-134](#dt-134)'s amendment of that day ("how the foreign
  library host is built"), with the in-process executor of [DT-136](#dt-136)'s; built the same day. This DT records what
  building it settled. The library **host** (the isolation) is still to be built, after the Event Structure.

### The decision

1. **Inside the module** (`native/solder-library/src/library_call.rs`, and `library_layout.rs` for the bytes alone): the
   error in, the path from the diagram, each parameter laid out as C expects, the encoded call, and the outputs from the
   answer. An array's elements are copied as they are, since the memory keeps them as C does.
2. **The message** (`native/solder-io/src/library_request.rs`) is the amendment's, with every answered value preceded by
   its length and nothing answered for an argument by value.
3. **One executor in the process**, shared by wasmtime's import (`native_library.rs`) and Node's addon
   (`libraryRequest`, forwarded by `core/runtime/library-requests.mjs`): the same loaded libraries, handles, task records
   and library UI thread.
4. **The add-ons' library folders are the process'** (`setLibraryFolders`): the search of [DT-087](#dt-087)'s amendment
   of 2026-11-13 §8 moved to Rust (`library.rs`, `locate`), since wasmtime's calls no longer pass through JavaScript. A
   name found once is not looked for on the disk again.
5. **A thread that has just made a call looks for the next one for 50 µs before it sleeps**, and a Run in UI thread call
   goes straight to that thread, with no I/O thread between. DT-134 asked for this first if a target was missed; it was
   (median 35 µs, and 65 µs on the UI thread).

### Measured

`scripts/bridge-targets.mjs`, wasmtime, optimized addon, the Linux machine of DT-134's measurements, 98 000 calls inside
a Run (2026-12-21, a handful of runs, on a machine in normal use):

| | Before (DT-134) | Now | Target |
|---|---|---|---|
| Median, any thread · UI thread | ≈ 200 µs (debug build) | 21–22 µs · 18–21 µs | ≤ 30 µs: **met** |
| 99.9th percentile | 2.7 ms (the addon alone) | 68–151 µs | ≤ 250 µs: **met** |
| Slowest | 8.5 ms (the addon alone) | 0.5–3.7 ms; 0 to 6 calls over 1 ms | none over 1 ms: **missed** |
| 10 000 Value writes | 16–18 s (2026-12-09, before DT-127) | 21–24 ms | ≈ 3.2 s: **met** |

**The missed one is JavaScript's garbage collector**, on the thread that still drives a Run's turns: in the run traced with
`--trace-gc` the four calls over a millisecond match four marks of V8's collector, by their number and spacing. They fall
on whichever measurement runs first. No bridge is left to remove
there: they went with the Rust host ([DT-145](#dt-145), "The Rust host", 2026-12-22). On V8, which has no target, the median is 48 µs.

### Verification

| Claim | What fails when it is broken | Status |
|---|---|---|
| Numbers, the four string formats, arrays, handles, null handles and tasks go and come back as before | the node's tests, `call-library-handles-run.test.mjs`, the DAQ plugin's and tasks' tests, unchanged but for the ones that looked at the compiler's metadata | Holds on both engines (2026-12-21) |
| The layouts of a string's and an array's block, padding, short and absurd blocks | the Rust tests of `library_layout.rs`, which replace `call-library-handles.test.mjs` | Holds |
| An empty path calls nothing | the path tests of `call-library-run.test.mjs` | Holds: they fail with the check taken out |
| A message cut anywhere is refused, never read past its end | the Rust tests of `library_request.rs` | Holds |
| A fault in a library's code is error 1097 | the test with an I/O process that ends | Holds on V8 in the editor's process layout; **on wasmtime a fault ends the process**, as before, until the host |
| The same on Windows, and the ≤ 60 µs target there | — | **Unverified**: the Windows addon is not rebuilt |

## DT-145

**The Application Builder's basics (phase 1b): an OVI becomes a folder with an application that runs with no Solder
editor, Node or Electron installed. The OVI and its runtime stay in WebAssembly; around them, three processes of ours in
Rust: the one that runs the module on wasmtime, the screen, and the one that loads other makers' libraries.**

- **Status:** Accepted on 2026-12-21 by the developer, choice by choice, after a discussion of the same day: the
  screen, the processes and the folder chosen among options; the behavior at closing and after a failure, LabVIEW's; the
  editor on the same Rust host with wasmtime ("sí, apruebo, déjalo escrito en el DT-145"). Steps 1 to 6, 8 and 9 of its
  "Order" are built (2026-12-22).
  When the module becomes native code was left open and decided the next day (§5). The whole first version is wanted, not a part ("quiero el
  appbuilder version uno completo").
- **Amends** [DT-103](#dt-103) §1 and §4 (one executable that is server and window at once becomes a folder with three
  processes; the web server stays for later), [DT-133](#dt-133) §4 (its open point: the window is the system's web
  engine), [DT-134](#dt-134) and [DT-136](#dt-136) (the libraries' process comes with the first application, not after
  the Event Structure). Makes [DT-112](#dt-112) §1 concrete and applies [DT-126](#dt-126) §3 and §6.
- **Why:** the application is the main software of a test bench: it runs for days, on machines with no network, for
  10 to 20 years, and its security office asks what is inside and who patches it. The developer's worry about Chromium
  is its security and its patches. Asked on 2026-12-21, with the same neutral brief: five studies by Claude subagents
  with no context, and GLM 5.3 and Mistral Large 4 (`.claude/mistral/runs/2026-12-21-arch-app-builder-*`, two rounds;
  local). GLM first chose a native screen (Slint) and withdrew it. All ended in the shape below; it is agreement among
  models, not evidence.

### The decision

1. **What runs is WebAssembly, the same module everywhere.** The diagram, the runtime library, the scheduler and the
   panel's state are inside it ([DT-120](#dt-120), [DT-126](#dt-126) §6). Outside is only a **host**, as small as it can
   be: it makes the memory, starts the threads, answers the imports and carries bytes. There is one per world, as DT-126
   §3 says: JavaScript for the browser's engine, kept for good for the web applications; Rust for wasmtime.
2. **The host does not open the panel's messages.** The Rust host hands the outbox's block to the screen as the module
   wrote it, and the screen reads it with the JavaScript that a web application will use (`panel-outbox-reader.mjs`), so
   that reading is written once. What the operator does goes back the same way, to the inbox the module checks
   ([DT-127](#dt-127) §5).
3. **Three processes**, one application to whoever uses it:

   | Process | Holds | When it fails |
   |---|---|---|
   | Run | wasmtime, the module, our own I/O in Rust (VISA, files) | the application ends, as a LabVIEW application would |
   | Screen | the panel, the error and file dialogs | it is opened again and is given the whole state; the Run goes on |
   | Libraries | the `.dll`/`.so` a Call Library Function Node names | the call is error 1097; the Run goes on |

   The libraries' process is DT-134's foreign library host (amendment of 2026-12-21), brought forward: measured on Linux,
   a call there costs what one in another thread does (17–23 µs against 18–21).
4. **The screen is the system's web engine**, showing the editor's own panel ([DT-103](#dt-103) §3): WebView2 on Windows,
   WebKitGTK on Linux. Microsoft and the distribution patch it, not Solder; on a machine with no network the customer's
   IT brings the updates in (WebView2 has an offline installer). Only the application's own files, no network, no
   navigation, no developer tools, a strict Content Security Policy, and a value never becomes HTML. The messages carry
   data and never HTML, so that a native screen could take its place if a customer forbids web engines.
   Rejected: Chromium packed inside (its patches would be ours; a CEF long-term branch lives about 9 months), and a
   native screen now (months, and a second panel to keep equal for ever, since the editor and the web applications draw
   HTML).
   On Linux: Ubuntu 24.04 and 26.04 first. Red Hat Enterprise Linux 10 no longer has WebKitGTK.
5. **The module becomes native code as the application opens.** wasmtime never interprets: it compiles the module before
   running it, with the sandbox in the code it makes. This was left open on 2026-12-21, since a chain of 500 additions
   took 2.9 s and 2000 in 40 branches over 20 s, until the cause was found. *Decided 2026-12-22, by the measurement the
   developer was told would decide it:* the cause was the debugger's hooks ([DT-047](#dt-047)), a stop after every node
   that saved and restored every live value. An application is compiled without them, with *Allow debugging* off, and
   then compiles in milliseconds (below), so the folder carries the `.wasm` and no compiled file: nothing in it is
   native code that wasmtime has not checked, and the engine of an old application is patched by replacing it.
   In the editor the hooks are needed, and their code was changed (`core/compiler/stackless.ts`,
   `stackless-debugging.ts`): a function that allows debugging has a version with no trace of them, which runs while
   nobody debugs, and one with them that keeps its locals in memory, with nothing to save at a stop.

   | wasmtime 48.0.12, optimized, Linux | Before | Now, debugging allowed | An application |
   |---|---|---|---|
   | Oven Controller | 0.18 s | 63 ms | 15 ms |
   | 500 additions in a chain | 2.9 s | 0.24 s | 11 ms |
   | 2000 additions in 40 branches | over 20 s, stopped | 1 s | 24 ms |
   | 200 library calls in a chain | 0.24 s | 0.25 s | 0.24 s |

   The speed of a compute loop did not change on either engine. LabVIEW too builds an application with
   debugging off unless asked (measured 2026-12-22 on Linux).
6. **What is delivered is a folder**: our executables, the module, the panel, the libraries, and a manifest with its
   version, the hash of each file and the components inside. The parts can be signed, inspected and replaced one by one.
   An installer around it comes later.
7. **What the application does when its window is closed, or when it is opened after a failure, is what LabVIEW's does.**
   It is not for the language to invent it: a program that wants to ask first, to resume or to keep a log does it in its
   diagram. Measured so far, in LabVIEW's development environment only: closing the Front Panel of a running top-level VI
   aborts it ([DT-134](#dt-134)). **To be measured before it is built: a built LabVIEW application**, closed while it
   runs, and opened again after it was killed. Asking before closing is the Event Structure's (Panel Close?).
   Proposed on the way and withdrawn: a question at closing, a notice after a failure and an automatic log of the test.
8. **The editor runs its OVIs on the same Rust host when its engine is wasmtime**, and on the JavaScript host when it is
   V8: what is tried in the editor is what is delivered, for the desktop as for the web. The same end-to-end programs run
   on both, value by value ([DT-126](#dt-126) §9). *Amended 2026-12-22 by the developer ("Lo dejamos para después pero apúntalo
   para que no se nos pase"):* it is done **after the App Builder's first version**, not before. The Rust host has no debugger,
   which the editor needs and an application does not, and writing it days before the 31st would change the editor
   at the worst moment. Until then the editor runs on the JavaScript host on both engines, and what keeps the two hosts
   alike is the pass of `npm test` on the Rust one.
9. **The builder**: `solder build` from the command line, and the *Application (EXE)* build specification in the project,
   measured in LabVIEW first, with only the pages it needs and the others greyed (DT-035).

**Not in this version:** the web server and remote viewers, web applications, the installer, shared and packed libraries,
macOS, signing with a certificate of ours, dynamic loading of OVIs.

### Order

1. Find why wasmtime takes so long to compile large diagrams, fix it, and decide §5. *Done 2026-12-22.*
2. A short trial of the window, on Windows and Ubuntu: a real panel, a live chart, hostile texts, the screen killed.
   It is the least measured part, and may change §4. *Done 2026-12-22: §4 stands ("The trial of the window", below).*
3. The Rust host drives a Run with no window. *Done 2026-12-22, started from Node: "The Rust host", below. The executable
   that starts it by itself comes with step 4, whose screen it talks to.*
4. The screen in its own process, with controls and dialogs. *2026-12-22: built, and whole on Windows; on Ubuntu the page and
   the Run work; the window in Rust compiled there later the same day ("The screen", below).*
5. The libraries' process. *Done on Linux 2026-12-22 ("The libraries' process", below); and on Windows with step 8.*
6. `solder build`, and a check that a folder already delivered runs with its engine replaced. *Done on Linux 2026-12-22
   ("`solder build`", below).*
7. The editor on the Rust host with wasmtime. *Moved after the first version (2026-12-22, §8); in its place, the editor tried
   by hand before anything is released: opening, editing, running, debugging, charts and dialogs, since the panel's code
   was moved for step 4.*
8. Windows, whole. *Done 2026-12-22 in the virtual machine ("Windows", below); a clean computer and one that is not virtual are still to be tried.*
9. The build specification in the project. *Done 2026-12-22 ("The build specification", below).*
10. Each process killed in mid-Run, and 72 hours running.

**The date** (estimated on 2026-12-22, after steps 1 and 2): steps 3 to 6 by the 26th, an application built and running on
Ubuntu; 8 by the 28th (7 moved after the first version); 9 by the 30th, while the 72 hours of step 10, which must start on the 28th, run. It fits
before the 31st with no margin. What says so early is step 3: if the Rust host is not done by the 24th, step 9 goes to
January, and the developer is told that day.

### The trial of the window (2026-12-22)

Throwaway programs, not in the repository: an OVI with a loop of 5 ms, a chart and 100 indicators ran in a process of its
own; another showed its panel, drawn by the editor's code from the application's files, in WebKitGTK 2.52.6 (4.1) on
Ubuntu 26.04 and in WebView2 159 (`wry` 0.58, in Rust) in the Windows 11 virtual machine, with no graphics card.

| | Ubuntu | Windows (VM) |
|---|---|---|
| Seven objects' places and sizes on the screen | — | the same as on Ubuntu, to 0.1 px |
| 105 objects and a live chart: a paint · worst gap between frames | 17 ms · 46 ms | 23 ms · 31 ms |
| Memory of the screen | ≈ 440 MB (the page's process and a host in Python; WebKit's network process not counted) | ≈ 390 MB, all its processes |
| A text with `<script>`, `<img onerror>` and `<svg onload>`, in a string and in a label | shown as text, nothing ran | the same |
| Going to another page, opening a window, the network, reading a file, `eval` | all refused | all refused |
| The page's process killed | the panel back with its values, the Run not stopped | the same |
| The whole web engine killed | — | the screen's process ends and a new one shows the Run as it is |

What it settles for the steps that follow:

- **The page asks for what is new; the host never writes code into it.** `GET /panel/next` over the application's own
  scheme is answered with the bytes as the Run gave them, when there are any, and the page asks again after painting. So
  a slow screen gets fewer and newer values and never a queue, and §2 holds with no code in the host.
- **The page needs a strict policy with no exception for scripts**: `default-src 'none'; script-src 'self'`; the panel's
  drawing needs `style-src 'unsafe-inline'`. In WebView2, code the host itself runs in the page is not held by the policy: one more
  reason for the host to run none.
- **The panel's code has to come out of the editor's first** (step 4): the page loaded 126 files, the diagram's and the
  compiler's among them, and drew nothing when `front-panel.mjs` was loaded before `diagram-view.mjs` (a circular import).
- **The Run's clock on Windows** (step 3): the loop of 5 ms turned about 65 times a second under Node, against 195 on
  Linux: the system timer's 15.6 ms. The Rust host has to ask Windows for a finer one.
- WebKitGTK painted twice and stopped on Xvfb with hardware acceleration on; it worked with it off, and in a headless GNOME with it on.

**Not tried:** a real screen and graphics card, Ubuntu 24.04, more than half a minute of running, WebView2 on a machine
that lacks it, dialogs, and typing into a control.

### The Rust host (2026-12-22)

`native/solder-engine/src/run_host`, about 700 lines: a coordinator thread that runs no clump (the memory, the panel every
16 ms, Abort, what came from outside) and a pool whose threads stay in the module's scheduler. What it settles:

- **What a Run starts from is prepared next to the compiler** (`core/runtime/run-start.ts`): words, strings and two
  blocks of values, with their addresses. Neither host knows what they mean; both write the same. An application
  carries it in its folder.
- **The module gains an export, `panel_start`**, which applies the shown values of the indicators the diagram reads, as
  `panel_inbox` applies the controls': no host lays out a value any more. The contract's version is 7.
- **A question to the user is answered through the queue of finished operations** ([DT-128](#dt-128) §2), as a file or an
  instrument is. File Dialog's several names come packed, as Read Lines' lines do ([DT-142](#dt-142) §3).
- **The screen says when it wants the panel** (`Viewer::ready`): until then the module keeps the newest values.
- **Each block a viewer writes is applied by itself**, so a malformed one never takes another viewer's with it.
- **It asks Windows for a timer of 1 ms** while a Run goes on (*unverified there until step 8*).
- **JavaScript starts it through the addon** (`core/runtime/rust-host.ts`), with `SOLDER_RUN_HOST=rust` on wasmtime:
  `npm test` runs the core's and the end-to-end tests on it, a pass of its own. It does not have the debugger, a
  clock of the caller's or a store of globals of the caller's; with one of those the Run stays on the JavaScript host.
  The editor changes to it in step 7.

**The bridges' targets of [DT-134](#dt-134), all met on Linux** (`SOLDER_RUN_HOST=rust node scripts/bridge-targets.mjs`,
optimized, 98 000 calls inside a Run, two runs each):

| | JavaScript host | Rust host | Target |
|---|---|---|---|
| A library call's median, any thread · UI thread | 21 · 18–20 µs | 16–17 · 13–14 µs | ≤ 30 µs |
| 99.9th percentile | 73–195 µs | 35–41 µs | ≤ 250 µs |
| Slowest | 2.5–3.5 ms, 1 to 5 calls over 1 ms | 0.24–0.28 ms | none over 1 ms |
| 10 000 Value writes | 24–25 ms | 22–26 ms | ≈ 3.2 s |

So the calls over a millisecond were the JavaScript that drove the Run, as [DT-144](#dt-144) supposed. A Run that only waits
takes about 1 % of one processor.

Found on the way and fixed, on both hosts: a control the last Run had left disabled refused the value the next Run
started with, and kept the old one.

### The screen (2026-12-22)

- **The Run starts the screen and holds its pipes** (`native/solder-runtime`, `native/solder-screen`, the messages in
  `native/solder-link`): nobody else can be at the other end, and there is no name, port or key. A message is its length,
  its kind and its body; an unknown kind is skipped. The version is said first, and another one is refused.
- **The Run starts when the first screen has loaded**, which says the system's decimal separator, and goes on without one.
  A screen that dies is opened again: the module hands it the whole panel (`panel_outbox(whole)`, every control, indicator
  and property, and what each chart's history holds) and it is asked again what the user had not answered.
- **The window's process only carries bytes.** The page asks `/link/next`, says `/link/send` and asks for the system's
  file dialogs at `/link/dialog`; the rest are the files of the `panel` folder. It runs no code in the page, and the web
  engine's developer tools cannot be opened, not even by its environment variable.
- **The page is the editor's own drawing and operating** (`application/panel`), files with their types deleted: 1.3 MB,
  nothing of the compiler or the diagram. For that, what a value's bytes mean was parted from the compiler
  (`core/compiler/value-layout.ts`, `panel-layout.ts`), and a running panel's operation from the editor's window
  (`editor/src/front-panel/panel-operation.mjs`). The diagram is not delivered.
- **The folder** is `application.json` (what is in it, with each file's SHA-256, and what the Run starts from),
  `application.wasm`, `panel/`, and the programs (`application/build`). A damaged file or another form is refused, saying which.

Tried in the Windows 11 virtual machine with no Node or Electron in the application: 105 objects and a live chart; a number
typed, a Boolean pressed; the web engine's page killed and the Run going on; the system's file dialog cancelled and the error
dialog after it; the window closed, with no process left. 13 MB of programs; 41 MB of memory for both, the web engine's
processes apart.

Found on the way and fixed, in the editor too: a press within 4 px of the edge of a running control's box selected the
control, as while editing, instead of typing in it.

**On Linux the programs are built in a container of Ubuntu 24.04** (2026-12-22, distrobox `solder-build`; the recipe is in
`scripts/build-application-programs.mjs`), since a program asks for the C library of the system it was built on: the script
refuses one that asks for a newer glibc than 24.04's. The same programs opened an application's window on 26.04 and inside the container.

Found by trying it by hand, and fixed: on Linux the web engine's binding gives the body of the page's requests only with its
feature `linux-body`, so nothing the page said reached the Run, which never started, and nobody said so. The page now shows
it when the window refuses a message, and a test opens a real window where the programs are built. And a panel larger than its window is
now reached with scroll bars, as nothing outside it could be seen. The system's dialogs froze the window for ever: the library that
showed them (`rfd` 0.18) starts a GTK thread of its own and waits for it on the window's, which is the one that has to attend to it. On
Linux they are now GTK's own, shown by the window's thread without waiting (`native/solder-screen/src/dialogs/linux.rs`);
Windows keeps `rfd`, tried there before this change. A window that does not close within 2 s of its Run's end is ended.

Tried by hand on Ubuntu 26.04, on a virtual display with no window manager: a number typed and a Boolean pressed, with the
panel scrolled too; a chart; the screen killed in mid-Run, back in under 3 s with the value typed and the chart's whole
history; the file dialog cancelled and the error dialog after it; Stop; the window closed, with no process left. While a
system's dialog is open its window cannot be closed, as it is modal. The developer opened the Oven Controller on the desktop of Ubuntu 26.04 and saw it well (2026-12-22). *Not tried:* a file accepted in the dialog, and on 24.04 anything but the window opening.

**Left:** the window's size, position and look, configured (after every step, in the plan); the browse button of a path control and a graph's menu in an application; what
LabVIEW's applications show around the panel and do when the OVI ends (unmeasured: here the panel stays with its last
values); a screen that hangs without dying.

### The libraries' process (2026-12-22)

`native/solder-library-host`: one crate with both ends, the program that loads the libraries and the client inside the
Run's process. It is what [DT-134](#dt-134)'s amendment of 2026-12-21 describes, but for the points marked there. What it settles:

- **An application always uses it**; its process starts at the first library call. The folder brings the program
  (`solder-library-host`), `libraries/`, where a library named with no folder is looked for first, and `memory-bridge/`
  (DT-088 §4). Step 6 puts them there.
- **The editor does not use it yet.** Its Runs call the libraries inside their process, as before, and take the host
  with the Rust host (step 7), for the reason that step was moved. `SOLDER_LIBRARY_HOST`, the program's path, turns it on for
  the engine's Runs; `npm test`'s pass on the Rust host sets it, so the tests of the node, the handles and the DAQ wrappers
  run through it. On V8 a call is always made in the process.
- **A host that fails is ended whole.** A connection that breaks for any reason ends its host. A Run that had called it
  gets 1097 for as long as it lasts, so an application that runs for weeks has no libraries after a fault until it is
  opened again. A host that never served a call is a fault of Solder's, and fails the Run saying so.

**A library call's round trip inside a Run on the Rust host** (Linux, optimized, 98 000 calls, four runs with the host):

| | In the Run's process | In the host | Target ([DT-134](#dt-134)) |
|---|---|---|---|
| Median, any thread · UI thread | 13 · 13 µs | 24–25 · 21–25 µs | ≤ 30 µs |
| 99.9th percentile | 34 µs | 50–55 · 48–54 µs | ≤ 250 µs |
| Slowest | 0.25 ms | 0.38–0.47 · 0.26–0.54 ms | none over 1 ms |

As first built, a call took 41–52 µs. Two things brought it down: each end looks for the other's message for 50 µs before it
sleeps, and the pool of I/O threads no longer wakes a sleeping thread for a job that one already awake will take (that
thread called through another connection, whose end was asleep). The second also took 2–3 µs off the calls made in the process.

### `solder build` (2026-12-22)

`node cli/solder.mjs build file.ovi` (`application/build`) writes the folder, by default `builds/<name>` beside the OVI, in
under a second and 19 MB without the screen's program. `--output`, `--name`, `--panel-style` and `--programs` change where it goes, what
it is called, how its panel looks (as a release of Solder by default) and where Solder's programs are.

- **Solder's programs are built apart**, once for each system (`scripts/build-application-programs.mjs`, into
  `application/programs/<system>`, never committed), with `components.json`: the name, version and license of every
  component of each. They carry no path of the computer that built them. The program that runs the application takes its name.
- **The libraries.** One named by a path, and one of an add-on, is copied to `libraries/`, and in the application the node names the file
  alone. One the system has is only listed (`systemLibraries`), and one that is not there stops the build. With no Call Library Function
  Node in any OVI, the library host and the memory bridge are left out. Not brought: a library whose path is wired on the
  diagram, which the build says, and the libraries that a library of the user's needs, which **it does not say**.
- **What is checked at opening is the application's own** (`files`: module, panel, libraries). Solder's programs are only
  written down (`programs`), since an old application is patched by replacing them (§5).
- **A newer program runs an old application only if it answers the same host contract**: any other is refused. So a
  patch for delivered applications keeps their contract, or the program learns to answer both. A folder built with
  contract 7 is kept in `test/fixtures/applications`, and the test that runs it fails the day today's programs no longer do.
- **Building again** replaces the files the last build wrote, by its manifest, and leaves the rest; a folder with other
  files and no application is not touched.

**Left:** saying which libraries a brought one needs. *The folder, the name, the version and the programs in Solder's installer came with step 9.*

### Windows (2026-12-22)

In the Windows 11 virtual machine, over the commit of the same day:

- **The programs need nothing installed but WebView2**: Microsoft's C library goes inside each (`crt-static`), since a clean Windows may
  not have it. A window that cannot open says why to the program that runs the application (`CANNOT_OPEN`), which tells the
  user and does not start the Run.
- **None opens a console**, and what keeps the application from starting is said in a message box, unless whoever started it listens.
- **The library UI thread attends to its messages between calls**, for the libraries that make windows or timers; in the
  editor too, whose libraries run on the same thread (`native/solder-io/src/library_ui_thread.rs`).
- **The host has Windows show no box of its own** when a library faults or needs another that is missing: the call fails at once.
- **A thread looks for its next message for 200 µs before it sleeps**, against 50 on Linux: waking one takes several times as long.

| A library call inside a Run, virtual machine, 98 000 calls, three runs with the host | In the Run's process | In the host | Target, on a real machine |
|---|---|---|---|
| Median | 27 µs | 56–63 µs | ≤ 60 µs |
| 99.9th percentile | 127–145 µs | 307–367 µs | ≤ 250 µs |
| Slowest | 0.3–7 ms | 7 ms, 1 to 6 calls over 1 ms | none over 1 ms |

The virtual machine gave the same spikes of 6 to 7 ms before any of this was written ([DT-134](#dt-134), "Measured on Windows"), so whether the
targets hold is **unverified until it is run on a real computer**.

Tried by hand on its desktop: the Oven Controller to its end; a number typed and followed by its indicator, with the panel scrolled; the screen killed in
mid-Run, back in under 2 s; Stop; the window closed, with no process left, WebView2's included; the file dialog cancelled and the error dialog after it;
a damaged file and its box. The first window of all took 8 s to open and up to 15 to draw, and later ones 0.1 s. `test/application`
runs there too, but for the tests with the real window.

**Left:** after a screen is opened again, a chart's points are all there but its X axis counts them from 0 (on Linux too); the outbox does not say how
many came before.

### The build specification (step 9)

Decided by the developer, choice by choice, and built on 2026-12-22.

- **It is kept in the `.sdproj`** (2026-12-22, "Sí, en el .sdproj"), as LabVIEW keeps it in the `.lvproj`: an item of kind `exe`, the
  name [DT-099](#dt-099) §2 reserved, under Build Specifications. Its startup OVI and its destination are paths relative to the project's
  folder, and only what Solder uses is written. The format's version goes from 2 to 3: older projects open, and an older Solder refuses a new one.
- **Solder's installer carries the programs of an application** (2026-12-22, "Sí, en el instalador"): 20 MB on Linux, about 4 more to
  download. The editor takes them from its own installation, or from `application/programs` when it runs from the repository, so building needs no
  network and the programs are the editor's own version. `npm run dist` refuses to pack without them or with another version's. Each Solder builds for the
  system it runs on. Rejected: downloading them at the first build, which fails with no network.
- **The command line's options LabVIEW does not have** are not in the dialog: the panel's style is the editor's own, as [DT-058](#dt-058) §1 says for a
  project with no style (so two people with different styles build applications that look different, until a project has one), and the folder of the
  programs is found by the editor.
- **The pages of this version** (2026-12-22): *Information*, *Source Files* (one startup OVI, since an application runs one; Always Included greyed: no OVI
  is loaded dynamically yet) and *Version Information* (1.0.0.0, and each build raises the last number unless told not to). The other eight are
  listed in LabVIEW's order, greyed, with their reason. In the item's menu Build, Run, Explore, Remove from Project and Properties work.
- **The rest is LabVIEW's**: the destination is `../builds/<project>/<specification>`, beside the project's folder; OK with no startup OVI asks whether to
  go on; a window shows the build's progress and another its errors. The menu says "Application (EXE)", as LabVIEW for Windows does; for Linux it says "Application".
- **Left for after this decision's steps** (2026-12-22, asked by the developer): building for another system. The module and the panel are
  the same on all of them; only Solder's programs change, and they come compiled. Nothing in a specification may tie it to a system.

**As built:**

- **One code builds for the command line and the editor** (`application/build/build-ovi.ts`). In the editor it runs in a process of its own for
  each build (`editor/electron/build-process.ts`), so no window waits for it and Cancel ends it; two builds never write in one folder at once.
- **It builds the OVIs as they are in the editor**, unsaved edits included, and saves nothing, as LabVIEW does. A build that raises the version leaves the project changed.
- **The version is in `application.json`.** An application carries the number shown before the build that made it, and the project keeps the next one: LabVIEW raises the
  fourth number after each build, but which of the two its application carries is *unverified*.
- **An interrupted build can be made again**: the manifest is now written before the files it names, not after, so a folder left half-written is known as the builder's.
- **A specification follows its startup OVI** when the tree renames it, and has none once the OVI leaves the project.

**Measured in LabVIEW 2026 Q3 Community for Linux** (2026-12-22, `labview-captures/reports/2026-12-22-built-application-behaviour.md`,
`2026-12-22-build-specification-dialog.md`, `2026-12-22-build-specification-cases.md`), on built
applications: closing the window of a running one ends it within 250 ms with no question; when its VI ends the window stays, with the last values
and LabVIEW's menu bar and toolbar; killed and opened again, it starts afresh and says nothing; debugging is off unless
asked for; a broken startup VI, or none, stops the build with an error. *Unverified on Windows.*
Of the specification: a project never saved is saved, after a question, before its first one; *Duplicate* makes "Copy of" it with the same destination; *Clean* deletes only
what was built and leaves the folder, without asking.

**Amendment of 2026-12-26: a project may be somebody else's**, and so may the folder it builds in (from the security audit of that day):

- **Explore opens only a folder**, and **Run only a program that the folder's manifest names** as one a build left there, inside the folder and not a link. Its hash is not
  compared, since an old application is patched by replacing its programs (§5). So Run does not tell an application you built from one that came built with the project: it runs that
  project's code, as running its OVIs does.
- **Building writes and deletes only in its folder.** With a link in place of a folder in it the build stops before it touches anything, and says which; a file that is a
  link, or one of several names of a file, is replaced and not written through. Which folder that is, any one, is still for the specification to say.
- **The manifest takes the old one's place whole**, by a rename, so an interruption never leaves half of one.

**Left:** Duplicate and Clean, now measured; the eight greyed pages; Windows' Version Information page, which may have more fields; a project's panel style.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| The Rust host gives what the JavaScript host gives | the core's and the end-to-end tests on both (`npm test`), and `test/core/rust-host.test.mjs` | Holds on Linux (2026-12-22) |
| The Run goes on when the screen dies, and the new screen shows the whole state | `test/application/run-application.test.mjs`, with a screen that has no window | Holds on Linux (2026-12-22); tried on Windows |
| A library that faults is error 1097 and the Run goes on | `native/solder-library-host/tests/host.rs` and an application whose library writes nowhere (`test/application/run-application.test.mjs`) | Holds on Linux and Windows (2026-12-22) |
| The window and the Run hear each other | an application with its real window, whose OVI writes a file (`test/application/build-application.test.mjs`; only where the programs are built) | Holds on Ubuntu 26.04 (2026-12-22) |
| The system's file dialog opens and does not stop the window | the same file, with the real window on a virtual display | Holds on Ubuntu 26.04 (2026-12-22); tried by hand on Windows |
| No text becomes HTML in the application's panel | hostile texts in a string and a label, drawn whole and by parts (`test/application/application-panel.test.mjs`) | Holds for those (2026-12-22); the other objects not tried |
| A folder built with an old engine runs after its engine is replaced | a kept folder run on today's programs, and one whose program is replaced (`test/application/build-application.test.mjs`) | Holds on Linux and Windows for contract 7 (2026-12-22) |
| An application runs away from where it was built, its libraries with it | the folder moved and the first library deleted (the same file) | Holds on Linux and Windows (2026-12-22) |
| A diagram compiles to code in proportion to its nodes, debugging allowed | `test/core/stackless.test.mjs` (fails with a local for each stop) | Holds (2026-12-22) |
| A diagram compiled as an application gives what the editor's does | the random diagrams of `compiler-properties.test.mjs`, compiled without debugging | Holds; 2000 diagrams on 2026-12-22 |
| A clump gives the same in either version, and changing between them at its stops | the debugged diagrams of `compiler-properties.test.mjs` (fail with the hook's mark taken out) | Holds (2026-12-22) |
| An application runs with nothing of Solder installed | a clean Ubuntu and a clean Windows, with no network | Not built |
| It closes and opens again as a LabVIEW application does | measured in LabVIEW for Linux (2026-12-22): it ends with no question, and starts afresh; the window's closing is tried by hand | Holds on Linux; LabVIEW on Windows **unverified** |
| A specification is kept in the project, and its edits follow the tree | `test/core/build-specification.test.mjs`, `test/editor/project-specifications.test.mjs` | Holds (2026-12-22) |
| The editor builds what `solder build` builds, and says why it cannot | one code; `test/editor/application-builds.test.mjs`, `test/application/build-application.test.mjs` | Holds on Linux and, tried by hand, on Windows in the virtual machine (2026-12-22) |
| Run and Explore open only what a build leaves, and a build stays in its folder | `test/editor/application-builds.test.mjs`, `test/application/build-application.test.mjs` | Holds on Linux (2026-12-26); Windows, with its junctions, **unverified** |
| An installed Solder can build | `scripts/check-application-programs.mjs` before packing, and its test; the packed editors built an application (2026-12-22) | Holds on Linux and Windows (virtual machine); a clean computer not tried |
| Defence customers accept WebView2 | asked of a customer | **Unverified**; a refusal brings the native screen of §4 |
| A call to the libraries' process on Windows costs ≤ 60 µs | `scripts/bridge-targets.mjs` there | ≈ 60 µs in the virtual machine (2026-12-22); **unverified** on a real one |

**Sources** (2026-12-21): [WebView2's distribution](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)
and [CEF's branches](https://chromiumembedded.github.io/cef/branches_and_building), and
[Red Hat's bug on WebKitGTK in EL10](https://bugzilla.redhat.com/show_bug.cgi?id=2309509).

## DT-146

**A panel event is born inside the module: a viewer reports what the operator did, in order; the module checks it, changes the
value and, in the same step, puts the event in the queue of every Event Structure that handles it. A structure that waits is
parked in the scheduler as a Dequeue is, and is woken once, by an event or by its Timeout. No host computes, merges or drops an
event.**

- **Status:** Accepted on 2026-12-22 by the developer, choice by choice ("Decisions taken", at the end), on the main session's
  proposal of the same day, for stage A of the Event Structure ([DT-136](#dt-136) point 4). **The core and the editor are built (2026-12-22), with Timeout, Value Change, the mouse and the keyboard; the other events are not.**
- **Amends** [DT-126](#dt-126) §6 and [DT-127](#dt-127) §5 (the inbox carries operations in order, not the newest value of
  each control) and the host contract (version 8). Builds on [DT-061](#dt-061)/[DT-063](#dt-063) (parking, the pool),
  [DT-120](#dt-120) (nothing leaves the module), [DT-130](#dt-130) (the queues' waits) and [DT-143](#dt-143) (panel state inside).
- **Why:** without events an interface is a polling loop. The panel's values already belong to the Run (DT-127), so the only place
  that knows a control's old value, its new one and what the diagram writes meanwhile is the module.

### What was measured in LabVIEW (2026-12-22, for Linux)

Reports `labview-captures/reports/2026-12-22-event-structure-*.md`.

1. **First in, first out**, across controls. Nothing is merged or dropped, and each event has its own OldVal and NewVal.
2. **Two structures on one event** each get every event, at their own pace.
3. **Events count from the start of the Run**, before a structure is first reached. Nothing is left for the next Run.
4. **OldVal is the value just before**, whoever wrote it: a local writes 42, the next event says 42→50. Typing the same value again
   is an event (5→5).
5. **Who raises Value Change:** the operator and Value (Signaling). Not a local variable, nor a value set from outside, nor a latch
   going back to FALSE when it is read. Value (Signaling) on a latch is error 1193.
6. **When:** a number, when its text is taken (before the click that took it); an arrow, at each step; a switch, at the press; a
   latch when released, at the release.
7. **Timeout:** −1 or any negative, never; 0, at once if nothing waits; otherwise counted from zero each time the structure is reached.
8. **Lock panel**, chosen for each event and ticked from the start: from when the event is queued, not when its case starts, until that
   case ends, the panel shows no change and answers nothing, Stop included; only Abort does. Value (Signaling) locks too. What the operator did is applied afterwards, one thing at a time, with the Time of that moment. Without it the panel answers at once and
   the events wait with the Time of the click.
9. **Limit of instances**, chosen for each event: with 1, of those waiting only the newest stays, with its own values.
10. **A structure is broken** by a case with no event (its control deleted, for example), or by a filter event beside a notify event in one case. The same event cannot
    be in two cases.

### Decision

1. **The inbox carries operations in order.** An entry says what the operator did: a kind (1, a control's new value; later kinds: a
   key, the mouse, a request to close the panel), then what the kind needs. No host merges two of them. The host hands them over as
   they arrive, not at the next 16 ms pass, so an event reaches its case in microseconds inside the module.
   *Bounded without losing:* while the operations held back in the module take more than a fixed size, it answers "full" and the
   host stops reading that viewer. A viewer that floods holds back only itself.
2. **The module applies an operation and raises its event as one step** (`event_queue.rs`, in the runtime library): under one lock,
   it checks the operation as today, exchanges the value for the new one, which gives OldVal, and appends the event to the queue of
   each structure that handles it. Value (Signaling) calls the same function from the diagram's threads. So two changes of a control
   from two threads give events in the order in which the values changed, and each OldVal is the NewVal before it unless the diagram
   wrote silently in between.
3. **A queue per structure**, in the Run's memory, made when the Run starts from a table the compiler writes (who handles what, with
   its lock and its limit). A subOVI's structure has one per instance. An event is flat bytes: which one, its source, Time, OldVal,
   NewVal. The limit is applied when appending. Without a limit the queue grows, as LabVIEW's.
4. **The wait is a queue's wait.** Under the events' lock: something waits, it is taken; nothing, the clump registers its ticket and
   parks ([DT-130](#dt-130) §3), with its Timeout in the timers' heap. Whoever claims the ticket first wakes it: the event is handed
   to the waiter in the claim, or the timeout wins and the event stays for the next time. Never lost, never twice. `wake_wait` takes
   the deque to wake onto, since the coordinator, which runs no clump, will wake structures too.
5. **The lock of the panel is a count in the module.** It goes up when an event that locks is queued, and down when its case ends.
   While it is not 0 the module holds back the operations that arrive, and applies them in order as it reaches 0; the first that
   raises a locking event locks again, which is what was measured. Viewers are told through the outbox, and then hold the operator's
   presses and keys themselves, unapplied, so the panel does not move. The module's holding covers what was on its way.
   **Abort never waits for the lock.** Closing the window does, as measured afterwards: see "As built: Panel Close?" (this point first said
   that it never would).
6. **Compilation:** `core/compiler/event-structure.ts`. The structure is a Case whose selector is the wait: begin, park, a jump to the
   frame of what arrived, the frame, the end (which takes the lock down). The event data node reads the event's bytes. Output tunnels
   as a Case's. Every instruction is in the module; no new import. The exports change (`panel_inbox` takes operations), so the
   contract goes to 8, and the Rust host answers 7 too, for the applications already delivered ([DT-145](#dt-145), "`solder build`").
7. **Both hosts and an application** only carry bytes: `panel-inbox-writer.mjs` stops merging, `run_host` applies a block on
   arrival, and the page of the editor and of an application send the same entries.
8. **The file:** format 15. A structure of kind `event-structure`; each frame has `events`, a list of
   `{ "source": …, "event": "value-change", "lock": true, "limit": 1 }`, the source being a control by its id, this OVI, a pane or the
   application, and `data`, the rows its event data node shows. Events are written by name, never by NI's number. Older files need no
   change; an older Solder refuses a version 15 file, as always.

### As built: the core (2026-12-22)

- **Where it is:** `core/model/event-structure.ts` (names, what each event carries, what breaks a structure), `core/compiler/event-structure.ts`,
  `event-raising.ts` (a value changed with its event), `event-layout.ts`; `native/solder-library/src/event_table.rs` (the rules, tested
  alone) and `event_run.rs`; the inbox and the outbox in `panel-inbox.ts` and `panel-outbox.ts`.
- **What the lock holds back stays in the inbox's own block**, not in a list apart: `panel_inbox` stops at the first entry it cannot apply and
  keeps the rest, and a host hands no other block until it is empty. So an operation held back is applied at the next pass (up to 16 ms
  after the case ends), and what arrives meanwhile waits in the host.
- **A flood is refused, not stopped at its source** (§1 said the host would stop reading that viewer): past 10 000 operations waiting, the
  JavaScript host refuses the new ones and counts them. Stopping to read a viewer would hold its Abort too. The Rust host has no such
  limit yet: its only viewer is the application's own screen. **It is needed before a remote viewer.**
- **Contract 8** adds no import: a host must not hand a block while the module keeps one. A module of 7 always empties it, so the Rust programs
  run both.
- **In the file, the event data node is a node of its case** (`event-data-node`, its rows in `config.items`), and not a `data` key of the frame as §8
  said: it holds the same, and its wires, its place and its comments are saved as any node's.
- **Type is an enumeration with LabVIEW's names and order** (measured, U32 there); Solder's enums are U16. Source and Time are U32.
- **OldVal and NewVal of a case that handles controls of different types** are variants since 2026-12-24 ([DT-147](#dt-147)).
- **Not built:** CtlRef of controls of different classes, a
  structure in a subOVI beyond its Timeout (nobody operates a subOVI's panel, and its Value (Signaling) is not built).
- **Found on the way:** Value (Signaling) of a node with other properties too reads the old value and writes the new one in two steps, so a local
  variable that writes between them is not seen in OldVal. A node of Value rows alone, and the operator, exchange them in one.

### As built: the editor (2026-12-22)

- **Where it is:** `core/model/event-structure-edits.ts` (what the menus and the dialog do to the diagram) and, in `editor/src/block-diagram/`,
  `event-structure-view.mjs`, `event-structure-menus.mjs`, `edit-events-dialog.mjs` and `event-trees.mjs`. The events that do not exist yet are
  in the dialog's tree, greyed.
- **The viewer's side of the lock is one module**, `editor/src/front-panel/panel-lock.mjs`, for the editor's window and for an application's screen:
  presses, releases and keys wait there and are done in order. The Run's word of a lock comes up to a pass later, so **a viewer takes its own
  change of a control whose event locks as the lock itself**; if the Run says nothing in 250 ms, the panel opens. The module is still
  who decides: this only keeps the panel from moving.
- **The lock's word in the scheduler's header counts the locks ever taken too** (high half; the low half is how many are held), so
  a lock taken and given back between two passes of the outbox is told, and no viewer waits for one that is over.
- **What counts as a change is said by the viewer:** a text typed and taken is sent even when the value is the same, and a latch nobody
  read goes back to FALSE with the next click (both measured).

### As built: the mouse and the keyboard (2026-12-22)

- **They go through the same inbox as the values**, so they keep their order with them, meet the same checks and wait for the same lock: an index past
  the controls' names one of the events the module handles (`operatorEvents`), and its value is one cluster with the fields of all of them
  (`core/model/operator-events.ts`). Neither host changed: the Rust one carries the bytes.
- **Who gets each, in which order and with which fields is said by the viewer**, in one module for the editor and for an application
  (`editor/src/front-panel/operator-events.mjs`, `key-codes.mjs`), as measured: the pane gets what happens over a control too, before it (the wheel, after); a
  release goes to who is under the pointer then; the OVI gets every key, and after it the control being typed into; the event goes before
  what the same press or key does to a value. A viewer makes only what some structure handles.
- **A Mouse Move that locks the panel** loses the positions in between, as in LabVIEW; anything else held by the lock is kept, in its order.
- **Not as LabVIEW for Linux, on purpose:** Menu Key is Ctrl alone, and Opt is never set (there Alt also sets the first, and both keys and the middle
  button the second); a character of two bytes is one Key Down with its code, not a Key Down and a Key Repeat; a wheel turned sideways is a
  Mouse Wheel of Orientation Horizontal, not a Mouse Down of button 6 or 7; Shift with the wheel does not multiply Delta.
- **ScanCode is X11's keycode on every system**, so a program reads the same number anywhere; LabVIEW's on Windows is not measured.
- **Not built:** FocusObj, PaneRef and VIRef (their refnums do not exist yet).
- **Unverified:** the names in Mods of Mouse Up, Key Repeat and Key Up, taken as their press's; a right click over the empty pane, which here has its Mouse Up.

### As built: Panel Close? (2026-12-22)

Measured in `labview-captures/reports/2026-12-22-event-structure-panel-close.md`, on LabVIEW for Linux.

- **The window asks and waits; the module answers.** The viewer puts the question in the inbox, behind what the operator did before. The module
  asks the structures that handle it one after another (`EventTable::ask`): the first Discard? TRUE ends it and the window stays; when the last
  case ends without one, the word of the panel's lock says that the window may close (`PANEL_MAY_CLOSE`), and the viewer closes it, which aborts the
  Run as always. No new import, and the Rust host did not change.
- **It always locks the panel** (the dialog shows the box ticked and greyed), so each click on the X while a case runs is one more event, after it.
- **An event that locks the panel holds the window's closing too**, whether Panel Close? is handled or not. So a module with any lock has the question,
  with nobody to answer it, and a window asks its Run only in such a module; in any other it closes at once.
- **A structure that is never reached again keeps its window open**, with the panel locked, while the OVI runs. It is LabVIEW's behaviour and it was
  kept. In the editor Abort ends it; **a built application has no Abort button**, and only the system can end it.
- **The question is not asked again when the Run ends:** the window stays, and the next click on the X closes it. Abort, the end of the Run and Exit raise
  nothing (measured); neither does Close All here (unverified).
- **The event filter node** (`event-filter-node`, its rows in `config.items`) is a node of its case, as the event data node is: it comes with
  the first filter event of a case and goes with the last, and is not deleted by hand. Its answer is read when the case's diagram has run.
- **In an application** the window's process (`native/solder-screen`) tells the page that the X was pressed, and the page says when it may
  close; before the page has greeted the Run, or if the OVI has nothing to ask, the window closes at once. An application built before closes as it did.
- **In the editor** the Run is asked first and then the question about unsaved changes comes; a Cancel there leaves the Run going, and the next X asks
  the Run again (all measured).
- **Not built: Panel Close**, the notify event. Closing the window of a top-level OVI aborts it at that moment, so in LabVIEW its case begins and is cut off,
  unless something else holds a reference to the VI, which Solder does not have yet. VIRef neither.
- **Unverified:** whether two structures are asked by the order they were made or by their place (here, the order in which they were made).

### Where the later pieces go

| Piece | Its place |
|---|---|
| Mouse, keyboard, panel resize | more kinds of operation (1) and more names in `event` (8); the module turns them into events where it turns a value |
| Filter events (Panel Close?, Key Down?) | the operation is held in the module, not applied; the frame ends with its verdict (Discard?, or changed fields), and only then the module applies it or tells the viewer to go on. The machinery is the lock's, for one operation |
| Dynamic registration (stage B) | the table of who handles what, written by the compiler, gains rows while running, under the same lock; a registration refnum is a queue of these |
| User events (stage B) | an append with no operation behind it; they need no viewer |

### Contrasted with

- **Reactor and event loop** (Schmidt, POSA2; the browser's): one queue for the process and handlers called one at a time. Rejected
  as the shape: LabVIEW has as many consumers as structures, each at its own pace, on several threads.
- **Publish–subscribe with a queue per subscriber**, each the mailbox of one consumer: this one. The structures are known when
  compiling, so subscribing costs nothing at run-time.
- **One shared log and a cursor per structure:** less copying. Rejected: the slowest structure would hold everybody's memory, and the
  limit of instances, which removes from the middle of one structure's queue, does not fit.
- **Events computed by the host** (JavaScript and Rust): rejected, two copies of the same rules, and no host can read the old value and
  write the new one as one step against the diagram's threads.
- **Events computed by the page**, sending OldVal and NewVal: rejected, it would believe a viewer (DT-127 §5), and its old value is
  late when the diagram has written.
- **A patch: keep today's inbox and compare values at each pass.** Rejected: it loses the steps between two passes and the change to
  the same value, both measured as events.

### How it is verified

| Claim | What fails when it is broken | Status |
|---|---|---|
| Order, OldVal/NewVal, Time, Timeout, two structures, before the first wait, limit, silent writes | one test for each measured row, on both hosts, on the virtual clock | `test/core/event-structure.test.mjs`, on one thread's virtual clock; on both hosts what does not need it (2026-12-22) |
| No event is lost or doubled between threads | on a pool, two loops of Value (Signaling) and a viewer on one control: every event once in each structure, and each OldVal equal to the NewVal before | Holds on V8 and both wasmtime hosts, one thread and a pool; fails with the events' lock taken out (2026-12-22) |
| An event and a timeout that meet wake the structure once | the same with a timeout of 1 ms; and the emitted code: append and claim under one lock | Holds in the same places (2026-12-22); the emitted code is not pinned |
| The lock holds and gives back everything, and never holds Abort | operations sent during a locked case, by the page's code and by raw bytes | Holds for operations sent as bytes; Abort ends the Run during one. The page's side: `panel-lock.test.mjs`, `application-panel.test.mjs`, and by hand in the editor (2026-12-22); a built application's window is **not tried by hand** |
| A hostile viewer cannot fill the memory, nor write outside | the malformed blocks of `panel-inbox.test.mjs` with the new form, and a flood | Malformed blocks: `panel-inbox.test.mjs`; a flood, in the JavaScript host only |
| The mouse and the keyboard as LabVIEW tells them | the measured sequences and the table of keys | `operator-events.test.mjs`; that they keep their order with the values, `event-structure.test.mjs`; by hand in the editor (2026-12-22) |
| A structure among random diagrams gives what the reference gives | a placement in `random-diagrams.mjs`, with operations fired by the test | Three placements, with Value (Signaling) as the event; 2000 diagrams on 2026-12-22 |
| Producer/consumer with events | the same program in Solder and in LabVIEW | `examples/burst-bench`: the same log and chart as LabVIEW for Linux (`burst-bench.test.mjs`); by hand in the editor and in a built application (2026-12-22) |

### Decisions taken

1. The event is born in the module and the inbox keeps every operation (points 1 to 4). **Accepted on 2026-12-22** by the developer, as
   what is closest to LabVIEW.
2. The lock is held in the module and in the viewer, and is ticked for a new Value Change as in LabVIEW (point 5). **Accepted on
   2026-12-22** by the developer ("Sí, como LabVIEW").
3. Stage A offers three groups, each finished before the next: Value Change and Timeout; the mouse's and the keyboard's; Panel Close?,
   the first filter event. The dialog lists the rest greyed, with the reason. **Accepted on 2026-12-22** by the developer ("Los tres
   grupos").
4. The file's form, events by name in format 15 (point 8). **Accepted on 2026-12-22** by the developer ("Sí, por nombre").

## DT-147

**A variant is one block of bytes: the type of what it holds, the value in its flat form, and its attributes. The compiler writes the
type, the runtime library converts the data by it inside the module, and to everything that only carries a value a variant is a string.**

- **Status:** Accepted on 2026-12-22 by the developer, who left its design to the main session ("Empieza con Variant […] no hace falta
  que me preguntes, te dejo mano ancha"). **Its base is built (2026-12-23): the type, To Variant, Variant To Data, the Variant Constant,
  the coercion, the panel's values, and Set, Get and Delete Variant Attribute. The comparisons, the events and the editor are not ("What is left").**
- **Builds on** [DT-067](#dt-067) (a path, the first value kept as a string's block), [DT-120](#dt-120) (nothing leaves the module),
  [DT-121](#dt-121) (the runtime library), [DT-127](#dt-127) (panel values as flat bytes). Completes [DT-146](#dt-146)'s row "Variant".
- **Why:** a queue of orders, an event of several controls or a table of settings needs one wire for values of different types.

### What was measured in LabVIEW (2026-12-22 and 23, for Linux)

Reports `labview-captures/reports/2026-12-22-variant-conversions.md` and `2026-12-23-variant-*.md`. Nothing is measured on Windows.

1. **Variant To Data converts by family.** Numbers always; Booleans, strings and paths into their own kind; enums when their items agree over
   the shorter list; arrays of the same dimensions and clusters of as many elements, one by one, whatever the names; a cluster of
   elements alike into a 1D array. Anything else is error 91 with the default of the **type**, not the value wired to `type`.
2. **A variant inside a variant is reached through every level** for data. Asked for as a variant, one level is taken off, and the
   attributes of the outer level are lost, even when there is only that one. A variant that holds nothing gives error 1.
3. **Attributes stay while the wire is a variant**: clusters, arrays, queues, shift registers, locals.
4. **Where a variant meets another type the result is a variant**, in any order: a Case tunnel, Select, Build Array, a shift register. Where
   the type is fixed, data goes into a variant and a variant never into data: that wire is broken.
5. **Set** with the name "" is error 1. **Delete** with the name "" deletes all, as with none. **Get** of a name that is there but does not
   convert into the default's type is error 91, found? FALSE and the default's **value**. Names are in the order of their bytes.
6. **Equal?** looks at the type, the data and the attributes; not at labels nor at the names of a cluster's elements, but at an enum's items.
   NaN equals NaN and -0 equals 0. Less? and Greater? order variants too, by a rule not derived. A variant against plain data is broken.
7. **An event case for controls of different types** gives OldVal and NewVal as variants, DBL with I32 included, with the control's own type
   and label and no attributes; two controls of one type keep it.

### Decision

1. **One scalar type, `variant`**, laid out in memory as a string: a cell whose block holds the bytes. Queues, arrays, clusters, locals,
   subOVIs and copies between threads carry it with the code they have.
2. **The block** is the type's bytes, the data's and the attributes', each with its length; an attribute is a name and a variant's block.
   Attributes are kept sorted by the bytes of their names. One that holds nothing and has no attributes is an empty block.
   The type's bytes are a tag and what it needs (`core/model/variant-type.ts`, `variant_type.rs`): they keep a path a path and an enum its
   items; a type the library does not convert (a refnum, a resource name) goes as its JSON and its layout, and only into itself.
3. **The conversion is the library's**, over flat forms, since the type is known only while the program runs. Bytes cut short are a
   mismatch, never a read past them.
4. **On the panel** a variant is `{ type, value, attributes }`. The host builds and reads its block; the module takes what a viewer sends as
   bytes that may be malformed, and reads those as a variant that holds nothing.
5. **Typing:** any type coerces to `variant`, with its dot; nothing coerces from it. A variable of the type system that meets a variant becomes
   one, in either order (`joined` in `core/model/graph.ts`).
6. The file's schema gains `variant` in format 15, which no release has written yet.
7. **Get Variant Attribute is one node whose outputs follow its `name` input**, as Read from Text File's follow `count`: the port `names` is the
   array of names, or with `name` wired the Boolean `found`; `values` is the array of variants, or the value in the type of `default value`. In the
   file the ports keep those two names. `name` is required once `default value` is wired (`required-with` in `blocks.json`).

### Contrasted with

- **A tagged union laid out in the module's memory, with pointers to its parts:** faster to convert one number, but every place that copies,
  frees or passes a value between threads would have to learn to walk it. The flat form exists and is tested.
- **The type as an index into a table of the module:** shorter. Rejected: a value that crosses to another module, to a viewer or to a file would need
  the table too.
- **Converting in the host**, which has the types as JSON: rejected by DT-120.

### Amendment of 2026-12-23: a counted value with a tree of attributes

**Proposed by the main session and accepted by the developer on 2026-12-23. Step 1 found that the heap had to change first; it has ([DT-148](#dt-148), 0.18.1).** It replaces points 1 to 3 of the decision above; the nodes,
the diagrams, the `.ovi` file and the panel's bytes do not change.

**A variant is one reference to a value that is never changed while anybody else can see it. A wire that branches counts one more user and
copies nothing; a change makes a new value that shares with the old one all it did not touch.**

- **Why:** the flat block is written whole on every Set, and copied whole again into every shift register, array and cluster that keeps it. LabVIEW
  gathers 4000 attributes in 13 ms and Solder in 285; 16000, in 88 ms and in 4.6 s.
- **How it was chosen:** twelve agents were given the problem, with no answer suggested, each from another field (functional and dynamic languages,
  databases, dataflow compilers, binary formats, dictionaries, memory management, component systems, editors, real time, scientific data, first
  principles). Each built a prototype; the main session measured them all again, one at a time, and put them through one examination: random operations
  against a model, damaged bytes, 100 000 nested variants, blocks left over. Eleven came to this design and one to a trie in place of the tree.
  They are copies of one model, so their agreement weighs less than the numbers. Reports, prototypes and bench:
  `labview-captures/variant/architectures/`.

In ms, one thread, on a copy of Solder's heap with atomic counts, V8:

| Work | Flat block (today) | Flat, with an index | **Tree of 32** (prototype 8) |
|---|---|---|---|
| gather 1000 / 16000 | 23 / 3842 | 2.9 / 459 | **2.1 / 43** |
| read 16000 | 1320 | 11.5 | **7.4** |
| branch and change both, 100 times, 4000 attributes | 99 (27 MB) | 72 (27 MB) | **38 (2 MB)** |
| 50 labels on 8 MB of data | 121 | 61 | **4.5** |
| 100 000 numbers in and out | 43 | 21 | **13** |
| 30 000 numbers with three labels | 86 | **28** | 45 |
| to bytes and back, 10 / 16000 attributes | **0.002 / 0.33** | 0.001 / 0.68 | 0.011 / 7.4 |

#### Decision

1. **A cell holds the address of a counted body**, 0 for the variant that holds nothing. A body has its count, the type's bytes and the data (inside it when
   they are short, else in a counted block of their own, so a label on 8 MB does not copy them) and the root of its attributes.
2. **The attributes are a B+ tree** ordered by the bytes of their names, up to 32 in a node (16 since 2026-12-31, [DT-179](#dt-179)), each a name and a reference to a variant. Three attributes
   are one sorted node. A change copies the nodes from the root to the leaf, and writes in place the ones whose count is 1. No cycle can be made: a value
   only holds values that existed before it.
3. **Counts are two functions of the module**, retain and release, written with our encoder's atomic instructions and imported by the runtime library as
   `asignar` is, with a pointer type of its own in Rust. Not Rust's `Arc`: the library is built without WebAssembly's atomics, where it would count
   without them and say nothing, and the compiler flag that adds them warns that it will be refused.
4. **Who owns what.** A cell owns one reference. Keeping a value (a shift register, a tunnel, a feedback node, a local, a subOVI's terminal, a cluster's field,
   an array's element) retains the new one and then releases the old one. A node reads its input wires without counting. The elements past the end of an array
   that shrank keep their references until they are used again, as strings keep their blocks. One function of `memory-ops.ts` does it, by type, and
   no other code moves the address of a variant.
5. **A cell that another thread may overwrite** (a local, a global, the panel's) is read and retained under the lock it already has.
6. **Outside the module it is bytes**, in today's form: the panel, a global of another module, a file. Reading them refuses names out of order or
   repeated, and a depth or a size past a limit; today's reader does not look at the order. Writing them has a limit too: a value that holds itself
   twice, again and again, is small in memory and has no end as bytes.
7. **Queues carry bytes at first and references later** (step 5). Until then a queue of large variants is slower than today.
8. **No walk is recursive** over how deep variants are nested: dropping, comparing, reading and writing keep their own list.
9. The compiler need not know which use of a wire is the last. If it learns to some day, gathering takes a quarter of the time.

#### Order, each step with what stops it

1. **Before anything else, what the bench could not say:** the prototype in shared memory with several threads that make, branch and drop variants at once, on V8
   and on wasmtime. *Stops if* two threads working on variants of their own take longer than one doing the work of both: the heap's single lock would
   have to change first, in a decision of its own. ***Done on 2026-12-23, and it stopped: see "Step 1" below.***
2. The tree and its counts in the runtime library, with the common examination as tests. ***Done on 2026-12-24:** `attribute_tree.rs` (`ordered_tree.rs` since DT-179), `variant_value.rs`,
   `variant_codec.rs`, `counted.rs` and `core/compiler/counts.ts`.*
3. Ownership in the compiler (4 and 5), with **a count of the bodies alive** read by the tests: random diagrams with variants
   (`random-diagrams.mjs`) must end with as many as their cells hold.
4. The functions already built move to it; their tests do not change. The same diagrams as LabVIEW's are timed again.
   ***3 and 4 done on 2026-12-24, together: see "Steps 3 and 4" below.***
5. Queues and events carry references, and release them on flush, overflow and destroy.

**Target:** the diagrams of `2026-12-23-variant-attributes.md` within twice LabVIEW's times, and a variant with three attributes no slower than today.

#### Step 1: several threads (2026-12-23)

Prototype 8 on the module's real memory functions, in shared memory, the same `.wasm` on V8 and on wasmtime 48.0.12 (`architectures/threads`). **Right on both**, with 1 to 8
threads: variants of their own, one shared by all and changed by each in its branch, and variants handed from one thread to another; no wrong value and no block
left over. **Not fast enough:** each thread doing the same work, ms, with the heap as it is and with an experiment in which each thread keeps
up to 256 of the blocks of each size that it frees:

| Work of each thread | Engine | 1 thread | 2 | 4 | 8 | *kept blocks:* 1 | 2 | 4 | 8 |
|---|---|---|---|---|---|---|---|---|---|
| gathers 1000 attributes, 60 times | V8 | 98 | 375 | 975 | 2364 | 101 | 143 | 240 | 509 |
| | wasmtime | 111 | 428 | 1154 | 2552 | 129 | 164 | 238 | 493 |
| 60 000 numbers with three labels | V8 | 92 | 502 | 1680 | 4004 | 76 | 126 | 123 | 152 |
| | wasmtime | 112 | 1307 | 1915 | 3810 | 126 | 171 | 257 | 279 |
| 40 000 branches of one shared variant | V8 | 83 | 364 | 962 | 2214 | 84 | 244 | 465 | 732 |
| | wasmtime | 107 | 393 | 1147 | 2355 | 112 | 263 | 354 | 434 |

- With the heap as it is, two threads take 375 ms for what one does in 196: the condition to stop. The cause is the heap's single lock, as the experiment shows:
  with kept blocks they take 143.
- **It is not the variant's alone.** Today's flat block, with three labels, goes from 148 ms on one thread to 7768 on eight, and to 194 with kept
  blocks. In compiled diagrams it is what the runtime library's functions pay, number to text among them; arrays of numbers hardly do ([DT-148](#dt-148)).
- **So the heap comes first**, in a decision of its own, and step 2 waits for it. The experiment is not its design: it finds the thread by its
  stack, and says nothing of blocks kept by a thread that has ended.

#### Steps 3 and 4: ownership in the compiler (2026-12-24)

- **The variant is a type of its own in memory** (`inMemory` left it as a string). `copyValueTo` copies one with the library's `variant_copy`, and so does everything
  that keeps a value: registers, tunnels, arrays, clusters, subOVIs, locals, the panel, events. `flat-values.ts` writes and reads its bytes with
  `variant_flatten` and `variant_unflatten`. The nodes read their input cells without counting.
- **The count of what is alive** needed nothing in the module: `test/core/heap-census.mjs` walks the heap of a Run that is over and counts its blocks in use, of
  any type. One that is given back twice shows as well.
- **Asked for as a variant**, an attribute or what a variant holds is shared and not turned into bytes: a dictionary inside a dictionary is read
  as fast as a number.
- **Lost for now:** a probe does not show a variant (it showed its raw bytes), and the Value property of a variant control cannot run (it ran as a string).

ms, V8 / wasmtime, the diagrams of `2026-12-23-variant-attributes.md`:

| | 100 | 1000 | 4000 | 16000 |
|---|---|---|---|---|
| gather: LabVIEW | 0.15 | 1.9 | 13 | 88 |
| before | 0.26 | 17 | 285 | 4600 |
| **now** | 0.11 / 0.17 | 2.1 / 2.9 | 21 / 27 | 98 / 105 |
| gather and read, now | 0.17 / 0.31 | 2.2 / 3.3 | 9.7 / 15 | 50 / 73 |

A turn of a loop that puts three labels on a number takes 1.2 µs on V8 and 2.1 on wasmtime (1.6 and 3.0 before); ten labels, 4.2 and 7.6 (6.4 and 11.8). A queue of
variants still turns them into bytes and back, and takes no longer than before.

**Found, not the variant's:** a loop with two nodes or more whose error out is not wired takes 40 to 50 µs a turn, against about 1 with the errors wired or automatic error
handling off: as any of them may stop to ask, the body becomes clumps of its own that are started at every turn.

#### Labels, and events of controls of different types (2026-12-24)

- **The label goes before the type's bytes** (`variant-type.ts`), so whoever reads the type passes over it: a conversion and Equal? do not see it (measured). A panel gets it
  as `label`. It is the control's, when the control is wired straight into To Variant or into a terminal that takes a variant.
- **A case that handles controls of different types** gives OldVal and NewVal as variants; an I32 beside a DBL is enough, or two enums with other items (measured). The
  event stays as it was, flat bytes of its control's own type. What is new is a word in the table of who handles it: the cell of the type and
  the label of that control, for the cases that need it. So one event is plain in one case and a variant in another.
- **Unverified:** a variant control among them (here OldVal and NewVal are its own variants, not variants of variants); the label of an attribute's value.

#### What it costs

- **A forgotten release is a leak and a forgotten retain reads freed memory**, in programs that run for months. This is the price of the design, more than the
  tree; it is why step 3 comes with its count.
- To bytes and back is some 20 times slower for large variants: a panel that shows one, a global, a queue until step 5.
- About 100 bytes for each attribute, against 25 to 30.
- A variant inside a cluster that is itself held by a variant stays as bytes there, and is built again when it is taken out.

#### Contrasted with

- **The flat block with an index of its names:** a tenth of the code, no ownership to keep, and the best with three labels. Rejected: gathering
  is still quadratic, 10 times slower than the tree at 16000. **It is the way back** if step 1 or step 3 fails.
- **One sorted array shared by count, copied when it is changed** (Qt, Swift's arrays): in our compiler the shift register still holds the old one, so it copies
  all each turn: 2.5 s at 16000, without atomics.
- **A hash trie** (Erlang, Clojure): not in the order of the names, and names chosen to collide make it slow. **A trie on the bits of the name** (prototype 6): as fast,
  the best at reading, slow with names that are prefixes of each other.
- **Two forms, flat until the first change** (PostgreSQL, GLib): cheap to send and to change. Rejected for now: two codes for everything and the
  moment to pass from one to the other. It could be added to this one if sending turns out to matter.

#### Unverified

WAMR; the times inside a compiled diagram; whether LabVIEW's own is a red-black tree, as posts in its forums say.

### What is left

| Piece | State |
|---|---|
| Less?, Greater? and the other two that order | LabVIEW runs them and its rule is not derived (§6): the node says it is not measured |
| Equal? of two arrays of variants | LabVIEW gives an array of Booleans, element by element; no comparison takes arrays yet (M5) |
| Insert Into Array, Replace Array Subset | not compiled for any element that is not a scalar (M6) |
| Labels | kept from a control wired straight into a variant and in OldVal and NewVal. How LabVIEW carries one through a tunnel or a function is not measured: there it is lost. A constant's own label is not kept |
| The control and the indicator on the panel | hiding the scroll bars, and Cut, Copy, Paste and Clear Data, are greyed. Not measured, and shown as the nearest thing that was: a refnum, an index of three digits or more, an array or a cluster in a variant inside another, an array of variants on the panel; whether the wheel scrolls the text. After 1000 elements or attributes Solder writes "…": LabVIEW's limit, if any, is not known |
| The constant on the diagram | LabVIEW's can be stretched, and Show Type and Show Data say what it holds; its menu is greyed. The menu of the terminals was not read |
| Data Type Parsing; Flattened String To Variant and back | not begun |
| A time stamp in a variant | waits for the type (DT-097) |

### How it is verified

| Claim | What fails when it is broken | Status |
|---|---|---|
| Variant To Data gives LabVIEW's data or its error 91 | every measured pair of types, against the values LabVIEW gave | `test/core/variant-conversions.test.mjs`, on V8; the time stamp's left out |
| A variant asked for as a variant loses the outer attributes only | one of one level and one of two | `test/core/variants.test.mjs` |
| Type and attributes cross the panel both ways | values written and read back, on one thread and on a pool | `variants.test.mjs` |
| Set, Get and Delete give what LabVIEW gave | every measured row, with an error and a warning coming in | `test/core/variant-attributes.test.mjs` |
| The order of the wires does not change the type | a Case tunnel and Build Array, number first and variant first | `variants.test.mjs` |
| A variant is what a plain ordered map says after any changes, and none is left over | 60 000 random operations, 100 000 nested ones, 8 threads | `variant_value_tests.rs` |
| Equal? and Not Equal? answer as LabVIEW, and Select takes a variant with any type | the 35 rows measured or that follow from them, in both orders; the wires that break | `variant-comparison.test.mjs` |
| OldVal and NewVal of controls of different types are variants with each control's type and label | the pairs measured, in both orders, on one thread and on a pool | `variant-events.test.mjs` |
| On the panel: the palette (it drops an indicator), the box, the text of each kind of data, Show Type and Show Data, the menu, the smallest size and that nothing is typed are LabVIEW's; how a type is described is worded anew. A default value is kept in the file with its type, its label and its attributes | what was measured of each; a saved default read back equal | `test/editor/variant-panel.test.mjs` |
| A producer/consumer whose messages carry a variant | the same program in Solder and in LabVIEW | `examples/settings-bench`: the same log, changes and texts as LabVIEW for Linux (`settings-bench.test.mjs`); by hand in the editor and in a built application (2026-12-24) |
| On the diagram: the palette, the sizes, the places of the terminals, the wires, the coercion dots and Get's names with `name` wired are LabVIEW's | what was measured of each | `test/editor/variant-nodes.test.mjs` |
| Every place that keeps a variant counts it once, and lets go of the one it had | the blocks in use after few turns and after many, in 16 structures, on a pool and from Run to Run | `variant-ownership.test.mjs` |
| Diagrams of variants give what copying them whole would | random diagrams against an evaluator, and the blocks in use after each Run | `variant-diagrams.test.mjs` |
| A wire carries a value | three turns of a loop, indexed and through a shift register | `variants.test.mjs` |
| Bytes cut short, damaged or out of order are not read past nor believed | short data, a count too large, 50 000 damaged blocks | `variant_convert_tests.rs`, `variant_codec_tests.rs` |

**Unverified:** an empty variant that has attributes, asked for as a variant (here error 1), or with all of them deleted (here found? TRUE); an
attribute that is an empty variant, asked for with a default (here error 91); an array wired straight into an array of variants (here a
broken wire); a string and a variant in one tunnel (here a variant, as measured with a number).

## DT-148

**The Run's heap for several threads. Each thread keeps free blocks of its own, by size, and takes and gives them back with no lock. When it has none, or
too many, it exchanges a whole batch with a store that all share, and only that takes the lock. Written in the module, like today's heap.**

- **Status:** Accepted on 2026-12-23 by the developer ("sí, apruebo la DT-148, empieza por las pruebas"); built the same day. It amends [DT-042](#dt-042) and [DT-063](#dt-063) §2, and
  step 2 of DT-147's amendment (the variant, on its own branch) waits for it.
- **Why:** the heap has one lock, taken by every block asked for and every block given back. DT-063 put it there when the pool came, and it is right, but eight
  loops that ask at once spend their time in the queue.

### Measured (2026-12-23)

Independent For Loops in one diagram, each doing the same work, so the ideal is a constant time. ms with 1 and 8 loops; every column in
`labview-captures/reports/2026-12-23-parallel-loops-memory.md`.

| Body | LabVIEW | V8 today | V8, prototype | wasmtime today | wasmtime, prototype |
|---|---|---|---|---|---|
| square root | 22 → 25 | 20 → 34 | 19 → 33 | 21 → 34 | 25 → 34 |
| select and join strings | 506 → 3432 | 105 → 450 | 106 → 139 | 141 → 755 | 137 → 142 |
| number to text | 36 → 154 | 49 → 1999 | 34 → 46 | 76 → 2271 | 78 → 82 |
| array of 20 numbers | 19 → 27 | 36 → 91 | 39 → 74 | 140 → 341 | 165 → 209 |
| to variant and back | 41 → 604 | 170 → 5308 | 127 → 183 | 207 → 5566 | 163 → 244 |

- LabVIEW slows down with strings and variants too. Solder today is 9 to 15 times slower than it in the two worst rows; with 8 loops the prototype is faster than it in both, though one loop alone with variants
  is still 3 times slower (41 against 127).
- The prototype passes the core's tests on V8 but for ten that do not concern results (six lacked a test program, four look at the module's shape). It is a
  throwaway, not reviewed.

### Decision

1. **Each thread's blocks.** A table of the thread's own: for each size, its first free block and how many it has. Taking and giving back are an ordinary load
   and store, with no atomic. The table is in the Run's memory; a global of the module, which each thread has its own of, says where it is.
   A clump that parks and resumes on another thread carries nothing: a thread's table is used only within one call.
2. **The shared store** keeps, for each size, batches: chains of a fixed number of blocks, linked through the free blocks themselves. A thread with none of a size
   takes one batch; one that reaches two gives one back. Under the lock a batch is one link, whatever its length.
3. **Sizes of a batch:** 16 KB, at most 64 blocks. The first of each size a thread uses is cut from the end of the heap, one piece for one
   thread, so two threads do not start by writing in neighbouring blocks. From 32 KB up a block goes straight to the store: there the copy costs more than the lock, and
   threads would keep too much.
4. **A block given back by another thread** stays with the one that gave it back, and returns to the others in batches. A producer and a consumer therefore pass
   memory round without growing.
5. **From one Run to the next** (*corrected while building, 2026-12-23*). The proposal said that a thread's blocks go with the Run's memory. They do not: an OVI that stays
   loaded keeps its memory for its next Run ([DT-045](#dt-045)), with new instances, and what only an instance knew would be lost at every Run. So the tables stay in
   the memory: `prepare_run` makes sure there is one for each thread, keeping those there are with their blocks, and `run_thread` takes its own. The
   coordinator has one more. Within a Run no thread of the pool ends, so nothing else is needed.
6. **The bound:** a thread keeps less than two batches of each size, so at most about 260 KB in all, and only of the sizes it uses. The batch is a
   constant of the target, smaller for the embedded one; with one thread a batch of one block is today's heap.
7. **The blocks do not change:** same sizes, same header, same alignment. Whoever uses the heap (the compiler, the runtime library, the host) is not touched.
8. **Running out of memory is said.** Today the answer of `memory.grow` is thrown away, so a Run that does not fit fails with "memory access out of bounds" (tried). The new heap checks it, and the Run
   ends with "The OVI ran out of memory." on every host. Its memory is not kept: the next Run starts afresh. What LabVIEW says and keeps is not measured.
9. **The library's stack is the thread's too** (*added while building*). Each instance took 64 kB from the heap for the runtime library's stack and never gave it
   back, so an OVI that stays loaded lost 64 kB a thread at every Run (measured: 262 160 bytes a Run with 4 threads; in 0.18.0). It is kept in the thread's table.
10. **An array whose bytes do not fit in 32 bits** was given the small block of what was left over (2^29 elements of 8 bytes asked for 8 bytes). It is now out of memory.
   *2026-12-24 (issue #2):* the count itself wrapped before it got there: 65536 × 65536 is 0 in 32 bits, and so is the sum of enough arrays in a Build Array. Counts are
   multiplied and added by the heap's `count_of_sizes` and `add_counts`, and past 2^31 − 1 elements, what an I32 holds, it is out of memory.

### Built (2026-12-23)

`core/compiler/heap.ts`. The same diagrams, ms with 1 and 8 loops, on the branch's code (it has no variants yet): V8, square root 22 → 34, strings 103 → 84, number to text 39 → 49,
array of 20 numbers 38–49 → 51–86; wasmtime, 22 → 34, 138 → 181, 83 → 86, 160 → 166. The small array takes what it took before in alternate runs.

### Contrasted with

- **tcmalloc's per-thread mode** (Google): this design, reduced: a list per size and thread, batches to a central one. Not taken as code: it is C++ over an operating system.
- **mimalloc** (Microsoft): each thread owns pages, and a block freed elsewhere returns to its owner's page. The best known, and it works in WebAssembly:
  Emscripten offers it because its default heap has our problem (web.dev, 2025-01-30). Rejected **on reading it, not on trying it**: about 12 000 lines of C and a C compiler in
  our build; it reserves its memory up front, against the embedded target; its general cases (threads that end, giving memory back to the system) do
  not occur in a Run. It would replace a heap the compiler emits and the host shares. **It is the way out** if this one proves short.
- **A lock for each size:** less queue, but loops that do the same work ask for the same size, which is the case measured.
- **Lists without a lock (compare and swap):** all threads still fight for one word, and a block that comes back at the wrong moment corrupts the list (ABA).
- **Fewer temporary blocks in the runtime library:** worth doing for its own sake, but each function would have to be right for ever; the variant's tree
  needs many small blocks anyway.

### What it does not solve

- A block never returns from one size to another, as today: a program that uses many large blocks of one size and then of another keeps both.
- The square root and the arrays still lose something with 8 loops. It is not the heap; the cause is not known.
- **Read, not tried:** the abort of last resort can stop a thread in the middle of the heap's work, and that memory is kept for the next Run. It was so before.

### Steps

1. Tests first: threads that take and give back every size; a thread that takes and another that gives back; the bound of point 6; a memory that does not fit.
2. The heap in a file of its own, on a branch from `main` that has the fix of the leak in arrays of strings.
3. The whole suite on both engines, one thread and a pool; 2000 random diagrams; the times above again.
4. A long check of memory in the suite: the heap ends in the same place after few turns and after many, for every kind of data. It would have caught that leak.

### How it is verified

`test/core/heap.test.mjs`. Six faults were planted one by one (no lock, never giving back, a batch not cut from the rest, the tables of former Runs lost, the stack taken
at every Run, the 32 bits) and each was seen by at least one test.

| Claim | What fails when it is broken | Status |
|---|---|---|
| No block is in two hands | 4 threads writing their number in blocks of 1 byte to 100 kB and reading it back | Verified on V8 |
| Memory does not grow with the turns | producer and consumer; 100 Runs over one memory; an OVI's twentieth Run against its third | Verified |
| A thread keeps no more than its bound | a burst of 10 000 blocks, then as many on another thread | Verified |
| A thread with blocks of its own takes no lock | it works with the lock held by nobody who will let it go | Verified on V8 |
| No memory left is an error with its cause | a Run with a maximum of 32 MB, on one thread and on a pool | Verified |

**Unverified:** WAMR; more than 8 threads; a program running for days with it.

### Amendment of 2026-12-29: a thread sees at once the memory another has grown

- **What happened.** GitHub's tests of 2026-12-27 ended once with "memory access out of bounds" in a thread of the pool (`variant-diagrams.test.mjs`). V8 tells the other threads that a shared memory has grown, and each takes note at its next
  pause, the start of a function or a turn of a loop. Until then its loads and stores work, but its atomic instructions, `memory.copy` and `memory.fill` compare with the size it knew and trap, though the memory is there. Measured in
  WebAssembly alone, with nothing of Solder, on V8 13.6 (Node 24) and 14.6 (Node 26): 2 to 16 % of the blocks used right after growing, in the ways that trap. That the failure of GitHub was this one is the likely cause, not proven: that test was
  run 80 times more and did not fail.
- **Decision.** Who may have just been given a block of another thread looks first (`memory-growth.ts`): when the heap ends past the memory it knows, it grows by zero pages, which brings the size up to date. A block passes to another thread only
  through a lock or with a clump, so the three locks look once they are in, and `run_one` before it runs the clump. It costs two loads and a comparison.
- **Not done:** a check at each atomic instruction and copy, which are many and in the runtime library too; and growing all the memory at the start, which does not know how much.

| Statement | Mechanism | Status |
|---|---|---|
| A block of the memory another thread has just grown can be used at once | `grown-memory.test.mjs`: two threads, the real lock and heap; without the look it failed 11 times of 83, with it none of 140 | Tested; needs luck to fail |
| Every way a block passes to another thread looks | the same file, on the emitted code | Tested |

## DT-149

**Stacked shift registers, and version 16 of the file format**

- **Status:** Built on 2026-12-24, in the session in which the developer asked for the whole of 0.20.0. It follows LabVIEW as measured
  (`labview-captures/reports/2026-12-24-stacked-shift-registers.md`). The key of point 4 is the one issue #18 asked for.

1. **One node, a pair of ports per element.** The left terminal stays one node of the graph, with `config.stack` elements and the ports `init`, `init-1`… and `value`,
   `value-1`… (`core/model/shift-register.ts`). *Rejected:* a node per element, which every place that knows a pair (deleting, sliding, the file, the compiler) would
   have to keep together.
2. **By value, a local per element; by reference, a place per element and one more.** The end of a turn copies the new value into the free place, and the
   oldest element's place is the next free one. Nothing else is copied, however many elements there are. With one element it is what there was before.
3. **The edits keep each wire with its element** (`shift-register-elements.ts`): inserting or removing one renumbers the ports of those below it.
4. **Format 16.** `"elements": 3` on the register, and `register.left.2`, `structure.register.2` for the elements from the second on, numbered by the turns ago their
   value is from. A wire into a Case's output tunnel keeps its bends under `case_1.out@frame`: before, the frames shared one key and only one set was kept (issue #18).
   The migration gives each frame the set it was drawn with.

| Claim | What fails when it is broken | Status |
|---|---|---|
| Each element gives the value of one more turn ago | `stacked-shift-registers.test.mjs`; random diagrams through 2 and 3 elements | Verified |
| A string or an array in the stack is not written over | the strings test, where each turn reads the oldest element | Verified |
| Some initialized and others not breaks the OVI | `stacked-registers.test.mjs` | Verified |
| Every frame's bends are saved | `structures.test.mjs`, `format-versions.test.mjs` | Verified |

**Not measured in LabVIEW:** the values after closing and opening the VI, shrinking the stack by its top edge.

## DT-150

**The Diagram Disable and the Conditional Disable Structures: what is not active is left out of the graph before the compiler sees it**

- **Status:** Built on 2026-12-24, in the session in which the developer asked for the whole of 0.20.0. It follows LabVIEW as measured
  (`labview-captures/reports/2026-12-24-disable-structures.md`).

1. **One transformation of the graph** (`withActiveFrames`, `core/model/disable-structure.ts`), before `ejecutable`, the Error List and the compiler: the frames that are not
   active go with their wires, and the structure becomes a sequence of its one frame. LabVIEW holds the structure's outputs until the frame has finished and starts it when
   every input is there (2001 ms both ways), which is what a sequence does. *Rejected:* a Case with a constant selector (the code of the other frames would be compiled, with
   its faults), and splicing the frame into the diagram (outputs would come out early).
2. **The editor resolves the whole diagram**, since a disabled frame is drawn and edited like any other: its broken wires show, and count for nothing. An output tunnel
   takes its type from the active frame first.
3. **A panel object whose terminal is disabled stays on the panel** with its value: its terminal is kept, marked `leftOut`, and nothing is emitted that reads or writes it.
4. **What is active** is `enabled` in a Diagram Disable. In a Conditional Disable it is the first frame whose conditions hold, or the Default, which it must have. The
   symbols belong to the catalog (`Catalog.symbols`, `conditional-symbols.ts`), so everything that looks at a diagram sees the same ones: the system it runs on, and
   `RUN_TIME_ENGINE` True only in a built application.
5. **An `.ovi` says all its frames** (format 16): `"enabled": true` on one, or `"conditions"` and `"default"`.

| Claim | What fails when it is broken | Status |
|---|---|---|
| Only the active frame runs, and gives its tunnels their type and value | `disable-structures.test.mjs` (core); random diagrams in the enabled frame | Verified |
| A fault in another frame breaks nothing | the same, with a broken wire and an unwired Add in each frame | Verified |
| Outputs wait for the whole frame | a Wait of 2000 ms on the virtual host | Verified |
| Conditions give what LabVIEW answered on Linux | its eight answers | Verified |
| The menus, the dialog, the dimmed code | `disable-structures.test.mjs` (editor) | Verified |

**Not verified in LabVIEW:** the symbols' values on Windows and macOS (from NI's help); a subOVI that is missing in a disabled frame (here it still breaks the OVI).
**Not done:** Duplicate, Rearrange and Remove Empty Subdiagrams, a project's own symbols.

## DT-151

**Mathematics ▸ Elementary: the trigonometric, exponential and hyperbolic functions, computed by the runtime library**

- **Status:** Built on 2026-12-24, in the session in which the developer asked for the whole of 0.20.0. It applies [DT-123](#dt-123) to 38 functions of LabVIEW's palettes, as
  measured (`labview-captures/reports/2026-12-24-elementary-math.md`).

1. **One table, `core/compiler/nodes/elementary-math.ts`**, from block to library function. All are computed in DBL inside the module; an SGL is rounded back at the end and an
   integer gives a DBL, as in LabVIEW. The two-input ones have `y` on top.
2. **The Expression Node's functions are the same ones** (`math_exports.rs`); what they lack is in `elementary_exports.rs`: the reciprocals' inverses, the hyperbolic reciprocals,
   powers, roots and Logarithm Base X. `atan2` is CORE-MATH's, from the upstream commit of the others.
3. **Where a function has no value, LabVIEW's answer:** Power Of X gives NaN for an infinity to the 0 and for ±1 to an infinity; the hyperbolic cosecant and cotangent and the
   inverse of the first give NaN at 0, though Cosecant gives an infinity.
4. **Where LabVIEW misses the exact value, Solder does not follow it**, as DT-123 decided for the Expression Node. LabVIEW for Linux gives asinh(1e-10) = 1.000000082690371e-10 (the
   eighth digit is wrong) and, with the same formula, 0 for asinh(-0). Solder gives the nearest double. The differences found, with the exact value of each, are listed in the test.

| Claim | What fails when it is broken | Status |
|---|---|---|
| Each function gives LabVIEW's value at 11 arguments, or the exact one | `elementary-functions.test.mjs` (core) | Verified |
| `atan2` is the nearest double | 40 pairs against 400-bit integers | Verified |
| The palettes, the terminals and the size are LabVIEW's | `elementary-functions.test.mjs` (editor) | Verified |

**Known:** a reciprocal (secant, csch…) is rounded twice, so it can miss the last digit: csch(2) does. **Not done:** complex numbers, which Solder has not; whole arrays, as in the other
numeric functions.

### Amendment of 2026-12-29: the numeric functions at their edges

125 functions were run in LabVIEW with every numeric type and some 21,000 cases (`test/core/labview-results.test.mjs`), and each difference was looked at on its own. The developer's rule: LabVIEW is followed, but not off a cliff; what is right is checked.

- **Corrected:** Sign of NaN is NaN; Swap Bytes and Swap Words leave a float as it is; Logical Shift, Rotate and the two with carry convert a float to U32, so a negative one is 0; Logical Shift and Scale By Power Of 2 by a count of 2^31 or more move every
  bit out; Scale By Power Of 2 no longer overflows on the way (1e-300·2^1500), and keeps 0 and NaN; Split Number takes a byte's bits as they are; Mantissa & Exponent gives the smallest numbers, −0, the infinities and NaN; a negative number to an infinity is NaN.
- **Not followed** (rule 2's exception), each group with its reason in `test/fixtures/measured/known-result-differences.json`: 0 to NaN, which LabVIEW gives as 1; (−1) to 1e300, NaN; a 64-bit count, of which it keeps 32 bits, so that 1 shifted by 2^32
  stays 1; which of 0 and −0 is the greater; 1/y rounded to an SGL; and the digits it does not write past the 17th.
- **Open:** LabVIEW breaks the wire of Absolute Value and Negate with an unsigned type, and of Split Number and Join Numbers with a float; Solder runs them, and following it would break OVIs that run today.

## DT-152

**The Formula Node: a language of its own, read and checked by the model and compiled into the diagram's own WebAssembly**

- **Status:** Built on 2026-12-24, the step 0.21.0 of the plan. The language and the look follow LabVIEW as measured
  (`labview-captures/reports/2026-12-24-formula-node-language.md`, `-look-editing.md`); what it leaves open is below.

1. **Four parts, one door.** `core/model/formula/`: the words (`lexer.ts`), the tree (`parser.ts`), the names and types (`checker.ts`) and a typed program (`program.ts`).
   `formula.ts` is what the rest asks: the ports and their types, the first fault with its line, the program. The Run arrow, the Error List and the compiler give the same answer
   because they ask the same function. *Rejected:* widening the Expression Node's parser, which has one variable, no statements and no types; an interpreter in the module
   ([DT-039](#dt-039)).
2. **Numbers as LabVIEW has them.** Every expression is computed in DBL and keeps whether it is an integer one. When it is stored in an integer, an integer expression wraps and a
   floating one is rounded to even and stops at the ends; an initial value always stops. `&&` and `||` compute both sides; `7/2` is 3.5; `1<<32` is 0.
3. **Compiled in line** (`core/compiler/nodes/formula-node.ts`, `formula-values.ts`): a scalar is a WebAssembly local, `break` and `continue` are branches. A loop spends the diagram's
   budget ([DT-041](#dt-041)), so it yields and Abort stops it: LabVIEW hangs on `while(1);`. A node with a loop runs in a clump of its own.
4. **Whole numbers in 64 bits where nothing can tell the difference:** an index, an integer variable's new value and a comparison of integers, while what they are made of fits an f64
   exactly. The sieve of 5 million went from 184 to 46 ms, and a moving average from 174 to 90.
5. **Arrays.** One declared in the text keeps its elements between executions and between Runs while the OVI is loaded; one that goes out starts from zeros. One wired in and written is
   copied first, since a wire carries a value. Out of its range an element reads 0 and is not written.
6. **The file** (format 17): `config.formula` has the text and the two lists of terminals; a port is the terminal's place in its list, so renaming keeps the wire.
7. **The text is a `<textarea>` of the page**, always there, so its caret, selection, clipboard and undo while typing are the browser's.

**Where Solder does not follow LabVIEW:** `&`, `|` and `^` with a negative operand, which give −8.99e-95 there and the operation on the bits here; `x++`, whose value there is x + 1 − 1
(0.10000000000000009 for 0.1); the last digit of some functions ([DT-151](#dt-151) §4); Abort.

| Claim | What fails when it is broken | Status |
|---|---|---|
| A formula gives what LabVIEW gives, or is refused | `formula-node-labview.test.mjs`: 670 formulas, type and value, to the last bit | Verified |
| No fault that those formulas miss | `formula-node-properties.test.mjs`: random programs against an evaluator of the tests; 8000 on each change | Verified |
| Abort stops a loop with no end, and what is beside it runs | `formula-node.test.mjs` | Verified on the virtual host |
| Placing, terminals, menus, resizing, the file | `test/editor/formula-node.test.mjs` | Verified |

**Not done:** Line Numbers, Remove and Rewire, Properties; arrays of three dimensions through a terminal. **Not measured:** whether `ceil`, `intrz` and `rem` give integers as `floor`,
`int` and `mod` do (here they do); how an unwired terminal starts a wire (here just outside its box, as a
tunnel's; a wire in course ends anywhere on the box); terminals that do not fit on a side of a small node.

## DT-153

**Mathematics ▸ Elementary & Special Functions: the nine palettes of special functions, by xsf and by Solder's own code in the runtime library**

- **Status:** Built on 2026-12-24, the step 0.22.0 of the plan: 46 of the 51 functions of LabVIEW's palettes. It extends [DT-151](#dt-151). Measured: 13 000 values of 50 VIs, and the look
  (`labview-captures/reports/2026-12-24-special-functions-look.md`).

1. **xsf** (`native/solder-library/xsf/`, BSD-3-Clause), SciPy's library of special functions in C++, vendored unchanged and compiled to WebAssembly as CORE-MATH is
   ([DT-123](#dt-123)), whose functions it calls as its `<math.h>`: the same digits on every machine. An OVI takes into its module only the functions it calls. The packages carry the
   licences. *Rejected:* porting each function by hand, with its errors to be found again.
2. **Solder's own, where xsf loses digits** (`native/solder-library/src/special/`): Kummer's M, by its series in 32 digits; Tricomi's U, by its integral with the trapezoidal rule, then by the
   recurrences in the direction that is stable; the parabolic cylinder function, by those two; and the discrete ones, with primes by Miller and Rabin's test and Pollard's rho, so a large I64
   does not hold the OVI.
3. **Where a function has a value is LabVIEW's word; which value, mathematics'.** Outside the domain LabVIEW gives it, NaN (or the infinity it gives); inside it, the exact value, as DT-151 §4 decided.
   LabVIEW for Linux misses digits in places: Struve's function by up to 30 % for a large x, the inverse error function in the sixth digit near 1, U in the third. It gives NaN inside
   the domain where its algorithm overflows (I of 1000, U with a whole `a` ≤ 0, D of −25): Solder gives the value. The list of what is not followed, each with its reason, is `NOT_FOLLOWED` in the test.
4. **`k` is the parameter m, the square of the modulus,** in the elliptic integrals and Jacobi's functions, though LabVIEW calls it `k` (measured: K(0.5) = 1.854).
5. **The four polymorphic ones are polymorphic OVIs of `ovi.lib/gmath`** ([DT-074](#dt-074)), as in LabVIEW, each instance an OVI around one node: the selector, Select Type and Automatic
   are those every polymorphic OVI has. The other functions are nodes of the catalog, not OVIs: their panels say nothing that the terminals do not.

| Claim | What fails when it is broken | Status |
|---|---|---|
| Each function gives LabVIEW's value, or the exact one, to 2 × 10⁻¹² | `test/core/special-functions.test.mjs`: 6 700 rows | Verified |
| Solder's own functions hold on arguments nobody chose | 14 000 random arguments against mpmath, by a script that is not in the repository: M exact to the last digits, U and D to 1.3 × 10⁻¹³ | Verified once |
| Huge orders and counts end within 2 s | the same test | Verified |
| The palettes, the terminals and the polymorphic ones are LabVIEW's | `test/editor/special-functions.test.mjs` | Verified |

**Not done:** the Zeta, Hankel (two) and Kelvin (two) functions, whose value is a complex number, a type Solder has not: greyed. An application built with Solder carries no copy of the licences yet.
**Differs:** in LabVIEW the icon of a polymorphic function changes with the instance.

*2026-12-25 (0.22.1): on Automatic a polymorphic node shows the inputs that only another of its instances has, and a wire into one picks that instance; deleting it goes back
(`offeredInputs` in `core/model/graph.ts`). Measured by hand in LabVIEW (`labview-captures/reports/2026-12-25-polymorphic-wiring.md`), which corrects the first report: it does go back. With an instance
picked by hand there is no such terminal, where LabVIEW lets a wire end and breaks it.*

## DT-154

**The rest of Programming ▸ Array, and every array function over elements of any type**

- **Status:** Built on 2026-12-25, the step 0.23.0 of the plan: 15 new nodes, and Replace Array Subset, Insert Into, Delete From, Sort, Rotate, Split and Search 1D Array with strings and clusters, which did not
  compile. Measured first (`labview-captures/reports/2026-12-25-array-rest.md`), several rules by random cases.

1. **An element is described by the bytes of its type**, those a variant has ([DT-147](#dt-147)), written once in the module's static zone. From them the runtime library
   (`native/solder-library/src/array/element.rs`) knows how to copy, clear and compare one, whatever is inside. *Rejected:* emitting each function for each type in WebAssembly, as the first ones were:
   15 functions by every kind of element, each with its own chance of a wrong copy.
2. **A function says which element goes where** (`order.rs`), and one routine moves them. A value is copied, never its address. Numbers and Booleans that are only moved keep the module's own functions, which
   move whole blocks.
3. **Two orders.** A sort needs one that orders everything: NaN after every number and equal to another. Search Sorted and Insert Into Sorted Array use Less?, as LabVIEW's halving does, so they give its results on
   an array that is not sorted or has NaN.
4. **Types** (`blocks.json`): an array taken whole, with its dimensions (`wholeArray`), its element (`elementOf`), a cluster of as many as the node says (`repeated`) and one whose elements are all alike
   (`uniformCluster`, `elementsOf`).
5. **Nodes that grow by rows** are one mechanism (`core/model/growing-rows.ts`, `growing` in the catalog), on either side of the node; Build Array and Compound Arithmetic keep theirs.
6. **The format goes to version 18**, for `outputs` and `cluster-size` in a node's configuration.

**Where Solder does not follow LabVIEW:** Sort 2D Array with NaN among the keys puts them last, as Sort 1D Array does, where LabVIEW leaves an order that depends on the places; Reshape Array to more than fits ends the
Run saying that there is no memory, where LabVIEW took all the computer's (it was killed by the system while measuring).

| Claim | What fails when it is broken | Status |
|---|---|---|
| Each new function gives what LabVIEW gives, by the table measured | `test/core/array-library.test.mjs` | Verified |
| The functions that move elements do it alike with numbers, strings and clusters | the same, against a model in JavaScript | Verified |
| An element is a copy, and going round takes no more memory | the same | Verified |
| Every order of a shuffle is as likely | the same: 1200 shuffles of 3, within five standard deviations | Verified |
| Sizes, terminals, stretching, menus, Cluster Size... | `test/editor/array-nodes.test.mjs` | Verified |

**Not done:** three dimensions or more ([DT-044](#dt-044)), so Reshape Array stops at two; Array To Matrix, Matrix To Array and the Matrix folder, which need the type; the inputs `less function` and
`equals function` of the malleable VIs, which take a class. **Not measured:** stretching by the mouse.

## DT-155

**Functions of one value over whole arrays and clusters, by one mechanism**

- **Status:** Built on 2026-12-25, for 0.24.0, measured first (`labview-captures/reports/2026-12-25-time-and-compare.md` §1).

1. **A function says that it is of one value** (`elementwise` in `blocks.json`: 121 of them, numeric, Boolean, comparisons, conversions, characters and numbers to strings) and nothing else. `core/model/lifted-types.ts`
   finds its types over what is wired, and `core/compiler/nodes/lifted-function.ts` puts the function's own emitter inside a loop for an array and once for each field for a cluster, however deep they go. A function
   added to the catalog gets it by the same word. *Rejected:* arrays function by function, 121 chances of a mistake; and a loop of the diagram's put by the editor, which the file would have to hold.
2. **What goes together** is LabVIEW's: arrays of as many dimensions, up to the smallest size; clusters of as many fields, whose labels are those of the first; an array of clusters with one cluster; and anything with a
   scalar. A list with a table, or a cluster with an array of numbers, breaks the last wire.
3. **Compare Aggregates** (`compare-aggregates` in the node's configuration, Comparison Mode ▸ in its menu) compares both sides whole, in the runtime library, over the flat forms of [DT-157](#dt-157): the first pair that differs
   decides, then the sizes, a table row by row; a NaN that decides makes only Not Equal? true. Compare Elements is how a node is placed, as in LabVIEW.
4. **Max & Min and In Range and Coerce take strings** too. In Compare Aggregates, In Range and Coerce coerces nothing: LabVIEW does not either.

**Where Solder does not follow LabVIEW.** To Upper Case and To Lower Case take no numbers, which LabVIEW turns into what their bytes would be; And and Not keep the type rules they had with DBL.

| Claim | What fails when it is broken | Status |
|---|---|---|
| Every function marked gives on an array what it gives on each element | `test/core/over-elements.test.mjs`, all of them | Verified |
| Comparisons, arithmetic and one-input functions over arrays, clusters and both give what LabVIEW gives, in both modes | `test/core/lifted-functions.test.mjs`, 1,231 cases of `test/fixtures/lifted-functions.json` | Verified |
| What does not go together breaks a wire | the same | Verified |
| Comparison Mode in the menus and the file | `test/editor/string-nodes.test.mjs` | Verified |

**Unverified:** which of the two wires LabVIEW breaks; paths, enums and time stamps compared whole.

## DT-156

**The rest of Programming ▸ String, and the character and path tests of Comparison**

- **Status:** Built on 2026-12-25, for 0.24.0: 25 nodes, measured first (`labview-captures/reports/2026-12-25-string-rest.md`).

1. **Match Regular Expression is PCRE2 10.50** (`native/solder-library/pcre2/`, BSD), in C, compiled into the runtime library as CORE-MATH and xsf are ([DT-123](#dt-123), [DT-153](#dt-153)): LabVIEW behaves as
   PCRE2, its version conditions included, so an expression says the same. A module carries it only if it uses it. *Rejected:* Rust's `regex`, with neither lookaround nor backreferences; an engine of our own;
   the host's, which a compiled OVI may not call for what it can compute itself ([DT-120](#dt-120)).
   *Confirmed by the developer on 2026-12-25, with this: every release looks for a newer PCRE2, since a fault of its safety is ours to bring in.*
2. **Match Pattern is an interpreter of our own** (`match_pattern.rs`): LabVIEW's language is no other's. Its rules were deduced from 48,000 cases measured and it gives all of them but 450 (below).
3. **The library has a table of functions**, since PCRE2 calls through pointers: a second table of the module, only in one that needs it (`library-join.ts`), with the functions whose address is taken.
4. **A Solder string is UTF-8 on every system**, so System String to UTF-8 and back only take out what is not, unless an encoding is given: 1252, 28591 and 65001. Any other number is error 1.
5. **The library's stack starts at a multiple of 16** (in 0.23.0 too): it started where a block of the heap did, a multiple of 4, and compiled code read what it kept there from other bytes. It is the
   worst kind of fault, a wrong result with no error, and any function of the library could have it.
6. **The format goes to version 19**, for `submatches`.

**Where Solder does not follow LabVIEW.** Match Pattern: a quantifier in an expression with bytes C0 to FD not written as `\XX` often matches nothing in LabVIEW, with no rule found, and here means what it does with any
byte (the 450 cases). Match Regular Expression: a NUL in the expression, which LabVIEW cuts there and gives error −4702, is taken as it is; the error's source names the node and the OVIs, as every
other. Search and Replace Pattern: where offset past match falls after an empty match has no rule to find, and here it is after the last one. Create NI GUID gives 122 random bits (version 4) where LabVIEW's says the
time and the computer (version 1). Format Value and Scan Value: formats that mean nothing (`%i`, `%$`, `%[a-z]`...) are not followed one by one. UTF-8 String to System String gives a ? for each wrong byte.

| Claim | What fails when it is broken | Status |
|---|---|---|
| Each function gives what LabVIEW gives | `test/core/string-functions.test.mjs`, 2,900 cases of `test/fixtures/string-functions.json` | Verified |
| The library's stack is aligned | `test/core/library-stack.test.mjs`, and a U32 read on both engines in the file above | Verified |
| Sizes, terminals, submatches | `test/editor/string-nodes.test.mjs` | Verified |

**Not done:** Build Text and the Comparison Express VI (Express VIs, plan phase 3), Assert Type (malleable), Fixed-Point Overflow? (no such type), the encodings 437 and 1250 and others.

## DT-157

**Flatten and Unflatten: bytes, JSON and XML**

- **Status:** Built on 2026-12-25, for 0.24.0: 8 nodes, measured with DT-156.

1. **One way of taking a value apart.** The compiler already flattens any value for a variant, with the bytes of its type beside it ([DT-147](#dt-147)); the runtime library (`flattened/`) writes and reads bytes, JSON and
   XML from that form, whatever the type. *Rejected:* emitting a writer and a reader for each type in each format.
2. **JSON is checked whole before any of it is used** (`json_tape.rs`), into a list of its values that knows where each ends, with nothing that calls itself: a text a million levels deep takes no stack.
3. **What Flatten To JSON does not take breaks the wire**, as in LabVIEW: a scalar, a path, an enum, two elements of one name (`only` in the catalog's type patterns).
4. **Is Value Changed** keeps the flat form of the last value beside the node, for each Run. A NaN anywhere in it is a change.

**Where Solder does not follow LabVIEW.** Unflatten From JSON keeps what follows a `\u0000` in a string, which LabVIEW drops. XML gives an array's elements no name, since Solder's have none, and the digits of a DBL
after the 17th as they are. An empty table is 0 by 0. **Unverified:** the kinds of a relative path and of Not A Path flattened; a name of over 255 bytes in a path, cut; at what size a small DBL goes to XML with an exponent
(under 0.00013 it does and 0.1 does not: here, under 0.001); enums and arrays and clusters in Is Value Changed.

| Claim | What fails when it is broken | Status |
|---|---|---|
| Each of the eight gives LabVIEW's bytes, texts, values and errors | `test/core/string-functions.test.mjs`, 417 cases | Verified |
| A variant goes to its type string and bytes and back | the same | Verified |

*The names of the elements a Bundle makes, left out here, came with [DT-161](#dt-161).*

**Not done:** time stamps (0.25.0), refnums, variants inside what is flattened, and Install JSONtext Add-on, which installs somebody else's.

## DT-158

**Dates and times: what the program asks of the computer, and what it computes itself**

- **Status:** Built on 2026-12-25, for 0.25.0: the time stamp of [DT-097](#dt-097) §1–§4 with its control, its indicator and its constant, and Programming ▸ Timing but Stall Data Flow. Measured in LabVIEW 2026 Q3
  for Linux the same day (`labview-captures/reports/2026-12-25-time-and-compare.md`).

1. **The computer is asked for three things and nothing else** ([DT-120](#dt-120)): the clock (`wall_clock`), the zone at a moment (`time_zone`) and the words of a date in the system's language (`locale_words`). Turning seconds
   into a date and back, and writing the text, is done in the module (`native/solder-library/src/time/`). The host contract goes to version 9. *Rejected:* keeping the time of the start and adding the timer to it, which
   needs no new import and is wrong after a computer sleeps or somebody sets its clock; carrying the table of the zones of the world in every module, which would age.
2. **The value is exact.** An I64 of seconds and a U64 fraction, added and subtracted with their carry; only the difference of two time stamps is a DBL. In a file, `{ seconds, fraction }` in digits. The format goes to version 20.
3. **The words are the system's**, as LabVIEW's: `lun`, `diciembre`, and the order of day and month. On wasmtime they come from the C library or from Windows, on V8 from the browser's data: how a word is shortened may differ.
4. **Elapsed Time is an Express OVI** configured by its dialog and compiled as one node, with its state for each place and each Run.
5. **The calendar** shows the zone's clock, writes when it is accepted and leaves the control as it was when it is cancelled.

**Where Solder does not follow LabVIEW.** Date/Time To Seconds with a month, a day or a year that is none gives 0: LabVIEW writes nothing, and the output keeps what the last call left. A day of −1 or −2 is one of those, and
not a date of the year 2205. A year typed with four digits is that year: LabVIEW took 2026 for 2020. The digits of a fraction past the fifteenth are the value's.

**Unverified:** summer time and any zone but UTC, since the box runs in UTC (they are checked against the zone rules of the system); the system's short date in other languages; what the arrows of the control move (here,
its seconds); picking a day in the calendar with one click or two; the year of two digits, taken as 1970 to 2069; Elapsed Time with an error coming in; how an array of time stamps and its wire are drawn; what the icon of
the terminal says; which types LabVIEW compares element by element.

| Claim | What fails when it is broken | Status |
|---|---|---|
| Only LabVIEW's functions take a time stamp, and its arithmetic is exact | `test/core/time-stamps.test.mjs`, on both engines | Verified |
| Each code of Format Date/Time String gives LabVIEW's text | 157 measured cases, `test/fixtures/date-time-texts.tsv` | Verified |
| Dates go and come back, in the computer's zone too | `test/core/time-stamps.test.mjs` | Verified |
| The clock is the computer's, on a thread of the pool as well | the same | Verified |
| Sizes, terminals, dialogs, typing | `test/editor/time-nodes.test.mjs`, `test/editor/time-stamp-object.test.mjs` | Verified |

**Not done:** Stall Data Flow (malleable, plan phase 4); Data Entry... and Display Format...; a time stamp in the functions that flatten and in Is Value Changed, whose wire is broken; typing a time stamp in an array of the
panel; the calendar's button in a built application, where a time is typed (as the button of a path, it does nothing there).

## DT-159

**Errors: one handler, a message composed in one place, and an Error Ring**

- **Status:** Built on 2026-12-25, for 0.26.0. Measured in LabVIEW 2026 Q3 for Linux the same day (`labview-captures/reports/2026-12-25-errors-and-run.md`; the cases, in `test/fixtures/errors/error-functions.json`).

1. **The Simple Error Handler is the General one with nothing in the inputs it does not have.** One function of the runtime library (`error_dialogs.rs`) decides the error, applies the exception action, composes the message and
   says which dialog is shown. Measured: an error at `error in` counts before the code; with none there, a code that is not 0 replaces a warning; an exception compares the code and the source up to its first mark.
2. **The module writes the whole message and the dialogs only draw it** (editor, built application). They composed it again from the code, so a description given by the user could not have been shown. *Rejected:* sending the
   descriptions to every host.
3. **A source carries marks**, as LabVIEW's: `<ERR>` before a reason that counts over the known one, `<APPEND>` before a detail, which a code nobody describes loses.
4. **Stop ends the Run**, from a handler's dialog too, and closing a dialog that has Stop is Stop.
5. **An Error Ring is a node with a configuration and a dialog, Select Error.** Each format specifier of a custom description adds an input, and Format Into String writes it. One it does not know breaks the node.
6. **Enable automatic error handling** is `vi.execution["automatic-errors"]`, written only when it is off, and counts for the OVI whose diagram holds the node (measured).
7. **Explain Error** was a dialog of the window it is opened from; it is a window of its own since [DT-163](#dt-163). The format goes to version 21.

**Where Solder does not follow LabVIEW.** The texts of the codes are Solder's own, and the lists of codes of other products are not in Select Error. `%t` in the description of a ring is refused, since Format Into String does
not write times yet. The call chain writes each OVI on a line, the one of the node first: LabVIEW's was seen at the top level only.

**Unverified:** where the inputs of a ring are drawn; whether LabVIEW's ring can be stretched; types of dialog over 4 (here, no dialog).

| Claim | What fails when it is broken | Status |
|---|---|---|
| The five functions give LabVIEW's outputs, and the message its form | `test/core/error-functions.test.mjs`, over every measured case | Verified |
| Each type of dialog shows errors, or warnings too, with Stop or without | the same, and `test/editor/error-nodes.test.mjs` | Verified |
| Sizes, terminals, the ring, its dialog and its menu | `test/editor/error-nodes.test.mjs`, `test/editor/explain-error.test.mjs` | Verified |

**Not done:** Multiple Errors, whose functions were listed and not measured; the search of a code on a web page; resizing a ring.

## DT-160

**Run Continuously is the engine's: each round is a new Run on the same instance and threads**

- **Status:** Built on 2026-12-25, for 0.26.0; amended on 2026-12-26, when the rounds moved from the run service to the engine. Measured with DT-159: First Call? and Is Value Changed are TRUE in every round, uninitialized shift registers
  go on, the button pressed again lets the round end, an Abort does not.

1. **The Run's coordinator makes the rounds** (`runtime.mjs`, `goesOn`; `pool-coordinator.ts`). The module, its memory and its threads are prepared once. Between two rounds the files left open are closed, the parked frames and the first
   calls are cleared (`clearedEachRound`), and `prepare_run` starts the clumps again: a message a thread. The controls, the indicators and the properties are not carried from one round to the next: they are in the memory.
   *It was the service that started each round, as a Run sent whole. Profiled on 2026-12-26, sending it cost 0.05 ms of 4.8; the time went in making the instance twice, a new memory, two copies of it and comparing the module byte by byte.*
2. **To the service and its viewers it is one Run**, so a window may close and open meanwhile. The button sends `stop-continuing`, and the round in progress is the last. *Rejected on 2026-12-25 and taken now:* a loop inside the worker,
   for its threads were lent for one Run; they are lent for all the rounds, which is the same loan. *Rejected:* the window asking for each round, which stops if it is closed; and only keeping the compiled module between Runs, which leaves
   the memory and the instance of each round.
3. **An error, an Abort or an engine that dies ends the rounds**, an Abort between two of them too.
4. **The panel is passed over at the display's pace, not at every round** (16 ms), as in a loop that writes thousands of times a second (DT-063 §10); a chart gets every point its history holds, and the last round is always shown.
5. **What the operator does between two rounds waits for the next**, where it is an event too, as what is done before a Run begins (DT-146).
6. **What a node remembers during a Run is told by a flag that every Run clears** (`firstCallFlag`, as Feedback Nodes had, [DT-109](#dt-109)). Is Value Changed and Elapsed Time did not have it and answered wrong from the
   second Run on of an OVI in memory; it was found by the tests of this decision and by the trial of 0.24.0, before either was published.

**Speed**, rounds a second of `x + 1` in the run service on the development machine, 2026-12-26: wasmtime 210 → about 6,100 (the addon's debug build), V8 204 → about 13,700; LabVIEW about 1,875, with its panel open. The editor with its panel open was not
measured.

**Left:** the Rust host makes a whole Run of each round (about 55 a second). Nothing uses it so: the editor's Runs are on the JavaScript host, and an application has no such button. It gets its own rounds with the editor on the Rust host (DT-145, step 7).

**Unverified:** pressing the button during a Run that was started once (here it does nothing); events that arrive between two rounds, in LabVIEW; single stepping from one round into the next.

| Claim | What fails when it is broken | Status |
|---|---|---|
| Each round is a new Run that goes on from what the one before left, on one instance; its files are closed; an Abort between two ends them; a control changed between two is an event of the next | `test/core/continuous-rounds.test.mjs`, on one thread and on a pool, on both engines | Verified |
| The engine is asked once, the viewers see one Run, and the button reaches the engine | `test/core/continuous-run.test.mjs` | Verified |
| The same through the editor's session threads, and the last round is shown | `test/end-to-end/continuous-run.test.mjs`, on both engines | Verified |
| A round starts with no value waiting in the debugger | `test/editor/debug-controller.test.mjs` | Verified |

## DT-161

**The names of a cluster's elements: never compared, and carried by the wires**

- **Status:** Built on 2026-12-25. Measured in LabVIEW 2026 Q3 for Linux the same day (`labview-captures/reports/2026-12-25-bundle-names.md`). Decided by the main session while the developer was away, to be gone over with them.

1. **Two clusters are one type when their elements' types are, in their order; the names do not count** (`iguales`, `types.ts`), as LabVIEW wires them: whole, with no coercion dot, by position. The compiler, a named queue's type and
   the comparisons use the same rule. Who shows or looks for names compares them too (`areSameWithNames`). *Rejected:* keeping names in the type's identity and converting at each wire: a conversion that moves no byte.
2. **A value carries a name along its wire, looked for only when a Bundle asks** (`value-names.ts`): its source's label, through tunnels, shift registers, Case tunnels and Select; any other function loses it. *Rejected:* a name beside
   every type of the diagram, worked out at each edit for the few Bundles that read it.
3. **Where clusters meet, names are merged one by one and the last that is not empty wins**: Build Array from the top, Select with f after t, a Case by its frames, whatever the order of wiring. What has a type of its own (an indicator, an
   initialised shift register, the array of Insert Into Array, a queue, a Bundle's top) keeps its names, empty ones too.
4. **The file does not change.** A By Name node saved when a Bundle's elements had no names holds the name `""`: it still reads the first element.

**Unverified:** the names out of functions of two clusters other than Equal? (here, the name both have, as Equal? gives); a global variable and a Feedback Node; a Case whose frames were reordered.

**Not done:** the label of the element inside an array of the panel, which LabVIEW gives to Index Array's output and to an indexing tunnel's; **a cluster wired to one whose numbers have another representation, which LabVIEW
converts with a coercion dot (`{DBL}` into `{I32}`, measured) and Solder breaks.**

| Claim | What fails when it is broken | Status |
|---|---|---|
| Clusters of other names are wired whole and their values go by position; of other types, or enums of other items, they break | `test/core/value-names.test.mjs` | Verified |
| A Bundle's elements take the names measured, and merges the last one that is not empty | the same | Verified |
| A Bundle of labelled controls goes through Flatten To JSON | the same | Verified |

## DT-162

**Context Help: one window of the application, told by the page under the pointer**

- **Status:** Built on 2026-12-25. Measured in LabVIEW 2026 Q3 for Linux the same day (`labview-captures/reports/2026-12-25-context-help.md`). Decided by the main session while the developer was away, to be gone over with them.

1. **The main process holds the window and what it shows** (`context-help-window.ts`); the page of each OVI works out the help of what the pointer has been over for 650 ms (`editor/src/context-help/`) and sends it. With the window closed or
   locked, no page works anything out. *Rejected:* the help window asking a page for the graph and working it out itself, with a second catalog, a second hierarchy and the types resolved twice.
2. **The content is data, but for the drawing of a function**, which the page makes with the code that draws the diagram: the icon and its wires are always those of the diagram.
3. **The texts are Solder's own** (rule 3), one for each block of the palette (`function-texts.ts`), beside the catalog and not in it: `desc` there is for who develops Solder. A test fails when a function of the palette has none.
4. **What the content is of** follows LabVIEW: a border node shows its structure, a variable the control it is linked to, a control its label and type, a wire its type under the name it carries ([DT-161](#dt-161)).
5. **Above Solder's windows only:** it lets go of the top when another application has the keyboard. It takes the keyboard from nobody when it opens, and closes with the last of the others.
6. **Detailed help** is greyed, link and button: there is no manual to open.

**Where Solder does not follow LabVIEW.** The grey of the secondary text is darker, to be read on white. A function of the palette that is not built says what it will do. The text is one of three widths, by its length: LabVIEW's rule was not found.

**Unverified:** the names of the integer types other than I32 and U32, and of SGL; which terminals of a function LabVIEW calls optional, beyond the few measured (Solder shows them all, but Wait (ms)'s); the look on Windows, and staying above under a real window manager.

**Not done:** the Getting Started and Polymorphic OVI windows, which neither open it nor speak to it; descriptions of controls (Description and Tip); the drawing of Add with nothing pointed at.

| Claim | What fails when it is broken | Status |
|---|---|---|
| One window, opened and closed by the menu, the toolbar and Ctrl+H; its place, its content and its lock | `test/editor/context-help-window.test.mjs` | Verified |
| The help follows the pointer after its time, and not over an empty spot nor with a button held | the same | Verified |
| Every function of the palette that is built has a text and a drawing; what each kind of object says | `test/editor/context-help-texts.test.mjs` | Verified |
| Labels do not cover each other and wires do not cross | the same | Verified |

## DT-163

**Explain Error is a window of its own, one, that stays while one works**

- **Status:** Built on 2026-12-25; it takes the place of the dialog of [DT-159](#dt-159) §7. Measured in LabVIEW 2026 Q3 for Linux the same day (`labview-captures/reports/2026-12-25-explain-error-window.md`). Decided by the main
  session while the developer was away, to be gone over with them.

1. **The main process holds one window** (`explain-error-window.ts`), ordinary: others can cover it, and one goes on working in them. Another error takes the place of the one it shows; Help ▸ Explain Error... brings it forward as it is.
   Closed, it remembers nothing. *Rejected:* keeping it on top as Context Help, which LabVIEW does not.
2. **A code is explained when it is entered** (Enter, Tab, a click elsewhere) and not as it is typed; the status, at once. Esc and Enter do not close it.
3. **Its fields are the browser's**, so its texts are selected and copied like any other. The dialogs of an OVI's window draw theirs because they live inside a canvas that is repainted; this page is not.
4. **From an error cluster of the panel**, the first row of its menu and of its elements' is Explain Error, or Explain Warning with the status FALSE, greyed with nothing to explain. A constant, a terminal and a wire have none, as in LabVIEW.

**Unverified:** the look on Windows. **Not done:** the search of the code on a web page.

| Claim | What fails when it is broken | Status |
|---|---|---|
| One window; what replaces its error and what does not; closed, it keeps nothing | `test/editor/explain-error.test.mjs` | Verified |
| What each code, status and source is explained as | the same | Verified |
| The row of an error cluster of the panel, its name and when it is greyed | the same | Verified |

## DT-164

**Create SubOVI, and the Context Region that becomes one: a SubOVI is seen closed, as its icon, or open in its place, and seeing it one way or the other changes nothing of what it does**

- **Status:** **Accepted on 2026-12-25** by the developer, after talking it over with them. Stages 1 to 3 done the same day: measured ("What was measured" below), Create SubOVI, and the regions. What they asked for themselves is marked *(developer)*; the rest was proposed here and accepted.
- **Extends:** [DT-131](#dt-131) (Context Region), [DT-045](#dt-045) (subOVIs), [DT-102](#dt-102) (a subOVI in memory). **Replaces** DT-131 §7 for what belongs to a region.
- **Why:** Create SubOVI is among the editor's tools that weigh most when programming. LabVIEW stops there: the code goes to another window, and to see it one leaves the diagram. The developer's idea is that a part of a diagram that already has a
  frame and a name becomes a SubOVI with a right click, and that a SubOVI can be opened where it is, edited and closed again.

### Two things, and how each is seen

| | Open | Closed |
|---|---|---|
| **Context Region**: a part of this diagram | as today | later (§8) |
| **SubOVI**: an OVI of its own, with its file | expanded in its place (new) | its icon, as today |

1. **They are two things** *(developer)*. A region changes nothing of how the program runs: each value leaves it when it is ready. A SubOVI waits for all its inputs and gives all its outputs when it ends. *Rejected:* a region that is a SubOVI
   from the start: a frame drawn to tidy a diagram could change its result, and each would need a file and a connector.
2. **Going from one to the other is always asked for** *(developer)*. Opening and closing a SubOVI is only a way of looking, and never touches the program.

### 1. What is in a region belongs to it, in the file too *(developer)*

1. Its members move, are copied and are deleted with it, as today (DT-131 §3 and §4).
2. **In the file they hang from it**, as those of a loop hang from the loop: each scope may hold `regions`, each with its nodes, its structures, its wires and its own regions. A wire hangs from the innermost region that holds its two ends; one that
   crosses a border is of the scope outside. So the text of a region is almost the diagram of the SubOVI that would come out of it.
3. **The place of a member is written from the corner of its region**, so moving a region changes one place in the file and not all of them.
4. **In memory the graph stays flat** ([DT-041](#dt-041)), with `region` on each member: only the reader and the writer know of the nesting. The compiler goes on without seeing regions, and the same diagram with and without them gives the same module.
5. The format goes to version 22. Older files, whose members only name their region, open the same.

### 2. A region made from a selection *(developer)*

1. **Create Context Region** wraps what is selected without moving it. All of it has to be of one scope and of one region (or of none): half a loop, or a member of a region with something from outside, is refused with its reason. Selected members of
   one region make a region inside it.
2. **What is under the new frame and was not selected goes out of it**, by the shortest way, keeping its wires. **Where it would cover something else, or leave the structure or the fixed region it is in, it stays, with a black shadow.**
3. **The shadow says: it is over this, and is not of it.** It does not move with the region, nor go into its SubOVI. Any object over a region or a structure that it does not belong to has it, however it came there: a region that is moved or that
   grows pushes nothing. Its look is LabVIEW's (measured): the shape of the object in solid black, 4 px to the right and 4 px down, only over the inside of what is under it. LabVIEW hides an older object under a structure that is moved over it;
   Solder draws every node over the structures, so it always has its shadow.
4. All of it is one step of Undo.

### 3. Create SubOVI

1. **From a selection it does what LabVIEW does** *(developer)*, as measured below, and gives the icon.
2. **From a region**, the row **Convert to SubOVI** of its menu does the same with its members, and the SubOVI **stays expanded where the region was** *(developer)*. The region's name is the one proposed when it is first saved.
   **An output takes the name of the indicator it goes to** *(developer)*, the highest of them if it goes to several; one that goes to none is named as LabVIEW names it. From a selection all are named as LabVIEW does, which leaves the
   indicator's label out: an output wired to `r` is called `Numeric` (measured, `labview-captures/reports/2026-12-25-create-subvi-1-basic.md` §4).
3. **One operation of the core** serves both: from a graph and some nodes, the graph of the new OVI, its connector and the caller with the call in place of the nodes. A wire that comes in, one input for each source however many branches it has; what
   goes out, one output for each source.
4. **The new OVI is untitled and in memory** until it is saved, as those Make Type Def. makes ([DT-104](#dt-104)): no dialog in the middle of the work.
5. **Refused, saying which wire or object:** more terminals than the 28 of the largest connector pattern; something inside a structure with something outside it. **A wire that leaves what was chosen and comes back into it:** from a selection, LabVIEW's offer
   to make an OVI apart and leave the caller as it is; from a region, refused.
6. **From a region, a warning when the timing changes** and one may go on or not: a value that today leaves while something inside is still running (a loop, a wait) will leave at the end. From a selection there are only LabVIEW's two: a panel terminal inside a loop, and an Event Structure.

### 4. A SubOVI expanded in its place

1. **It is a window onto its OVI, never a copy** *(developer: what is edited changes the file for all who call it)*. The page that shows it is one more view of that OVI, as its own Block Diagram is, over the channel its windows share.
   *Rejected:* bringing a copy and saving it back on closing: two versions at once, and one of them is lost when another caller has changed the file.
2. **It looks like a region with another border**, which carries its icon, its file's name, `*` with changes not saved, and how many of the OVIs that are open or in the project call it. **Make Independent Copy** gives this call an OVI of its own.
3. **Its connector is its border:** the terminals of its controls are on the left edge and those of its indicators on the right, where the wires of the caller arrive.
4. **It makes room and gives it back**, as LabVIEW makes it for a SubVI's contents (measured): what is to its right goes right, and what is below, down; the rest stays. The caller's file keeps the places of the diagram closed, and which calls are open and their size. What is around is drawn further off while it is open, and closing it puts all back exactly; an object moved
   meanwhile keeps that move.
5. **Undo and redo are of the diagram last clicked.** Save saves the OVI of the window; an expanded one has Save in its menu, and closing asks about each with changes, as today.
6. **Only to be read:** while a caller runs (DT-102), in the libraries that come with Solder, and in the instance a polymorphic OVI calls. One whose file is missing does not open.
7. A SubOVI inside another opens too. Two calls to the same one show the same thing.
8. **While it runs** it shows the values of this call. A breakpoint is of the SubOVI, and stops in every call.

### 5. A wire across the border makes a terminal

Inside an expanded SubOVI, a wire pulled from outside to a node inside, or the other way, adds a control or an indicator and gives it a free cell of the connector. The new input is Recommended, so the other callers go on running with its default value.
With no free cell it is refused.

### 6. The way back: Replace with SubOVI Contents

LabVIEW has it (measured), and Solder takes it whole: the row of the node's menu and its dialog, which asks whether to make space and whether to wrap the contents in a Sequence structure. With Experimental on it offers a **Context Region** too, which is
how a SubOVI becomes a region again; the file stays as it is. An input not wired, and a control that is not on the connector, become constants with their values. It is greyed when the SubOVI holds a local variable of its own panel. It warns when the SubOVI keeps
a state that its other callers share, since this part stops sharing it (not LabVIEW's).

### 7. What is Experimental

Create SubOVI from a selection is LabVIEW's and is always there, and so are the shadow and Replace with SubOVI Contents. The rest is Solder's own and is offered with the Experimental switch on (DT-131 §1); a file that uses it opens and runs the same with the switch off.

### 8. Not now

A region folded without being a SubOVI: it would look like a node that waits for its inputs, and it is not one, so it needs a look of its own. A SubOVI kept inside its caller, with no file.

### What was measured (LabVIEW 2026 Q3 for Linux, 2026-12-25)

`labview-captures/reports/2026-12-25-create-subvi-1-basic.md`, `-2-hard-cases.md` and `-3-shadow-contents-wires.md`. What the core and the editor follow:

- **The new VI** is `Untitled N (SubVI)`, with no window and no dialog. Its nodes keep their places relative to each other, and the terminals of its panel objects go where the outside ends were. On its panel each object is where its cell of the connector is
  (108 px a column, 96 a row). It takes from the caller the reentrancy, the priority, debugging and automatic error handling; not the title nor the description.
- **The call** is centred on the mean of the centres of the selected nodes. Nothing else moves.
- **Terminals:** one input for each source and one output for each output used, all Recommended (read as a code, not checked in Context Help). An unwired output has none; an unwired input none, and the VI is broken if it needed a wire.
- **Names:** an input, that of its source's label or of the terminal it leaves; an output, that of the terminal it leaves or of its type, never of its indicator. A repeated name takes a number, and a value that comes in and goes out is `x in` and `x out`.
- **Types** are the source's, with the coercion dot inside; a type definition stays linked.
- **Connector:** the inputs have every column but the last, and the pattern is the first of 4815, 4833, 4834 and 4835 where they fit; errors take the bottom corners. *Which* cells are used is known. The order is a walk against the clock, from the
  top right to the bottom right by the left, with cells skipped and filled at the end by a rule that was not found: beyond five inputs Solder walks them without skipping, which crosses no wires.
- **Terminals of the panel, control references and the reference to this VI never move** into the new one: they stay in the caller and their value goes through the connector. A **local variable** and a property or invoke node linked to a control become explicit nodes on a
  reference that comes in from a constant in the caller.
- **Structures** go whole. An uninitialised shift register keeps its state between runs as before, and starts anew.
- **Nothing happens** with only a tunnel, an iteration terminal or a wire selected; with nothing selected the row is greyed.
- **A new structure takes in** every node its rectangle touches, grows to hold it whole, and moves out what would end up under it. **A node dropped** is of the structure where the pointer is, and not where its centre is: Solder goes by the centre
  ([DT-041](#dt-041)), and it is to be changed for structures and regions alike.

**As near to LabVIEW as can be** *(developer, asked about the cases where LabVIEW's result is poor)*. So an **Event Structure** that handles a control's event is taken out after a warning, its case left with no event and both OVIs broken, with the reasons in
the Error List; a **loop with a panel terminal inside**, its Stop button for one, is taken out after a warning whose default is No; and **Undo asks** whether to save the new OVI that is about to leave memory. The warnings are in Solder's words (rule 3).

### Stages

1. *Done on 2026-12-25:* Create SubVI, the shadow, Replace with SubVI Contents and Create SubVI from Selected Wires, measured.
2. *Done on 2026-12-25:* Create SubOVI, of a selection and from selected wires (`core/model/create-subovi*.ts`, `editor/src/window/create-subovi-command.mjs`). Its new OVI is held by the main process as a type definition made by Make Type Def. is,
   and leaves memory with its Undo. **Left:** a local variable or a node linked to a control that is no number, Boolean or string is refused, since there is no reference to those controls yet; the order of more than five inputs on the connector; Create SubOVI of
   the Front Panel's Edit menu, not measured; the place of the call, which may cover an object beside it.
3. *Done on 2026-12-25:* the regions. The file: `core/model/context-region-nesting.ts` turns the nested form into the flat one the reader, the writer and the graph use, and back. The label and the members of a region are in `block-diagram`; its
   place, its size and its size mode, in `layout.context-regions`, by its name. A free label goes on naming its region in `layout`, since all of it is presentation. Create Context Region (`region-from-selection.ts`, `make-room.ts`), the shadow
   (`foreign-objects.ts`, `shadows-view.mjs`), what the pointer decides, a new structure, and Convert to SubOVI (`convert-region.ts`), which until stage 4 leaves the icon. **Decided while building it:** what goes out takes the shortest of the
   four straight ways that is free, not only the shortest; several objects dragged together from different places are each decided by their centre, since one pointer would bring together what was apart; a new structure takes a region only when it
   is all in its rectangle; the warning about the timing knows of loops, waits, queues, dialogs, VISA and TCP, and not of what a SubOVI inside may take; a free region grows so that no member covers its name; what goes out takes its label into account. Tried by hand on 2026-12-25 (`labview-captures/reports/2026-12-25-regions-trial.md`). **Left:** an object that is not of a region may cover its name when the region grows; the icon of a new SubOVI is the same for all, and its first save is offered in the home folder and not in its caller's.
4. **Expand and collapse**, only to look, with the values while it runs.
5. **Edit inside**, Make Independent Copy and Replace with SubOVI Contents.
6. **The wire across the border.**

Each stage can go out in a release by itself.

### How it will be verified

| Claim | What will fail when it is broken | Status |
|---|---|---|
| A caller gives the same after Create SubOVI as before it | random diagrams, wherever they are drawn, with a random part taken out, against the same left whole (`create-subovi-properties.test.mjs`; two bugs planted, both caught) | Verified |
| The new OVI, the call, the connector, the names and what stays are as measured | `test/core/create-subovi.test.mjs` | Verified |
| Its warnings, and what Undo, Redo and Save do with the new OVI | `test/editor/create-subovi-command.test.mjs`; tried by hand | Verified |
| What is refused is named, and the graph is left as it was | `test/core/create-subovi.test.mjs` | Verified |
| A region round-trips nested; a file of version 21 opens the same; the module does not change with regions | `context-regions.test.mjs` (random diagrams in random regions), `format-versions.test.mjs` | Verified |
| What was not selected goes out, or has its shadow; what has it does not move with the region | `region-from-selection.test.mjs`, of the core (300 random diagrams) and of the editor | Verified |
| A converted region gives the same, its outputs take the names of their indicators, and a cycle is refused | `test/core/region-from-selection.test.mjs` | Verified |
| What is dropped is of what is under the pointer; a new structure takes what it touches | `test/editor/region-from-selection.test.mjs` | Verified |
| Opening and closing leaves the caller's file as it was, but for which are open, and the module the same | a test over the file and the module | Not built |
| An edit inside reaches every view of that OVI, and is undone where it was made | tests of the channel, and a trial by hand | Not built |

### Unverified

Several objects dragged at once in LabVIEW, and the bends of a wire whose two ends move: Solder takes them along. In which order LabVIEW gives the cells of the connector to more than five inputs. Everything on Windows: it was measured on Linux. How the drawing behaves with a large SubOVI inside a small loop, to be tried in stage 4.

## DT-165

**Undo is one history for an OVI, whatever window it is done in, and a Run is not a step of it**

- **Status:** Built on 2026-12-25, asked for by the developer before the regions of [DT-164](#dt-164). Measured in LabVIEW 2026 Q3 for Linux the same day (`labview-captures/reports/2026-12-25-undo-history.md`).
- **Why:** each window had a history of its own, and what was undone in one came to the other as one more edit: it could not be done again from there. A Run counted as a step, so the first Ctrl+Z after it only put values back, and it took away what could be
  done again.

1. **Each window holds a copy of the same history, and makes the same moves on it** (`undo-history.mjs` `follow`). The message that carries the diagram from one to the other says what the change is: an edit and its name, an Undo, a Redo, or something read
   again, which is no step. *Rejected:* the history in the main process, which would send each state whole and lose what they share; the history in the Front Panel's window, which would answer for the other and make Undo wait for a message.
2. **A Run is no step.** What the program wrote is put into every state of the history, so that Undo leaves it as it is. What the operator did to the controls while it ran is a step, Data Change.
3. **The steps have LabVIEW's names**, worked out from the two diagrams (`undo-steps.mjs`): Create, Delete, Move and Data Change. One whose name was not read has none.
4. **99 steps**, kept through a Save. A subOVI's are its own.
5. **Undo selects what it puts back, and Redo what was selected before**, in the window where the key was pressed. The focus stays there, but the Block Diagram opens if it is closed and the step is only in it.

6. **A run of arrow presses is one step** (added on 2026-12-26, measured the same day: `labview-captures/reports/2026-12-26-arrow-undo-and-constants.md`). A press joins the step before it when that one moved the same objects, by the arrows or dragged, however long
   ago and whatever was selected in between. A drag is always a step of its own. The step says what it moved, and both windows join by it (`undo-history.mjs` `registrar`, `moveOf`).

**Where Solder does not follow LabVIEW.** What the operator does in a Run is one step, and not one for each control operated; a Stop button that goes back by itself is none, where LabVIEW leaves a step that does nothing and takes away what could be done again.
Moving a window is no step. Undoing a typed value does not open its text.

**Unverified:** two edits made at once in the two windows, which leave the loser's step in its own copy only; in LabVIEW, arrows with several objects selected, right after an Undo (here a step of its own) or after a drag on the panel.

| Claim | What fails when it is broken | Status |
|---|---|---|
| What is done in one window is undone and done again from either | `test/editor/undo-shared-history.test.mjs` | Verified |
| A Run leaves the history as it was, and Undo what it shows | the same | Verified |
| The names of the steps, how many are kept and what is selected | the same | Verified |
| One Undo takes back a run of arrow presses, and the drag before it | the same | Verified |


## DT-166

**A structure grows by itself to hold what is in it, and pushes what is beside it (Auto Grow)**

- **Status:** Built on 2026-12-26, agreed with the developer before stage 4 of [DT-164](#dt-164): a SubOVI expanded inside a loop needs it. Measured in LabVIEW 2026 Q3 for Linux the same day (`labview-captures/reports/2026-12-26-auto-grow.md`).
- **Why:** since what is dropped goes by the pointer ([DT-164](#dt-164)), an object could be of a loop and hang out of it.

1. **One rule, applied when an edit comes to rest** (`auto-grow.mjs` `withStructuresGrown`), over the graph of the last step and the new one: any object that is new, has moved or has changed its size makes its structure be looked at, whatever the edit was (a drop, the arrow
   keys, a wire's Create, a text just typed). So the growth is of the same step of Undo. *Rejected:* a call from each gesture, which each new one would have to remember.
2. **It grows only on the side that is short of room**, until what it holds, with its label, is 6 px inside its edge; 7 for a structure in another; in a sequence, 6 at the sides and 10 above and below. It never shrinks back. All the frames of a Case count.
3. **What would be covered is pushed**: the nearest ends 1 px beyond the new edge, and everything beyond it on that side moves the same, whatever its height. With 1 px clear nothing moves. What already lay over the old edge stays.
4. **It goes outwards:** the structure round one that has grown, or that has pushed something, is looked at next, and a free Context Region grows with what it holds.
5. **In a Flat Sequence the frame grows**, and the frames after it, or before it, move with what they hold.
6. **A handle stops at what the structure holds.**
7. **Auto Grow, in its menu, turns it off**: then what sticks out is still of the structure and is cut by its border, and ticking it again makes it grow at once. The file says `"auto-grow": false` in its place in `layout` (format version 22).

**Where Solder does not follow LabVIEW.** A structure stretched by its handle inside another leaves 7 px, not 6. What is beside a structure inside a Context Region is only pushed if it is of the same region. The room LabVIEW seems to leave for the terminal of the
condition in the corner is not left (inferred, not measured).

**Undo selects what was done, and not what grew or was pushed** (`undo-steps.mjs`): with the structure selected too, the next drag took it all along (found trying it by hand, `labview-captures/reports/2026-12-26-auto-grow-trial.md`).

**A constant widens to the side its making gives it** (2026-12-26, measured: `labview-captures/reports/2026-12-26-arrow-undo-and-constants.md`): to the right, wired or not; one made by Create ▸ Constant, to the left, and still so without its wire. The file
keeps it (`widens`, in version 22). Before, every one went to the left. A constant of an older file goes to the right, since nothing says how it was made.

**Found and left**, none of it new: a handle can bring the
iteration and condition terminals over the shift registers, and growing can leave a wire behind the condition (what LabVIEW does was not measured).

**Unverified:** For Loop, Stacked Sequence, Event Structure and the Disable structures were not measured one by one, and follow the same rule; that a label by itself is in the way of the growth.

| Claim | What fails when it is broken | Status |
|---|---|---|
| The margins, the sides, the push and the nesting are those measured | `test/editor/auto-grow.test.mjs` | Verified |
| Undo and Redo select what was moved, and not what grew with it | the same | Verified |
| The handle stops, and unticked nothing grows, what sticks out is cut, and the program is the same | the same | Verified |

## DT-167

**An update is offered only if the developer signed it, with a key that GitHub never has**

- **Status:** Accepted on 2026-12-26 by the developer, and built the same day. The two keys were made that day.
- **Amends** [DT-082](#dt-082) §4. **Why:** the trust was the GitHub account's alone: whoever took it could publish a release that every Solder would offer and install, on Linux with the administrator's password.

1. **What is signed is a file of the release**, `solder-update.json`: its version and the SHA-512 of every package. Its signature, Ed25519, is beside it. The pattern is that of Sparkle and Tauri. electron-updater goes on
   downloading and installing; Solder compares what it announces with what was signed **before asking the user**, and electron-updater checks the package against that same hash.
2. **The key is made and used on the developer's computer** (`scripts/update-signing.ts`), outside the repository. Its passphrase is made with it and kept in a file beside it, by the
   developer's wish (2026-12-26): so whoever can read that computer's files can sign, and the passphrase only protects a copy of the key taken alone. It is never a secret of GitHub's workflows: there, taking the account would be taking the key.
3. **Solder carries more than one public key**: a spare, kept apart, takes the place of the first if it is lost or stolen. With neither, everybody has to install by hand once.
4. **A release that is not signed by them is refused, and the user is told.** One whose signature cannot be read (no network, a file missing) is only logged, as any failed check: no update either.
5. **An old release cannot pass for a new one**: the version is signed too. Hiding that there is a new one is not prevented.
6. **The script signs nothing that an installed Solder would refuse**: it reads back what it wrote with the code and the keys of the editor.

*Rejected:* a signature of each package, which leaves the version unsigned; The Update Framework, whose roles and expiring files are for a team with a server; only a certificate for Windows, which does nothing for the AppImage and the `.deb`.

**Put off by the developer (2026-12-26):** a certificate for Windows, which costs money and takes away the warning at the first installation; it adds to this and does not replace it. The add-ons' packages are not signed.

| Statement | Mechanism | Status |
|---|---|---|
| What the script signs is taken, and what is forged, changed, older or of another key is not | `test/editor/update-signature.test.mjs` | Verified |
| Nothing is offered or downloaded without a good signature | `test/editor/update-check.test.mjs` | Verified |
| A packed Solder updates itself to a signed release | — | **Unverified** until there are two signed releases |

## DT-168

**`capabilities` is not a permission: an OVI that runs can do what its user can**

- **Status:** Accepted on 2026-12-26, with the steps the developer put in the plan that day ("the specification stops promising it now, and real permissions are designed later").
- **Why:** spec/01 §8 and spec/02 §4.3 said that an OVI with no `capabilities` could open nothing. Nobody enforced it: the section was only read and written back. A promise of safety that is not kept is worse than none.

1. **The specification says what is so**: the section is reserved and has no effect, and running an OVI is running a program. `SECURITY.md` says it to the users.
2. **The section stays in the format**, read, checked against its closed set and written back, so no file changes.
3. **Real permissions are a decision of their own.** They have to cover libraries, which can do anything once loaded, and who grants them: a file cannot grant them to itself.

What is checked: that the section is written back, and an unknown one refused (`test/core/schema-validation.test.mjs`).

## DT-169

**The packed Solder is closed to what it does not use of Electron**

- **Status:** Built on 2026-12-26, from the plan's step of the security audit. Completes [DT-133](#dt-133) §4.

1. **Fuses** (`electronFuses` in package.json): the program is no Node for whoever sets `ELECTRON_RUN_AS_NODE`, takes no `NODE_OPTIONS` nor `--inspect`, loads its code only from `app.asar`, checked in Windows against the hash in the
   executable, and `file://` has no privileges. They are set when packing; Electron in the repository, which the tests run as Node, keeps them open.
2. **No page is granted a permission** (`page-permissions.ts`): camera, microphone, location, notifications, devices. Solder uses none; Electron grants what no handler refuses.
3. **The tools that build have no known fault** (`npm audit`: 0): four `overrides` raise only the versions that had one, and are taken out when electron-builder brings its own.
4. **It opens no DevTools port** (`debugging-port.ts`, 2027-01-02): Chromium's `--remote-debugging-port` and its kin, which no fuse closes, are taken out of the command line before Chromium reads them. In the repository they stay: the trials by hand
   drive the editor through them. A package's code is tried so with the repository's Electron on its `app.asar`.

| Statement | Mechanism | Status |
|---|---|---|
| The permissions are refused, before the first session | `test/editor/page-permissions.test.mjs` | Verified |
| The packed Solder opens no DevTools port | `test/editor/debugging-port.test.mjs`; that taking the switch out closes the port, by hand on Electron 45.8.3 (with it, `/json/version` answers 200; without it, nothing) | In use since 2027-01-02 |
| The fuses are set in the package, and it starts | `electron-fuses read` on a Linux package, which opened an OVI (by hand); the settings, by the same test | Verified (2026-12-26); a Run in it, **unverified** |
| The same in Windows | the installer of 0.27.0-beta, by hand: it starts, runs an OVI and builds an application | Verified (2026-12-31); that a changed archive is refused, **unverified** |

## DT-170

**What is native in LabVIEW is native in Solder, and what is a VI of its library is an OVI of `ovi.lib`: notifiers and occurrences live inside the module as the queues do, with one kind of refnum table and one kind of wait
for the three; semaphores and rendezvous are OVIs over them**

- **Status:** Accepted on 2026-12-26 by the developer, who changed point 5 (it proposed semaphores and rendezvous as native functions): "what is native in LabVIEW is native in Solder, what is lib stays lib". Points 1 to 3 built in
  the core that day and point 4 on 2026-12-27, and with it their palettes, icons and refnums in the editor; point 5 waits until the native functions are done, as the developer decided on 2026-12-27 (plan §3b, phase 2, item 1). Extends [DT-130](#dt-130); applies [DT-120](#dt-120) and [DT-121](#dt-121). Measured first (labview-captures/reports/2026-12-26-synchronization.md).
- **Why one mechanism:** the three are the same problem, a clump that waits until another changes something. The scheduler's waits (DT-130 §3: a ticket claimed once, by the other side or by the timeout) know
  nothing of queues already; the refnums and the names are inside `queue_table.rs` and would be written three times over.

### Decision

1. **A shared table of refnums and names** (`refnum_table.rs`), taken out of the queues' with no change in what they do: a slot with a count of uses, several refnums of one object, a name found within its own kind (a queue and a
   notifier may both be called "A"). Each kind keeps its own file, with its rules only, tested without the scheduler. One lock for the three.
2. **A wait on several notifiers** is one ticket registered in each of them. The first Send claims it, and the others let it go.
3. **What a Wait node remembers** is a number: every Send of a Run is numbered, and a node answers only a notification newer than the number it keeps. As measured: Wait on Notification keeps one number, that of the notifier
   it waited on last, even when it timed out, so a node that alternates between two may answer the same notification again; from Multiple keeps the greatest it answered; the two with Notifier History keep one per notifier.
   It is state of the node in each instance, as a Feedback Node's, and a new Run begins without it. It lives in the Run's table, by the address of the node's record; what the two with History remember of a notifier goes with the notifier,
   so a long Run that obtains and releases them does not grow.
4. **An occurrence** is the number of its last Set, without data; the Sets of a Run are numbered as the Sends are. Each Generate Occurrence is one occurrence, the same in every turn of a loop. A wait on Not a Refnum answers timed out at once.
   A Wait node remembers the occurrence it waited on last and the Set it found there, so it answers any Set but that one, older or newer: unlike a notifier's (point 3), a node that waits on a, on b and on a again is answered three times.
5. **Semaphores and rendezvous are OVIs of `ovi.lib/Utility`** ([DT-073](#dt-073)), as LabVIEW's are VIs of `vi.lib/Utility` (`semaphor.llb`, `rendezvs.llb`): placed from the palette as subOVIs, opened and read with a double click. Their
   diagrams are drawn anew from what was measured, never copied (rule 3): a semaphore over a queue, a rendezvous over queues and notifiers. Those that wait are reentrant, so one wait does not hold back another.
   They need what [DT-130](#dt-130) left open: a queue refnum (and a notifier's) as control, indicator and constant, for their connector panes.
6. **The rule holds from here on** for every function of a palette: whether LabVIEW has it as a primitive or as a VI is looked up in its palette files before it is designed.

### What building it added (2026-12-26)

- **A wait belongs to the refnum it waits by.** Releasing that refnum ends it with 1122 though another refnum keeps the object. Measured for the queues too, where Solder left the wait waiting for ever: corrected ([DT-130](#dt-130) had not measured it).
- Measured before writing: a cancelled notifier keeps its number and one never sent counts as 0; an error changes nothing that a node remembers; from Multiple, an empty array is error 1, and a notifier that is twice in the array is one wait.
- The queues and the notifiers have each a table of refnums of the same kind (`RefnumTable`), so their names are apart, under one lock (`synchronization_run.rs`); what their nodes share is in `wait_record.rs` and `synchronization-emission.ts`.

### What building the occurrences added (2026-12-27)

- Measured before writing: what one Wait on Occurrence node remembers when it takes several in turn (c a a b b a c, all set once: found, found, -, found, -, found, found). One never set, or Not a Refnum, in between makes it answer
  the first again. Not a Refnum with a timeout of 6000 ms answers in less than 10 ms.
- What a Wait remembers is in `remembered.rs`, for the notifiers and the occurrences. The refnums are a third table of the same kind, whose objects are never released: there is one for each Generate Occurrence node.

### What building the editor's part added (2026-12-27)

- Measured first (reports/2026-12-27-synchronization-look.md). The place of every terminal is read by VI Scripting; it corrected those of the queues, which had been spread evenly: Obtain Queue's max queue size is on the top edge, and
  Get Queue Status has two on the top and two on the bottom.
- **A refnum of the three is the control refnum of [DT-072](#dt-072) with its class and the type of its data**, so the core needed nothing new for controls, indicators and connector panes; what is new is `refnum-constant`, Not A Refnum of its type.
  The wire of a queue or a notifier goes round the wire of what it carries.
- LabVIEW's Refnum palette has the Occurrence Refnum but neither the queue's nor the notifier's: these are made with Create ▸ on a terminal, in Solder too.
- **Found by reading, reproduced and fixed: a refnum kept from one Run to the next** by an uninitialized shift register named whatever the new Run obtained first, since each Run numbered its refnums from the start; with another
  data type it would have read the bytes of one as the other. Each Run now goes on counting where the last ended, so the old refnum is error 1. An occurrence is always its node's, so there the refnum stays good and only its Set is gone.

### Differences from LabVIEW

- **An occurrence does not outlive its Run.** In LabVIEW a wait with ignore previous F ends at once if a former run left the occurrence set. In Solder each Run starts with none set (rule 2's exception).
- Cancel Notification's output is "canceled notification"; LabVIEW writes "canceled notifcation".

### Verification (planned)

| Statement | Mechanism | Status |
|---|---|---|
| Each notifier function does what the report says, on V8 and wasmtime, one thread and a pool | `test/core/notifiers.test.mjs`, `native/solder-library/src/notifier_table_tests.rs` | In use since 2026-12-26 |
| Each function of occurrences does, and what its Wait remembers | `test/core/occurrences.test.mjs`, `native/solder-library/src/occurrence_table_tests.rs` (planted: a Wait that answers only newer Sets, a Generate that gives another each time, ignore previous not heeded, a table that outlives its Run; each fails) | In use since 2026-12-27 |
| Each function of semaphores and rendezvous does, their OVIs of `ovi.lib` run by a caller | their tests | Not built |
| The queues do the same after the table is taken out | `test/core/queues.test.mjs`, its earlier tests unchanged | In use since 2026-12-26 |
| A wait by a released refnum ends though another keeps the queue or the notifier | both files (planted in the queues: the test hangs and fails) | In use since 2026-12-26 |
| A wait on several is claimed by one Send, and the others let it go | `notifier_table_tests.rs` and the diagram of a node whose next wait another Send would end (planted: both fail) | In use since 2026-12-26 |
| The same when two Sends race on the pool | `notifiers.test.mjs`, 500 turns: it found nothing, but it passes with the fault planted too, so it proves nothing. The single claim is `claim_wait`'s, under the timers' lock ([DT-130](#dt-130)) | **Unverified**: argued |
| What each Wait remembers | the sequences measured, turn by turn, as Rust tests of the table and as diagrams | In use since 2026-12-26 |
| A subOVI takes and gives each refnum; a constant and a control name nothing; one kept from the Run before is error 1, and an occurrence's is still its node's | `test/core/synchronization-refnums.test.mjs` (the last seen failing before the fix) | In use since 2026-12-27 |
| Sizes, terminals, palettes, pages, wires and Context Help are the ones measured | `test/editor/synchronization-nodes.test.mjs`, `notifier-palettes.test.mjs`, `synchronization-refnums-look.test.mjs` | In use since 2026-12-27 |
| A notifier ends with its Run though the memory is kept | `notifiers.test.mjs` (planted: a table that outlives its Run fails) | In use since 2026-12-26 |

### Open

- A wait on several notifiers whose notification is an array does not compile, as a queue's status does not: its second output would be an array of arrays. What type LabVIEW gives it is not measured.
- Two refnums of one notifier in the array of a wait on several count as two in # waiting; not measured.
- The wires of a queue of anything but a number or a string are drawn as a number's in the type's colour; not measured. Nor is what an array of refnums looks like.
- A refnum's number has 16 bits for its slot and 16 for its use, so after 65,536 Obtains of one kind an old refnum may name a new object: found by reading, not fixed.
- Change to Indicator and Change to Control on a refnum, and the menus of its terminal: not built.
- The menu of these nodes, the queues' included, says "Numeric Palette" (greyed), as that of every function without a menu of its own; what LabVIEW says there is not measured.
- The error source of an OVI of the library: LabVIEW adds its call chain ("Release Semaphore.vi<APPEND> … Complete call chain"); what Solder's OVIs write is settled when they are drawn.
- LabVIEW's Acquire and Wait at Rendezvous run as clones; whether preallocated ones, which Solder has, are enough, or they wait for shared clones (phase 2, item 4).
- The order in which waiting acquires are served, and a Wait or a Generate Occurrence inside a reentrant subOVI (Solder gives each instance its own): not measured.

## DT-176

**The dialogs a program shows its user go to the host by the import of the error dialogs: the module says the message and the buttons, and hears which one was pressed. One and Two Button Dialog are the first**

(DT-171 to DT-175 are not used here.)

- **Status:** Accepted on 2026-12-30 by the developer, on the main session's proposal of the same day. Extends [DT-141](#dt-141) and [DT-137](#dt-137). Measured first in LabVIEW for Linux
  (labview-captures/reports/2026-12-30-button-dialogs.md).
- **Why one import:** a question to the user is the same for every host whatever it asks: park the clump, show a window, write the answer in the node's record. One import for each dialog would make each host (the editor, a built application,
  the command line, a page) learn the same thing again.

### Decision

1. **`io.dialog_request(record)` asks for a third kind of dialog, "buttons"**: its message and the text of each button. The host writes in the record the place of the button pressed, from 0 on the left, or -1 when the window was closed, and the
   **module** says what that means for the function. The record holds any number of buttons, so Three Button Dialog, Prompt User for Input and Display Message to User go the same way. The host contract goes to version 10; an application already
   delivered, of 7 to 9, still runs.
2. **One and Two Button Dialog are native, as in LabVIEW** ([DT-170](#dt-170) §6). Three Button Dialog is a VI of `vi.lib` and the other two are Express VIs: they wait until the native functions are done, as the developer decided on 2026-12-27.
3. **As measured:** an empty button name is the usual one (OK, Cancel). Enter and Space press the button with the focus, the first when it opens; Tab moves it. Esc and closing the window give TRUE in One Button and FALSE in Two Button. The lines of the
   message are aligned to the left in a block at the centre. The window is centred across and leaves a third of the free height above it. The rest of the OVI goes on meanwhile.
4. **Several at once:** the button dialogs of parallel branches are all open at the same time, as in LabVIEW. Those of errors still come one after another ([DT-137](#dt-137)). The OVI's windows take no clicks until the last one closes.
5. **With nobody to ask** (the command line) they answer as if closed. This is Solder's own, not LabVIEW's.

### Differences from LabVIEW

- A message taller than the screen has a scroll bar; LabVIEW cuts it and says nothing (rule 2's exception).
- The width at which a long message is wrapped follows a curve fitted to the widths measured (`button-dialog-view.ts`); how LabVIEW computes it is not known.
- In a built application the dialog is drawn over the panel, inside its window, as its error dialogs are. Those open at once are a stack (`application/panel/dialog-stack.ts`): the front one has the keyboard, and a press on another brings it to the front.

### Verification

| Statement | Mechanism | Status |
|---|---|---|
| What each button, closing and nobody to ask give; the usual names; a loop goes on meanwhile; two are open at once | `test/core/button-dialogs.test.mjs`, on V8, wasmtime and the Rust host | In use since 2026-12-30 (planted: closing gives TRUE, a node that does not wait, cells out of place; each fails) |
| The windows: place, answer of closing, several at once, the OVI's windows blocked until the last | `test/editor/button-dialogs.test.mjs` | In use since 2026-12-30 (planted: one after another, windows freed too soon, centred down too; each fails) |
| Sizes, terminals and palette are the ones measured; the width fitted is within 14 px of those measured | the same file | In use since 2026-12-30 |
| In a built application a dialog keeps the keyboard after a press on its text and after Tab | `test/application/build-application.test.mjs`, with the real window | In use since 2026-12-30 (planted: the stack does not hear the keys; it fails) |
| Under a window manager: which dialog is in front | — | **Unverified**: tried by hand on a display without one |
| On Windows: look, sizes, fonts, and the programs of the applications, to be built again for contract 10 | — | **Unverified** |

## DT-177

**Solder's copyright holder is Angel Laforga Olabarria, who acts under the name ANLACO: "anlaco" is not a legal person
and cannot hold rights nor be party to a contract. Contributors sign the CLA version 1.1: they keep their copyright and
give a licence that allows additional licences, commercial ones included, never instead of the AGPL; the Maintainer is
bound, against its own future too, to publish Solder under the AGPL for ever; and if it breaks that, transfers its
position outside ANLACO or abandons Solder, the rights go back to the authors.**

- **Status:** Accepted on 2026-12-11 by the developer (a brief on ordering ANLACO's licences, holder and CLA across its
  repositories), and merged on 2026-12-31 without waiting for a lawyer, by the developer's decision. **Review by an
  intellectual property lawyer still pending**; the texts say so. It was DT-132 on its branch. Amends [DT-117](#dt-117).
- **Why:** DT-117's CLA gave "anlaco" the right to license contributions "under any terms", with only the promise of
  "a licence approved by the Open Source Initiative". That left closing Solder, or moving it to a permissive licence,
  open to its owner or to whoever bought it: the objection usually made to CLAs in AGPL projects, and what let Elastic,
  MongoDB, Redis and HashiCorp change terms. Anvil decided the same shape for its own contributions (its ADR-0032:
  additional licences yes, closing the public one no, "aunque cambie de decisión yo"); this applies it to Solder. The
  commercial lane DT-117 kept open (the Solder Runtime and built applications, DT-103, DT-112) needs only additional
  licences, so nothing it needs is lost.
- **Unverified:** the wording is our own, not a lawyer's, and has not been checked against Spanish law. Anvil's
  ADR-0032 takes the FSFE's Fiduciary Licence Agreement 2.0 as its starting point instead; which text both projects end
  up with is the holder's decision after the legal review.

### Decision

1. **Holder.** Copyright notices say `Copyright (C) 2026 Angel Laforga Olabarria (ANLACO)` (README, `NOTICE`).
   `authors` in the manifests is authorship and stays as it is. When an ANLACO Entity exists, it can take the position.
2. **`CLA.md` version 1.1** keeps what 1.0 did: the contributor keeps the copyright, a wide non-exclusive licence, a
   patent licence, moral rights left with the author, signing through the GitHub Action. It changes:
   1. **The Maintainer** is Angel Laforga Olabarria acting as ANLACO. The position passes only to an ANLACO Entity (a
      non-profit or a company ANLACO creates, which accepts every obligation); on death, to the heirs with every
      obligation and the same limit. Any other transfer is a breach.
   2. **The AGPL for ever.** Every version of Solder with contributions is published under the Public Licence: the
      AGPL-3.0-only, or a later GNU AGPL the Maintainer moves Solder to. The promise names the AGPL family and not
      version 3 alone, so that it never stops Solder from following a future AGPL version.
   3. **Additional licences only.** Section 3 allows other terms, commercial ones included, only beside the AGPL: none
      exclusive, none narrowing anyone's AGPL rights.
   4. **Reversion.** Publishing a version only under other terms, a transfer in breach, or abandonment ends the rights of
      sections 2 and 3 over every contribution, which return to their authors. What survives: the AGPL rights over
      every version already published, commercial licences granted before that date (not renewable), and the patent
      licences. A licence sold to a customer in good faith has to survive, or no customer could take one.
   5. **Abandonment** is 24 consecutive months with no release and no reply of the Maintainer in its repositories,
      followed by a public notice in an issue and 90 more days without either. Why 24: Solder publishes far more often
      (25 tagged releases since 9 October 2026), so twice a slow year is a long silence without being a trap for a pause
      (an illness, a busy year); the notice and its 90 days stop the clause from firing on an oversight.
3. **Signatures.** The `cla-signatures` branch had no `signatures/cla.json` on 2026-12-11: nobody signed version 1.0,
   so 1.1 replaces it with nobody to tell. A later version is signed again.
4. **`CONTRIBUTING.md`** and the README's licence section sum version 1.1 up in a few sentences.

## DT-178

**The `.ovi` format is an open standard: its specification's text is under CC-BY-4.0, its schemas and their examples
under Apache-2.0, and anyone may read, write and implement it without asking or paying; the normative version is the
one ANLACO publishes. "ANLACO" and "Solder" are trademarks a fork does not use for its own version. Every file's licence
is recorded in `REUSE.toml`, and the dependencies' licences are checked in CI.**

- **Status:** Accepted on 2026-12-11 by the developer, in the same brief as [DT-177](#dt-177), and merged with it (DT-133 on its branch).
  **Review by an intellectual property lawyer still pending**; the texts say so.
- **Why:** a format that only an AGPL program can read is not a format others build on: an AI that writes `.ovi`
  files (the goal of 2026-10-09), a viewer, a converter from LabVIEW. CC-BY-4.0 is the usual licence for a
  specification's prose and Apache-2.0 for its machine-readable part, which carries a patent licence. Per-file SPDX
  headers would touch about a thousand files and every open branch; REUSE (the FSFE's specification) gives every file
  the same SPDX identifiers from one `REUSE.toml`, checked by `reuse lint`.
- **Unverified:** whether "Solder" can be registered as a trademark, and whether a registration has been applied for
  (`TRADEMARKS.md` claims neither); the non-assertion pledge's wording; the schema's `$id`, under `solder.dev`, a domain
  this decision does not know to be ANLACO's.

### Decision

1. **`docs/spec/LICENSE.md`**: the text of `docs/spec/` under CC-BY-4.0; the format's schemas (`qvi`, `octl`, `sdp`,
   `sdproj`) and `docs/schema/examples/` under Apache-2.0; the pledge not to assert copyright or patents against an
   implementation of the format; ANLACO's published version is the normative one, and a fork may extend the format
   but not present its extension as an official "OVI" version.
2. **`TRADEMARKS.md`**: "ANLACO" and "Solder" (and their logos) are trademarks of Angel Laforga Olabarria, without ®; a
   fork uses the code under its licence but not those names nor the logo for its modified version, and may say "based
   on Solder"; LabVIEW, NI-DAQmx and TestStand are National Instruments' trademarks and Solder is not affiliated.
3. **`REUSE.toml`** and **`LICENSES/`**: AGPL-3.0-only by default; the exceptions above; the third-party files with
   their own licences (CORE-MATH, MIT; PCRE2 and SciPy's xsf with what it bundles, BSD, MIT and Boost; Liberation Sans, Fredoka, Nunito, OFL-1.1). `NOTICE` says the same for people.
4. **Licence audit** in `.github/workflows/licenses.yml`: `cargo deny check licenses` over the Rust workspace
   (`deny.toml`: permissive licences, the weak copyleft MPL-2.0 and LGPL, and GPL-3.0 and AGPL-3.0, which the AGPL
   accepts), `license-checker --production --onlyAllow` over npm, and `reuse lint`. A dependency that fails is listed in
   the pull request and not changed.

## DT-179

**A map and a set are one reference to a tree that is never changed while anybody else can see it, the same tree as a variant's attributes. Each key is kept with bytes that place it, written so that comparing
them one by one gives LabVIEW's order: the tree never knows what its keys are.**

- **Status:** Accepted on 2026-12-31 by the main session, to which the developer left the decisions of phase 2 that day; to be gone over with them at its end. **Built that day: the tree, the order and the flat form, in the runtime
  library; and the types, the functions and the indexing tunnel, in the model and the compiler ("The compiler's part"). The editor's Block Diagram and its Front Panel the same day ("The editor's part")**; what is not done is in "What is left". Extends [DT-147](#dt-147); applies [DT-120](#dt-120), [DT-121](#dt-121) and [DT-170](#dt-170) §6. Measured first
  (labview-captures/reports/2026-12-31-collections.md, LabVIEW for Linux).

### What was measured

1. **Any type is a key**: numbers, enums, strings, paths, time stamps, arrays, clusters, variants, refnums, sets and maps.
2. **The order**: numbers by value, -0 the same as 0 and NaN the same as NaN, after +Inf; strings by their bytes; arrays and clusters element by element, and one that is the start of another before it; a 2D array as a list of rows; variants
   by the code of their type and then by their value.
3. **A key that is there stays as it was**, a -0 is not made a 0. A value equal to the one there changes nothing and value unchanged? is TRUE. Build Map with a key twice keeps the first key and the last value.
4. **What is not there** gives the default of the type (Remove From Map, the maximum and minimum of an empty one, Look In Map without its default wired).
5. **Every input is required** but Look In Map's default value. They take the type of the map (2.6 is 3 in one of I32); Build Map and Build Set take the widest of theirs.
6. **A For Loop indexes a map or a set by itself**: a set's elements, or a cluster of key and value, in order, and it gives N.
7. **Two sets or maps are compared whole** and give one Boolean, as lists of what they hold.
8. **Variant To Data** gives one back only as the same type; any other is error 91.

### Decision

1. **Two types**, `{ "set": T }` and `{ "map": { "key": K, "value": V } }`, and in memory one cell with the address of a counted tree, 0 for an empty one: what copies, frees and passes values between threads treats it as a variant.
2. **One tree** (`ordered_tree.rs`), taken out of the variant's attributes with no change in what it does. A wire that branches counts one more, and a change copies the nodes from the root to one leaf.
3. **The bytes that place a key** (`value_order.rs`) are made once, when it goes in or is looked for. Beside them the key keeps its flat form, since they do not say everything (-0). A string's are its own bytes and are not kept twice.
4. **A value is kept flat**, except a variant or another collection, which is shared: a map of maps is not written whole at each change. One inside a cluster or an array is bytes there.
5. **Outside the module it is bytes**: how many, then each key and value in order. Reading refuses keys out of order or repeated.
6. **What is native in LabVIEW is native here**: Build, Insert, Remove, Look In Map, Element of Set?, the maximum and minimum, the two constants, Collection Size and Empty Collection?. Convert Map To Array, In Place Map Access, Registration Map and
   the operations between sets are of `vi.lib`: they wait, as OVIs of `ovi.lib` ([DT-170](#dt-170) §6).
7. **Two collections of other types do not go together**: the wire is broken, for Equal? as measured. LabVIEW takes an I32 map and then a DBL one in Select and breaks them the other way round, which is not copied.
8. **Flatten To String, JSON and XML take none** until the node's part is built: the binary form is measured, the other two are not.

### The compiler's part (2026-12-31)

- **A key or a value goes to the library and comes back by the address of its place in memory**, next to the bytes of its type (`nodes/collections.ts`). The library lays any type out already, for arrays (`array/element.rs`), so it makes the
  flat form itself (`array/flat_form.rs`): the compiler emits nothing for each type, and a variant or a collection that is a value is passed on as a reference. Contrasted with flattening in the compiled code, as To Variant does: more code in every
  module, and a map of maps written whole at each change.
- **The types inside a collection stay the diagram's in memory too** (`inMemory`): a path is not placed as the string it is laid out as.
- **An indexed tunnel makes an array before the first turn**, of a set's elements or of clusters `key` and `value`, and the loop is then the one of any array. It costs a copy of what is indexed; the values that are shared stay shared.
- **`Max & Min` takes two collections**; In Range and Coerce does not (not measured).
- **A type with nothing inside yet is `void`**, as an array's: the constants, the controls and the indicators are born so, and break the OVI until they have their types.
- **A constant is empty.** A control's default is not, wherever it is ("A control's default", below). A panel gives a set as a list and a map as a list of pairs, **in order**: the module takes no other order, and then keeps what it had.
- **A probe does not show one**, as it does not a variant.
- **File version 23.**

µs for each of 100 000 keys at random in a compiled diagram, on wasmtime; V8 the same within the noise:

| | insert I32 | look I32 | insert string | look string |
|---|---|---|---|---|
| LabVIEW for Linux | 1.6 | 0.25 | 2.5 | 0.46 |
| nodes of 32 slots | 3.3 | 0.8 | 3.5 | 0.9 |
| **nodes of 16 slots, kept** | **2.7** | **0.8** | **3.0** | **0.8** |

A variant's attributes, in the same tree, are gathered faster too: 1.7 µs each against 2.0 with 1000, and 2.6 against 3.0 with 16 000 (wasmtime).

**The target of twice LabVIEW's is met inserting and missed looking a number up, 3.2 times; a string is at 1.7.** An insert is mostly the nodes it copies, since the old map is still kept: the last use of a wire (DT-147 §9) takes that away. In a look, what
costs is not known yet: each key compared is three addresses away from its slot, and the order of the key is written in a block of its own. To be measured before it is changed.

### The editor's part: the Block Diagram (2026-12-31)

Measured first (labview-captures/reports/2026-12-31-collections-look.md).

- **A constant is born typed**, a map of string to I32 and a set of string, as in LabVIEW: its palette's entry says it. `void` is left for what a file says or a tool makes.
- **A constant dropped on the place of the element, the key or the value gives it its type** and goes; it is empty again. In LabVIEW the key's place was not tried: it does as the other two.
- **The wire** has three rows of a pattern of 8 px, in the colour of the element or of the value; an array's, four.
- **A constant shows `Size: 0` and its first place, greyed.** LabVIEW's holds elements only by Paste Data (typing does not work there either); Solder has no Paste Data yet, so its constants are empty, and the compiler needs no more.
- **Build Map and Build Set grow** from both edges, by a row; their menu has no Add Input, as LabVIEW's has none.

**A number's order is made in no block of the heap when it is looked for** (`NumberOrder`): 0.67 µs a look before and 0.58 after, on wasmtime with 100 000 I32 keys, and 0.48 and 0.42 on V8. It is still 2.3 times LabVIEW's 0.25. What is left is the
walk itself: comparing only the first 4 bytes, tried, gave 0.53.

**Measured again on 2026-12-31, and it is not only the walk**: ns for a look of an I32, wasmtime (V8), a million looks, the loop taken away.

| keys in the map | 1 | 100 | 1000 | 10 000, at random | 100 000, at random |
|---|---|---|---|---|---|
| ns | 230–300 (140) | 330 (200) | 380 (250) | 500 (340) | 580 (460) |

**Some 200 ns are spent before there is a tree to walk**, as much as LabVIEW takes in all. Cutting the function short by stages, in a set with one key: the call 12, reading the types from their bytes some 40, the key's `Element` and its order
some 75 (40 for a DBL), the tree some 50; and giving the value back, in a map, some 30. The remainder of 128 bits in `wrapped` was suspected and is not it: without it, the same. So the next step is a way of its own for a key and a value that
are numbers, which reads no type and makes no `Element`; and after it the nodes, whose slots are a block apart from the node, two reads out of the cache for each level. The step after those would be to keep the flat key and a small value in the slot, which makes every node bigger: not done.

### The editor's part: the Front Panel (2026-12-31)

Measured first (labview-captures/reports/2026-12-31-collections-panel.md), its pixels again on the captures: a place is 100 px wide for a string and 54 for a number (50 on an indicator), 26 high (22), and a key and its value have 10 px between them.

- **Nobody types into a map or a set**, as in LabVIEW: a press on a place is one on the object. What is seen is changed (the bar, the handles), and what type it is.
- **`Size: N`, the elements in order and, after the last, greyed places.** An arrow of the bar moves one element, until none is seen; with all in sight the arrows are off. **A press on the track takes the thumb there**: LabVIEW's was not
  measured, and with one element at a time nobody gets to the middle of a thousand.
- **Handles show more elements, side by side or one under another, never both**: kept as an array's in `visible-elements`, a number or `[rows, 1]`, and `index`, so no new version of the file.
- **A control dropped from the palette on a place gives it its type** and empties the object, its default too; so does Representation in the menu of a place with a number.
- **Two differences**: a number's place has no incrementer nor the label of the control that was dropped, which LabVIEW draws greyed and which nothing works; and what a cluster, an array or a collection inside a place shows (`{…}`, `[3]`, `{3}`) is ours.
- **Contrasted with** the browser's own scroll bar, as a variant's has: it scrolls pixels that are drawn, and here a map of 100 000 keys draws only the ones seen.

### A control's default (2026-12-31)

Make Current Value Default keeps what a Run left in a map or a set, so a default may have something inside. On the panel of the OVI that runs it goes in as any value. **Inside a subOVI, on a terminal its caller left unwired and in a global,
it is kept in the module as the flat bytes a panel would send, and read there each time it is needed** (`held-default.ts`). Contrasted with laying the tree out in the module's data: its nodes are counted and freed, and data is neither.

**It mended wrong results that were there before**: the default of a **path** control in those three places came out as garbage (the text `[object Object]` read as a path), alone or in an array or a cluster; and a **variant**'s, a **VISA resource name**'s and a **DAQ task**'s came out empty.

### Contrasted with

- **A comparison for each type of key**, written by the compiler or read from the type at every step of a search: no bytes to keep, but every search walks the type some twenty times, and the library cannot call into the diagram's code.
- **The value laid out in the module's memory**, not flat: a large array would not be copied when it is read. Rejected for the reason of [DT-147](#dt-147): everything that frees a tree would have to know every type.
- **A hash table**: LabVIEW's are in order, and a wire that branches would copy it whole.
- **A sorted array shared by count**: inserting is quadratic (DT-147 measured it).

### What it costs

- A number is kept twice, flat and as the bytes that place it.
- **It may be slower than LabVIEW.** 100 000 I32 keys at random: LabVIEW takes 1.6 µs to insert each and 0.25 to look for it; the tree alone, compiled for this computer and not for WebAssembly, 4.0 and 0.4, each insert with the old map still kept, as a
  shift register keeps it. **Target: within twice LabVIEW's**, on wasmtime. The way there is known: that the compiler tells which use of a wire is the last, so that nothing is copied (DT-147 §9), or smaller nodes. To be measured with the nodes built.

### What is left

| Piece | State |
|---|---|
| Looking a number up within twice LabVIEW's time | 2.3 times it (3.2 before `NumberOrder`): 200 ns of the 580 are spent before the tree, on the types and the key |
| A constant with something inside; a probe | not begun |
| On the panel: dragging the thumb of the bar; hiding the size, the bar or the arrow (Visible Items); Auto Arrange Key Value; Copy and Paste Data; a control that is already on the panel dragged into a place; the menu of a place that holds neither a number nor a string (the frame's opens) | not begun |
| A map or a set as an element of a cluster on the panel | not begun, as an array or a variant: a user's cluster takes numbers, Booleans and strings |
| A constant's Paste Data, Auto Arrange Key Value, its bar and its stretching | not begun |

### Verification

| Statement | Mechanism | Status |
|---|---|---|
| A map is what a plain ordered map says after any changes, its copies too, and nothing is left over | `collection_tests.rs`: 72 000 random operations | In use since 2026-12-31 |
| The order is LabVIEW's for each type measured | `value_order_tests.rs` (planted: a NaN with no place of its own, a zero inside a string not escaped; each fails) | In use since 2026-12-31 |
| A key that is there stays and an equal value changes nothing | `collection_tests.rs` (planted: the new key replaces the old; it fails) | In use since 2026-12-31 |
| Bytes cut short, repeated or out of order are not a collection | both files (planted: the order not looked at; it fails) | In use since 2026-12-31 |
| A variant's attributes do the same on the shared tree | `variant_value_tests.rs` and `variant_codec_tests.rs`, unchanged | In use since 2026-12-31 |
| Each function gives what LabVIEW gave; keys of every type measured, in a set, in a map, in a variant and out again; the wires that break; a loop's tunnel; the comparisons | `test/core/collections.test.mjs`, on one thread and on a pool | In use since 2026-12-31 |
| Diagrams of maps of sets give what copying them whole would, and leave nothing behind: registers, Select, Feedback Node, clusters, arrays, variants, loops that index | `test/core/collection-diagrams.test.mjs`, random diagrams (planted: the map that comes in taken and not shared; the old one not let go; each fails) | In use since 2026-12-31 |
| A set or a map as an array's element is copied and cleared (`array/element.rs`) | the same, by Build Array and Index Array; its comparison in a sort: `collections.test.mjs` | In use since 2026-12-31 |
| Bytes that a viewer writes with keys out of order or twice change nothing | `collections.test.mjs` | In use since 2026-12-31 |
| A map through a subOVI, a local and a queue, and in a file | `collections.test.mjs` | In use since 2026-12-31 |
| A map through a notifier and a global | `collections.test.mjs` | In use since 2026-12-31 |
| A map or a set in an event, OldVal and NewVal; a While Loop's indexed tunnel, past the last element too; Build Map with a number and a variant | `test/core/collection-events-and-tunnels.test.mjs`, on one thread and on a pool | In use since 2026-12-31 |
| Palettes, sizes, terminals, rows, wire, constants, types by dropping, menus of the diagram | `test/editor/collection-nodes.test.mjs` | In use since 2026-12-31 |
| Where the wire's pattern begins; the key's place; the menu of a set's terminal (read on a map's) | — | **Unverified** in LabVIEW |
| The panel's boxes, places, bar, handles, types by dropping, menus, and the file | `test/editor/collection-panel.test.mjs`; in the five panel styles, `panel-styles.test.mjs` | In use since 2026-12-31 |
| A default with something inside, in a subOVI, by a local, on an unwired terminal and in a global, of a path, a variant, a resource name, a task, a set, a map and what holds them; many calls leave as many blocks as few | `test/core/unset-control-defaults.test.mjs`, on one thread and on a pool, through a file (without `held-default.ts`: garbage for a path, nothing for the others) | In use since 2026-12-31 |
| A press on the track of the bar; the height and the width of a place of any type but a number and a string | — | **Unverified** in LabVIEW |
| LabVIEW: numbers and a variant together in Build Map (here, variants), a While Loop's indexed tunnel (here, as an array's) | — | **Unverified** in LabVIEW |
| The order of refnums, enums inside variants, SGL, paths and clusters inside variants | — | **Unverified** in LabVIEW: by the codes of its types |

**Found on the way, not fixed:** Sort 1D Array and the like compare a 2D array inside a cluster by its elements in a row and not by rows (`compare_arrays`), which is not how a set orders them; what LabVIEW does there is not measured.

## DT-180

**A shared-clone OVI is compiled once, on places relative to the clone that runs it. A call takes a clone from the OVI's pool, made when none is free, with clumps of its own in the scheduler. So an OVI may be inside itself.**

- **Status:** Accepted on 2026-12-31 by the main session, to which the developer left the decisions of phase 2 that day; to be gone over with them at its end. **Built that day in the core and in OVI Properties.** Amends [DT-045](#dt-045) §4;
  extends [DT-063](#dt-063) §9. It is the first part of plan §3b's item 4: Call By Reference and the asynchronous calls need clones made while the Run goes on, and stand on this.
- **Measured** in LabVIEW 2026 Q3 the same day (`labview-captures/reports/2026-12-31-recursion.md`).

### What LabVIEW does

1. A cycle of calls runs when none of its VIs is non-reentrant and at least one is a shared clone; the others may be preallocated clones.
2. Two calls in a row to a shared clone use the same clone, with the state it was left in, also in the next Run.
3. A recursion of 10 000 levels takes 7.3 s the first time, while the clones are made, and 0.23 s after. A call costs 89 ns, against 243 of a non-reentrant and 36 of a preallocated one.

### Decision

1. **Relative places, resolved when the module is assembled** (`core/compiler/clone-data.ts`). While a shared-clone OVI is compiled, what reserves data gives numbers over 2^40, which no address nor constant can be. Each becomes the base of the
   running clone, a global of the thread, plus an offset. The emitters of the nodes do not know of it. A place that ends where only an address of the module can be throws, and the OVI says it cannot run in a clone yet: never a wrong address.
2. **A clone holds all of a call**: its connector's slots, cells and buffers, the frames of its clumps, its entry in the call chain, and the instances of the preallocated-clone OVIs it calls. Constants are the module's.
3. **The pool** (`clone-functions.ts`): a list of free clones for each OVI, the last released first, under a lock of its own. Clones are never given back to the heap. The first call of each Run finds all of them free, also after an Abort.
4. **The scheduler makes clumps** (`scheduler-groups.ts`): a clone has a group for each plan on its data, copied from the plan's. The id of such a clump or group is its record's address over 8, so no table grows. The deques and the heap of
   timers grow, and those who wait for a lock are a list through their records.
5. **A recursive OVI always runs as one that waits**: its calls are on the heap, not on the thread's stack, whose end would be a crash.
6. **The hierarchy** (`core/model/recursion.ts`) refuses the other cycles with our own words. An OVI that asks for its own connector while it is read gets it from a first reading without its callees.

**Alternatives.** Copies compiled in advance, one for each call site: they cannot be recursive, and an asynchronous call has no number of them. Saving and restoring one data space around each call: two clones could not run at once.

**How to undo it:** revert its commit; files that say `"shared-clone"` would no longer open.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| Recursion, thousands of levels, on a thread and on a pool; with waits; branched, with more waits at once than static clumps | `test/core/shared-clones.test.mjs` | In use since 2026-12-31 |
| The cycles that run and those that do not | the same | In use since 2026-12-31 |
| The clone a call takes, and its state in the next Run | the same | In use since 2026-12-31 |
| Two clones at once never mix values | `test/core/compiler-properties.test.mjs`, "in two shared clones at once"; 900 more diagrams that day, on V8 and wasmtime | In use since 2026-12-31 |
| Programs of OVIs drawn at random, each non-reentrant, shared or preallocated, called directly or by reference, in several loops at once, with counts and waits, and stopped by the debugger at every node, against a model of the clones | `test/core/hierarchy-properties.test.mjs`; 5000 more programs on 2026-12-31, V8 and wasmtime | In use since 2026-12-31 |
| The races of the scheduler | `test/core/scheduler-races.test.mjs`, on the code it emits. With the window of the third point above made longer by hand, 848 Runs of 848 failed; 0 of 112 with the fix | In use since 2026-12-31 |
| Every kind of node inside a clone | The core's 24 files of tests with subOVIs run once with every subOVI made a shared clone: only the three that check that calls take turns failed | Done by hand on 2026-12-31, not kept |
| Speed, wasmtime: 61 ns a call; 10 000 levels, 0.19 s on the pool (0.28 the first time), 0.83 with one thread driven from JavaScript | Measured on 2026-12-31, no test | Measured |

### Amendment of 2026-12-31: read again as an adversary

The same day the core of this DT and of [DT-181](#dt-181) was read again looking for wrong results, and tried with programs drawn at random. What was wrong, each now with a test that fails without its fix:

1. **A direct OVI may park too**: it waits its turn at a non-reentrant OVI it calls, or the debugger stops in one. The call of a clone left the thread on the clone's data when its caller parked, and the caller went on later on its own: from
   parallel loops, one Run in six ended with a false deadlock. Such a call now says what goes `around` it (`stackless.ts`): the change of data is undone before the caller looks whether it parked, and done again when it goes on. The compiler
   refuses a function that may park where nobody looks at it (`neverParks`). Contrasted with running those OVIs always by a plan, tried first: 44 µs a call with one thread driven from JavaScript, against 0.2.
2. **A non-reentrant OVI first called by a clone kept its frames in that clone's data**, so a call from outside it wrote over the first words of the memory, the scheduler's: the pool stopped. What is compiled for an OVI with no clone is now
   marked so, and its group of clumps is the module's, whoever calls it.
3. **The scheduler, from before (0.10.0)**: a thread read why a clump had parked after marking it parked. In between another thread could wake it, run it and see it park for another reason, and it went twice into a queue: "The OVI can no longer
   go on", rarely, in any program whose loops call subOVIs. It is read before.
4. **The scheduler, from before**: the count of the clumps alive was read and written in two steps by the threads that start groups at once; a count lost would hide a real deadlock. One step now.

### What is left

- **Nothing inside a clone is debugged**: no probe, breakpoint nor Highlight Execution. LabVIEW opens a window for each clone, which is to be measured first.
- An OVI of a clone in an error's source is named as any other; LabVIEW may add the clone's number. Not measured, nor are the words of its Error List.
- A recursion without end takes the memory until the Run stops; LabVIEW's limit is not measured.
- An OVI dropped on its own diagram has not been tried in the editor.
- Inline subOVI.

## DT-181

**A reference to an OVI names a target: a record of how to call it, which the compiler writes for every OVI of the program that can be named. Call By Reference calls what the record says. Each reference to a reentrant OVI has a clone of its own.**

- **Status:** Accepted on 2026-12-31 by the main session, to which the developer left the decisions of phase 2 that day; to be gone over with them at its end. **Built that day in the core and in the editor.** It is the second part
  of plan §3b's item 4, on [DT-180](#dt-180)'s clones and [DT-170](#dt-170)'s table of refnums.
- **Measured** in LabVIEW 2026 Q3 the same day (`labview-captures/reports/2026-12-31-ovi-references.md`), but for what "What is left" says.

### What LabVIEW does

1. A Static VI Reference is linked to a VI; strict, its type carries the VI's connector. Call By Reference takes only a strict one. Linked to none, it breaks the VI.
2. References to a non-reentrant VI share its state. Each one opened to a reentrant VI, shared clone or preallocated, has its own, new in each Run.
3. Errors: 7 no such file, 1004 a name that is not in memory, 1031 another connector, 1096 option 8 on a non-reentrant VI, 1026 a reference that names nothing. Closing a static reference does nothing.

### Decision

1. **The type** of a strict reference is `{ "refnum": "OVI", "connector": { pattern, terminals } }`. Two are one type when the pattern and each terminal's cell, direction and type are the same; the labels do not count. It joins version 23 of the
   file, which no release has written yet.
2. **Call By Reference keeps the connector it has adapted to** (`config.type`), as LabVIEW's node does: its terminals do not go when its wire does. They are named by their place, not by the control's name, which could be one of the node's own.
3. **A target** (`core/compiler/ovi-targets.ts`) says where each terminal's slot is, the lock, the class of its clones, and what runs it: a place of the module's table or a group of clumps. The node fills the slots, as a subOVI's call does. So nothing
   is copied twice, and an OVI compiled in another module could register one some day.
4. **The refnums** are in the runtime library (`native/solder-library/src/ovi_references.rs`), under the lock of the queues' tables. A static reference's has slot 0, which the table never gives, and its record in the module's data.
5. **The clone** is taken from DT-180's pool at the first call and goes back when the reference is closed and no call is inside. A function of the class makes a used one new: its uninitialized registers and its Feedback Nodes. A preallocated-clone
   OVI has a class of its own for its references, since how many there will be is not known.
6. **One reference, one call at a time**: a call takes the reference's lock. A call that would wait for itself for ever, because its OVI is already in its chain of callers, is error 1000.
7. **What can be opened is what is in the program**: what it calls, what a Static OVI Reference is linked to, and what a Path Constant wired straight into Open OVI Reference names. A path worked out while it runs finds only those; any other is error 7,
   whose text says so.

8. **In the editor**, a Call By Reference adapts where every edit is settled, with the Bundle that follows its cluster (DT-098), and when the OVI it names is saved with another connector: there is never a node left behind what is wired to it, so Adapt
   to Reference Input is always greyed. A wire follows its cell of the pane, and one whose cell has nothing left is broken with a loose end (DT-046), so nothing that was drawn is lost. What LabVIEW does with it is not measured.

**Amendment of 2026-12-31**, from the same reading as [DT-180](#dt-180)'s:

- **A call by the table may park inside the OVI it calls** (DT-180's amendment, point 1). It did not look at that, so it read the outputs and left while the OVI was still waiting: two calls at once by reference to a non-reentrant OVI that calls
  another gave each other's values, about one Run in a hundred.
- **A clone that another reference used begins with its controls as they were saved** too, not with what a Local Variable left in them. It follows, as with the registers, from each reference having a clone of its own; not measured.
- **The top-level OVI, when it is reentrant, can be called by reference**: it gave error 1000. It follows from point 2 of what LabVIEW does; not measured.
- **The signature of a type does not depend on the order of the keys in the file**: a connector written in another order was error 1031. The same number compares the types of queues and notifiers.

**Alternatives.** An adapter compiled for each OVI and each call site: it grows with their product, and a reference does not know its OVI. Compiling an OVI when it is opened: the Runtime has no compiler, and the module's memory and table would have to be
shared by several modules. That is the way to plug-ins, a decision of its own; the target record is what such a module would register.

**How to undo it:** revert its commit; an OVI with one of these nodes would no longer open.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| State shared or apart, closing, the errors, the default of an unwired input, recursion by reference | `test/core/ovi-references.test.mjs` | In use since 2026-12-31 |
| A call by reference gives what the diagram does, two at once | `test/core/compiler-properties.test.mjs`, "called by reference"; 600 more diagrams that day on V8 | In use since 2026-12-31 |
| The palette, the look, the menus, linking, adapting, the refnum on the panel, and a drawn OVI that is saved, read and run | `test/editor/ovi-reference-nodes.test.mjs` | In use since 2026-12-31 |
| Speed, wasmtime: a call by reference 173 ns, a direct one 80; open, call and close, 1.3 µs | Measured on 2026-12-31, no test | Measured; LabVIEW's is not |

### What is left

- **In the editor**, greyed: Call Setup..., the OVI Server ▸ of a call with no reference (what each choice does is not measured), and Property and Method for the class. A double click on a static reference does nothing: LabVIEW's is not measured.
  On a call with nothing wired, LabVIEW has Replace ▸ and Create ▸ in each other's place; here the menu is always that of a wired one.
- **Two OVIs that call each other, one by reference and the other directly, with neither reentrant**, end the Run saying that it can no longer go on, not with error 1000: only the call by reference looks at its callers. LabVIEW's is not measured.
- **Measured later that day** (`2026-12-31-asynchronous-calls.md`, part 3), and as it was decided here: two calls at once by one reference take turns, and a static reference to a reentrant OVI has a clone of its own. What is different: opening by a strict
  reference the top-level OVI that runs, not reentrant, is error 1000 of Open OVI Reference, and so it is here since [DT-182](#dt-182). **A call that would wait for itself** stops LabVIEW's program with a dialog, error 1042; here it is error 1000 of
  the call, so that the program can answer it.
- Not measured: which default an unwired input takes (the called OVI's here); that Close Reference closes with an error in; calling by reference a broken OVI, whose Open is error 1003 in LabVIEW and which stops the compilation here.
- Whether a strict reference wired into one that is not has a coercion dot.
- Options 0x40, 0x80 and 0x100 came with [DT-182](#dt-182). Any other is taken as if it were not there, as LabVIEW does; what they do in LabVIEW was not looked at.
- The application reference and the password are taken and not used: there is one application, and Solder has no passwords.
- An application built by the App Builder keeps the paths of the computer it was built on: a path worked out from its folder finds nothing.
- A polymorphic OVI in a Static OVI Reference is an error; LabVIEW's is not measured.

## DT-182

**An asynchronous call is made by an OVI of the compiler's own: Start Asynchronous Call leaves its inputs in a clone of it, and the scheduler runs that clone with nobody waiting. A reference keeps the outputs of the calls that ended, and who waits for them.**

- **Status:** Accepted on 2026-12-31 by the main session, to which the developer left the decisions of phase 2 that day; to be gone over with them at its end. **Built that day in the core and in the editor.** It is the third part of plan §3b's
  item 4, on [DT-180](#dt-180)'s clones, [DT-181](#dt-181)'s references and [DT-170](#dt-170)'s waits.
- **Measured** in LabVIEW 2026 Q3 the same day (`labview-captures/reports/2026-12-31-asynchronous-calls.md`).

### What LabVIEW does

1. Open's option 0x80 prepares a reference to call and forget, 0x100 to call and collect, and 0x40 lets several calls at once. Their errors are 1576, 1577, 1591, 1592, 1593 and 1603.
2. Without 0x40, the calls of a reference take turns on its one clone. With it each has one, that the next start of the same reference takes as it was left.
3. Wait gives the calls in the order in which they end, and waits for ever when there is none, unless its menu has a timeout: error 123.
4. A forgotten call goes on when its reference is closed and when the program that started it ends. One to collect stops in both cases, and a Wait that was waiting is error 1039.
5. The call is made by a VI of LabVIEW's own, which an error's source names behind the one called ("ACBRProxyCaller"). Start and wait take 12 to 15 µs.

### Decision

1. **The OVI that makes the call** (`core/compiler/asynchronous-calls.ts`) is a shared-clone one with a single node, compiled for each connector and set of wired inputs. That node is a Call By Reference (`makeCall` is the same code) that delivers its
   outputs. So the turns, the clones, the parking and the threads are DT-180's, not written again. No file has that node, and no reference can name that OVI.
2. **A group of clumps that runs on its own** (`start_detached`, pool-scheduler.ts): when it ends it gives its clone back, instead of waking who started it.
3. **The Run ends when the top-level OVI and every forgotten call have ended.** Those to collect do not hold it, and stop with it.
4. **The library keeps what a reference is for** (`native/solder-library/src/asynchronous_calls.rs`): its free clones, the outputs that nobody has collected, as flat bytes, and the waits, which are those of a queue. A call leaves its clone and its
   reference and delivers its outputs in one step, so whoever has them finds both free.
5. **The timeout** is in the node's configuration, `timeout`, as in LabVIEW, where it is in its menu and no terminal has it.
6. **In the editor** the two are Call By Reference's node, with its adapting ([DT-181](#dt-181), point 8), each with the terminals of its side only; the cells of the other side are white. LabVIEW's scripting lists them all, but its diagram shows no more.

**Alternatives.** Clumps written for the call by hand: they would repeat the parking and the clones, where the faults of DT-180 were. A thread for each call: the pool has as many as cores, and a call that waits would hold one. Ending the Run with the
top-level OVI and the forgotten calls behind it, as LabVIEW does: here a Run is an instance of the module, with its memory and its panel, and two of the same OVI cannot share them.

**How to undo it:** revert its commit; an OVI with one of these nodes would no longer open.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| Each point of what LabVIEW does, but the speed and what "What is left" says | `test/core/asynchronous-calls.test.mjs`; the times, on the virtual host | In use since 2026-12-31 |
| Programs of OVIs at random, called directly, by reference or started and waited for, in several loops at once, against a model of the clones | `test/core/hierarchy-properties.test.mjs`; 16,000 more Runs on a pool that day | In use since 2026-12-31 |
| The scheduler's record of a clone's clumps begins empty: garbage in it took a call that somebody waited for as one that nobody does, about one Run in three thousand | the last test of `asynchronous-calls.test.mjs`, which fails without the fix | In use since 2026-12-31 |
| The palette, the look, the terminals of each side, the menus, the Timeout... dialog, and a drawn OVI that is saved, read and run | `test/editor/asynchronous-call-nodes.test.mjs` | In use since 2026-12-31 |
| Speed, start and wait on a counter with a loop: on the pool, 9.5 to 12 µs on V8 and 16 to 19 on wasmtime; with one thread driven from JavaScript, 15 to 18 and 98 | Measured on 2026-12-31, no test | Measured; within twice LabVIEW's on the pool |

### What is left

- **In the editor**, greyed: the OVI Server ▸ of a call with no reference, as on Call By Reference. Not measured: what Create ▸ makes on these nodes (Call By Reference's), the arrow keys in the Timeout... dialog, a timeout longer than an I32 (the longest
  one here), a field that is not a number (the timeout it had) and the words for a reference that is not strict.
- **A call to collect whose reference is closed while it runs goes on to its end**, and its outputs go nowhere; one that had not begun is not made. LabVIEW stops it. Stopping one call and not the Run needs what Abort of one OVI needs, to give back its
  locks, waits and clones; it is to be decided with the Invoke Node, which has that method.
- **LabVIEW's top-level VI ends before its forgotten calls**; here the Run arrow stays until they end, and Abort stops them all. While they go on, those to collect that nobody collected go on too.
- The source of an error inside a started OVI ends in it: LabVIEW's own VI behind it is not said.
- The order in which calls wait for their turn is not LabVIEW's, which is not always the starts' either.
- How many clones the pool of 0x40 has at first (LabVIEW's Populate Asynchronous Call Pool) is a method of the Invoke Node.

## DT-183

**The scheduler's protocol, whole: a clump's state and why it parked are one word, one count says whether anybody can go on, and a thread looks now and then at who has waited longest. A model checker runs the emitted code in every order.**

- **Status:** Accepted on 2026-12-31, decided by Claude as the developer asked, after a race of every beta since 0.10.0 (commit `23dc79cf`): "this seems serious to me, time should be given to it and it should be mended well". Amends [DT-061](#dt-061) §5 and [DT-063](#dt-063) §9.

### The protocol

**The phases of a clump** (`CLUMP.state`, the low byte), and who changes each:

| From | To | Who | How |
|---|---|---|---|
| ended, or none | idle | the thread that starts its group | store, before any clump of the group is ready |
| idle | ready | the thread that takes `waitingFor` to 0, or that starts the group | store, count + 1, push |
| ready | running | the thread that took it from a deque | exchange, which also gives why it had parked |
| running | parked | its thread, once the clump has returned | compare and exchange, with why in the same word |
| running | wake pending | whoever wakes it while it is returning | compare and exchange |
| wake pending | ready | its thread | store, push |
| running | ready | its thread, when the clump gives up its turn: nobody else knows of it | store, push |
| parked | ready | the one that wakes it | compare and exchange, count + 1 if it needed another clump, push |
| running | ended | its thread | store |

**Whose the record is.** From ready to parked, the thread's that has the clump. From parked on, whoever's wakes it: the thread that parked it reads nothing more of it but what nobody can touch until it has put the clump where it waits (its deadline, the subOVI it waits for).
`wakeValue` is the waker's, and each wait has one: a timer, by who takes it from the heap; a subOVI's turn, by who takes it from the queue; a subplan, by who takes `remaining` to 0; an answer, by the coordinator; a queue, a notifier, an occurrence or an
event, by who exchanges the ticket for 0, under the timers' lock (queue-waits.ts). Why the clump parks is in a global of the thread (`parking`) until the exchange that parks it.

**Sleep.** A thread reads `workEpoch`, looks for work, adds itself to `idleThreads` and sleeps if the epoch is the same. Who pushes raises the epoch and then looks at `idleThreads`. One of the two sees the other.

**The end.** `runState` is written once, by compare and exchange: done (the last group the Run waits for), aborted (the first thread that sees the flag between two clumps) or deadlock.

### What was wrong

The search below, on the code of `d7cf3417`, that is, with the race already patched, and a reading:

1. **"The OVI can no longer go on" when it could, in two more ways, in every beta since 0.10.0.** `stuck` read six counts one after another. (a) A thread that slept on a timer woke between the count of the idle threads and the others, and had the clump in its
   hands where no count looked. (b) From the Event Structure on, the coordinator claimed a wait for an event, and until it had pushed the clump this was in no count.
2. **A deadlock never told**: an answer from outside was discounted after its clump was pushed; if the Run got stuck in between, everybody slept.
3. **Loops that never ran.** A thread takes its newest clump, and a loop that gives up its turn is its newest: as many loops that never wait as threads left out for ever any other loop. It happens every time (`scheduler-races.test.mjs`). The answers from outside too, by reading: they wait in the coordinator's deque, looked at last.
4. A thief that lost a clump to another took the deque for empty and slept beside the rest: less parallel, never stuck.
5. A clump kept from one Run to the next the ticket of the wait it was aborted in, and a later timer took that wait as won. Found by reading; not made to show itself.

**Were they a symptom?** Yes. The race, of a reason kept in the clump and not in the thread that parks it; 1 and 2, of a conclusion ("nobody can go on") put together from counts that are never all true at once.

### Established designs

- **Go** (`runtime/proc.go`, 1.25): `gopark` leaves what is to be done after parking in the M, the thread (`mp.waitunlockf`), and `park_m` runs it after the change to `_Gwaiting`, warning that the goroutine is no longer its own. `ready` throws on a state that is not waiting. The
  global queue is looked at every 61 turns "to ensure fairness", and `Gosched` puts what yields there. `checkdead` looks at the counts under the scheduler's lock.
- **Tokio** (`task/state.rs`, `worker.rs`, 1.48): the task's whole state is one word, and `NOTIFIED` set while running is our wake pending. Its injection queue is looked at every so many turns.
- **Chase and Lev; crossbeam-deque**: `Retry` is not `Empty`.
- **Termination by credit** (Mattern, 1989): who gives back the last one knows that it is over. It needs no picture of all the threads at once, which 1 and 2 lacked. (From memory, not read again.)

### Decision

1. **State and reason in one word**; before that exchange the reason is the thread's. `CLUMP.parkKind` is gone.
2. **One count, `ableToGoOn`**: the clumps that need no other clump to go on (ready, running, or waiting for a timer, an answer, a queue). Who parks for a subOVI's turn or for its subplan, or ends, gives its place up last of all; who wakes it gives it back. The one that takes it to 0
   says the Run is stuck. `liveClumps`, `runningClumps`, `externalWaits`, `queueWaits` and `stuck` are gone. As before, a Run whose clumps wait on a queue is not called stuck: LabVIEW's waits too.
3. **Whose turn**: after a clump gives up its turn, and every 61 clumps, a thread takes the oldest: the coordinator's deque first, then the threads', beginning each time at the next. With one thread nothing changes: the order of the reference traces is the same.
4. **`steal` looks again** when it loses.

**Alternatives.** Reading the counts twice, with the epoch and the idle threads again at the end: it mends 1 and not the design, and each new kind of wait would have to be thought of again. A lock around the scheduler, as Go's for `checkdead`: a lock on each park. TLA+, loom or shuttle: they check a
copy of the protocol written in their language, which could drift from the code without a word.

**How to undo it:** revert its commit; no file changes.

### How it is checked: the emitted code, in every order

`test/core/scheduler-model/` has a machine that runs the instructions of `RUNTIME_FUNCTIONS` themselves, on 1 to 3 threads and the coordinator, and a search that takes every order of their accesses to the shared memory, each state once. **So the model cannot drift from the code: it is the code.** It demands
that no clump is put in a deque twice, taken twice or run by two threads; that no two accesses race; that a clump goes on only when what it waited for has happened; that the count is exact at the end; that a Run is called stuck only if nobody can go on; and that it never falls asleep otherwise, unless it waits for an
element or an answer that does not come.

| Statement | Mechanism | Status |
|---|---|---|
| All the above for yield, wait, subOVI's turn, subplan, answer from outside, queue with and without time, dependencies, a group of its own and Abort, in small programs on 1 and 2 threads | `test/core/scheduler-model.test.mjs`, each searched whole | In use since 2026-12-31 |
| With three threads: a clump that waits for another, and a subOVI called twice at once; with two: a wait beside a clump that ends, and a subplan called twice | the same, `SOLDER_SCHEDULER_SEARCH=long`, each whole | Run on 2026-12-31, not by `npm test` |
| Two waits that end together, on two threads, and a wait beside a clump that ends, on three | the same: **not whole**, more than 16 million states each, no fault in those seen | Run in part on 2026-12-31 |
| The search finds the old race and seven other faults when they are put back | the same, one test each | In use since 2026-12-31 |
| Every loop has its turn on the pool | `test/core/scheduler-races.test.mjs`, which never ends without 3 | In use since 2026-12-31 |
| Speed on a pool of 4, medians of 9: loops of subplans on V8, 207 to 234 ms against 221 to 265; on wasmtime, 333 to 404 against 382 to 431; a queue, the same | Measured on 2026-12-31, no test | Measured |
| Random programs on a pool of 3: 31,440 Runs with no failure | Measured on 2026-12-31; also 30,540 of 0.26.2 and 31,380 of the code before, with none | Measured: **the old faults are rarer than this can see**, so it proves nothing by itself |

**Not checked by the search**: programs larger than those; a deque and a heap of timers that grow; clones taken and given back (`acquire_clone` and the making of a clone); three threads with every access without an atomic as a step; the mutex, the memory's own functions and the runtime library's tables, which the
model does in one step; the 61, which no small program reaches; memory weaker than sequential consistency, which WebAssembly's atomics do not have.

### What is left

- An answer from outside (a dialog, a file) that arrives in a later round of Run Continuously, for a call that nobody collected, would wake a clump that did not ask: `wake_external` has no number of the wait. Seen by reading, not tried.
- A wake that comes to a clump in no phase to be woken is ignored in silence, where Go throws. The search shows that the scheduler makes none.

## DT-184

**The Invoke Node calls a method by its name. Run OVI is a Call By Reference with no terminals; what reaches a panel by the names of its objects goes through one function of each OVI, over the values its Local Variables share.**

- **Status:** Accepted on 2026-12-31 by the main session, to which the developer left the decisions of phase 2 that day; to be gone over with them at its end. **Built that day in the core and in the editor. Abort is not built.** It is the fourth part of
  plan §3b's item 4, on [DT-181](#dt-181)'s references and [DT-182](#dt-182)'s calls.
- **Measured** in LabVIEW 2026 Q3 the same day (`labview-captures/reports/2026-12-31-invoke-node.md`).

### What LabVIEW does

1. A node has one method: a row for it, which is an output when it gives a value, and one for each parameter. An unwired one takes its default (Wait Until Done, true; Auto Dispose Ref, false) or, with none, breaks the VI (Control Name, Value).
2. **Control Value:Set and Get** find a control or an indicator by its label, capitals too; one that is not there is error 1. The value is converted as Variant To Data does, 91 when it cannot be. Reinitialize All reaches the indicators too.
3. **Run VI** uses what its controls hold. One that runs already, or that the running program calls directly, is error 1000. With Auto Dispose Ref the reference is closed when the run ends, and the VI outlives who started it; without it, closing the
   last reference or the end of that program stops it.
4. **Abort VI** stops only a VI that was run as a top-level one: idle, or called by another, it is error 1000. Whoever waited for it in Run VI has error 1039. A VI may abort itself.

### Decision

1. **A block, `invoke-node`**, with `class`, `method` and `link` in its configuration. `core/model/invoke-node.ts` has the methods that run and their terminals; any other breaks the OVI and says so.
2. **Run OVI is `makeCall` with nothing to move**, or, without waiting, a call that nobody waits for: the scheduler has nothing new. The library marks who runs, for the error 1000.
3. **One function for each OVI that a reference can name** (`core/compiler/panel-values.ts`) gives a value, takes one or puts every default, as flat bytes, over the storage that DT-111 made for the locals of a subOVI. So the compiler writes the
   code of each type, and the library only finds the name and converts the variant.
4. **Every panel object of a subOVI is kept there only in a program that has such a node.** That is known once every diagram has been compiled, so the program is then compiled again; the others pay nothing.
5. **While a call puts its inputs in or takes its outputs, nobody else is in that panel**, so that a Set from another thread does not write the same text at once.

6. **In the editor its class follows the reference wired to it**, as the edit is settled, like a Call By Reference's connector: `class` is saved, so a file says by itself what the node is. The core, not the editor, says which methods run
   (`METHODS`); the editor has LabVIEW's lists and greys the rest. The frame is drawn by one module with the Property Node's.
7. **With another method a wire stays on the terminal of the same name**, and any other is left broken with a loose end, as [DT-181](#dt-181)'s do (ours: LabVIEW's was not measured).

**Alternatives.** The class only from the wire, not saved: the node would change as a wire is cut. A way for the library to reach the values by an address and a type of its own: a second copy of what the compiler knows of each type. Looking for the nodes before compiling: the same walk over the whole hierarchy, written twice.

**How to undo it:** revert its commits; an OVI with an Invoke Node would no longer open.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| Points 1 to 3 of what LabVIEW does, but what "What is left" says, on V8 and wasmtime | `test/core/invoke-node.test.mjs` | In use since 2026-12-31 |
| Points 6 and 7, the look, the terminals and the menus | `test/editor/invoke-node.test.mjs`, `test/core/create-subovi.test.mjs` | In use since 2026-12-31 |
| Point 5 of the decision | Read. The test with two loops passes with the lock taken out too, so it does not prove it | **Unverified** |
| Speed | LabVIEW: a Set 3.7 µs, a Get 1.3, a Run that waits 700. Here, not measured | **Unverified** |

### What is left

- **In the editor**: Name Format ▸, Visible Items ▸ Label, Browse... and Find ▸, greyed as the Property Node's; Disconnect From Control, which needs a method by a control reference; the methods of the application, not measured; clicking the method's row to
  choose it, which was not looked at in LabVIEW.
- **Abort OVI** is built since 2027-01-02 ([DT-189](#dt-189)). What LabVIEW stops when a reference is closed is not: here a run without Auto Dispose Ref goes on to its end if its reference is closed, and stops with the program; a call to collect, the same ([DT-182](#dt-182)).
- **The panel of the OVI that runs**: Set, Get, Reinitialize All and Run by a reference to it are error 1000, which says to use a Local Variable or a Property Node. LabVIEW reaches it. An unwired reference, which in LabVIEW is the VI itself, breaks the OVI here.
- **Reinitialize To Default** works linked to its control, not by a control reference, nor on a chart. On a latch Boolean it is not measured.
- **Graphs and charts**, and any other type with no flat form, are not found by name.
- **Not built**: Control Value:Get All, Make Current Values Default, the front panel's (Open, Close, Center), the images, Save, Lock State, Get OVI Dependencies, Populate Asynchronous Call Pool, and the lists' (Point To Row Column, Get Double-Clicked Row, Set Cell Value), which need the
  place of each row, that only the window knows.
- **Different**: each reference to a reentrant OVI has its own values, also without option 8, where LabVIEW's share them ([DT-181](#dt-181), point 2 is of calls). A Set does not say that the value changed to anybody who looks at that panel.
- Not measured: Run by a strict reference, or while a Call By Reference is inside (here it waits its turn).

## DT-185

**A registration for events is a queue of its own, and a structure takes the oldest event of two queues: its own and that of the registration wired to it. The registration's refnum says in its type what it was registered for, so a case is known
from the wire alone.**

- **Status:** Accepted on 2027-01-01 by the main session, to which the developer left the decisions of phase 2; to be gone over with them at its end. **Built in the core that day, and in the editor on 2027-01-02.** It is plan §3b's phase 2, item 5: stage B of the Event Structure, over [DT-146](#dt-146), which left its place ready.
- **Measured** in LabVIEW 2026 Q3 for Linux the same day (`labview-captures/reports/2027-01-01-dynamic-events.md`).

### What LabVIEW does

1. **A user event is named by the label of its data**, which may not be missing. Its data node gives Source 25, Type 1000, the user event's refnum and the data: whole, or a row for each element of a cluster.
2. **Each registration gets every event** from when it is made, before its structure is reached too. High priority goes before all that waits; the rest, in the order it came, mixed with the panel's events.
3. **Registering again with the refnum wired** changes source by source: the same one keeps what it had brought, another discards it, and a row with nothing wired stays as it was.
4. **An event that no case handles is lost**, and the timeout goes on. What was sent before a Destroy arrives; what a registration had when it was unregistered does not.
5. **A control by its reference** gives its Value Change after the structure's own event of the same change.
6. **With an error in**, Create, Generate and Register do nothing; Destroy, Unregister and Flush act.
7. **Flush Event Queue** keeps the newest N of what it is asked for, across events, and takes the structure's own too inside a case. Asked for them outside of any, it is error 1088.
8. **One refnum wired to two structures has no fixed result**: some events go to one, some to the other, some to both, and it changes from run to run.

### Decision

1. **A registration is a queue in the Run's events**, under the lock of the rest (`event_registrations.rs`). For each user event and control there is the list of the registrations that listen to it, so who raises an event looks at no other.
2. **Every event of a Run has a number in the order it happened.** A structure compares the first of its queue with the first of its registration's and takes the lower; high priority has a queue apart, which goes first.
3. **A structure waits on both with one ticket** ([DT-130](#dt-130)'s). It leaves with the registration the table of its cases, so an event with no case is thrown away without waking it, and its time goes on.
4. **An event of a registration goes to one structure only: the one that has waited longest** (point 8 above; CLAUDE.md's rule 2, where LabVIEW's result is senseless). Each once, none lost and none twice. For two structures to have all of them, two
   registrations, which do (point 2 above).
5. **The refnum's type carries its sources** (`sources` of a `refnum` type): the row, the event, the name and the type of each. It goes through tunnels, loops and subOVIs as any type. A case says `{ "dynamic": n }`, its place among them. Two
   are of one type when their sources are, whatever their labels (measured).
6. **A structure is known by the address of its record**, and no longer by a number of the module: in an OVI with clones ([DT-180](#dt-180)) each has its own, and two calls of it do not mix their events.
7. **A control that some reference names raises its Value Change always**, whether or not a structure of its OVI handles it: who registers may be in an OVI that is only known by its reference. It is the lock of the events for each change, and nothing else.
8. **The structure's terminal exists only when it is shown** (`"dynamic-events": true` in the file, version 24), wired as `structure.registration`.
9. **A question to the program is not flushed** (Panel Close?): the window that asked would wait for ever. Not measured.

**Alternatives.** One queue for each structure, where registrations put their events: what comes before a structure is reached would have nowhere to wait, and registering would have to know who listens. Registrations as rows of the compiler's table that
change while running (what DT-146 foresaw): the same, and one registration for two structures would be two things. The cases by the name of the event: two sources may be called alike. A queue of LabVIEW's own ([DT-130](#dt-130)) inside each registration:
the merge by order with the panel's events needs both under one lock.

**How to undo it:** revert its commit; an OVI with these nodes would no longer open. Point 6 stands by itself.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| Order, priority, registering again, flush, unhandled events, one registration for two structures, a timeout that is met | `event_registrations_tests.rs`, apart from the scheduler | In use since 2027-01-01 |
| The same through the compiler, the errors, the rows of the data node, controls by reference, arrays and clusters of sources | `test/core/dynamic-events.test.mjs`, on one thread and on a pool | In use since 2027-01-01 |
| Calls of one OVI at the same time keep their events apart | the same file, with shared and preallocated clones | In use since 2027-01-01 |
| The palette, the nodes, their rows, the refnums, the wires, Edit Events and the menus | `test/editor/dynamic-events.test.mjs`, from `reports/2027-01-01-dynamic-events-look.md` and `-dialog.md` | In use since 2027-01-02 |
| No event lost nor twice between threads | the same file, two producers on a pool | In use since 2027-01-01 |

### What is left

- **In the editor**, which is done, different from LabVIEW: a case whose registration is no longer wired is named by its place (`<#1>`), where LabVIEW keeps the event's name; a row that is added says "Event", where LabVIEW copies its neighbour's; Create Indicator on the
  dynamic terminal makes one with no wire, since the terminal gives nothing inside yet. Greyed: a control's other events, Name Format and Lock Panel Until Handler Completes.
- **The right dynamic terminal** is drawn and takes no wire: it gives the left one's refnum, which a wire beside the structure does too, since registering again gives the same refnum.
- **Of a control's reference, only Value Change**; the mouse and the keyboard of a control, and the events of an OVI's reference, break the OVI or are not offered.
- **The panel's lock in a control's event**: LabVIEW's Register For Events has it on each row of a control, on at first; Solder never locks for a dynamic event. The limit of instances does not exist for them (measured).
- **Speed**, on wasmtime: about 2 µs to send an event and handle it in the same loop, 0.4 on V8. When the structure waits already and another thread wakes it, about 70 µs (13 on V8), as a Dequeue that waits (67): it is the scheduler's wake, not the events'. LabVIEW's is not measured.
- **Unverified:** several user events in one case (the rows they share); Flush by the reference of a control, which is not accepted; whether Flush takes Panel Close?; a cluster of registrations wired to one structure, which is not accepted.

## DT-186

**A list's value is the row its operator selected and a table's is its cells. All the rest that they show (items, headers, the first row, which parts are visible) is state of the panel in the Run's memory, kept as the flat bytes of each property, so the
runtime library moves it without knowing its type.**

- **Status:** Accepted on 2026-12-31 by the main session, to which the developer left the decisions of phase 2 that day; to be gone over with them at its end. It is the first part of plan §3b's phase 2, item 6: Listbox, Multicolumn Listbox and
  Table. Tree and Tab Control come after it.
- **Measured** in LabVIEW 2026 Q3 for Linux that day (`labview-captures/reports/2026-12-31-panel-lists.md`): the data and the properties by script, the look, the menus, the typing and the operation on the screen.

### What LabVIEW does

1. **The value** of the two listboxes is an I32, 0 in a new one, and nothing takes it to the rows there are. Selection Mode ▸ Data Type ▸ Array makes it an array of I32. The mode and the type are two settings, but a scalar takes only the modes of one
   row: to write another is error 1077, and choosing it in the menu makes the type an array and empties the value. A Table's value is a 2D array of strings.
2. **The items** are a property, Item Names, not the value: a text for each row, or a row of texts in a Multicolumn Listbox. The headers, what is visible and the first row shown are properties too.
3. **While editing**, a click on a cell types in it. Return goes to the next one; Shift+Return puts a new item after it, in the listboxes; the numeric keypad's Enter ends; what is typed past the last row makes it, with empty ones between.
4. **A column widens** by dragging its divider, to the pixel, and no other changes.
5. **While it runs**, a press selects in the listboxes, with Ctrl one more and with Shift a range from the last one, and an array comes in the order of the rows. The arrows, Home, End, the pages and the beginning of a name do too. Mode by mode, it is
   in the report. In a Table a press types in the cell, and its value changes when the text is taken; Tab goes beside.

### Decision

1. **Six blocks**, `listbox-`, `multicolumn-listbox-` and `table-` `control` and `indicator`. The two listboxes take their type from `config.type`; what they show is in `config.list` (`list` in the file, version 23), only what differs from a new one.
2. **One table of properties** (`core/model/list-controls.ts`) says for each class what its Run keeps: the name, the number, the type, the default and whether the operator changes it. The compiler, both ends of the panel's link and the editor read it.
3. **A property is the flat bytes of its value in a slot of the object** (`LIST_SLOT`, `panel_list.rs`). The Property Node flattens what it writes and reads back what it reads; the library copies and compares bytes, and only knows the rules of
   the numbers LabVIEW refuses (`list_rules.rs`). A write of what is there already is told to nobody, as with the other properties ([DT-143](#dt-143)).
4. **What the operator does besides selecting**, scrolling, reaches the Run through the panel's inbox, after the events, so a program reads the same row the window shows. Nothing else of a list can be written from outside.
5. **How many rows and columns show is the size of the object**: Number of Rows changes its height, as in LabVIEW, and nothing keeps it twice.
6. **What a program writes stays in the object** when the Run ends, as its label does.

**Alternatives.** A field for each property, as Visible and Position have: twenty of them, with arrays among them, in three places that must agree, and as many again for the Tree. Reading and writing them in the host: what [DT-143](#dt-143) took away.
The items as part of the value: LabVIEW's wire carries the row, not the text.

**How to undo it:** revert its commits; an OVI with one of these controls would no longer open.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| The values, on V8 and wasmtime; the properties read, written, defaulted, told to the window, refused (1077), kept from one Run to the next | `test/core/list-controls.test.mjs` | In use since 2026-12-31 |
| The catalog's properties and the Run's are the same, with the same types | the last test there | In use since 2026-12-31 |
| Palette, sizes, look, typing, bars, columns, menus, selection, what a Property Node writes, the file | `test/editor/list-panel.test.mjs`; `test/editor/panel-styles.test.mjs` for the five styles | In use since 2026-12-31 |

### What is left

- *Done on 2027-01-02:* a row of Value of an array (a listbox of several rows, a Table) beside another property, or through a reference. The runtime library runs those rows and does not know the type, so the module moves the value between its record and
  flat bytes (`flat-panel-values.ts`), one way for a linked node, a reference and Value (Signaling); `test/core/property-node-flat-value.test.mjs`. Arrays and clusters of their own have no Property Node yet: their classes are not in the catalog.
- **The colors, the fonts, the symbols, the size of the cells, Editable Cells, Moveable Column Separators, dragging items, Highlight Entire Row by property and the edit position** are greyed in the menus and in the catalog. So are Get
  Double-Clicked Row and Point To Row Column, methods of the Invoke Node, and the Double Click event.
- **A range of cells selected in a Table** by dragging is not drawn: Selection Start and Selection Size keep what a program writes, and nothing shows it.
- **Dragging over the rows of a Listbox** in the mode of one item moves LabVIEW's selection; here only the press selects.
- **The thumb of the bars** is not dragged, here and in a map and a set.
- **Capitals are told apart when an item is found by typing**, as measured on Linux; on Windows LabVIEW's System Default may not.
- **A press on a cell of a Table while another is being typed** takes the text and goes on in the new one. In LabVIEW it takes the text; whether it opens the new one at once was not looked at.
- Not measured: the smallest size of each, the pages of the bars of the last two, what a listbox of "0 or 1 Item" does with a disabled one, the Silver, System and Classic looks.

## DT-187

**A Tree's value is the tag of the item its operator selected. Its items are state of the panel, like a list's ([DT-186](#dt-186)): one value that holds them all in the order in which they show, each saying how far in it is. What a program does to
them (adding, deleting, moving, opening) is done by the runtime library on that value.**

- **Status:** Accepted on 2026-12-31 by the session of the Tree and the Tab Control, to which the developer left the decisions of phase 2 that day; to be gone over with them at its end. It is of plan §3b's phase 2, item 6.
- **Measured** in LabVIEW 2026 Q3 for Linux that day: the data, the properties and the methods by script (`labview-captures/reports/2026-12-31-tree-methods.md`); the look, the menu and the typing, and the operation, on the screen (`-tree-look.md`,
  `-tree-operation.md`).

### What LabVIEW does

1. **The value** is a string, the tag, and any text stays, with an item of that tag or without it; deleting the item does not change it. With several, an array of tags, kept as it came.
2. **An item** has a text, the texts of the other columns, a tag of its own, a symbol, and two marks: disabled, and child only, which takes no children. A new one is open. A tag that is taken gets "_1", "_2"...; with none asked for, the text is the tag.
3. **The Active Item properties** are of the item whose tag was written to Active Item:Tag, or of the last one added. Of a tag that is not there, error 1136.
4. **Add Multiple Items to End** adds all or none. **Delete Item** leaves the children in the place of the item unless told to take them too; with an empty tag it takes every item.

### Decision

1. **Two blocks**, `tree-control` and `tree-indicator`, of the class `TreeControl` in `core/model/list-controls.ts`'s table: what draws, scrolls, types into and selects the rows of a list works on a Tree, whose rows are the items that no closed one
   hides (`editor/src/front-panel/tree-panel.ts`).
2. **The items are one property of the Run**, flat bytes in a slot, and in the file `list.items`, an object for each with only what differs from a new one. **The closed ones are another**, the list of their tags, because the operator changes it while
   a program may be changing the items: neither can undo what the other did.
3. **All Tags, Displayed Items and the Active Item properties are not kept**: the library makes them of the items when they are read (`panel_tree.rs`).
4. **The methods are one function of the library**, `tree_method(number, object, refnum, inputs, answer, error in, error out, chain)`, whose inputs come flat in LabVIEW's order. The rules are in `tree_items.rs`, without the panel's memory, and are tried there.
   **They are methods of the Invoke Node ([DT-184](#dt-184)):** `core/model/tree-methods.ts` has their table, which gives the node its terminals, and `core/compiler/nodes/tree-methods.ts` emits the call, on the Tree the node is linked to or on the one its refnum
   names. A node linked to a Tree is of the class `TreeControl`, and has Reinitialize To Default too, which still does not run by a reference.
5. **An item one level above the root is refused** (error 1088). LabVIEW takes an indentation of -1 and crashes afterwards.

**Alternatives.** Children inside their parent: each change of level would move a branch from one place to another, and LabVIEW's own order (All Tags, Row Number) is the flat one. A slot for each item: the outbox, the inbox and a new Run would each have had
to know a structure that grows; the price of the flat value is that adding an item copies the others, so many are better added with Add Multiple Items to End, as in LabVIEW.

**How to undo it:** revert its commits; an OVI with a Tree would no longer open.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| The rules of every method, one by one | `native/solder-library/src/tree_items_tests.rs` | In use since 2026-12-31 |
| The value, the properties, the methods over the panel's memory, the file | `test/core/tree-control.test.mjs` | In use since 2026-12-31 |
| Drawing, opening, typing, the menu, selecting, the palette | `test/editor/tree-panel.test.mjs` | In use since 2026-12-31 |

### What is left

- **Greyed:** dragging items while running, which LabVIEW lets a new Tree do (an item let go on another becomes its first child); the item symbols, Edit Items..., Focus Item, Edit Position, colors and fonts of cells, Ensure Visible, Sort Children, the custom
  symbols, Double Click and Point To Row Column; and the drawings of the symbol other than Default, which a program can ask for and show as Default.
- **Different:** what LabVIEW does as the button is let go is done at the press (rule 187); a program that opens or closes items above the view leaves the first item where it was, and not the number of rows above, as an operator does.
- **Not measured:** which parameters of the methods LabVIEW requires (all may be left unwired here); the order of a Tree's methods in Select Method; the error of moving an unknown item (1136); the row headers' width. After Shift+Return and Escape LabVIEW leaves
  an item with an empty tag; here it has "_1".

## DT-188

**A Tab Control's value is the page it shows. What its pages hold are objects of the panel like any other, and each of them says which page it is on, in the presentation part of the file: the compiler, the wires and the events know nothing of
pages.**

- **Status:** Accepted on 2026-12-31 by the session of the Tree and the Tab Control, to which the developer left the decisions of phase 2 that day; to be gone over with them at its end. It is of plan §3b's phase 2, item 6.
- **Measured** in LabVIEW 2026 Q3 for Linux that day (`labview-captures/reports/2026-12-31-tab-control.md`): the data by script, the look, the menus and the operation on the screen.

### What LabVIEW does

1. **The value** is an enum of 32 bits with the names of the pages. A value out of them is brought to the first or the last.
2. **The position of what is on a page is the panel's**, when a program reads it and when the Tab Control is resized from its top left corner: what it holds stays where it was.
3. **While editing**, a press on a tab shows its page, selects nothing and is no change to the VI, nor a step to undo: it opens again on its default page. A double click types the name. The page's inside is as the free panel; its edge is the object.
4. **A page added** takes the lowest free "Page n", is shown, and its name is being typed. A copied one goes after the original, which stays shown. Remove Page asks nothing and takes what is on the page.

### Decision

1. **Two blocks**, `tab-control` and `tab-indicator`. Their type is an enum with the names of the pages, so a Case Structure wired to one has them in its selector, and a constant of it is an enum constant.
2. **Membership is of the object, not of the Tab Control**: `layout.panel.<name>.page` is `{ "tab": "<name of the Tab Control>", "index": 0 }`, and a free label has it too. In the graph it is `panel.page`, with the Tab Control's id. The module compiled is the
   same with pages and without them, and a test says so.
3. **An object's place is still the panel's**, not the page's. Moving the Tab Control moves what is on every page of it; stretching it moves nothing.
4. **Where the mouse lets an object go says its page**, as with a cluster ([DT-106](#dt-106)): from the palette, dragged or pasted, over a page it is on that page, and outside it is on the panel. Nothing of it changes but `page`: its terminal and its
   wires stay. A Tab Control goes on a page of another one, never of its own.
5. **Of a page that is not shown nothing is drawn**, and so nothing of it can be pressed or selected. Its controls keep their values and a program reads and writes them as ever; while it runs, a value that comes for one of them paints nothing.
   A new value of the Tab Control paints the whole panel. What is on a page is drawn after its Tab Control and cut by the page's edge.
6. **Copying, cutting and deleting a Tab Control takes what is on its pages**, on the panel and from its terminal on the diagram; so does taking a page away, whose wires stay broken, as those of a deleted control.
7. **A built application** draws its panel with the same functions, so it needs nothing of its own.
8. **A value past the last page is kept as the last one** when a diagram writes it, by the terminal, a Local Variable, a Property Node or a reference (`valueKeptBy` in panel-io.ts, and `PanelObject::kept` in the library), as LabVIEW does.

**Alternatives.** The contents inside the Tab Control, as a cluster's elements are: a control on a page has its terminal on the diagram, so each reader of the graph (compiler, events, Property Nodes, connector) would have had to look inside. Places relative
to the page: every function that measures, moves or selects on the panel would have needed to know the page. A Tab Control with the list of what each page holds: two places to keep right when an object is deleted or renamed.

**How to undo it:** revert its commits; an OVI with a Tab Control would no longer open.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| The value in a Run; the same module with pages and without; copying, cutting and deleting | `test/core/tab-control.test.mjs` | In use since 2026-12-31 |
| Dropping, dragging in and out, drawing, nesting, clusters on a page, the clipboard, the file, the menu, operating it | `test/editor/tab-control.test.mjs` | In use since 2026-12-31 |
| A built application shows the page's objects alone, and keeps what comes for the others | `test/application/application-panel.test.mjs` | In use since 2026-12-31 |

### What is left

- **The enum has 16 bits**, as every enum of Solder, and LabVIEW's 32: seen in what Flatten To String gives and in the type of a sum.
- **The page does not grow** to hold what is let go half out of it (LabVIEW's Auto Grow, on in a new one); it is cut by the edge.
- **Tabs that do not fit get narrower**; LabVIEW starts a second row above.
- **Greyed in the menu:** Go To Other Page, Swap Pages (a dialog to put the pages in order), Reorder Controls In Page, Remove Tab Control, hiding and disabling a page, the size, layout and place of the tabs, the images, Tabs and Page Labels Display.
- **The properties of its own class are greyed**, Pages among them, whose references are of a class (Page) that Solder does not have: a program cannot hide or disable a page yet. Value, Visible, Disabled, Position and the rest of every control work.
- **The arrows on a tab with the key focus** do not change the page.
- Not measured: the Replace submenu, the terminal's submenus, the Silver, System and Classic looks.

## DT-189

**Abort OVI stops one run and leaves the rest of the program going. A run is a scope: its clumps are ended between two of their steps, from inside out, and each gives back what it had. What was parked is won from whoever else could wake it, so nobody
is woken twice nor left asleep.**

- **Status:** Accepted on 2027-01-02 by the main session, to which the developer left the decisions of phase 2; to be gone over with them at its end. It closes plan §3b's phase 2, item 4, and what [DT-184](#dt-184) left of it.
- **Measured** in LabVIEW 2026 Q3 for Linux that night (`labview-captures/reports/2027-01-02-abort-vi.md`; `2026-12-31-invoke-node.md` for the errors).

### What LabVIEW does

1. Abort VI stops a VI that Run VI runs, or the program itself. One that is idle or only called by another is error 1000. With an error in it does not act.
2. **It is idle when the method comes back**, whatever it was waiting for: a time of 5 s, a queue, a notifier. Its indicators keep what they had, and the same reference runs it again from its beginning.
3. Who waited for it in Run VI has error 1039. What it runs itself and waits for stops with it; what it runs without waiting goes on, if another reference has it.
4. A subVI it was in is idle at once, and another caller begins it from its start.
5. A VI that stops itself goes no further than the method.
6. A dialog it was showing stays on the screen, with nobody behind it. The queues it obtained are destroyed, as at the end of any VI.

### Decision

1. **A scope for each run of Run OVI** (`scheduler-scopes.ts`): a record at the place of the program that makes the run, and each group of clumps says which scope it is part of, taken from the clump that starts it. Who made the run is outside of it, and goes on by its usual way.
2. **A clump is stopped only before one of its steps**: `run_one` looks at the scope and ends the clump instead of calling it. Its dependents are ended the same way, then its group, and the clump that waited for that group, up to the run.
3. **A parked clump is in the list of its scope**, from before it parks until it runs again. Abort wins it by what it waits for (its timer out of the heap, its ticket, its place in the line of a subOVI), and who parks it looks again when all is in its place. Nobody else's clump
   can be taken for it.
4. **What a clump has is in a list of its own** (`held-resources.ts`): turns at subOVIs, clones, calls by reference, the event of a case. It is said only in a program that has the method; any other is compiled as before.
5. **A function goes back to where it parked only when its clump does** (`rewinding`, `stackless.ts`). Before, it was the frame that said so, and the frame of a clump that is ended for good would have made the next call begin in the middle.
6. **The method waits until the run has ended**, on a ticket as a queue's, since in LabVIEW it is idle by then. If it is part of what it stops, it ends there.
7. **What the one stopped runs and waits for stops with it** (point 3 above): its scope is stopped too.
8. An OVI that a reference names is always a group of its own in such a program, never a part of its caller's clump.

**Alternatives.** An error that goes through the diagram, as an exception: the nodes would have to know of it, and what waits would still have to be woken. A flag that each loop looks at: nothing that is parked would hear it. The process of the run apart from the program's, as the
abort of last resort: it could not share its references, queues nor panel.

**How to undo it:** revert its commits; an OVI with the method would be broken. Point 5 stands by itself.

### How it is verified

| Statement | Mechanism | Status |
|---|---|---|
| Every order of the threads: a clump is ended once, none is left asleep, and its subOVI is free | `test/core/scheduler-model.test.mjs`, the programs "stopped", and four faults put back that the search finds | In use since 2027-01-02 |
| Points 1 to 5 of what LabVIEW does, and runs stopped at any moment 120 times, on one thread and on a pool | `test/core/abort-ovi.test.mjs` | In use since 2027-01-02 |
| Without the list of point 4 or the change of point 5 the tests fail | Tried by hand that night | Seen |
| Speed of what never stops anything: an element from one loop to another, 2.0 µs before and 2.1 after, V8, one thread | A script, twice each | Measured |

The search found one fault while this was written: with everybody else waiting for a subOVI, the clump that Abort had just won was not counted yet, and the Run was taken for stuck. Who stops a run now counts as one that can go on.

### What is left

- **A file or an instrument the run waits for**: its answer is let come, so Abort waits for it. A dialog is taken back (amendment of 2027-01-02).
- **The queues, notifiers and user events the run obtained** stay until the program ends; LabVIEW destroys them with their owner, stopped or not. It is not Abort's: Solder has no owner for them yet.
- **A call to collect whose reference is closed** still goes on to its end ([DT-182](#dt-182)); the scope is ready for it.
- **Unverified:** the method on a pool while another thread closes the same reference.

### Amendment of 2027-01-02: the dialog of who is stopped closes

Decided by the developer that day. LabVIEW comes back at once and leaves the dialog on the screen with nobody behind it; Solder waited for somebody to answer it. Now Abort OVI **takes the question back**: its dialog closes, and the method comes back
at once.

1. The clump that asks says which record it asks with (`ask_user`), and Abort, which finds it in the list of its scope, calls the host's `io.dialog_cancel(record)`, a new import of the host contract (11). The host closes the dialog and answers as if it had been
   closed; that answer wakes the clump, as any other, and it ends before its next step. So nothing else of the scheduler changes, and no answer can come for a clump that did not ask.
2. A question taken back stops nothing but who asked it, also one with a Stop button.
3. On the JavaScript pool each thread has a port of its own and there is no order between them, so the host may hear that a question is taken back before it hears the question: it looks at `is_stopped(clump)` once it has asked.
4. **The system's file dialogs stay on the screen**, as LabVIEW's do, since Electron gives no way to close one; the OVI does not wait for them, and what is chosen there is for nobody.
5. Found on the way: the Rust host still took a clump's record for 80 bytes long, and it was 104 since this decision, so the message of a Run that can no longer go on named the wrong clumps there.

| Statement | Mechanism | Status |
|---|---|---|
| A dialog of buttons and an error's with Stop are taken back, twice in a Run, and the program goes on | `test/core/abort-ovi.test.mjs`, on V8, wasmtime and the Rust host, one thread and a pool | In use since 2027-01-02 |
| The editor's window and the application's page close | `test/editor/run-error-dialogs.test.mjs`, `test/application/application-panel.test.mjs`; by hand, **unverified** | In use since 2027-01-02 |
| The size of a clump's record is the same on both sides | `test/core/open-questions.test.mjs` | In use since 2027-01-02 |
