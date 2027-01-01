# 02 — Syntax of the file format

> Status: **DRAFT** — pending review
> Normative. It defines the shape of `.ovi` files (written `.sdg` before DT-094 and `.qvi` before DT-051; the
> content is the same, and the schema and the reader keep the name `qvi`).
> Requires the vocabulary of [`01-glossary.md`](01-glossary.md).

## 1. The schema is the specification

The formal and **authoritative** definition of the syntax is
[`../schema/qvi.schema.json`](../schema/qvi.schema.json), a JSON Schema
(draft 2020-12).

> **A file that does not validate against that schema is not a conforming `.ovi`.**

This document **explains** the schema and justifies its decisions. When text and
schema disagree, **the schema rules**: it is the one that gets executed.

*(Motivation: the project's earlier documentation described the format in
prose, and over time it described a format that the code did not accept —
`ai-reference.md` (from the Red era, outside this repository) even taught a way of writing wires that the
loader corrupted. An executable schema cannot silently fall out of sync:
it either validates or it does not.)*

### 1.1 What the schema does NOT check

The schema validates **syntax**, not **semantics**. These things are syntactically
valid and yet **MUST NOT** compile; `solder check` checks them and they are
defined in [`03-static-semantics.md`](03-static-semantics.md):

- A wire to a port that the block type does not declare.
- A wire between incompatible data types.
- Two wires to the same input port (*fan-in*).
- A name that does not exist, or a repeated one.
- A cycle in the graph.
- A node `type` that is not in the block registry.

That separation is deliberate: the schema is cheap and universal —any editor
applies it live—, but it does not know the block registry.

## 2. The three layers

Every `.ovi` contains three kinds of information, and the format **separates
them physically**:

| Layer | Where it lives | Does it affect the compiled program? |
|------|-----------|-------------------------------|
| **Semantic** | `block-diagram`, and `default`/`type` of the `front-panel` | Yes |
| **Interface** | `front-panel`, `connector` | Determines how the OVI is invoked |
| **Presentation** | `layout` | **No** |

> **Normative requirement.** A conforming compiler **MUST NOT** read `layout`.
> Changing only `layout` **MUST** produce a byte-for-byte identical WebAssembly
> module.
>
> *Verification: the invariant was checked in a spike (moving a node produces the
> same binary). The regression test lives with the compiler.*

Putting the presentation in its own section, instead of next to each node, makes
that invariant **structural** rather than a discipline that has to be
remembered: the compiler cannot read coordinates by accident because they are not
where it looks.

`layout` is split into `diagram` and `panel` because **a control exists on both
canvases with the same name and a different position on each**.

## 3. Identity and references

### 3.1 `name` is the only identity

Every node, panel element, structure and shift register has a `name` that is
**unique across the whole OVI** and immutable. **There are no numeric identifiers.**

*(The earlier format had a numeric `id` and a `name` at the same time, which
forced keeping two identities in sync and produced hacks such as the pseudo-`id`s
`-1`, `-2` and `-3` to refer to the terminals of a structure. With a single
identifier, the problem disappears.)*

A `name` **MUST** match `^[A-Za-z_][A-Za-z0-9_-]*$` and **MUST NOT** contain
dots: the dot is the separator of section 3.2. It has 64 characters at most. A shift
register or a tunnel **MUST NOT** be named `i`: `structure.i` is the iteration terminal.

### 3.2 The endpoints of a wire are `name.port`

```json
{ "from": "add_1.result", "to": "ind_1.value" }
```

This form was chosen over the alternative `{"node": "...", "port": "..."}` because
it is readable at a glance and is still validatable: the schema applies a
pattern to it that requires both halves to be non-empty.

Port names **MUST** be the ones declared by the block registry.

**A loose end (DT-046).** Either end of a wire may instead be `{ "loose": [x, y] }`, the point of the diagram where a
terminal was. Such a wire is **broken**: the OVI is valid to read and to draw but does not compile until the wire is
wired again or removed (Edit ▸ Remove Broken Wires). The loose end appears when a node or a control is deleted
leaving its wires, and when a subOVI no longer has the terminal a wire went to; a wire with both ends loose is never
saved. The `bends` of a wire whose destination is loose are not saved (the key of `layout.wires` is the destination);
the route is drawn again by default. Existing files stay valid.

```json
{ "from": "const_1.result", "to": { "loose": [196, 64] } }
```

> ⚠️ **Change from the earlier format.** The Red corpus wrote `out` and
> `in` where the registry declares `result` and `value`, and the loader also
> silently corrupted the destination port. See `../reference/history/whitelist.md` §6.3. **Old
> files are not converted mechanically: the port names must be fixed at both
> ends.**

### 3.3 A control is a node and a panel element at the same time

A control appears twice with the **same** `name`: as an entry in
`front-panel` and as a node of type `control` in `block-diagram`. They are not two
entities: they are the two faces of one. That is why `layout` needs to separate canvases.

## 4. File sections

### 4.1 `solder` *(required)*

Format version. Its value is `24` (version 1 until DT-075, 2 until DT-078, 3 until DT-085, 4 until DT-091, 5 until DT-095,
6 until DT-096, 7 until DT-100 §6, which allowed a `comment` on any object: §10; 8 until DT-104 stage b, 9 until DT-107,
10 until DT-110, which lets a string object say `"display": "codes"` for '\' Codes Display; 11 to 15 are told in
`core/model/ovi-format.ts`, beside each migration; 16 since DT-149, 17 since DT-152, 18 since DT-154, 19 since DT-156, 20 since DT-158, 21 since DT-159, 22 since DT-164, 23 since DT-179, 24 since DT-185).
A reader **MUST** reject a value greater than the one it knows, instead of trying to read it halfway.

**The format is frozen from `0.4.0-beta` on** (DT-055). Any later change to it
raises this number and comes with an **automatic migration** from the version before
(`MIGRATIONS` in `core/model/ovi-format.ts`): a reader brings an older file up to its own
version, one migration after another, so every file a released Solder saved still opens.
The OVIs saved by each release are kept in `test/fixtures/released/<version>/`, and
`test/end-to-end/format-versions.test.mjs` opens and compiles all of them; a release adds its
folder. The `.qvi` extension of the alphas still opens (DT-051).

### 4.2 `meta` *(optional)*

`title`, `description`, `author`, `tags`. Informative: it does not affect compilation.

### 4.3 `capabilities` *(optional)*

**Reserved, with no effect.** It is read and written back as it was, and nothing enforces it: an OVI can open any
file, instrument or library that the user can, whatever this section says or if it is missing. So an `.ovi` from
somebody else is run only if they are trusted, as any program. *(Until 2026-12-26 this section promised that without it an OVI had no
permissions, which was never so: DT-168.)*

```json
"capabilities": {
  "tcp": { "allow": ["192.168.1.10:5025"] },
  "serial": { "allow": ["/dev/ttyUSB0"] }
}
```

The recognized sections are a closed set; an unknown one is an **error**.

### 4.4 `front-panel` *(optional)*

List of controls and indicators. The order is **not** significant — the
arrangement is in `layout`.

```json
{ "name": "ctrl_1", "role": "control", "type": "number", "default": 5.0 }
```

`default` is **semantic**: it is the initial value of the program, not a
presentation preference.

A **type** is a string if it is scalar, or an object if it is composite. The
definition is recursive and the type carries its full shape inside:

```json
{ "name": "datos",   "type": { "array": "number" } }
{ "name": "resumen", "type": { "cluster": [
      { "name": "total", "type": "number"  },
      { "name": "ok",    "type": "boolean" } ] } }
{ "name": "matriz",  "type": { "array": "number", "dims": 2 } }
```

An array never has arrays as its elements: one of more dimensions says how many in `dims` (DT-044,
[`03-static-semantics.md`](03-static-semantics.md) §3.3).

`array` and `cluster` **MUST NOT** appear without their parameter. The
compatibility rules are in [`03-static-semantics.md`](03-static-semantics.md) §3.

**A cluster made by the user** (DT-095, version 6) carries `elements` instead of `type` and `default`: its elements
in **cluster order**, each a panel object with its block as `kind`, its `label`, its own configuration (as a node's:
`type`, `default`, `style`…) and its place `x`, `y` relative to the cluster's interior. Its type is derived from them —
each element named after its label — and so is its default value. An element has no node of its own on the diagram.
A Cluster Constant (`cluster-constant`) stores its constants the same way in its node's `config.elements`.

```json
{ "name": "cluster-control_1", "role": "control", "elements": [
    { "kind": "str-control", "label": "String", "x": 3, "y": 64 },
    { "kind": "control", "label": "Numeric", "type": "number", "default": 7, "x": 4, "y": 19 } ] }
```

An error cluster, which has a `style`, keeps its stored `type` (DT-043).

**An object that follows a type definition** (DT-096, version 7) — a front-panel item, or a constant in its node's
`config` — carries `typedef`: `{ "path": "PointTD.octl", "strict": false }` (from version 9 also `"auto-update": false` when Auto-Update from Type Def. is unticked; absent, it is ticked), the `.octl` file by a path stored as a
subOVI's is (relative to this file, absolute while it has none) and whether it is a strict type definition. It still
stores its whole definition (its `elements`, its enum `type`…), the copy of what the file defined when it was last
updated: the file is needed to keep the object up to date, not to read it. An `.ovi` whose `.octl` is missing is read
with its copy and is **not executable**: one error per object, `Type Definition '<label>': Type definition not found
or contains errors.`, as LabVIEW reports it.

An `.octl` file ([`../schema/octl.schema.json`](../schema/octl.schema.json)) holds the control editor's panel: its
`objects`, zero or more, each as a cluster holds an element, with the format's version and its kind, the control
editor's ring: `control`, `type-def` or `strict-type-def`. Only a file with exactly one object is placed on a panel or
followed; LabVIEW saves a `.ctl` with zero, one or several controls and places only one of one (DT-107). Before version
10 the file held its one `object`, which is read as the list of it.

```json
{ "solder": 10, "type-definition": "type-def", "objects": [ { "kind": "cluster-control", "label": "PointTD", "elements": [
    { "kind": "control", "label": "a", "type": "number", "default": 3, "x": 4, "y": 19 } ], "x": 10, "y": 10 } ] }
```

### 4.5 `connector` *(optional)*

Enables use as a *subOVI*. It lists which panel elements act as inputs
and which as outputs, by their `name`:

```json
"connector": { "inputs": ["a", "b"], "outputs": ["resultado"] }
```

A terminal can also say which cell of the pattern it occupies and how it must
be wired (DT-045). `pattern` is LabVIEW's pattern number, 4800–4835 (DT-075); left out,
LabVIEW's default 4815, the 4-2-2-4. A `cell` is LabVIEW's connector index in that pattern,
as `core/model/connector-patterns.ts` lists it from NI's table (measured): in 4815 the index
runs from the bottom right up each column, right to left, so 11 is the top of the left column
and 3 the top of the right one:

```json
"connector": {
  "pattern": 4815,
  "inputs": [{ "name": "a", "cell": 11, "connection": "required" }, "b"],
  "outputs": [{ "name": "resultado", "cell": 3 }]
}
```

Version 1 wrote `"pattern": "4-2-2-4"` and numbered the cells its own way (0–3 the left column
down, 4–7 the middle, 8–11 the right column down); reading it migrates the cell n to 11 − n.

A terminal without `cell` takes the first free cell on its side (inputs from the left column, outputs from the right one: our default, unverified in LabVIEW).

`connection` is `required`, `recommended` (when left out, as a new terminal in
LabVIEW) or `optional`; an output cannot be `required`.

### 4.5b `execution` *(optional)*

OVI Properties ▸ Execution. `{ "reentrancy": "preallocated" }` gives each call
site its own copy of the OVI; without it the OVI is non-reentrant, as a new OVI in
LabVIEW (DT-045). `{ "automatic-errors": false }` is Enable automatic error handling (DT-159), and `{ "allow-debugging": false }` is OVI Properties ▸ Execution ▸ Allow
debugging unchecked: the compiler emits no debug hooks (DT-047) and the editor greys
the debugging buttons. It is only written when false, because checked is the default.

### 4.5c The `subvi` node

`config.vi` is the path of the called `.ovi`, relative to the file of the
caller; the ports of the node are the terminals of its connector, named after
its panel elements.

### 4.6 `block-diagram` *(required)*

A *scope*: `nodes`, `wires` and `structures`. The body of an OVI and that of each
structure have **exactly the same shape**, which allows nesting without
special cases.

### 4.7 `layout` *(optional)*

Pure presentation (§2). Its absence is valid: an `.ovi` without `layout` is a
correct program that the editor will arrange as best it can.

- `diagram` and `panel`: by node name, its place (`x`, `y`), its label
  (`label`) and where the label goes relative to the object (`label-offset`), on each canvas
  separately. In the diagram, additionally, `show-terminals` (Visible Items ▸
  Terminals) and `view-as-icon: false` (the terminal of a control, compact).
- `wires`: by destination (`name.port`, unique because an input receives a single
  wire; each frame of a Case has its own wire into an output tunnel, so there the frame goes too, counted from 0:
  `case_1.out@1`, since version 16, issue #18), their bends in `bends`: a list that alternates x and y and starts and ends with x.
- `context-regions` (DT-131, DT-164): by the region's name, its corner, its size and, if it is fixed, its size mode. Its label and what belongs to it are in `block-diagram`, in the `regions` of its scope, nested as the body of a structure
  is; they change nothing of the program (since version 22). **The places, the bends and the loose ends of what is in a region are written from the region's corner**, and the region's own from the corner of the one it is in.
- `windows` (DT-078): for `front-panel` and `block-diagram`, the outer bounds of the window when the OVI was last
  saved (`x`, `y`, `width`, `height`, screen pixels) and, when it was scrolled, its `origin`, the point of the canvas at
  the top left of its visible area. Moving or scrolling a window does not make the OVI modified.

> **Normative requirement.** Writing an OVI, reading it and writing it again **MUST**
> give the same text, and what is read **MUST** be drawn the same as what was saved. It is
> checked by `test/end-to-end/qvi-round-trip.test.mjs` ("lo que se guarda se abre igual"), with
> the reading and writing of `core/model/ovi-format.ts`.

## 5. Structures

A structure contains a subgraph and controls its execution.

```json
{
  "name": "while_1",
  "kind": "while-loop",
  "shift-registers": [{ "name": "sr_acc" }],
  "body": { "nodes": [...], "wires": [...] }
}
```

*(Amended on 2026-10-01, DT-041: the condition, the count and the initial value of
a shift register are **wired**, as in LabVIEW; before they were properties
`condition`, `count` and `init`. The types of tunnels and shift registers are deduced
from the wires and their `type` field is optional. A While with Continue if True carries
`"condition-mode": "continue-if-true"`. Complete example:
`schema/examples/while-loop-suma.qvi.json`.)*

### 5.1 Terminals of a structure

Terminals are named, not numbered. This replaces the negative pseudo-`id`s
of the earlier format:

| Reference | Where it is used | What it is |
|-----------|--------------|--------|
| `while_1.i` | inside the body | Iteration counter |
| `while_1.condition` | inside the body, as a destination | Condition terminal of the While |
| `for_1.N` | **outside**, as a destination | Count terminal of the For |
| `while_1.sr_acc` as a destination | **outside** | Initial value of the shift register |
| `sr_acc.left` | inside the body | Value of the shift register in the previous iteration |
| `sr_acc.right` | inside the body | Value passed to the next iteration |
| `while_1.sr_acc.2`, `sr_acc.left.2` | outside and inside | The same two for the second stacked element: element *n* holds the value of *n* turns ago (`"elements"` in the register, DT-149) |
| `while_1.sr_acc` | **outside** the structure | Final value after the loop ends |
| `for_1.factor` | on both sides | A *tunnel*: whoever uses it depends on where the other end is |

The rule is uniform: **from outside the structure is addressed; from inside, the
terminal.**

### 5.1.1 Tunnels

A value **MUST NOT** cross the boundary of a structure with a direct wire:
it goes through a declared tunnel.

```json
"tunnels": [
  { "name": "factor", "type": "number", "dir": "in"  },
  { "name": "total",  "type": "number", "dir": "out" }
]
```

```json
// fuera:   { "from": "k.result",     "to": "for_1.factor" }
// dentro:  { "from": "for_1.factor", "to": "mul.a" }
```

> ⚠️ **New feature, not parity.** Tunnels do not exist in the Red implementation
> (`grep -ric "tunnel" src/` → 0), where the only way to get a value
> into a loop was the initial value of a shift register.
>
> LabVIEW's **auto-indexing** is deliberately left out. The format reserves
> room for a `mode` field that adds it without breaking anything.

### 5.2 Case structure

Explicit frames, each with the selector values that activate it, or marked
as the default frame:

```json
"frames": [
  { "match": [0], "body": {...} },
  { "match": [1], "body": {...} },
  { "default": true, "label": "Default", "body": {...} }
]
```

The frames of a `diagram-disable-structure` say `"enabled": true` on the one that runs, and those of a `conditional-disable-structure` their `"conditions"`
(`{ "symbol": "OS", "operator": "==", "value": "Linux" }`, joined by `"join": "or"` when it is not AND) and the `"default"` one (DT-150, since version 16).

A frame declares `match` or `default`. One with neither is a frame whose selector is still empty, as Add Case leaves it
in a string case: the file is valid, since unfinished work is saved like any other, and the OVI does not run.

A value in `match` is a Boolean, an integer, a string, an enum item by its name (DT-049), or a
range `{ "min": …, "max": … }` of integers or of strings (spec/04 Rules 17b and 17d). A Case
with a string selector and **Case Insensitive Match** on carries `"case-insensitive": true`
on the structure; it is not written when off.

`active-frame` —which frame the editor shows— is **presentation** and lives in
`layout`, not in the structure. The same goes for `frame-widths`, the width of each frame of a
`flat-sequence` (with its border, in the order of `frames`); without it, the editor splits
the width equally.

## 6. Differences from the earlier format

*(informative — for those coming from files in Red syntax)*

| Before (Red) | Now (JSON) | Reason |
|---|---|---|
| Red block syntax | JSON + JSON Schema | Ecosystem, validation in CI, AI generation. See `../reference/history/whitelist.md` DT-002 |
| Numeric `id` **and** `name` | Only `name` | Removes two identities that had to be kept in sync |
| `wire [from: 1 port: 'out to: 3 port: 'a]` | `{"from": "ctrl_1.result", "to": "add_1.a"}` | The repeated `port` key was ambiguous and the loader corrupted it |
| `out` / `in` ports | Registry ports: `result` / `value` | The corpus contradicted the registry |
| `x`, `y` next to each node | Separate `layout` section | Makes the presentation invariant structural |
| Pseudo-`id`s `-1`, `-2`, `-3` | `sr.left`, `sr.right`, `structure.i` | Readable and without magic numbers |
| `type: 'array` without saying of what | `{"array": "number"}`, recursive | The compiler needs the element type to emit WasmGC |
| Cluster shape in a separate `fields` | Inside the `type` itself | A single mechanism for all composite types |
| No tunnels | Explicit `tunnels` | Closes a real hole: today a loop cannot read anything from outside |
| Generated code section in the file | Does not exist | The `.ovi` is only the source. See `../reference/history/whitelist.md` DT-005 |
| `.qprim`, three-level libraries | Out of scope | They were fiction. See `01-glossary.md` §2.3 |

## 7. Verification

*(It follows the rule of `../README.md`: every claim comes with something that fails when it is
violated.)*

| Artifact | What it guarantees |
|-----------|---------------|
| [`../schema/qvi.schema.json`](../schema/qvi.schema.json) | The syntax, in an executable form |
| [`../schema/examples/suma-basica.qvi.json`](../schema/examples/suma-basica.qvi.json) | A real simple OVI validates |
| [`../schema/examples/while-loop-suma.qvi.json`](../schema/examples/while-loop-suma.qvi.json) | Structures, shift registers and terminals validate |
| [`../schema/examples/escalar-array.qvi.json`](../schema/examples/escalar-array.qvi.json) | Composite types (`array`, `cluster`) and tunnels validate |
| [`../schema/examples/casos-no-validos.json`](../schema/examples/casos-no-validos.json) | **The cases that the reader MUST refuse** (each one run by `test/core/schema-validation.test.mjs`, DT-132) |

The last one is what keeps the schema from going soft over time: a schema
that accepts everything would pass the positive examples just as well.

Both are run by `npm test`, on every change (`test/core/schema-validation.test.mjs`).

## 8. What this document leaves open

| Issue | Where it is resolved |
|----------|-------------------|
| Closed catalog of block types (a node's `type`) | `schema/blocks.json`, defined in `04-dynamic-semantics.md` |
| Format of `.sdlib` | This document, when `03` fixes the dependency model (`.sdproj`: §9) |
| Real permissions, and whether `capabilities` (§4.3) says them | A decision of its own (DT-168) |
| How the `default` values of array and cluster are represented | `03-static-semantics.md` |
| Auto-indexing of tunnels (§5.1.1) | Deliberately open; the `mode` field is reserved |

## 9. Projects: `.sdproj` (DT-099)

A project is LabVIEW's `.lvproj` copied one to one in JSON ([`../schema/sdproj.schema.json`](../schema/sdproj.schema.json),
`core/model/project.ts`): `solder-project`, the format's version, and `items`, one tree under the target
`my-computer`. Each item has a `name` and a `kind` (`ovi` for an OVI, a polymorphic OVI or a control; `document` for
any other file; `folder`; and the fixed `dependencies` and `build`), and a file or an auto-populating folder its
`path`, relative to the `.sdproj`'s folder. The user's items are written folders first, then the rest, each by name
whatever the case; Dependencies and Build Specifications always last. Dependencies and an auto-populating folder are
written with no contents: the editor reads them again (the callees of the items; the folder on disk).

Build Specifications holds the project's build specifications, items of kind `exe` (version 3, [DT-145](../design/05-decisions.md#dt-145)): each
has an `application` with the program's `target-filename` (no extension), its `destination` folder and its `startup` OVI, both stored as
an item's path, its `version` and whether each build raises its last number. Without a `startup` it cannot be built.

```json
{ "solder-project": 3, "items": [ { "name": "My Computer", "kind": "my-computer", "items": [
    { "name": "Sub", "kind": "folder", "items": [ { "name": "main1.ovi", "kind": "ovi", "path": "main1.ovi" } ] },
    { "name": "notes.txt", "kind": "document", "path": "notes.txt" },
    { "name": "Dependencies", "kind": "dependencies" },
    { "name": "Build Specifications", "kind": "build", "items": [ { "name": "My Application", "kind": "exe", "application": {
        "target-filename": "Application", "destination": "../builds/Bench/My Application", "startup": "main1.ovi",
        "version": "1.0.0.0", "auto-increment-version": true } } ] } ] } ] }
```

## 10. Comments (DT-100 §6)

Any object of an `.ovi`, `.octl`, `.sdp` or `.sdproj` — the file itself, a front-panel item, a node, a structure, a
wire, a cluster element, a project item, an instance — may hold `"comment": "<text>"`. It is the user's: readers give
it no meaning and the compiler never reads it (the compiled module is the same with and without comments), and the
writer keeps it on its object, written as the object's first key. A value is not an object in this sense: inside a
`default` (a cluster's value is keyed by its fields' names) a `comment` key is data. The schemas allow `comment`
everywhere. It came with `.ovi`/`.octl` version 8, `.sdp` version 2 and `.sdproj` version 2; older files open
unchanged. Where the editor shows a comment is decided when each place is built.

```json
{ "comment": "Reads the oven's temperature once a second.", "solder": 8, "block-diagram": { "nodes": [
    { "comment": "LabVIEW's Add: wraps on overflow.", "name": "add_1", "type": "add" } ] } }
```

The reader keeps each comment by the place of its object (`core/model/file-comments.ts`): an element of a list is
named by its `name`, an instance by its `ovi`, a wire by its two ends, anything else by its position. In an `.ovi`
a comment on any object of a node (its entry, its front-panel item, its places in `layout`, its configuration) goes
with the node in the editor's graph (`core/model/ovi-comments.ts`); a project item keeps its own.
