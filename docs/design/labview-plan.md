# Cloning LabVIEW module by module

> Living work plan. It starts on 2026-09-30, when the editor already builds,
> saves, opens and runs an OVI. For what comes next it replaces the roadmap in
> [`00-provisional-plan.md`](../reference/history/00-provisional-plan.md) §7.1, which is now closed.

## 0. How to continue in a new session

When the developer says "keep going":

1. Read this document: §2 (where we are) and §3b (what is next). **Since 2026-11-23 the order is DT-105's, at the
   top of §3b ("The order by importance for programming"): continue with its first step not done.** **From 2026-12-19 [DT-136](05-decisions.md#dt-136) sets the next
   steps ahead of it.** **From 2026-12-24 the work is back on DT-105's phase 1: continue at "START HERE" at the top of §3b.** A fault reported
   in an issue goes before that step. What follows in this item is the history of the order before DT-105.
   The execution scheduler
   at the end of the road in §3b (DT-061, DT-063) is done and merged into `main`
   (2026-10-25); continue with **"Then: hardware"** right after it (DT-064, which moved Core 1
   behind it), and keep in mind its list "Pending from the pool of threads". §4 gives the
   detail of each module. Its order was amended on 2026-10-26 (DT-064, "Amendment of
   2026-10-26"). Steps 1 to 5 are done (step 5, the ESP32 DAQ, on 2026-11-05). Step 6, the DAQ layer
   (DT-076), has its stage A done (2026-11-15), built on step **6a, the two doors for libraries** (DT-079): the Call
   Library Function Node and the add-ons folder. "OVI files are `.ovi`" (DT-094) is done (2026-11-16). **DT-093 (2026-11-16)
   closes the hardware stage here**: next is **"The language's everyday types"** below. Its step 1 (the compiler's
   split) and step 2, clusters made by the user (DT-095, DT-098), are done (2026-11-16 and 2026-11-17): **continue with
   step 3, type definitions** (DT-096), measured and its core done on 2026-11-17. **DT-099 (2026-11-17) brings projects first:
   step 2b**, measured and its core done on 2026-11-17, editor stages (a) and (b) done on 2026-11-18. Releases
   0.14.0-beta (2026-11-19) and 0.14.1-beta (2026-11-20) are out. "Diagnose two visual faults" just below is done
   (2026-11-21). Stage (c) of step 2b is done (2026-11-21), stage (d) is done (2026-11-22), and with it step 2b. **Next: the editor stages of type
   definitions (step 3), from part (a1) of stage (a) (DT-104). **Stage (a1), the control editor window, done on 2026-11-22**
   (on `feature/control-editor-window`: the registry's `ENTRY_KINDS.CONTROL` with its own "Control N" count and one 616 × 413
   window cascaded, the page `ventana=control-editor` reading the `.octl` with `controlEditorGraph` and reporting it with
   `controlEditorText`, the toolbar's "Control Type" ring and no Run, and the inventory's `window.control-editor` with the
   measured rows, reports/2026-11-22-control-editor-window.md). **Stage (a2) done for the panel cluster on 2026-11-22**
   (Make Type Def. and Open Type Def.), and (a2b), the Cluster and Numeric constants, the same day. **Next: stage (a3).**
   DAQ's stage B waits for the
   waveform step. After Core 1, everything native, then Core 2 (DT-079 §1).
   **Diagnose two visual faults (asked by the developer on 2026-11-20), diagnosis only, no fix yet.** The developer
   reported two things that do not stop the work but look wrong, and agreed with this rule: a purely cosmetic fault goes
   to a list fixed before each MINOR release; one that may come from the architecture is diagnosed at once, because
   later work builds on it. For each, find the cause (reproduce under Xvfb with the `labview` skill, measure the same
   case in LabVIEW where it applies), say whether it is a detail or a fault of the base, and ask the developer before
   fixing:
   1. **The toolbar disappears while an OVI loads** and the new one takes a moment to show. Suspect: the page repaints
      the whole window (`document.body.innerHTML = ...`), the same pattern that swallowed the tree's `dblclick` in 0.14.1.
      If so, decide whether the windows should update only what changed.
   2. **An indicator wired to a While Loop's `i` counts at an uneven rate**, and sometimes stops for about a second.
      Suspect: how and when the panel receives values from the running code (refresh rate, the main thread busy, garbage
      collection, the pool's messages). Measure LabVIEW's own behavior (an unthrottled loop and one with a Wait) and
      Solder's update path before the waveform charts and DAQ build on it.

   *Diagnosed on 2026-11-21 (reports/2026-11-21-visual-faults-editor.md, -indicator-redraw-labview.md), waiting for the
   developer's decision.* (1) Not the whole-body repaint (OVI windows morph): a window is shown at `load`, before its
   first paint, and is blank for 100–320 ms; that first paint compiles the OVI only to build the error list (≈ 80 of
   140–180 ms). Docked, a new OVI empties the toolbar row and the menu bar for ≈ 700 ms, because the dock shows a null
   model until the page's first paint. (2) The ~1 s stop was not reproduced under Xvfb; LabVIEW redraws ≥ 31 times a
   second, evenly, never stopping ≥ 100 ms. What is a fault of the base: every value message repaints the whole window
   in both windows (FP ≈ 9 ms, 13 ms docked; the diagram 9–39 ms, though nothing on it changes, even hidden); the
   diagram's BroadcastChannel queue has no bound, so a diagram slower than 16 ms falls further behind for ever; docked,
   every paint rebuilds the whole menu model. The uneven count with a Wait (ms) 10 is aliasing of the 16 ms pass.
   *Fixed on 2026-11-21, as the developer asked ("Fix both"; reports/2026-11-21-visual-faults-fixed-editor.md): a Run's
   values are painted once per frame in the Front Panel and not at all in the Block Diagram (`frame-painter.mjs`); a
   page's window is shown after its first paint (`electron/first-paint.mjs`), which no longer compiles; docked, a new
   tab opens behind and the toolbar row keeps the old one until the new page sends its own. Left: docked, a new OVI's
   Block Diagram shows for 11–15 ms before its Front Panel (the main process shows the diagram first).*

   **Release 0.14 (decided by the developer on 2026-11-19).** `main` holds, unreleased: projects (DT-099, core and
   editor stages a1, a2, b), type definitions (DT-096), resizing every control (#21), callers seeing an open subOVI's
   unsaved edits (#20) and Solder's docked view (DT-101, experimental: "un gran avance de marca", the developer); the
   CHANGELOG's "Unreleased" lists them. The developer wants the `comment` field in this release
   too. In this order:
   1. **DT-100 §6, the `comment` field**, built at once: any object of `.ovi`, `.octl`, `.sdp` and `.sdproj` may hold
      `"comment": "<text>"`. The schemas (`docs/schema/qvi`, `octl`, `sdp`, `sdproj` `.schema.json`) allow it
      everywhere; the readers keep it and the writers write it back where it was (`core/model/qvi-format.mjs`,
      `type-definition.mjs`, `polymorphic.mjs`, `project.mjs`); the compiler never reads it. Each format goes to its next
      version (`.ovi`/`.octl` `VERSION` 7 → 8, `POLYMORPHIC_VERSION` and `PROJECT_VERSION` 1 → 2) with its entry in
      `test/end-to-end/format-versions.test.mjs`; older files open unchanged. Verified by a round-trip test per format
      and the compiled module compared with and without comments (DT-100 "How it is verified"). The editor shows
      nothing of it yet: where it shows is decided when each place is built. Run the long property hunt after it.
      *Done on 2026-11-19: `core/model/file-comments.mjs` (places by identity: `name`, `ovi`, a wire's ends) and
      `ovi-comments.mjs` (a node's comments go with the node), `test/end-to-end/comments.test.mjs`; the long hunt (2000
      diagrams) passed.*
   2. **Checks left open on 2026-11-19, in the editor under Xvfb** (`labview` skill):
      editing a subOVI while a caller is running (LabVIEW reserves a running subVI and refuses edits; Solder now
      refreshes callers on every edit, #20: see what happens and match LabVIEW if it breaks); whether a terminal added to
      a subOVI without saving leaves the caller's node when the subOVI is closed with Don't Save; a Save As that wrote
      `sub.ovi.ovi` when `sub.ovi` was typed (`savePathFor` adds no second extension: the GTK dialog's filter is the
      suspect); a subOVI node's terminals named `control_1`/`indicator_1` instead of their labels (compare with what
      LabVIEW shows).
      *Checked on 2026-11-19 (reports/2026-11-19-subovi-checks-0.14-editor.md, -subvi-checks-0.14-labview.md): Solder
      neither fails nor loses anything in the four; fixed, a terminal with no label named `control_1` (LabVIEW shows
      nothing) and, found on the way, the docked toolbar row's connector pane, which assigned no cell. Save As under Xvfb
      wrote `sub2.ovi` (no double extension): tried again on the desktop in step 3. Left for the developer to decide: LabVIEW
      refuses edits to a running subVI, breaks a caller (Bad linkage) when the connector changes unsaved, and offers Defer
      Decision instead of Don't Save while a caller holds the subVI.* *The developer decided the same day (DT-102): the
      reservation and Defer Decision built before 0.14 (tried in the editor under Xvfb); the broken caller after 0.14.*
      *Also before 0.14, asked by the developer on 2026-11-19 ("no he podido añadir OVIs al proyecto"): New ▸ OVI in a project,
      measured (reports/2026-11-19-project-new-vi.md) and tried under Xvfb. Left: Close Project leaves the project's
      OVIs open (LabVIEW closes them, with "Save changes? (Close Project)", Save - All / Don't Save - All); the footer's
      Application Instance is still the greyed sample.*
   3. **Try the package by hand** (DT-057 §7): `npm run dist`, start the AppImage, and walk through what is new:
      create, save and reopen a project and edit its tree, a type definition, resizing controls in Plain and Old School,
      a caller with an open subOVI edited without saving, and the docked view (switch on and off with unsaved edits, tabs,
      Ctrl+E, Ctrl+T, closing a tab with Save / Don't Save / Cancel, and Save, never tried; Getting Started does not come
      back when the view is switched off). The developer also opens it before publishing.
      *Done on 2026-11-19 (labview-captures/reports/2026-11-19-package-0.14.md): under Xvfb projects, resizing in the three
      styles, a caller with an edited subOVI and Defer Decision, Save As and the whole docked view; on the desktop
      maximize, minimize, Exit (0.38 s) docked and floating, Save As through the portal (no `.ovi.ovi`) and Getting
      Started. Fixed: the explorer's File menu, cut off with Exit out of reach, scrolls with the wheel. Type definitions
      have no editor path yet (their editor stages come after the release).*
   4. **Release** as CLAUDE.md "Branches and releases" says: version 0.14.0-beta in `package.json` and the CHANGELOG,
      `npm test`, tag, `npm run dist`, publish as a pre-release with the update files. Tag, push and publish only when
      the developer asks. Then answer and close issues #20 and #21 on GitHub (asking first): both are fixed on `main`.
      *Version 0.14.0-beta set in `package.json` and the CHANGELOG on 2026-11-19, tests green; tag, push, `npm run dist`,
      the pre-release and the issues wait for the developer.*

   *After the release, reported by the developer on 2026-11-20 ("los .ovi no se pueden abrir haciendo doble click en el
   ovi de la estructura del proyecto"): the first part of stage (d) brought forward. A double click on an OVI of the
   tree, or its menu's Open, opens it in the project ("… on P.sdproj/My Computer", s2 Q4); a new OVI not saved yet comes
   forward (`test/editor/project-open-item.test.mjs`). Unverified: what LabVIEW does with a VI already open outside the
   project (Solder brings it forward as it is) and a double click on a document or a folder (nothing here). Tried under
   Xvfb (reports/2026-11-20-project-open-item-editor-try.md), which found a `dblclick` listener never firing on a row the
   first click had repainted: the second click (`event.detail` 2) opens it now. Released as 0.14.1-beta the same day.*

   After the release, also pending: measuring in LabVIEW the controls resized by analogy ("Pending review in LabVIEW:
   resizing controls", in "Cross-cutting" below), and Old School's enum field, 6 px wider than its box (as before).
2. To capture LabVIEW, the method is in
   [`../reference/capturing-labview.md`](../reference/capturing-labview.md):
   `win11 encender`, `tools/vm_control.py foto|clic|arrastrar|tecla|texto`.
   What has not been seen or tried in LabVIEW is not written from memory.
3. This plan is done on `main` (long steps on a short `feature/<name>` branch merged back
   when green), and until 1.0 every beta is released from `main`: a feature raises MINOR, a
   fix raises PATCH (DT-062, which replaced the release branches of DT-057 on 2026-10-23).
   When closing a step: tests green (`npm test`), mark it here with
   the date, update §2, and tick what it brought in [`coverage.md`](coverage.md)
   (then `node scripts/coverage.mjs`). Commit only when asked, without co-authorship.
4. If the step needs a decision that is not written down, propose it and ask
   before going on: decisions are not made halfway through.

## 1. The philosophy

- **LabVIEW 2026 Q3 is cloned, one to one** (DT-035): windows, palettes, menus,
  names, order and behavior. What is not done yet looks the same, greyed out, and
  says why. If the spec and LabVIEW disagree, LabVIEW wins and the spec is fixed.
- **Everything compiles to pure WebAssembly** (DT-039): the core in JavaScript
  (`core/`), our own encoder, no interpreter. The `.qvi` stores only the
  diagram; the `.wasm` lives in memory.
- **Web technologies** (DT-037): the editor is a page in Electron. Rust, only
  for the hardware host.
- **Work goes by modules**, and a module is not finished until it meets all of
  §3. First what is needed to program (types, functions, structures); then what
  organizes programs (subOVIs, projects, classes).

## 2. Where we are (2026-10-17, 0.4.0-beta)

*2027-01-02: phase 2 is closed but for the lessons of Core 1 and 2, put off: user events and dynamic registration (DT-185), Abort OVI (DT-189) and who owns a queue (DT-190). Next: libraries and classes (§3b).*
*2026-12-26: the first fault of the security audit fixed (§3b): the VISA client no longer believes what a LAN instrument sends.*
*The same day, the second: the build specifications of somebody else's project, and OVIs on a network share. And signed updates, `capabilities` and Electron's fuses (DT-167 to DT-169). Next: Notifier, Occurrences, Semaphore and Rendezvous (§3b).*
*2026-12-30: One and Two Button Dialog are done (DT-176). Next: phase 2's item 2, Map and Set, and what is left of Variant.*
*2026-12-31: the tree of Map and Set is in the runtime library (DT-179); and the same day its functions run in the core, with file version 23. In the evening, its Block Diagram in the editor, and at night its Front Panel: item 2 of phase 2 is done. Later that night, recursion and shared clones, the first part of item 4 (DT-180), and the references to OVIs in the core (DT-181) and in the editor. And the asynchronous calls, in the core and in the editor (DT-182). Next: the Invoke Node (§3b).*

*2026-12-27: notifiers and occurrences are computed in the core (DT-170, stages 1 and 2). Next: stage 3, their palettes, icons and refnums on the panel, which begins with a capture of LabVIEW (§3b).*

*2026-11-23: the whole Functions palette counted from LabVIEW's palette files (`programming-gap.md`): about 2,272
unique functions, about 198 in Solder. DT-105 orders the work by importance for programming, in seven phases (§3b).
Next: phase 0, type definitions' stage (a3).*

*2026-12-24: issues #2, #4, #6, #8 and #13 fixed before the next step, as DT-105 orders (`test/core/hand-written-files.test.mjs`, `heap.test.mjs`; each
shown to fail without its fix); #7 was already right since DT-122 (9007199254740993 in an I64 and the largest U64 run exactly). A fault of a hand-written file
breaks its wire or its Case, and the file opens. The same day, found on the way and measured first (reports/2026-12-24-case-wide-selectors.md): a Case compares its selector in its own
type (`core/compiler/case-number-frames.ts`; before, in 32 bits with a sign), and Add Case After a frame `0..` no longer hangs the editor
(`test/editor/case-wide-frames.test.mjs`). Not done: a label the type does not hold is not drawn quoted and red, and `1.5` typed in one is
ignored where LabVIEW keeps it and breaks the VI; changing the selector's representation does not convert the labels. Next: the 72 h run read and repeated.*

*2026-12-24, later: **0.19.1-beta published** (tag on `06e8b83b`), issues #2 to #8 and #12 to #14 closed; open: #10, #17, #18 (its key changes the file format: a
decision first) and #19. The AppImage tried by hand (reports/2026-12-24-package-0.19.1-editor.md); the `.deb` and the Windows installer not. **Left, for the next version:***

1. *The Run arrow stays whole with an error only the compiler finds (a Case's empty frame, a value in two frames): `editor-window.mjs` asks `Gr.ejecutable` and the
   hierarchy, not the compiler. Compiling at every edit may be slow: measure, and decide where those checks live, before touching it.*
2. *Those errors name the Case by its internal name ("case-structure_1").*
3. *Burst Bench and Settings Bench are marked modified after a Run with no edit; whether 0.19.0 did it too is not known.*
4. *In the Project Explorer at its default size, File ▸ Exit was out of reach under Xvfb, with no window manager; the wheel was said to scroll that menu since 0.14.*
5. *Not measured in LabVIEW: Add Case After a frame `0..`; a frame with no value in a numeric or enum Case; whether a built application's window closes at its Stop.*

*2026-12-24, night: **0.20.0-beta**, the first step of phase 1 taken up again: stacked shift registers (DT-149), Diagram Disable and Conditional Disable (DT-150), Mathematics ▸ Elementary
(DT-151), issues #17 and #18, and of the list above points 1 to 4 (the third: the two examples held names that a Bundle with nothing wired on top cannot have, and the first
Run refreshed them). Tried by hand in the editor (reports/2026-12-24-try-0.20.md). Next: the Formula Node (0.21.0). **Left:***

1. *Create ▸ on a shift register and on a loop's tunnel; the numeric functions on whole arrays (Absolute Value on an array breaks its wire, and so do the new ones).*
2. *A terminal's tip stays over its right-click menu; an indicator made on Reverse 1D Array has no label.*
3. *Disable structures: Duplicate, Rearrange and Remove Empty Subdiagrams; a subOVI missing in a disabled frame still breaks the OVI (LabVIEW not measured); the symbols on Windows, from NI's help only.*
4. *An unwired Bundle's elements have no name; whether LabVIEW names them after what is wired is to be measured.*
5. *Seen in the packaged AppImage (reports/2026-12-24-package-0.20.0.md): a new indicator cuts `0,841471`; the broken Run arrow of the Front Panel opens the Error List in the Block Diagram,
   which stays behind (`openErrorList` does not bring it forward); the greyed categories of Mathematics say an internal name, "ejecutar-vi"; "Don't Add" wraps in Open Items.*
6. *Point 5 above; the Rust toolchain stays on 1.100.1 (1.101.0 is out since 2026-12-22): with it, the Windows programs have to be built again in the VM.*

*2026-12-24, late: **0.21.0-beta**, the Formula Node (DT-152), tried by hand in the editor (reports/2026-12-24-formula-node-trial.md). Next: the special functions, then Array. **Left**, with the
list above: Line Numbers, Remove and Rewire and Properties of the Formula Node; terminals closer than their height cover each other when the node is made small, and come back when it grows (LabVIEW not
measured); a wire to a terminal moved to the top, the bottom or the other side runs under the node, as in LabVIEW. Seen in the packaged AppImage (reports/2026-12-24-package-0.21.0.md): the
first press outside a formula's text only ends the edit, as with a constant, so a wire pulled right after typing has to be pulled again (LabVIEW not measured for this node); in the Project Explorer a
submenu opens over the row that is pointed at, and one click on Add went through to File...; the editor's Node process holds about 800 MB after a few Runs, cause not looked for.*

*2026-12-25: **0.22.0-beta published**, the special functions (DT-153), its AppImage tried by hand (reports/2026-12-25-package-0.22.0.md). What it found is fixed in **0.22.1**, the same day (the extra input of the four
polymorphic functions, measured by hand first; their icons and their instances' diagrams; the icons of the five greyed). Left: labels of indicators made by Create overlap; a built application carries no
copy of the licences of what is vendored. Next: Array.*

*2026-12-11: issue #5 fixed before the next step, as DT-105 orders: the reader refuses a repeated name with a
message that names it (flat namespace over nodes, structures, tunnels, shift registers and panel items;
`test/core/reader-names.test.mjs`), and `cli/solder.mjs` prints each compiler error with its wire's two ends or
its node (`test/end-to-end/command-line.test.mjs`; both shown to fail without the fix). Next: issue #14 with #12
(the reader does not apply the schema; malformed files crash), then DT-128 stage 4.*

*2026-12-12: issue #12 fixed (by a Mistral worker, GLM 5.3, reviewed): file-given names look up only own properties
of the catalog, the property classes and the mechanical styles (`toString`, `constructor`); a Case value of the wrong
kind on a numeric or Boolean selector breaks the Case ("Selector values have wrong type") instead of crashing the
encoder; the reader refuses an array of arrays (spec/03 §3.3) and a wire reaching a border terminal from the wrong side
(Rule 5c), each naming the object (`test/core/malformed-files.test.mjs`, shown to fail without the fixes; the long
property hunt passed). Unverified: LabVIEW with a decimal range bound (refused here). DT-128 stage 4, first half: the
addon built on Windows in the VM from `88cebbc`, the Windows suite green, the engine and the finished queue in it
(`engineOpenFinishedQueue`). Next: issue #14 (its design, applying the schema on read, to be decided), then stage 4's
second half, VISA against `tools/visa-bench` on both systems (the bench's Raspberry Pi was off).*

*2026-12-12: issue #14 closed by DT-132 (accepted the same day; built by a Mistral worker, Mistral Large 4, reviewed):
every `.ovi`, `.octl`, `.sdp` and `.sdproj` is validated on read, after migration, by validators generated from the
schemas (`scripts/build-schema-validators.mjs`, `core/model/schema/`, a drift test); the connector rules are the
reader's own checks; the negative corpus runs in `npm test`; the schemas were corrected where Solder's own writers
disagreed (DT-132's amendment). Next: DT-128 stage 4's second half (VISA against the bench, when its instrument is on).*

*2026-12-13: DT-128 stage 4 done: VISA against the bench from Linux and from Windows matches NI-VISA in statuses and
bytes; the VXI-11 io_timeout (1999) and term_char (0 with the flag clear) still differ, as on 2026-11-28. Next: the
pieces of a Run inside the module (DT-126 §6).*

*2026-11-23: phase 0 step 1, type definitions' stage (a3), done: saving an OVI that follows an untitled definition asks
first and saves the definition, as LabVIEW does. Next: stage (b).*

*2026-11-23: phase 0 step 2, type definitions' stage (b), done: instances follow their definition on open and on Apply
Changes, Disconnect and Auto-Update, as LabVIEW. Next: step 2b, editing a panel cluster's elements.*

*2026-11-23: phase 0 step 2b done: a panel cluster's elements are edited one by one, as in LabVIEW (DT-106). Next:
step 3, the cosmetic list for the MINOR.*

*2026-11-24: phase 0 step 3 done: the cosmetic list measured and fixed, and every control resizes by LabVIEW's measured
rules. Next: step 4, release 0.15.0-beta.*

*2026-11-26: phase 0 closed (0.15.0, then 0.15.1 and 0.15.2 with issues #23 and #22). Phase 1 step 1 begun: the
Feedback Node built (DT-109): its core, then its editor (look, palette, menu, Properties, automatic insertion, Replace
with Shift Register and back), each measured first. Next: local variables.*

*2026-12-09: the editor runs on wasmtime by default (DT-114, amendment of 2026-12-09), after trying it under Xvfb and
fixing every Run after the first; the calls path is now tested under Electron's own V8. Next: the controls' inbox
(DT-126 §6).*

*2026-12-09: the running OVI owns its panel (DT-127): Value never waits for a window, the Run answers the property rows,
the window repaints only what changed, once a frame, and the controls' inbox is done: the module checks and applies what
a viewer writes (Disabled in the record) and sends back what the diagram wrote to a control; every piece of a Run is off
the bridges. Next: the bridged imports answered in Rust (§3b, 1c item 3).*

*2026-12-10 (on `feature/visa-rust`): DT-128 stages 1 and 2: the VISA functions computed inside the module around one
request (host contract 3), and the queue of finished operations in Rust that every external wait will complete through;
stage 3, VISA answered natively in wasmtime. Next: stage 4, the addon on Windows and VISA against `tools/visa-bench`.*

*2026-11-30 (on `feature/rust-engine`): local variables done (2026-11-28); global variables' core (2026-11-29, with the
clocks ported to Rust) and their editor stage (2026-11-30): the node, the global's window, File ▸ New ▸ Global
Variable, Open Front Panel and Select an OVI... on a global, all measured first. Next: a global's open panel showing its
values live and leaving memory with its last user (DT-116 §5, §6), then the For Loop's conditional terminal.*

*2026-11-22: type definitions' stage (a2) done for the panel cluster: Make Type Def. links it to an untitled "Control N"
kept in memory, Open Type Def. opens its editor, the linked instance's menu, links moved when it is saved. Next: (a2b),
the constants, then (a3).*

*2026-11-22: type definitions' stage (a1), the control editor window, done on `feature/control-editor-window`:
`ENTRY_KINDS.CONTROL` in the registry with its own "Control N" count, one 616 × 413 window cascaded, the page
`ventana=control-editor` over `controlEditorGraph`/`controlEditorText`, the toolbar's "Control Type" ring and no Run, and the
inventory's `window.control-editor` with the measured rows. Next: stage (a2), Make Type Def. and Open Type Def.*

*2026-11-22: projects' stage (d), and step 2b, done: Close Project closes the project's OVIs; Rename... of an OVI item;
the OVI windows' Window and Project menus with Show Project; the Files tab. Next: the editor stages of type definitions.*

*2026-11-21: projects' stage (c): Dependencies read from the items' files, auto-populating folders that show and watch
the disk, Stop Auto-populating and Convert to Auto-populating Folder.... Next: stage (d).*

*2026-11-19: release 0.14's first step: the `comment` any object of Solder's files may hold (DT-100 §6), with `.ovi`/`.octl`
version 8 and `.sdp`/`.sdproj` version 2. Next: the checks left open on subOVIs, in the editor.*

*2026-11-16: DAQ's stage A ready for 0.13.0-beta: the plugin OVIs' Required inputs and rings as NI's, Create ▸
Constant on a subOVI input with the control's class and default, the Polymorphic OVI window's list scrolls, and a whole
acquisition tried by hand from the palette. Next: DAQ's stage B.*

*2026-11-15: DAQ's stage A closed: digital lines (Create Virtual Channel Digital Input and Output, the Bool and U32
reads, the Bool write) and the start triggers (None, Digital Edge) on the simulated devices, on the palette; Delete on a
click-selected terminal and Replace ▸ on panel objects (DT-092). Next: DAQ's stage B.*

*2026-11-15: rings with free values (Text Ring, Menu Ring, Ring Constant; DT-091, `.sdg` version 5), the polymorphic
selector's submenus and two-line names, and the DAQ name controls' panel menus; the DAQ plugin's open findings of 0.12
closed. The same day, DAQ Write: analog output on the simulated devices. Next: the triggers and the Property Nodes.*

*2026-11-07: free labels on the panel and the diagram (DT-085), measured in LabVIEW and done the same day, after a user
found that a double click on an empty spot did nothing (`coverage.md` had them ticked by mistake); the `.sdg` format is
at version 4. Left: selecting the word under a double click (needs a caret in text editing), the Decorations "Label".*

*2026-11-07: VISA opens LAN instruments over VXI-11, `TCPIP::host::INSTR` (DT-084), because a user's OVI needed it.
Pending: measure NI-VISA's TCPIP INSTR session in the VM against a VXI-11 instrument (the points DT-084 marks
unverified).*

*2026-11-05: a classic ESP32 is a DAQ that Solder drives over VISA serial, with an instrument driver and a Crucible
profile of it (plan step 5, repository `esp32-daq`).*

*2026-11-05: Solder has its own library of OVIs, `ovi.lib` (DT-073), and polymorphic OVIs that users can make
themselves (DT-074); connector panes know LabVIEW's 36 patterns (DT-075, `.sdg` version 2); VISA Configure Serial Port
and VISA Bytes at Serial Port are done (plan step 4b).*

**The full circuit works:** an OVI is built, saved to `.qvi`, opened the same way,
and Run compiles it to WebAssembly and executes it **by dataflow, like
LabVIEW** (DT-040): independent branches run at the same time, each indicator is
painted when its data arrives, Abort stops at once and the panel switches to Run
mode. Since 2026-10-01 also **with loops**: While and For are placed, stretched
and wired in the diagram, and the compiler runs them (DT-041).
718 tests green. **The three examples give the same values as in LabVIEW** (2026-10-15). **SubOVIs** work (DT-045): a hierarchy compiles into one module, non-reentrant by default with its state kept between calls and Runs, preallocated clones, two parallel calls of a non-reentrant subOVI each keep their own inputs (bug #30, fixed 2026-10-10), and the editor opens several OVIs with their connector pane. **Enums are editable** (DT-049, 2026-10-14): the items are the enum's type, Edit Items… works on the constant, the control and the indicator with the measured menus, and the frames of an enum Case go by item name. **Unbundle By Name** (DT-050, 2026-10-15) reads elements of a cluster by name, so the status of an error cluster can be read. **OVIs are saved as `.sdg`** (DT-051, 2026-10-15): every Solder extension starts with `sd` (`.sdt` reserved for a future textual language, `.sdproj`, `.sdlib`), and an old `.qvi` still opens. **New OVI, Close and Close All** (spec/05 rules 101–103, 2026-10-15) work as measured, and Solder **starts on LabVIEW's Getting Started window** (DT-052), which comes back when the last OVI closes. **The colors are theme tokens** (DT-056, 2026-10-17): the current look is the Old School theme, unchanged pixel by pixel, and `SOLDER_THEME=solder` shows a first Solder theme. **The Front Panel has panel styles** (DT-058, 2026-10-17, on `feature/html-front-panel`): every control is drawn once, as plain HTML, and each style is a CSS sheet over `plain.css`, the mother template; Old School is one of them, identical pixel by pixel to the old drawing, and `SOLDER_PANEL_STYLE=plain`, `solder` or `solder-night` shows the other styles.

| Piece | Status |
|-------|--------|
| OVI windows (Front Panel, Block Diagram) | Cloned; menus: File (New OVI, Open, Close, Close All, Save, Save As, Exit done) and **Edit** (Undo, Redo, Cut, Copy, Paste, Delete, Select All, Make Current Values Default and Reinitialize Values to Default done; the rest greyed with its reason). Toolbar: Run, Abort and Enter Text done; in Run mode, the LabVIEW toolbar (filled arrow, no editing tools) |
| Functions ▸ Programming palette | Numeric: 32 functions placed and wireable, plus Conversion (13), Data Manipulation (9) and Math & Scientific Constants (17). Boolean: 16. Comparison: 16 of 29 (the twelve comparisons, Select, Max & Min, In Range and Coerce and Not A Number?), with their menus; the rest greyed out. Timing: 3 of 15 (Tick Count (ms), Wait (ms), Wait Until Next ms Multiple). Structures: 4 of 16 (For Loop, While Loop, Case Structure and Flat Sequence Structure), with their placeholders in place. **String: 27 functions and constants done** (with Number/String Conversion and Additional String Functions; the rest greyed out). **Dialog & User Interface: 5 of 23** (Simple Error Handler, Clear Errors, Merge Errors, Error Cluster From Error Code and Error Cluster Constant). The other categories, placeholders |
| Controls ▸ Modern palette | Numeric Control and Numeric Indicator done, **String & Path: String Control and String Indicator (3 greyed out)**, **Ring & Enum: Enum done (control and indicator, with Edit Items…)**, **Data Containers: Error In and Error Out (6 greyed out)**, and Boolean: 10 of its 13 controls (Push Button, Round/Square LED, switches, sliders, OK, Cancel, Stop); Rocker, Vert Rocker and Radio Buttons, placeholders. 19 Numeric controls and 10 folders, placeholders |
| Diagram editing | Place, move, wire (also as a branch from another wire), bends, selection, delete, undo, editable constants, complete Compound Arithmetic, View As Icon, labels. **Structures** (M4, spec/05 Rule 40e): While Loop and For Loop placed with two clicks or by dragging a rectangle, drawn at 1:1 with their "i", condition and "N" terminals, tunnels and shift registers attached to the border; they move with what is inside, stretch by their eight handles, a node dropped inside or outside enters or leaves, a wire from one scope to another creates its tunnels, and their menus (Add Shift Register, Stop if True and Continue if True); Case Structure (Rule 40f: frames, selector, tunnels, menus); **Flat and Stacked Sequence** (Rule 40g): film border at 1:1, frames of their own width, wire between frames through tunnels on the separators, selector and local variables in the Stacked, Add/Delete Frame and Replace |
| Panel editing | Place controls, labels on both canvases, value typed and with the arrows (the current value, apart from the saved default, DT-053), delete synchronized with the diagram. A click on the body of a Boolean triggers it, as in LabVIEW (spec/05 Rule 40c); right-click on a Boolean opens its menu, with Mechanical Action. In Run mode only the controls are triggered |
| Array / Data Containers palette | **Functions ▸ Programming ▸ Array**, captured in full (34 elements in 5 columns, with the context help of each): 17 done (the one-dimensional ones) and the rest greyed out with their reason. **Controls ▸ Modern ▸ Data Containers ▸ Array** done (control and indicator with index and visible elements, editable), array constant in the diagram and indexed tunnels with their menu |
| Types | DBL, SGL, integers from 8 to 64 bits with and without sign, Boolean and **string** (also on the panel: controls and indicators), with coercion (DT-038) and the logical type of Boolean; constants, controls and indicators change representation with the Representation menu. **Arrays of one and two dimensions** (DT-042 d and DT-044: element type plus dimension count, one contiguous block; control, indicator and constant, Add/Remove Dimension; the compiler stops at 2D); clusters, only in memory (DT-042); the **error cluster** (DT-043) with its wire, controls, constant and dialogs in the editor; the **VISA resource name** (DT-066), over TCP sockets and serial ports (DT-070), the **path** and the **file refnum** (DT-067, 2026-10-26 and 2026-10-28), with the text file functions, Get File Size and Delete served by `native/solder-io` |
| `.qvi` | Reading and writing with exact round-trip (`core/model/qvi-format.mjs`) |
| Compiler | Numeric (with Conversion, Data Manipulation, constants, Enum, Ring, Range Limits and Expression Node), Boolean, Comparison and Timing over scalars, numeric and Boolean controls and indicators (`core/compiler/compiler.mjs`). The diagram is split into clumps and runs by dataflow with JSPI (`core/runtime/runtime.mjs`, DT-040). `cli/solder.mjs run|wat|check` |
| Execution | Live indicators, parallel branches, Abort (button and Ctrl+.), Latch When Released (Stop, OK and Cancel) and Run mode in both windows; While and For with shift registers and tunnels (Last Value), on top of the clumps. The scheduler is in the compiled module, over a shared memory, with a deque per thread and work stealing (DT-063 §9, 2026-10-25), a clump that waits saves its state and returns instead of suspending a stack (DT-063 §8, no JSPI), the panel lives in that memory as LabVIEW's transfer buffer (§10), and a Run uses a pool of one thread per logical processor, kept by the editor between Runs (§11) |

**Catalog blocks that the compiler does not emit yet:** arrays of more than two
dimensions, Transpose 2D Array and Reshape Array, `number-to-boolean-array`,
`boolean-array-to-number` and TCP.

## 3. When a module is finished

A module —a Functions subpalette with its Controls subpalette, or a piece
such as the structures— is finished when:

1. **Captured in LabVIEW:** its palettes and subpalettes, the name of each
   element, the terminals of each function (context help), its look in the
   diagram and the right-click menus of each class of node.
2. **Declared in the inventory:** everything LabVIEW shows, each thing with its
   verdict; what is done, with its test.
3. **In the catalog:** each block with its terminals, its types and its polymorphism.
4. **In the editor:** it is placed, wired and edited, and its menus do what they do
   in LabVIEW; its controls and indicators work on the panel.
5. **Compiled:** each function is emitted to WebAssembly and gives **the same as
   LabVIEW**. Where there is doubt (overflows, rounding, edge cases), the same OVI
   is built in LabVIEW, run, and the result compared.
6. **Saved:** what is new goes into the `.qvi` and comes out the same (round-trip).
7. **Tested and written:** tests for all of the above; new rules in `spec/`.

## 3b. Priority: first a language that can program (decided 2026-10-01)

### The order by importance for programming (DT-105, decided 2026-11-23)

This order replaces everything below it in §3b, which stays as the history of how Solder got here (what it says about
how each thing is built still holds). It comes from counting what Solder misses of LabVIEW
([`programming-gap.md`](programming-gap.md)): what every program needs first, the libraries of VIs and what few users
touch last; the goal stays 100 %. **A fault reported in an issue** (not a request for something new) **is fixed before
the next step here**; a request for something new goes to its phase, and bringing it forward is asked. Each phase
goes out in several MINOR releases; a milestone is tried by hand before its release. Alongside every phase, one or two
of the editor's tools that weigh most when programming (Create SubOVI from Selection, Clean Up Diagram, Quick Drop,
Find and Replace).

**START HERE. Back to phase 1, in its order and with nothing in between (decided by the developer on 2026-12-24, [DT-136](05-decisions.md#dt-136)'s
amendment of that day).** Phase 1 had stood still since 2026-12-03, just before the stacked shift registers: DT-136's steps 1 to 5 are done (the Event
Structure's stage A and the basic variant included), but its promise that phase 1 would go in with each release was not kept. Only a fault reported in an issue
goes before the next step here (#17 and #18 fixed on 2026-12-24, with 0.20.0). Next, each measured in LabVIEW before it is written:

- [x] **0.20.0:** stacked shift registers; Diagram Disable and Conditional Disable; Mathematics ▸ Elementary (trigonometric, exponential and logarithmic,
  hyperbolic): on 2026-12-24 Solder had none of them, not even Sine. With it, the retouches of "Left, for the next version" in §2 (the Run arrow first).
  *Done on 2026-12-24, each measured first: [DT-149](05-decisions.md#dt-149) (with issues #17 and #18, and version 16 of the format),
  [DT-150](05-decisions.md#dt-150) and [DT-151](05-decisions.md#dt-151). What each leaves is in its DT.*
- [x] **0.21.0:** the Formula Node, a language of its own. *Done on 2026-12-24 ([DT-152](05-decisions.md#dt-152)): 670 formulas measured in LabVIEW, version 17 of the format.*
- [x] **0.22.0:** the special functions. *Done on 2026-12-24 ([DT-153](05-decisions.md#dt-153)): 46 of 51; the five complex ones wait for the type.*
- [x] **0.23.0:** the rest of Array. *Done on 2026-12-25 ([DT-154](05-decisions.md#dt-154)): 29 of 31; the two of matrices wait for the type.*
- [x] **0.24.0:** String and Comparison, and functions over whole arrays and clusters. *Done on 2026-12-25 ([DT-155](05-decisions.md#dt-155), [DT-156](05-decisions.md#dt-156), [DT-157](05-decisions.md#dt-157)): String but
  Format Date/Time String (0.25.0) and Build Text; Comparison but its Express VI, Assert Type and Fixed-Point Overflow?.*
- [x] **0.25.0:** the time stamp and Timing. *Done on 2026-12-25 ([DT-158](05-decisions.md#dt-158)): 14 of 15; Stall Data Flow is malleable (phase 4).*
- [x] **0.26.0:** errors, Run Continuously and Core 1 gone over. *Done on 2026-12-25 ([DT-159](05-decisions.md#dt-159), [DT-160](05-decisions.md#dt-160)). Core 1 was checked topic by topic against the inventory
  (reports/2026-12-25-errors-and-run.md, part 3): what a lesson still misses belongs to a later phase (files that are not text, dialogs to the user, waveforms, tables and tabs) or to the editor's tools that go alongside
  (Context Help, Create SubOVI, Clean Up Diagram, Find and Replace, Description and Tip). **Phase 1 is closed.**
  Left of it: a Bundle's elements have no names (DT-157), an array or a path inside a cluster of the panel, Multiple Errors.*
- [ ] **Before phase 2, in this order (decided by the developer on 2026-12-25, going over phase 1's decisions):**
  1. *Done on 2026-12-25 ([DT-161](05-decisions.md#dt-161)):* the names of a Bundle's elements, and clusters compared by the types of their elements and not by their names.
  2. *Done on 2026-12-25 ([DT-162](05-decisions.md#dt-162), [DT-163](05-decisions.md#dt-163)):* Context Help, and Explain Error as a window that stays open.

  **Found on the way and not fixed (2026-12-25):**
  - A cluster wired to one whose numbers have another representation (`{DBL}` into `{I32}`, measured) is converted by LabVIEW, with a coercion dot; Solder breaks the wire.
  - An `.ovi` written by hand with an object as the default value of a user's cluster closes its windows in the editor with no message, though `solder check` takes it (`value.toExponential is not a function`, then "Object has been
    destroyed" in `page-window.mjs`). The same with an error cluster that lacks its `style` (found on 2027-01-02): the panel draws it as a number, and the first value it gets leaves the window in Run mode for ever, Abort included. An invalid `.ovi` also leaves only Getting Started, with nothing said (`showBehind`, from `main.mjs`).
  - The menu of the palette's error clusters has only Explain Error done; the rest is greyed.
  - The label of the element inside an array is not kept, so Index Array and an indexing tunnel give a Bundle no name.
  - Explain Error's codes have no spin arrows, and its Error Cluster box is 12 px taller than LabVIEW's.
  - Some 250 of the texts of Context Help (`function-texts.ts`) were not checked against the catalog one by one; of the 130 that were, 19 were wrong.
  - Not seen: the two windows on Windows, and on a desktop with a window manager (staying above, focus, closing).
  3. Create SubOVI from the selection. Talked over on 2026-12-25: with it comes the Context Region that becomes a SubOVI, and the SubOVI expanded in its place. [DT-164](05-decisions.md#dt-164) (accepted the same day) says how, in
     six stages. Stages 1 and
     2, measuring it in LabVIEW and Create SubOVI, and stage 3, the regions, are done (2026-12-25), and with them Auto Grow ([DT-166](05-decisions.md#dt-166), 2026-12-26), which stage 4 needs. **Stages 4 to 6, the SubOVI expanded in its
     place, wait until after libraries and classes** (the developer, 2026-12-26): no program needs them to be written.
     *Undo is one history for the two windows, and a Run no step of it, since 2026-12-25 ([DT-165](05-decisions.md#dt-165)).*
  4. The order from here was decided by the developer on 2026-12-26. Two retouches first: one Undo takes back a whole run of arrow presses, and the side a constant widens to while it is typed in.
     *Both done on 2026-12-26, measured first ([DT-165](05-decisions.md#dt-165) §6 and [DT-166](05-decisions.md#dt-166)). Not tried by hand in the editor.*
  5. *Done on 2026-12-26 ([DT-160](05-decisions.md#dt-160)):* Run Continuously keeps the instance and the threads from one round to the next: about 6,100 rounds a second on wasmtime, from 210 (LabVIEW about 1,875). Not tried by hand in the editor.
  Measured on the way: where LabVIEW puts the terminal of an object placed on the panel when the diagram has a structure there (now under it).
  Clean Up Diagram, Find and Replace and Description and Tip go alongside the phases.
- [ ] **Before phase 2's primitives, the faults of the security audit of 2026-12-26** (put among the steps by the developer that day). Each comes with a test that fails without its fix; what each one is
  in detail is kept out of this public file until its fix is released.
  1. *Done on 2026-12-26, to go out in a PATCH at once (DT-057 §7):* the VISA client bears any resource name and any answer of a LAN instrument ([DT-084](05-decisions.md#dt-084), amendment of 2026-12-26;
     `resource.rs`, `vxi11.rs`, `onc_rpc.rs`): no Run ends for it, a Read and a Write keep their timeout, and memory grows only with what has arrived.
  2. *Done on 2026-12-26 ([DT-145](05-decisions.md#dt-145), "The build specification", and [DT-045](05-decisions.md#dt-045), amendments of that day; not tried on Windows):*
     the build specifications of a project somebody else made: Explore opens only a folder, Run only the application that a build left there, and Build neither deletes nor writes outside its folder (`project-builds.ts`,
     `write-application.ts`). With it, a fault that is not of security: the path of a subOVI beside its caller on a network share loses a slash (`ovi-paths.mjs`).
     **Left, to be decided:** an OVI of this computer that calls one on a server is still not found (DT-045), and a build whose destination is on a server the project is not on goes to a folder of this computer.
  3. *Built on 2026-12-26 ([DT-167](05-decisions.md#dt-167) and [DT-168](05-decisions.md#dt-168)), the keys made; the certificate for Windows put off by the developer.* What it was: updates signed with a key kept outside GitHub and checked before they are installed, and a certificate for Windows; and `capabilities`, which spec/01 §8 and
     spec/02 §4.3 promise and nobody enforces: the specification stops promising it now, and real permissions are designed later.
  4. *Built on 2026-12-26 ([DT-169](05-decisions.md#dt-169) and `SECURITY.md`), not tried on Windows; GitHub's settings put the same day.* What it was, with that same release: Electron's fuses and a handler that refuses the permissions a page asks for, the build tools that `npm audit` names, a `SECURITY.md`, and GitHub's settings (the tests required on `main`,
     releases that cannot be changed, Dependabot and secret scanning), which only the developer can approve.

  Left unverified by the audit: Windows, the `unsafe` code of the DAQ and of the runtime library, and HTML from a file in the dialogs and the Project Explorer.
- [ ] **START HERE. After them, what is left of phase 2, and only then libraries and classes (2b), before phase 3** (confirmed by the developer on 2026-12-26: the primitives before the classes, since dynamic dispatch needs
  recursion and shared clones, and references and user events touch the scheduler and the shared memory). In this order:
  1. Notifier Operations, Occurrences, Semaphore, Rendezvous.
     *Measured in LabVIEW on 2026-12-26 (reports/2026-12-26-synchronization.md); [DT-170](05-decisions.md#dt-170) accepted that day. The shared table and the notifiers are done in the core the same day, and the occurrences on 2026-12-27 ; their palettes, icons, wires and refnums (control, indicator, constant) the same day.*
     **Semaphores and rendezvous wait** (the developer, 2026-12-27): what is native in LabVIEW goes first, and the OVIs of `ovi.lib` begin when the native functions are done. The same holds for what the next items
     have of VIs of `vi.lib`. **Next: item 2, its native functions.**
  2. Map and Set, and what is left of Variant (Data Type Parsing).
     *2026-12-31: nothing native is left of Variant: Data Type Parsing's 23 are VIs of `vi.lib` and wait. Map and Set measured, [DT-179](05-decisions.md#dt-179) decided, and their tree, order and flat form built in the runtime library.
     The same day, the types, the functions, the constants and the indexed tunnel in the core: 2.7 µs to insert a number and 0.8 to look it up, on wasmtime, against LabVIEW's 1.6 and 0.25.
     The same day too, the editor's Block Diagram: palettes, functions, wire, constants, types by dropping and menus; looking up went from 0.67 to 0.58 µs.
     And its Front Panel: the controls and indicators Map and Set, as LabVIEW's, which nobody types into. A default with something inside works in a subOVI and in a global, a path's and a variant's too, which were wrong.
     **Done, but for what DT-179 lists in "What is left".***
  3. The user dialogs: One, Two and Three Button Dialog, Prompt User for Input, Display Message to User.
     *The native ones, One and Two Button Dialog, done on 2026-12-30 ([DT-176](05-decisions.md#dt-176)), ahead of item 2 because the developer asked for them. Three Button Dialog (a VI of `vi.lib`, measured the same day) and the two
     Express VIs (not measured) wait, as the semaphores do.*
  4. References: Invoke Node, Open/Close Reference, Static OVI Reference, Call By Reference, asynchronous calls; recursion and shared clones.
     *2026-12-31: recursion and shared clones, measured and built in the core and in OVI Properties ([DT-180](05-decisions.md#dt-180)); not debugged inside. The same day, Static OVI Reference, Open and
     Close Reference and Call By Reference in the core ([DT-181](05-decisions.md#dt-181)), measured but for what it lists; and then in the editor. Read again as an adversary at the end of the day: eight faults mended, one of them in every beta since 0.10.0 ([DT-180](05-decisions.md#dt-180)'s amendment). Then the asynchronous calls, Start and Wait On, measured and built in the core and in the editor ([DT-182](05-decisions.md#dt-182)). And the scheduler's protocol gone over whole, mended and checked in every order ([DT-183](05-decisions.md#dt-183)). **Next: the Invoke Node**, of which nothing is measured.*
     *The night of that day, the Invoke Node in the core ([DT-184](05-decisions.md#dt-184)): Run OVI, Control Value:Set and Get, and the two Reinitialize; and then in the editor. Abort OVI, on 2027-01-02 ([DT-189](05-decisions.md#dt-189)).*
  5. The Event Structure's stage B: dynamic registration and user events.
     *2027-01-01: measured at run time and built in the core ([DT-185](05-decisions.md#dt-185)): the six functions, and the Event Structure's registration terminal. Its editor, measured and built on 2027-01-02. **Next: the developer goes over phase 2's decisions; only the lessons of Core 1 and 2 are left of it, put off by them.**
  6. The panel controls: Listbox, Multicolumn Listbox, Table, Tree, Tab Control. *Done on 2026-12-31 (DT-186 to DT-188).*
  7. Core 2's lessons 1 to 3 tried in Solder. *Put off by the developer on 2026-12-31, with Core 1's.*
  *What was left of phase 2 (item 5, and Abort OVI of item 4) goes out together in 0.27.1-beta (the developer, 2027-01-02), with what the developer decided on going over the phase: the owner of a queue, a notifier
  and a user event ([DT-190](05-decisions.md#dt-190)), the label of a constant, the dialog of an aborted OVI, and Value of a Table in a Property Node with more rows. Abort OVI and the label were tried by hand in the editor that day.*
  **Next: libraries and classes (2b).**

  The primitives of other phases (files, TCP and UDP, the Waveform and Complex types) stay in theirs: classes need none of them. A real test bench as a milestone was proposed and put off: none is available before February 2027.
- **Alongside, since it runs by itself:** the 72 hours of DT-145's step 10. *The run of 0.18.0 ended on 2026-12-25 whole: 202,699 heartbeats, no process gone, memory with swap level or lower in all five (page 192 → 188 MB), closed in
  0.6 s with nothing left. Its gaps, up to 6 h, are of the two nights when the computer ran out of memory; so it is not proof of 72 h without a stop. The run of 0.26.0 ended on 2026-12-28 whole: 72.01 h, 258,939 heartbeats, worst gap 1,024 ms,
  no process's memory higher at the end than at the start, closed in 0.9 s with nothing left.*
- **After phase 1, not before:** the editor on the Rust host, the debugger's imports in Rust, the loop with unwired error outs (step 8 below), the look of an
  application's window, an application built for another system.

**The steps of DT-136 (decided by the developer on 2026-12-19, amended on 2026-12-21), done up to the fifth; what is left of them waits, as said above:**

1. **The dialog shown behind the Block Diagram**, released in 0.17.0-beta (phase 0's step 3b, "(d)"): measure which
   window LabVIEW brings forward, fix it with a test, release 0.17.1-beta.
   *2026-12-19: measured (labview-captures/reports/2026-12-19-error-dialog-window.md: the dialog is a window of its
   own, centred on the work area, modal; the automatic one raises the Block Diagram; closing it is Stop, or Continue
   for Simple Error Handler) and built as [DT-137](05-decisions.md#dt-137) (`editor/electron/run-error-dialogs.ts`,
   `editor/src/run-error-dialog/`), tests in `test/editor/run-error-dialogs.test.mjs`, shown failing with the raise,
   the disabling and the closing answer removed. Tried under Xvfb on both engines, floating and docked, by three Mistral
   workers (`.claude/mistral/runs/2026-12-19-dt137-*`), which found two faults fixed the same day: a docked Block
   Diagram tab behind the panel's was not raised, and a dialog that followed Simple Error Handler's opened before its
   window closed and was left below the panel. **Step 1 done 2026-12-19; released as 0.17.1-beta on
   2026-12-20.***
2. **DT-135 step 4.3**, `core/compiler` to TypeScript ("TypeScript, erasable, with no build" in §4). No feature touches
   `core/compiler` meanwhile. *Done 2026-12-20: every file `.ts` and strict, the `.wat` of every OVI unchanged; DT-134's
   messages moved to step 4.4, with their ends in `core/runtime` (DT-135 §4).*
3. **The bridged imports an application needs, answered in Rust** (DT-136, amendment of 2026-12-21; phase 0's steps
   after 3b, unparked; "primero quitamos los puentes"): the error dialogs, the file requests, the Property Node and the
   panel's draw, and Call Library through DT-134's in-process executor, its computing moved into the module. Each keeps
   its JavaScript as the browser's host. Done when a built application needs no JavaScript for any import its OVIs
   use, and the targets of DT-134 ("Targets for removing the bridges", 2026-12-21) hold.
   *2026-12-21: started with the measurements DT-134's amendment of 2026-12-18 asks for before the host is built.
   Eleven imports are still bridged (`node scripts/engine-coverage.mjs`): `io.call_library`, `io.file_request`,
   `io.property_node`, `io.panel_draw`, `tiempo.error_automatico`, `tiempo.dialogo_error` and the five of `dep`.
   On Linux (DT-134, "Measured on Linux"): a call in another process costs what one in another thread does (17–23 µs
   against 18–21 µs), while today's path through JavaScript costs ≈ 200 µs inside a Run, with spikes of milliseconds;
   the `lvrt` bridge works in a plain Rust executable. The same day on Windows in the VM: a named pipe costs 56–70 µs,
   10–20 µs over a hop between threads, and the bridge works there too (DT-134, "Measured on Windows"); an Electron
   `utilityProcess` always reports its end by `exit`, a kill as code 0. The targets of the step accepted by the
   developer (DT-134, "Targets for removing the bridges"). The host's design accepted the same day (DT-134,
   amendment of 2026-12-21), after measuring in LabVIEW that a VISA wire gives a library a real session. The order of steps 3–6 amended the same day (DT-136, amendment of 2026-12-21): the host
   waits until after the Event Structure. The error dialogs were moved inside the module on 2026-12-21 (DT-141: one import `io.dialog_request`, contract version 4; the message composed by the runtime library equals the editor's, code by code). The file functions' disk requests were answered in Rust on wasmtime on 2026-12-21 (DT-142: the questions to the user are their own import, `io.file_dialog_request`; contract version 5; a Run's files left open are closed by the engine). The Property Node, the panel's state and Call Library moved inside the module on 2026-12-21 ([DT-143](05-decisions.md#dt-143), [DT-144](05-decisions.md#dt-144); contract version 6; `io.property_node`, `io.panel_draw` and `io.call_library` gone, `io.library_request` answered in Rust). The targets, by `scripts/bridge-targets.mjs` on Linux: a call's median ≈ 21 µs and p99.9 under 160 µs, met; 10 000 Value writes ≈ 24 ms, met; "no call over 1 ms" missed by 0 to 6 calls in 98 000, the garbage collector of the JavaScript that drives the Run, so it waits for 1b's driver in Rust; Windows not measured. Still bridged: the two imports that ask the user, by design, and the debugger's. **Step 3 done 2026-12-21, but for those two points.***
4. **The Application Builder's basics (1b), before 2026-12-31** (the developer's date): the Solder Runtime's executable
   (DT-103) with its Run driver in Rust and its window, the build specification, the packages, with everything an
   application needs (a first build refusing files, the Property Node or the dialogs was turned down). Its scope is
   decided in 1b's own DT, proposed to the developer first; if it does not fit before the 31st, the developer is told
   that day. *2026-12-21: decided with the developer, whole, in
   [DT-145](05-decisions.md#dt-145), whose "Order" has ten steps. Step 1 done 2026-12-22: the debugger's hooks made
   wasmtime slow to compile large diagrams (2000 additions: over 20 s before, 1 s now, 24 ms in an application). Step 2 done the same day: the
   system's web engine draws the panel on Ubuntu and Windows, refuses every way out tried, and comes back when killed.
   Step 3 done the same day: the Rust host
   (`native/solder-engine/src/run_host`) passes the core's and the end-to-end tests, a pass of its own in `npm test`.
   Step 4 built the same day, whole on Windows: the Run opens its screen, which draws the panel with the editor's code and
   may die without stopping it. Step 5 done on Linux the same day: an
   application's libraries run in a process of their own (`native/solder-library-host`), ≈ 25 µs a call. Step 6, `solder build`, done on Linux the same day
   and the window compiled for Ubuntu 24.04 and 26.04. Step 8, Windows, done in the virtual
   machine the same day. Step 9 done the same day: Build Specifications ▸ New ▸ Application (EXE) in the project, with its Properties dialog,
   Build, Run and Explore. Released as 0.18.0-beta on 2026-12-22, on trial, before step 10. **Next: the 72 hours of step 10.***
5. **The Event Structure, stage A** (phase 2, step 2, brought forward): measured in LabVIEW first (run-time, look, the
   Edit Events dialog), an architecture DT for how an event reaches the waiting structure, then static panel events,
   Value Change, Timeout, the event data node and the Edit Events dialog. Milestone: a producer/consumer with events,
   built in Solder and in LabVIEW. Then Variant (phase 2, step 3); stage B (dynamic registration, user events) after
   the references (phase 2, step 5).
   *2026-12-22: measured in LabVIEW for Linux (three reports), and decided with the developer, choice by choice, in
   [DT-146](05-decisions.md#dt-146). **Its core is built the same day**: format 15, the queues of events in the runtime library, the
   inbox that keeps every operation in order, the panel's lock, Value Change and Timeout, on V8, on wasmtime with both hosts and in a
   built application. **Its editor too**: palette, drawing, event data node, menus, the Edit Events dialog, the page's side of the lock, a
   value typed again and a latch nobody read; tried by hand in the editor.
   **The mouse's and the keyboard's events too**, on a control, the pane and the OVI, measured first and tried by hand in the editor.
   **Panel Close? too**, the first filter event, in the editor and in a built application, tried by hand in both; the lock, the mouse
   and the keyboard were tried in a built application's window as well.
   **The milestone too:** `examples/burst-bench`, a producer/consumer with events, gives the same in Solder and in LabVIEW for Linux.
   **Stage A is done. Left:** when contract 8 is released, its folder in `test/fixtures/applications`; next in the phase, Variant.*
   *2026-12-23: **Variant begun**, measured in LabVIEW for Linux (six reports) and decided in [DT-147](05-decisions.md#dt-147). Its base is in the
   core: the type, To Variant, Variant To Data, the constant, the panel's values and the three attribute functions. The attributes are a tree that is shared (2026-12-24). Select, Equal? and the
   events of controls of different types take them (2026-12-24). The Block Diagram draws them (2026-12-24). So does the Front Panel (2026-12-24). `examples/settings-bench`, a producer/consumer with variants, gives the same in Solder and in LabVIEW for Linux (2026-12-24): **the basic variant is complete**.*
   **After the App Builder's first version, not to be forgotten** (the developer, 2026-12-22): **the editor runs its OVIs on
   the Rust host with wasmtime** ([DT-145](05-decisions.md#dt-145) §8, its step 7). Needs first: the debugger's imports
   answered in Rust (stops, steps, Highlight Execution, probes: the first half of item 6), and an OVI's state kept between
   Runs without copying its memory. Done when the editor's wasmtime Runs, debugged or not, go on that host. **And before
   the first version is released: the editor tried by hand** (opening, editing, running, debugging, charts, dialogs).
   **After every step of DT-145** (the developer, 2026-12-22: "apúntalo después de todas las fases, en plan tamaño y posición
   etc"): **how an application's window looks is configured**: its size, its position and the rest (title, whether it can be
   resized, scroll bars). LabVIEW keeps these in VI Properties; which pages and options they are is measured first. Today the
   window takes the size saved with the OVI's Front Panel, or 640 × 480, and the system places it.
   **Also after every step of DT-145** (the developer, 2026-12-22): **an application built for another system**, a Windows one from Linux
   and the reverse. The module and the panel are the same everywhere; what changes is which of Solder's programs, already compiled, go in the
   folder. To be decided then: whether the installer carries both systems' programs or they are added apart; what is said of a
   library that has no file for the other system; how a program for Linux keeps its execute permission when it is built on Windows. It is still tried on the other system.
6. **What an application does not need, after the Event Structure:** the debugger's imports answered in Rust, and the
   foreign library host of DT-134 (the isolation; until then a faulting library ends every Run, as today). *The host was
   brought forward to step 4 on 2026-12-21 (DT-145 §3).*
7. Stacked shift registers and the rest of phase 1 go in as each release's something new (DT-129).
8. **A loop with unwired error outs is slow** (found on 2026-12-24; the developer: a task of its own, not mixed with Variant). Two nodes or more
   in a loop whose `error out` is not wired cost ≈ 60 µs a turn on V8 and ≈ 200 on wasmtime, against 1.4 and 2.7 with the errors wired in a
   chain, or automatic error handling off. The results are right. As each of them may stop to ask (Continue or Stop), the compiler takes them for
   nodes that wait (`esLargo`, compile-ovi.ts) and makes the loop's body a subplan, whose clumps are started and joined at every turn. **Idea:** the body runs
   straight on and parks only when there is an error. **Measured first in LabVIEW:** with the error dialog open, do the other branches of the same
   loop go on or wait? Done when such a loop takes no more than twice what it takes with its errors wired.

**Cosmetic list for the next MINOR** (the rule of 2026-11-20 in §0: a purely cosmetic fault is fixed before each MINOR;
one that may come from the architecture is diagnosed first, since later work builds on it):

- **A wire changes its look along its length** (reported by the developer on 2026-12-10, "algo que no me gusta nada"):
  the short stretch next to a terminal or a tunnel, and the stretch after a bend, are drawn unlike the rest of the same
  wire: on an array wire the dots and the dashes change pattern, and on a numeric wire one stretch is darker and thinner
  and the next lighter and wider (local captures, never committed: `labview-captures/solder-faults/2026-12-10-wire-look-tunnel.png`,
  `-bend.png`). Unverified guess: the wire is drawn as separate segments, some on whole pixels and some across a half
  pixel (anti-aliased, hence lighter and wider), or each segment restarts its dash pattern. Diagnose first (it may be
  how wires are built, `diagram-view.mjs` and `wire-tree.mjs`), comparing with the same wires in LabVIEW, then fix.
  *Done on 2026-12-10: measured (reports/2026-12-10-wire-look.md: LabVIEW draws a scalar as one pixel row and a 1D
  array as two, unchanged along the wire); the cause was Solder's points at mixed sub-pixel positions with a 1.33 px
  stroke and no crispEdges. Wires are now snapped to whole pixels when drawn (`wire-pixels.mjs`), 1 px for a scalar.
  Debt: terminals' stored coordinates stay fractional; snapped at drawing only. Not changed: broken wires, hover tips,
  the wire being pulled.*
- **Wires route badly when a node is moved** (reported by the developer on 2026-12-10, to be reviewed "como lo hace
  LabVIEW" together with the item above). Moving the Add of x + y down and to the right left its three wires in long
  detours that loop back to the left of the terminals, overlap each other and run together into the node's inputs;
  even before the move, the output wire has a small jog right after the Add's terminal (local captures, never
  committed: `labview-captures/solder-faults/2026-12-10-wire-route-before.png`, `-after-move.png`). Measure in LabVIEW
  how a wire's bends are kept or redone when one end moves (which segment stretches, when the route is recomputed,
  how branches into one node are spread) before touching the router; likely the same design question as the item above.
  *Done on 2026-12-10: measured (reports/2026-12-10-wire-move.md) and built (`wire-reroute.mjs`): bends kept while
  valid, a bend behind its source or past its sink redone, a backward wire goes round the sink's node 5 px outside it,
  checked on every step of a drag and stored. Not done: the Add's lower input entered by a vertical; the midpoint jog;
  new wires still use the old backward default (`codosPorDefecto`, which knows no node box); a hand-drawn Add → Add
  wire bent near the sink, against the 7 px after the source measured for a control: to measure per source kind.*
- **Selecting a tunnel or a shift register** (reported by the developer on 2026-12-10: only a marquee selected them).
  *Done on 2026-12-10: measured (reports/2026-12-10-tunnel-select.md) and built (`border-node-zone.mjs`): the box selects
  (a shift register's two terminals together), the wire starts only from the measured zones. Not done: the left shift
  register terminal's resize handles.*

0. **Close what is half done.**
   1. Type definitions, stage (a3): Save names the file and moves the links; saving an OVI whose definition is
      untitled asks first; closing the editor asks Save / Defer Decision / Cancel (detail in "The language's everyday
      types" step 3 below).
      *Done on 2026-11-23. Naming, moving the links and Defer Decision had come with (a2); (a3) brought the question
      before saving an OVI that follows an untitled definition ('"Untitled 1" refers to new, unsaved files…', Yes /
      Cancel; `editor/electron/unsaved-files.mjs`), each definition named in "Name the Control (Control N)", then the OVI
      saved with its links relative to its file; the same for an OVI closed with Defer Decision
      (`relinkTypeDefinitionText`). Before, the `.ovi` was written with the untitled key, a link to nothing. Tests:
      test/editor/unsaved-definitions.test.mjs (shown to fail with the call removed). Tried under Xvfb
      (reports/2026-11-23-typedef-save-editor-try.md): both Cancel paths write nothing, the OVI is not modified after
      saving. Found and not done: the box's Yes / Cancel show as the system's translated labels ("Sí", "Cancelar") on
      a Spanish desktop, as the project's same box does (LabVIEW: English); a cluster linked by Make Type Def. accepts
      new elements on the panel that its untitled definition never gets (what LabVIEW allows on a linked instance is
      to be measured with stage b); closing a caller with an unsaved definition still asks the plain Close dialog,
      not LabVIEW's Save - All / Don't Save - All with the affected items (Q5 of reports/2026-11-22-typedef-from-constants.md).*
   2. Type definitions, stage (b): the instances' menus (Open, Disconnect from, Auto-Update from, Review and Update
      from Type Def.) and Apply Changes updating the open OVIs.
      *Done on 2026-11-23. Measured first (reports/2026-11-23-typedef-instances.md). Core:
      `core/model/type-definition-follow.mjs` (each instance matches, updates, waits for a review or does not match;
      LabVIEW's words), format version 9 for the link's `"auto-update": false`. Editor: Disconnect from Type Def. with its
      question; Auto-Update from Type Def.; the instances follow when the OVI opens (not modified) and on File ▸ Apply
      Changes (enabled only for a change beyond default values), and only recheck on Save, which breaks the ones that
      differ; what OVIs read of an open definition is its published text (`type-definition-publishing.mjs`); a dropped
      object lands outside a linked cluster; Reorder Controls In Cluster... greyed while linked; the instance left behind
      is a Front Panel error with its second line. Tried under Xvfb (reports/2026-11-23-typedef-b-editor-try.md): Apply,
      Save without Apply, opening after the `.octl` changed on disk, Auto-Update and Disconnect as LabVIEW. Not done or
      found: the Review and Update window (stage c); Apply Changes after a default-only change not tried (no way to edit
      an element's value, below); an element's Cut/Delete lock and greyed Representation have no element selection to
      act on; Create ▸ Indicator on a linked terminal gives an unlinked indicator (LabVIEW's not measured); an open OVI's
      callers read its text from before it followed; closing an OVI with an unsaved definition still asks two plain
      Close dialogs (LabVIEW: one, Save - All / Don't Save - All); matching renamed elements unmeasured.*
   2b. **Editing a panel cluster's elements** (found trying stage b): an element of a cluster cannot be selected,
      clicked or typed into, on the panel or in the control editor, and the control editor has no Controls palette on a
      right click, so a type definition's contents cannot be edited in Solder. Measure in LabVIEW what selecting and
      editing an element does (value, label, menu, Delete, the palette inside a cluster), then build it.
      *Done on 2026-11-23. Measured (reports/2026-11-23-cluster-elements.md), decided as DT-106 (the panel edits a
      cluster unfolded: each element a panel object `inside` its cluster, folded back after each edit;
      `editor/src/front-panel/cluster-unfolding.mjs`, `cluster-elements.mjs`, `editor/src/window/panel-graphs.mjs`) and
      built: an element is selected alone, operated (arrows, Boolean, typed value, which do not mark the OVI modified),
      deleted, cut, copied and pasted (in the cluster under the mouse, last), nudged, dragged within, out (a free control
      with its terminal) and in (last, label made unique), clipped at the frame; the Controls palette on a right click
      in a cluster's interior and on the control editor's background; the control editor's Edit menu; an `.octl` keeps
      its cluster's size (optional `w`, `h`). Tried under Xvfb (reports/2026-11-23-cluster-elements-editor-try.md); its
      four faults fixed after (an interior click selected the cluster, the empty Edit menu, the lost size, Ctrl+S
      stacking the save question). Not done or unmeasured: resize zones on hover without selection; Shift+arrow's
      distance; Ctrl+V with an element selected pastes (LabVIEW ignored it); Ctrl+drag copies nothing; an element of a
      linked cluster cannot be dragged out; Ctrl+A selects a cluster with its elements; a resize enables Apply Changes;
      a Boolean element's handles overlap.*
   3. The cosmetic list for the MINOR (Old School's enum field 6 px wide, the docked diagram shown 11–15 ms before its
      panel, a linked constant's corner triangle, Find ▸ and Description/Tip... in the linked menus, the footer's
      Application Instance) and the controls resized by analogy, measured.
      *Done on 2026-11-24. Measured (reports/2026-11-24-typedef-mark-and-footer.md, -control-resizing-2.md, -3.md) and
      built: the linked constant's corner triangle (8 px legs, #464646; a linked control's terminal black, the panel
      object none; `block-diagram/type-definition-mark.mjs`); Find ▸ and Description and Tip... where LabVIEW puts them
      in the linked menus (new inventory rows `find`, `description-and-tip-linked`, swapped by `type-definition-menus.mjs`);
      the Application Instance box only in a project, sized to its text, black border, the strip 16 px, its right-click
      menu of two rows (`common/application-instance-menu.mjs`; Main Application Instance not built); Old School's enum
      field inside its box; docked, a new OVI's Block Diagram only marked shown (`PageWindow.showBehind`). Resizing: the
      Enum, Text Ring, Menu Ring and DAQ names both ways with LabVIEW's narrowest; Booleans to 5 × 5; the error cluster
      to 13 × 13; graphs to 99 × 55 (XY 97 × 55); the file refnum not resizable; a taller enum or ring keeps its arrows,
      a taller VISA or DAQ name its dropdown arrow centred. Tried under Xvfb (reports/2026-11-24-cosmetic-try-editor.md),
      which found the footer box 15 px tall (fixed). Not done or unverified: a strict instance's mark; a long project
      name in the box; the Menu Ring's arrow height rule; text wrapping in a taller enum; a small Round LED's 4
      handles; other refnums; Change to Shared Variable Node in the numeric constant's menu, absent from LabVIEW's of
      2026-11-22; docked, checked by DOM visibility only.*
   3c. **New controls the LabVIEW way** (DT-107, asked by the developer on 2026-11-25 before the release): My
      Computer's and a virtual folder's New ▸ Type Definition, File ▸ New... ▸ Other Files ▸ Custom Control and Type
      Definition (Add to project), Edit ▸ Customize Control... and Advanced ▸ Customize..., the `.octl` of zero or more
      objects (format 10), and placing an `.octl` with Select a Control... and by dragging it from the project.
      *Done on 2026-11-25. Measured (reports/2026-11-25-project-new-type-definition.md, -new-custom-control.md,
      -empty-and-multi-control.md, -placing-a-control.md) and built: format 10 (`core/model/type-definition.mjs`, a
      version 9 file still opens); `editor/electron/new-controls.mjs` (an empty editor per way in, its title and
      asterisk, 1092 × 697, the +49, +30 cascade); the project's New ▸ Type Definition with its item and icon; the New
      dialog's Other Files and Add to project; Customize Control... and Advanced ▸ Customize...; Select a Control...,
      Select an OVI... of a type definition on the diagram, and dragging an `.octl` from the tree
      (`front-panel/chosen-control.mjs`, `window/chosen-constant.mjs`, `common/dropped-file.mjs`). Tried under Xvfb
      (reports/2026-11-25-new-controls-editor-try.md, -placing-editor-try.md), which found a missing import that broke
      every control editor (fixed, with a test). Not done or unverified: Add to project from an OVI of the project
      (greyed, LabVIEW unmeasured); the first editor's place; the drop's exact offset; a file of 0 or 2 objects dragged
      shows the copy cursor (LabVIEW the "no" one); the label left in edit mode after placing; instances of a definition
      edited to 0 or 2 objects are reported as missing.*
   4. Release 0.15.0-beta.
      *Done on 2026-11-26. Version set in `package.json` and the CHANGELOG on 2026-11-25; tagged `v0.15.0-beta` on
      `main` with the docked control editor's fix, tests green (1930), published as a pre-release with the packages,
      the DAQ add-on and `latest.yml` / `latest-linux.yml` (the AppImage's blockmap is embedded in it).*
0b. **One engine in Rust (DT-113, decided 2026-11-28), next:** stage 0, wasmtime inside Node running every OVI with
   its host functions bridged to today's JavaScript, an engine switch, the core's tests on both engines and a
   performance comparison with LabVIEW. From then on, the host code of anything new is Rust only, and the old families
   are ported alongside the phases below until no bridge is left.
   *2026-11-28, on `feature/rust-engine` (DT-114): stage 0 done in Node, not yet in the editor. `native/solder-engine`
   (wasmtime 48 LTS) linked into `solder-io-node`; every one of the 96 imports bridged on the calling thread
   (`core/runtime/engines.mjs`, `ejecutar`'s `engine`, `SOLDER_ENGINE`); `npm test` runs the core, end-to-end and native
   tests again on wasmtime (823, green twice in a row); `scripts/engine-coverage.mjs` (0 of 96 imports native, 1 of 6
   pieces of a Run: the scheduler, already WebAssembly); `scripts/engine-benchmark.mjs` against
   reports/2026-11-28-engine-benchmark-labview.md. The same day the editor's switch (`SOLDER_ENGINE=wasmtime` or
   `--engine=wasmtime`): the runtime reaches memory through `core/runtime/memory-access.mjs`, by calls in Electron; a
   window's Runs go to an engine session of the I/O process (`editor/electron/engine-session.mjs`) with its own pool of
   Node workers; `npm test` runs the OVI tests a third time by calls (826); tried under Xvfb
   (reports/2026-11-28-engine-editor-try.md: Temperature Monitor ends on the same average as on V8, Stop, Abort and Run
   again). Release numbers (ms, best of 5; V8 / wasmtime in Node / wasmtime by calls as in the editor): compute loop
   22 / 48 / 40, strings and arrays 571 / 738 / 863, Value writes 114 / 173 / 253, chart updates 15 / 17.5 / 20;
   LabVIEW in the VM 87–110, 42–59, 520–640 (panel closed), 23–37. Not done: Windows' addon built from this branch;
   wasmtime as the editor's default (stage 1, DT-114 amendment: when it equals V8 in the four programs).
   **From now on every step that brings something new ports one bridged family too (DT-114, amendment of
   2026-11-28): the one it touches, else the clocks, `cad`, the Property Node, `arr`, `pth`, files and VISA, `math`.
   A family that needs no operating system goes into `native/solder-pure`, which also compiles to WebAssembly, and
   reaches the module's memory through one trait (DT-115, 2026-11-29).***
   ***Amended 2026-12-03 (DT-120): what a computer just computes —`math`, `cad`, `arr`, `pth`— is not ported to Rust
   but moved inside the module, in WebAssembly; only hardware, the computer (files, clocks, the store of globals) and
   the user (dialogs, debugger, panel) stay imports, answered in Rust. The week from 2026-12-03 is devoted to this.***
   *2026-12-03: `arr` inside the module, by hand (`core/compiler/array-functions.mjs`); Sort 1D Array's U32/U64 and
   NaN order fixed as measured (reports/2026-12-03-sort-1d-array-edges.md). The runtime library (DT-121): Rust in
   `native/solder-library`, built to wasm32 by `scripts/build-library.mjs`, joined by `core/compiler/library-join.mjs`;
   `pth` moved into it. `node scripts/engine-coverage.mjs`: 22 of 99 off JavaScript (16 inside the module). Found and
   fixed the same day (DT-122): I64 and U64 values lost their digits past 2⁵³ on the panel, in constants and in files;
   they are BigInts outside the module now. `math` inside the module, correctly rounded (DT-123): CORE-MATH's C
   compiled into the library with wasi-sdk; only `random` stays an import. `engine-coverage`: 50 of 98 off JavaScript
   (44 inside). `cad`, first group: the string functions on bytes alone (subset, replace, search and replace, case,
   reverse, rotate, trim, comparison) in the library, `native/solder-library/src/string_exports.rs`; Search and Replace's
   offset past comes back in a cell instead of `extra`. Then number to text and back (`number_exports.rs`, the
   exact decimal digits in `decimal.rs` without `core::fmt`, whose `dyn Write` would need the library's table joined);
   the system's decimal separator is a datum of the Run in the scheduler's header. The integer readers read exactly
   (`read_integer`, measured rules, DT-122 §4).
   2026-12-04: the spreadsheet strings inside the module: LabVIEW's format strings parsed and one specifier applied in
   `native/solder-library/src/format.rs` (for Format Into String next), Array To Spreadsheet String and Spreadsheet
   String To Array in `spreadsheet.rs` and `spreadsheet_exports.rs`, the end of line from the scheduler's header;
   `test/core/spreadsheet-library.test.mjs` checks them against `spreadsheet.mjs` on both engines (3300 random cases
   each in the long hunt; three planted faults caught). `engine-coverage`: 73 of 98 off JavaScript (67 inside). Not
   done: a width counts bytes where JavaScript counted UTF-16 units (non-ASCII widths unverified in LabVIEW); %t and
   %T trap the Run where JavaScript threw.
   The same day, Write and Read Delimited Spreadsheet's text inside: the library writes Write's text into a cell of the
   node (`delimited_text`, which also gives the data's element type for the error's source) and the import only writes
   the file; Read's import reads the file and its rows as LabVIEW's steps do (rows, offset, max characters, the mark,
   EOF?) into a 1D array of strings, and the library makes all rows and the first row of them
   (`delimited_rows_to_array`). The JavaScript arrays of the spreadsheet functions left `runtime.mjs`; `spreadsheet.mjs`
   keeps the row stepping and is the tests' reference for the rest. Four planted faults caught; the one about every
   integer type formatted as I64 needed a new test (a negative I8 in %x, unverified in LabVIEW). Found and not fixed:
   two timing tests on the virtual host failed once each under the whole suite's load and never alone or in 12
   parallel runs (`stackless.test.mjs` "debugging turned on in the middle of a loop", `reference-traces.test.mjs`
   "two loops whose waits end together"); Read's mark counts UTF-16 units of the decoded file, not bytes (unverified
   with non-ASCII files). Next in `cad`: Format Into String and Scan From String.*
   *2026-12-04, the two timing tests diagnosed and fixed. The debugger's test called `activar` on a 20 ms timer that
   under load fired before the Run was connected (the editor already waits for `alConectar`): it now turns debugging on
   and off at the loop's yields. The traces' was a fault of the virtual host: a loop's budget was timed by the real
   clock, so a stall moved where a loop yielded and flipped two tied waits; DT-124 times it by each clump's own
   iterations there (`core/compiler/loop-budget.mjs`, taken out of `pool-scheduler.mjs`). Both tests passed 15 of 15
   under 56 CPU burners on V8, wasmtime and wasmtime by calls; the long property hunt (2000 diagrams) passed.*
   *2026-12-04, Format Into String and Scan From String inside the module: `native/solder-library/src/format_into.rs`
   (which row each specifier takes, the default format, the text), `scan.rs`, and `format_exports.rs` over the row
   records; the error cluster and its source in `error_out.rs`, the call chain written by the compiler as a table
   (`core/compiler/call-chain.mjs`, `HEADER.callChain`). `cad` has no import left; `engine-coverage`: 75 of 98 off
   JavaScript (69 inside). `test/core/format-library.test.mjs` checks both against `format-string.mjs` on both engines
   (600 random cases, half of them scans reading back what the format wrote, and fixed ones; four planted faults
   caught, one only after the fixed cases were added). Found and fixed on the way: on wasmtime a pool's coordinator did
   not see the memory a thread grew (its size cell followed only its own instance), so the automatic error dialog read
   past its view; the memory now asks its size at each access while a pool runs (`test/core/pool-runtime.test.mjs`).
   Found and not fixed: Scan From String reads a number through a double, so an I64 or U64 past 2⁵³ loses digits (to be
   measured, as DT-122 did for Number/String Conversion); a set beginning with `]` is a literal `]` here, where
   JavaScript's regular expression read it otherwise (unverified in LabVIEW); widths count bytes; %t and %T trap.
   Next: the clocks, the debugger and the files answered in Rust, then the pieces of a Run.*
   *2026-12-04, `math.random` inside the module: a SplitMix64 generator emitted by the compiler
   (`core/compiler/numeric-functions.mjs` `random_number`), its state an I64 of the scheduler's header
   (`HEADER.randomState`, the header now 136 bytes and LIBRARY_BASE 280) seeded by the host from the computer's entropy,
   or by `randomSeed` in a test; taken with one `i64.atomic.rmw.add`, so two threads never share a number.
   `test/core/random-number.test.mjs` pins it against SplitMix64's definition on both engines. Not LabVIEW's sequence,
   which is not known. Then the files inside the module (DT-125): each file function is a `file_<name>_begin` and
   `file_<name>_step` of the runtime library (`file_record.rs`, `file_common.rs`, `file_size_close.rs`,
   `file_open_delete.rs`, `file_text.rs`, `file_delimited.rs`, `file_dialog.rs`) over a request record of the node;
   between steps the clump parks on `io.file_request`, which `core/runtime/file-requests.mjs` answers through `io` and
   the dialogs. `core/runtime/file-io.mjs` is gone; Read Delimited Spreadsheet's rows are read on bytes
   (`delimited_rows.rs`, its measured cases moved from `spreadsheet.test.mjs` to Rust). The existing file tests pin
   the behaviour (seven planted faults; two were not caught, an integer instance in Write Delimited's source and Get
   File Size's Not A Refnum on a closed refnum, and gained an assertion each). `engine-coverage`: 85 of 99 off
   JavaScript (79 inside). Not done: `io.file_request` is still answered by JavaScript on wasmtime (the disk itself is
   the addon's Rust); a native import that parks comes with the pieces of a Run. Read Delimited's mark counts bytes
   where JavaScript counted UTF-16 units (unverified with non-ASCII files). Next: VISA, the Property Node, Call
   Library Function, the dialogs and the debugger, then the pieces of a Run.*
   ***Amended 2026-12-08 (DT-126): six build targets (WebApp and its single HTML file, PWA, Desktop, Desktop + web
   server, Android, Embedded), three engines (the browser's, wasmtime, WAMR) and two hosts (JavaScript, Rust) under one
   contract. The browser's engine stays for good: the JavaScript host is not dropped when no bridge is left. The order
   of what is left in 0b becomes:***
   1. **The host contract:** `HOST_IMPORTS` versioned, each import with its capability; a target profile (threads,
      capabilities, memory's maximum) read by the compiler; the contract test over both hosts (DT-126 §4, §5).
      *2026-12-08: the contract done. `HOST_CONTRACT_VERSION` and `CAPABILITIES` in `core/compiler/host-imports.mjs`,
      each import with its capability; the compiler stamps the version into a custom section (`solder.host_contract`,
      the encoder's `seccionesPropias`); `core/runtime/host-contract.mjs` checks it before every Run, and
      `answerContract` checks the JavaScript host's imports at every Run and on every pool thread (answered, or of a
      capability declared absent, then stopping the Run with the reason; nothing outside the contract). The Rust host
      keeps the same number (`solder_engine::HOST_CONTRACT_VERSION`, `engineHostContract()`), checked when the addon
      loads. `test/core/host-contract.test.mjs` (10 tests; removing the version check or one JavaScript import makes
      them fail). Not done: the target profile read by the compiler, left for the first target other than the desktop,
      since with one target it would decide nothing; every module still imports all 19 functions (pruning them by
      profile comes with it).*
      *2026-12-08, item 2 amended in DT-126 §6: only the panel walk and the controls written into the panel move inside;
      the turn driver, the pool coordinator and the state between Runs are the host's by nature
      (`scripts/engine-coverage.mjs` counts them as "host"). The panel's outbox done: `core/compiler/panel-outbox.mjs`
      emits `panel_outbox`, `core/runtime/panel-outbox-reader.mjs` reads it in one read; `test/core/panel-outbox.test.mjs`
      (a chart past its history, a value written twice, strings, 2D arrays, U64, Booleans and paths, on both engines;
      three planted faults caught). A pass over the panel that traps (a Run killed, DT-114 §5) now ends the Run instead
      of escaping from the pool's timer. Benchmark (best of 5, ms; V8 / wasmtime / wasmtime by calls): chart updates
      13.3 / 16.2 / 15.5 (were 14.6 / 22.2 / 19.2); Value writes 154 / 599 / 884 (were 117 / 498 / 701), worse, since every
      Value write walks the panel and the walk is now a call into the module: fixed by the Property Node's Value computed
      inside the module, next after the inbox. Next: the controls' inbox (syncControls, Latches, controls written by
      the diagram).*
      *2026-12-08, the Property Node's Value inside the module, brought forward by the developer ("esos tiempos de
      599ms me parecen inadmisibles… nuestra punta de lanza va a ser wasmtime"): `core/compiler/nodes/property-node-value.mjs`
      compiles a node of Value rows alone as a Local Variable; a write waits for the drawing through `io.panel_draw`
      only when a window draws the panel (the draw flag); host contract version 2. `test/core/property-node-value.test.mjs`
      (7 tests; three planted faults caught). Benchmark, Value writes (best of 5): wasmtime 1.0 ms, by calls 1.1, V8 0.9
      (were 599, 884 and 154; LabVIEW 520–640 with its panel closed). Next: the controls' inbox.*
   *Found and not fixed (2026-12-08): once, in a whole `npm test` on V8, "Instrument Protocol … on a pool of threads"
   (test/end-to-end/examples.test.mjs) ended with "memory access out of bounds" from a pool thread. Not reproduced
   alone, in 4 whole runs, in 40 runs of the examples eight at a time, under 24 CPU burners, nor by a stress of three
   loops writing growing arrays on a pool of 4. Cause unverified: the coordinator calls into the module more often since
   the outbox (it already allocated there for VISA's answers before it); the heap and every indicator are under locks.
   If it shows again, keep its trace and run it on `4096af2` (before the outbox).*
   *2026-12-29: a cause found and fixed that gives this very error, a thread that does not know yet of the memory another has just grown
   (DT-148, amendment of 2026-12-29); that it was this one is likely, not proven.*
   ***2026-12-08: `feature/rust-engine` merged into `main` (DT-114 §4 amended). Next, on `main`, in this order:***
   1. **The editor on wasmtime by default** (DT-114 §3 amended): try the editor on wasmtime under Xvfb with the
      `labview` skill (Run, Stop, Abort, the debugger and Highlight Execution, the error dialogs, files, Property
      Nodes, the pool, a native library that fails), build Windows' addon from `main` in the VM, keep `--engine=v8`,
      then switch the default and say so in the CHANGELOG.
      *Done on 2026-12-09. Tried under Xvfb in two stages (reports/2026-12-09-engine-editor-try-2.md, -3.md): the same as
      V8 everywhere but one fault, every Run after the first of an OVI failing with "this host gives no external
      buffers" (restoring the first Run's memory grew it, and growing asked for a buffer Electron refuses). Three
      independent opinions (reports/2026-12-09-memory-architecture-opinions.md) led to DT-114's amendment of 2026-12-09:
      two memory classes (`core/runtime/engine-memories.mjs`, the calls one over an addon without `engineMemoryBuffer`),
      `grow` on `MemoryAccess`, `npm test`'s third pass under Electron's binary as Node, a contract test of the three
      memories (`test/native/memory-contract.test.mjs`), `test/core/second-run.test.mjs`, and the property test running
      each placement's panels as successive Runs. Windows' addon built from `main` (12.5 MB, with the engine); on the way
      `native/solder-library/build.rs` compiles CORE-MATH with clang-cl on MSVC (cl refuses its GCC attributes), and three
      tests made independent of the system (a path's separators; a pool test that pressed Stop again after the latch
      released it; a VISA test whose "free" port another test's instrument could get). `npm test` green on Linux (2267,
      935, 930 + 5 skipped under Electron) and on Windows in the virtual machine (2247, 918, 913, the rest skipped there). The
      default: `editor/electron/run-engine.mjs`, `--engine=v8` the way back. Found and not fixed: on Windows
      `test/end-to-end/engine-session.test.mjs` sometimes ends its process with an access violation (0xC0000005) after
      its tests pass, 1 in 32 under load, 0 in 16 with HEAD (cause unknown); Value Writes takes ~133 s in the editor on
      both engines (≈ 1 ms in Node, LabVIEW ~3.2 s): the editor's path, not the engine; a chart's X axis jumps on repeated
      Runs from the Front Panel (0–100, 199–299, 499–599) on both engines; File Dialog sometimes takes tens of seconds to
      appear (xdg-desktop-portal). Left open (DT-114 amendment §5): dropping the buffer mode.*
   1b. **Diagnose why Value Writes takes ~133 s in the editor** (decided with the developer on 2026-12-09, before the
      inbox, which builds on the same panel path): 10 000 Property Node Value writes take ~133 s (35 s on a second Run,
      ~170 s with the indicator on the panel) on both engines, ~1 ms in Node, ~3.2 s in LabVIEW with its panel open
      (reports/2026-12-09-engine-editor-try-3.md §4). Suspects: the write waiting for the drawing (`io.panel_draw`), the
      frame painter, the engine session's ports. Measure, then propose the fix and ask. Then diagnose (diagnosis only)
      the access violation at the exit of `test/end-to-end/engine-session.test.mjs` on Windows (1 in 32 under load).
      The chart's X axis jumping on repeated Runs goes to the next batch of fixes, measured in LabVIEW first.
      *2026-12-09, the cause: the window answered a Value write's "draw" at the next `requestAnimationFrame`, 16.7 ms a
      write (measured alone in Electron under Xvfb; answering at once, 0.15 ms; the runtime's own share with an
      immediate answer ~0.01 ms in Node). Fixed with the developer's go-ahead: `editor/src/window/panel-requests.mjs`
      answers "draw" once the window has the values, the frame painter paints at the display's pace (DT-072 §6
      amended); `test/editor/panel-requests.test.mjs` (the old wait planted, it fails). In the editor under Xvfb
      (reports/2026-12-09-value-writes-editor.md): 16–18 s every Run on wasmtime, with the indicator on the panel or
      not, 8–9 s on V8 (one Run each), final 9999, the indicator changing during the Run. Still ~1.7 ms a write on
      wasmtime against 0.15 ms for the bare round trip and LabVIEW's ≈ 0.3 ms: where the rest goes (same report, stage 2):
      the window repaints itself whole each frame during the Run, ~7.3 ms of each 16.7 ms on wasmtime (~5 ms on V8,
      mostly `morphInnerHtml`), and a write's round trip is ~1.2 ms in the time left: the relay window ↔ engine
      process ↔ session thread 0.72 ms (0.44 ms without the thread hop, measured alone in Electron) plus the pool's
      0.19 ms. Not explained: why a second Run took 35 s before, why a paint costs more while wasmtime runs.*
      *2026-12-09, the access violation, diagnosis so far (throwaway scripts in the VM, C:\solder-scratch\exp): it is
      not at the process' exit but while it runs, 4–6 in 48 for the whole test file, 1 in 48 for the first test alone,
      0 in 48 for the second alone. A worker thread running one short Run on wasmtime, repeated 12 times in one
      process, crashes with 0xC0000005 in most processes (10–23 in 24) with the pool open, closed or absent, workers
      terminated, ending by themselves or kept alive, memory by calls or by buffers, the module cached or not; always
      when a second or later worker starts its Run, never the first. 0 in 24: the addon only loaded in each worker; the
      same on V8; twelve Runs on the main thread. 0 in 48 on Linux (8 at once). So: Windows only, wasmtime run on a
      second thread after another thread ran it. Cause unknown: needs a stack (a crash dump).*
   1c. **The panel owned by the Run, windows as viewers** (DT-127, accepted 2026-12-09): first measure in LabVIEW what
      DT-127 "Before building" lists; then the panel model with versions in the module, Value without `io.panel_draw`,
      viewers that pull changes, the editor drawing retained, Synchronous Display and Get Panel Image waiting for a
      painted version with a time limit. The inbox (next item) is its door.
      *2026-12-09: measured in LabVIEW (reports/2026-12-09-value-semantics.md, recorded in DT-127): only cost depends
      on Value waiting. Stage 1 done: Value never waits, in the module and in the host (the draw flag gone; `io.panel_draw`
      kept in the contract for §4, so neither its version nor the addon change); the three tests that asked for the
      wait now ask that a viewer that never answers is never asked (the old wait planted, they hang). Next stages: the
      host's property rows in the model with versions and an ordered queue; the editor drawing retained; viewers that
      pull; §4's waits.*
      *2026-12-09, stage 2: the host's property rows owned by the Run (`core/runtime/panel-model.mjs`, replacing the
      windowless panel): Visible, Disabled, Key Focus, Label.Text and Position answered with no round trip to the window,
      each change handed to it in order with the values (`propiedades`), the window's state handed to the next Run;
      Bounds, which depends on the drawing, still asked of the window. Also: the pool's parallelism test measures each
      thread's processor time instead of the wall clock (rule 6; a planted serial run fails it).*
      *2026-12-09, stage 3: the editor repaints only the objects whose value changed while an OVI runs
      (`paintChangedValues` in editor-window.mjs over `objectHtml` and `morphOuterHtml`), the whole window when one is
      not drawn as it was. Also: the global race test's lower bound was wrong (a race can keep as few as two
      increments), corrected to that bound (rule 6). In the editor (reports/2026-12-09-value-only-paint.md): 10 000 Value
      writes take ~0.05 s after the first Run (was 16–18 s this morning, 133 s yesterday; LabVIEW ~3.2 s), the first Run
      of a fresh editor ~1.4 s on wasmtime and ~1.8 s on V8 for any OVI (compiling and starting, not separated); the
      window idle 80 % of the Run, pintar 88 ms in all (was 9.1 s). Not verified: the value-only paint through a long
      Run that updates all the time; Visible and Disabled in the editor.*
      *2026-12-09, a live panel tried (same report, stage 2): the value-only paint carries a Wait 2 ms loop (paintChanged-
      Values 7× pintar's samples, idle 54 %, Stop in 0.3 s), but a Property Node writing Visible each turn froze the
      window: stage 2 sent every write as a change and the window painted the whole window per change (Value written to a
      control likewise). Fixed as DT-127 §2 asks: the model tells only real changes, the run worker keeps the newest of
      each property and of each control written between two messages (`propiedades`, `controlesEscritos`), and the
      window applies them and paints once at the next frame (`requestRunPaint`). Tests: test/core/panel-model.test.mjs,
      the end-to-end session test "a loop writing Visible every turn" (2000 changes with the fix taken out),
      frame-painter.test.mjs. Tried again in the editor: no freeze (the page answers in ≤ 15 ms), Stop in ~0.17 s, the
      indicator hides, shows and counts; values written while it was hidden fell back to a whole paint each frame, so
      the value-only paint now skips an object hidden by Visible FALSE (not re-measured).*
   2. The controls' inbox (DT-126 §6), as DT-127 §5 checks it.
      *Done on 2026-12-09 (DT-127's amendment of 2026-12-09, the developer's option (a)): Disabled lives in the panel
      record (`PANEL_RECORD.disabled`, the value 8 bytes on), read and written there by the Run's panel model; the module's
      `panel_inbox` (`core/compiler/panel-inbox.mjs`) applies entries of index, byte count and flat value, refusing an
      index that is not a control's, a disabled control and a value that does not fill exactly its bytes, with every
      length checked before it is read (`flat-value-check.mjs`); the host only coalesces the newest value per control and
      flattens it (`core/runtime/panel-inbox-writer.mjs`), refusing a value of the wrong shape. The outbox now also carries
      the controls the diagram changed (a Local Variable's or Value's write, a Latch's release), so `syncControls` is gone
      and `engine-coverage` counts 6 of 6 pieces off the bridges. The run worker and the tests press Stop through the
      inbox. Tests: test/core/panel-inbox.test.mjs (each check planted out once, its test fails); the long property hunt
      (2000 diagrams) passed. Tried in the editor under Xvfb the same day (reports/2026-12-09-inbox-trial-editor.md): typed
      and arrow-clicked numbers, a string and Stop reach the Run on wasmtime and V8, a second Run starts from the values
      left, a control disabled by a Property Node changes nothing, no freeze. Found, not from the inbox: a running string
      control commits only through the toolbar's checkmark, not on clicking away (LabVIEW's behavior to measure).
      Unverified: the page console, Disabled and a second Run on V8.*
   3. The bridged imports answered in Rust (VISA, the file requests, Call Library Function; then the dialogs, the
      debugger and the Property Node's other rows, which need the engine's protocol in Rust).
      *2026-12-09: DT-128 accepted (a host import only does its I/O, the module composes the error cluster, every
      external wait completes through one queue of finished operations in Rust), built on `feature/visa-rust` in four
      stages. Stage 1 done: the VISA functions computed by the runtime library around one import, `io.visa_request`, as
      the file functions; host contract 3. Also: the pool's parallelism test waits until every thread has its instance
      before any runs, since a thread started late under load rightly left both loops to the other (rule 6; it failed
      once in a whole `npm test`, then passed 5 of 5 with every core busy). Next: stage 2, the queue in Rust.*
      *2026-12-10: stage 2 done: the queue of finished operations and its drain in `native/solder-engine`
      (`completions.rs`, `io_threads.rs`), exercised by a test operation (`tests/completions.rs`, four planted faults
      each failing). Next: stage 3, VISA answered natively in wasmtime, with the addon's driver call.*
      *2026-12-10: stage 3 done: VISA answered in Rust in wasmtime (`native_visa.rs`), the process' one resource manager
      in `solder-io`, the addon's queue and drain, the runtime draining between turns and on a pool's coordinator;
      `test/core/visa-waits.test.mjs`. The same day, measured in LabVIEW (reports/2026-12-10-visa-session-lifetime.md,
      -visa-open-on-open-name.md) and fixed: sessions stay open after a Run, and a name finds its open session from any Run
      (Open, Write, Close), in the process' resource manager, on both hosts (DT-128 §3 amended). Left: duplicate session
      TRUE and the option "Automatically close VISA sessions". Next: stage 4, the addon rebuilt on Windows in the VM and
      VISA tried against `tools/visa-bench` on both systems.*
      *2026-12-12: stage 4, first half: the addon rebuilt on Windows in the VM (Windows suite green; the release's three
      binaries, with the engine and the finished queue, copied where `npm run dist` packs them). Next: VISA against
      `tools/visa-bench` on both systems, when the bench's instrument is on.*
      *2026-12-13: stage 4 done: VISA against `tools/visa-bench` on both systems (a Mistral worker on Windows,
      reviewed; .claude/mistral/runs/2026-12-13-visa-bench-windows/report.md). Linux and Windows, through the compiler,
      the runtime and the release addon, give the statuses and bytes NI-VISA gives on every SOCKET and INSTR case
      (timeouts after ~2 s, VI_SUCCESS_TERM_CHAR with the termination character, INSTR in 14-122 ms). Still different
      from NI-VISA, as on 2026-11-28 and without an effect seen: VXI-11's io_timeout 1999 (NI-VISA 2000) and term_char 0
      while the termination flag is clear (NI-VISA 10). The bench ran from 88cebbc; later commits touch only the reader.
      DT-128 is done; next: "The pieces of a Run inside the module" (DT-126 §6), item 2 below.*
   2. **The pieces of a Run inside the module** (DT-126 §6): the turn driver, the pool coordinator's decisions, the
      panel walk into an outbox, the controls from an inbox, the state between Runs. `engine-coverage` counts them.
      *Done by the amendment of 2026-12-08 to DT-126 §6: only the panel walk and the controls written into the panel are
      computing and moved inside (the outbox, 2026-12-08; the inbox, 2026-12-09); the turn driver, the pool coordinator
      and the state between Runs are what a host is. `engine-coverage` counts 6 of 6 pieces off the bridges.*
   3. **One engine interface for the editor** (DT-126 §8), over today's `engines.mjs` and `engine-run-worker.mjs`.
      *2026-12-13: designed (DT-126's amendment of 2026-12-13): an engine connection per engine and one run client
      over any of them, the session the unit to which viewers attach. A Mistral worker's build of it is uncommitted
      in the worktree of `mistral/engine-interface-build` (`core/runtime/engine-interface.mjs` and its tests); its
      report is empty and it was not reviewed (checked 2026-12-15), so it is not on `main` yet.*
      *2026-12-18: reviewed by running and brought to `main`. Kept the worker's design; fixed five asynchronous
      faults (an Abort lost while V8 waited for the I/O port, messages out of order, a listener per connection, a
      wasmtime session that ended while idle reused by the next Run, a contract test that hung on a dead engine),
      each new test shown to fail. `npm test` green; tried by hand on both engines (Mistral workers,
      `.claude/mistral/runs/2026-12-17-engine-interface-trial-*`): Run, Stop, second Run, Abort from either window,
      the debugger, the error and file dialogs, a loop that never yields, the docked view. Unverified: the kill of
      last resort in the real editor (both engines answered Abort in ~300 ms, so it never fired). Done 2026-12-18;
      next: 3b, the Run's session out of the window.*
   3b. **The Run's session out of the window** (DT-126's amendment of 2026-12-13 §2, DT-127 §7): the session lives in
      a service the windows attach to as viewers (the Front Panel, the Block Diagram, the docked view, later a remote
      browser), instead of the window that pressed Run relaying to the other through a `BroadcastChannel`. Decided in
      [DT-134](05-decisions.md#dt-134) (2026-12-18): a run service in its own process; a session lives while its OVI
      is held (a window or a reference), as a VI in LabVIEW; closing and quitting as LabVIEW does. Measured 2026-12-18:
      Solder today (a window closed mid-Run orphans the wasmtime session) and LabVIEW. Stages: (a) *done 2026-12-18:*
      LabVIEW's rules measured; (b) the run service and its tests on the virtual host; (c) the windows as viewers,
      closing and quitting as LabVIEW does; (d) the hand trial of the window cases on both engines.
      *2026-12-18: (a) completed for modified VIs (reports/2026-12-18-window-close-labview-3.md: closing asks to save
      while the Run goes on; Exit asks Abort, then the save questions, and aborts nothing until they are answered).
      (b) the service built in `core/runtime/` (run-service, run-record, run-service-port; DT-134 "How it is built"),
      24 tests on the virtual host, each bug put back and seen to fail. The run process the same day (DT-134's
      amendment of 2026-12-18): the engine process holds the service (`editor/electron/run-host.mjs`), both engines
      through session threads; 6 tests with real engines. **(b) done 2026-12-18; next: (c), the windows as viewers.**
      (c) split into (c1) viewers, (c2) closing, (c3) quitting, and three decisions added to DT-134 ("How it is built
      (stage c)"). *(c1) 2026-12-18:* the main process holds every OVI in memory (`run-holds.mjs`), each window attaches
      a viewer's port (`run:attach`, `run-viewer.mjs`), the Front Panel answers the Run's questions; the window's own
      engine (`v8-connection.mjs`, `engine-run-worker.mjs`) and the BroadcastChannel relay of the Run are gone. Tried
      under Xvfb on both engines (`.claude/mistral/runs/2026-12-18-run-viewers-trial/`). **(c1) done 2026-12-18;
      next: (c2), closing as LabVIEW does.** *(c2) 2026-12-18:* the Block Diagram stays hidden on close (DT-134 §3
      amended, the developer's choice); the run service tells the main process when an OVI starts or stops running, and
      the Front Panel's title follows it; closing a modified running OVI asks while the Run goes on. Tried under Xvfb on
      wasmtime (`.claude/mistral/runs/2026-12-18-run-close-trial/`). **(c2) done 2026-12-18; next: (c3), quitting.** *(c3)
      2026-12-18:* File ▸ Exit asks "Abort Running OVIs" first, then every save question in one sequence that can
      answer for the rest (`save-questions.mjs`, shared with Close All and Close Project, whose box now counts as
      LabVIEW's); a Cancel anywhere keeps every Run. Tried under Xvfb on both engines
      (`.claude/mistral/runs/2026-12-18-exit-trial/`). **(c3) done 2026-12-18; next: (d), the hand trial of window
      cases on both engines.** *(d) 2026-12-19:* tried by hand under Xvfb on both engines by three Mistral workers
      (`.claude/mistral/runs/2026-12-19-dt134d-*`): closing on V8 as on wasmtime, two OVIs, a page reloaded and the
      docked view switched in mid-Run, the run process killed (one warning, the next Run works), threads constant over
      ten cycles (a pool per OVI in memory, not a leak), one chooser per Run, Exit on V8. Found and left open, the
      developer's choice: a Run pressed on the Block Diagram draws its automatic error dialog in the Front Panel behind
      it; LabVIEW to be measured first (DT-134, "(d)"). **(d) done 2026-12-19; 3b done but that open point.** Recap
      given to the developer the same day.
      After 3b, a step of its own: foreign libraries in a Rust host process, once the round trip is measured.*
   4. **The bridged imports answered in Rust** (VISA, the Property Node, Call Library Function, the dialogs, the
      debugger, the file requests), their JavaScript kept as the browser's host.
   5. Then 1b, the desktop build. A profile `threads: off` and its test come with the first web target.
   ***Parked on 2026-12-19 by the developer** ("aparcamos el Rust, seguimos el orden de DT-105"): the foreign library
   host in Rust and step 4, the bridged imports answered in Rust, wait; with them step 5, since 1b needs every import
   answered in Rust. Work goes on with the first item not done in DT-105's order: phase 1, step 1, **stacked shift
   registers**.* *Amended the same day by [DT-136](05-decisions.md#dt-136): these steps come back right after DT-135's
   step 4.3, before the Event Structure and 1b; see "The steps of DT-136" at the top of §3b.*
1. **The core of the language** (≈ 200 functions). *Milestone: Core 1 but its hardware lessons.*
   1. Structures: Feedback Node; local variables; global variables; the For Loop's conditional terminal;
      concatenating and conditional tunnels; stacked shift registers; Diagram Disable and Conditional Disable;
      Formula Node.
      *2026-11-26: the Feedback Node's run-time behavior measured (reports/2026-11-26-feedback-node-behavior.md) and
      its core built (DT-109): `core/model/feedback-node.mjs` splits it into two halves for the types and the compiler,
      `core/compiler/feedback-nodes.mjs` keeps its ring of slots in the data space, the runtime clears the first-call
      flags at every Run; the measured sequences in `test/core/feedback-node.test.mjs`, a pool case, and a property
      test through delays 1 to 3. The same day its editor stage, measured first
      (reports/2026-11-26-feedback-node-look.md, -insert.md): `editor/src/block-diagram/feedback-node-*.mjs`, tests in
      `test/editor/feedback-node.test.mjs` and `feedback-node-insertion.test.mjs`. Feedback Node done 2026-11-26.
      Unverified: the forward closing wire's x, the above/below threshold, "Move Initializer One Loop In" seen greyed
      once after one Move Out. Next: local variables.*
      *2026-11-28, issue #23 parked by the developer: `::SOCKET` works with the reporter's N5182A since 0.15.3 (the
      rest was a typo in their constant); `::INSTR` does not. Their capture shows the portmapper answering (core channel
      on 1018) and no answer on 1018 to Solder's `create_link`, which works against `tools/visa-bench` (a third-party
      VXI-11 server) and matches NI-VISA's calls there. Waiting for the 1018 hex dump and the same capture with LabVIEW.
      Also open: Open gives up connecting after 2 s (a sleeping Wi-Fi peer fails it); NI-VISA's patience unmeasured.*
      *2026-11-28: local variables' run-time behavior measured (reports/2026-11-28-local-variable-behavior.md) and their
      core built (DT-111): `core/model/local-variable.mjs` (the node, its ports and LabVIEW's three errors),
      `core/compiler/local-variables.mjs` (top-level OVI: the panel records; the runtime reads back a control a local
      wrote and fills an indicator a local reads with its shown value), `core/compiler/subovi-panel.mjs` (subOVIs: the
      terminal and its locals share one storage, atomic or under a lock, copied on read). Tests in
      `test/core/local-variable.test.mjs`, each shown to fail with its piece removed. Not done: the editor stage (look,
      menus, Select Item, Change To Read/Write, Create ▸ Local Variable, and handing the run the indicators' shown
      values), "Clear indicators when called", a chart of arrays or clusters through a local, locals in the property
      tests. Next: the editor stage of local variables, measured first.*
      *The same day, the editor stage, measured first (reports/2026-11-28-local-variable-look.md, -menus.md; DT-111 §7):
      `editor/src/block-diagram/local-variable-{geometry,view,menus}.mjs` (drawn as measured with Liberation Sans,
      bundled in `editor/src/fonts`, and `editor/src/common/liberation-sans-{advances,width}.mjs`; on the Structures
      palette; Select Item, Change To Read/Write, Find ▸ Control/Terminal, the type's palette row, Create ▸ on the local,
      Open Front Panel, Remove and Rewire, Visible Items ▸ Label), Create ▸ Local Variable on every panel object, the
      Error List rows and the indicators' shown values handed to the Run (`run-values.mjs`). Tests in
      `test/editor/local-variable{,-menus,-run}.test.mjs`. Tried under Xvfb (reports/2026-11-28-local-variable-solder-try.md),
      which found a wired local opening the wire's menu, a rename keeping the left edge, the read arrow on the border and a
      doubled Error List row, all fixed with tests and checked again in the editor. Local variables done 2026-11-28.
      Not done or unverified: "Numeric" is 67 px (LabVIEW 66: Liberation Sans is not LabVIEW's font); Find ▸ Local
      Variables and Properties greyed; a local pasted with its control stays linked to the original (LabVIEW unmeasured);
      a Property Node writing Label:Text does not re-centre locals; the floating layout and saving and reopening not tried
      by hand. Next: global variables.*
      *2026-11-29: global variables measured (reports/2026-11-29-global-variable-behavior.md, -errors-races.md) and
      their core built (DT-116): `core/model/global-variable.mjs` (the node, its item by label, LabVIEW's three errors;
      `.ovi` format 12 with `"kind": "global"`), `core/compiler/flat-values.mjs` (any value flattened into a string
      block and read back, compiled into the module), `core/compiler/global-variables.mjs` (`glb.global_read`,
      `global_write`, `global_init`), `native/solder-engine/src/globals.rs` and `native_imports.rs` (the store, the
      first imports answered in Rust), `core/runtime/global-store.mjs` (V8 through the addon
      or the I/O process). Tests in `test/core/global-variable.test.mjs` on both engines. Not done: the editor stage
      (measured first), forgetting a global when nothing uses it, clones, globals in the property tests. The family
      DT-114's rule asks of this step, the clocks (`tiempo.reloj`, `ahora`, `reloj_real`), is in Rust
      (`native/solder-engine/src/clocks.rs`, DT-116 §10): the host's clock is told through two cells of the
      scheduler's header (`core/runtime/run-clock.mjs`, `watchTime` on the virtual host), tested in
      `test/core/clocks.test.mjs`; engine coverage 6 of 99.*
      *2026-11-30: the editor stage of global variables (DT-116 §9), measured first
      (reports/2026-11-30-global-variable-look.md, -window.md): the node (`editor/src/block-diagram/global-variable-{geometry,
      view,menus}.mjs`: width = text + 27, the globe black and cyan, black when its item is gone, faded when its file is
      missing; on the Structures palette; its menu with Select Item, Change To Read/Write, Create, Open Front Panel, Remove
      and Rewire, Label), the shared menu edits (`variable-menu-edits.mjs`), the Error List rows; a global's window
      (`ENTRY_KINDS.GLOBAL` in `ovi-registry.mjs`: a Front Panel alone, "Global N", `editor/src/window/global-window.mjs`:
      the toolbar's gap, the globe corner, Global Properties, Show Block Diagram greyed); File ▸ New ▸ Global Variable;
      Open Front Panel on a node with none makes an untitled global, which its caller saves first and then follows
      (`unsaved-files.mjs`, `relinkUntitledFile`); Select an OVI... on a global places a node writing its first item;
      globals read with the hierarchy and moved by Save As; a Run with globals gets its port to the I/O process, which holds
      their store (`run-io.mjs`). Tests in `test/editor/global-variable{,-menus}.test.mjs` and the registry, paths and
      unsaved-files tests. Tried under Xvfb (reports/2026-11-30-global-variable-editor-try.md), which found the save after
      Defer Decision throwing, Runs with no store and the Error List naming 'untitled:N': fixed with tests and tried again
      (R read 3, then what W wrote, not reset at Run start). That second trial found an untitled global's edits never
      reaching its caller (Select Item greyed): fixed with a test and tried again on 2026-12-03 (reports/2026-12-03-untitled-global-retry.md: Select Item lists new items at once, a rename breaks the node, saving after Defer Decision writes both files). Not done or
      unverified: the Structures palette's row 5 (Solder puts Global at column 2, LabVIEW at 3 after an unidentified box: the
      palette's columns to be measured again); a label committed with Enter keeps its newline (LabVIEW's Enter in a
      label unmeasured); Find ▸ Global Definition and Global References; a global in a project; the corner number of a
      saved global; dragging a global's file onto a diagram.*
      *2026-12-03: a global's open panel live and a global forgotten with its last user (DT-116 §5, §6, amendment of
      2026-12-03), measured first (reports/2026-12-03-global-panel-store.md): the flat form's JavaScript codec
      (`core/runtime/flat-value-codec.mjs`, the developer's choice over a wasm module of the panel), checked byte for byte
      against the compiled one by `test/core/flat-value-codec.test.mjs` (2000 random types); the panel as a client of the
      store over the I/O process (`editor/src/window/global-panel-{store,link}.mjs`), copying an item's bytes only when its
      count of changes moved (`globalChanges`, in Rust); `editor/electron/global-memory.mjs` forgets a global as soon as
      nothing in memory refers to it. The codec's property test found a cluster control with an array inside losing the
      array at Run start (`ponerCluster`): fixed, `test/core/clusters.test.mjs`. Tried under Xvfb
      (reports/2026-12-03-global-live-editor-try.md): typed values reach a running caller, writes show on the open panel,
      reopened after a write shows it, forgotten when everything closes, kept by an open panel; Reinitialize Values to
      Default while a caller runs did nothing, fixed (and Make Current Values Default greyed then). Global variables
      done. Not done or unverified: Undo after a typed value; a hidden docked tab's panel does not repaint; a global
      saved under a new name keeps its values only through its open panel. Found, not mine to fix here: the wasmtime run
      of `test/end-to-end/reference-traces.test.mjs` ("two loops whose waits end together alternate", issue #1) fails
      about 1 in 6 on the virtual host, already at `ab4eeed`. Next: the For Loop's conditional terminal.*
      *2026-12-03: the For Loop's conditional terminal (DT-118, accepted), measured first
      (reports/2026-12-03-for-loop-conditional-run.md, -look.md): core (`setConditionalTerminal` in graph.mjs; the
      compiler's `loopsAgain`; format version 13 `"conditional": true`; LabVIEW's two errors), tests in
      `test/core/for-loop-conditional.test.mjs` and a property placement; editor (Visible Items ▸ Conditional Terminal,
      greyed while wired; the terminal 36 px from the box corner; N's glyph; Error List rows),
      `test/editor/for-loop-conditional.test.mjs`. Tried under Xvfb (-editor-try.md): as LabVIEW but the place, 5 px
      off, fixed and not tried again. Not done or unverified: the run arrow while unwired; N's pixels; shrinking. Next:
      concatenating and conditional tunnels.*
      *2026-12-03: concatenating and conditional tunnels (DT-119, accepted), measured first
      (reports/2026-12-03-tunnel-modes-run.md, -look.md): core (`core/model/loop-tunnels.mjs`, the output tunnels
      out of the loop compiler into `core/compiler/loop-output-tunnels.mjs`, format version 13 `concatenating`,
      `conditional` and `<loop>.<tunnel>.condition`; LabVIEW's error), `test/core/loop-tunnel-modes.test.mjs` and a
      Conditional Last Value property placement (2000 diagrams); a Conditional Last Value string was copied into the
      tunnel's own place, since later iterations rewrite their buffers. Editor (Tunnel Mode ▸ four rows and their
      ticks, the 9 × 18 conditional tunnel, glyphs, the loose wire on removing, the Error List row),
      `test/editor/loop-tunnel-modes.test.mjs`. The schema lacked Build Array's `concatenate`: added. Not done or
      unverified: Concatenating with Conditional's glyph; Concatenating on an input tunnel; the scalar case's error
      text; glyph pixels; a Case's tunnels untouched. Next: stacked shift registers.*
   2. Mathematics ▸ Elementary & Special Functions: trigonometric, exponential and logarithmic, hyperbolic; then the
      special functions.
   3. Array: Reshape, Transpose 2D, Sort 2D, Shuffle, Interleave, Decimate, Interpolate, Threshold, Remove Duplicates,
      Array ↔ Cluster, Empty Array?, Build Cluster Array, Index & Bundle Cluster Array; Sorted and Unsorted.
   4. String: Match Pattern, Match Regular Expression, the Additional String Functions, Format Value, Scan Value,
      Build Text, Normalize End Of Line, byte arrays and UTF-8; Type Cast, Flatten/Unflatten To String (binary).
   5. Comparison: Printable?, Lexical Class, Assert Type, Is Value Changed, Is Path and Not Empty?.
   6. The time stamp (DT-097): the type, its control and constant, Get Date/Time In Seconds and String, the
      conversions, Format Date/Time String, Elapsed Time, High Resolution Relative Seconds.
   7. Errors: General Error Handler, Find First Error, Error Ring, automatic error handling; Run Continuously.
   8. Core 1, lesson by lesson: list what it still misses and close it.
1b. **Application Builder, the basics** (DT-112, decided 2026-11-28; when DT-113's engine has no bridge left, every import
   answered in Rust and in JavaScript or declared absent, DT-126): a build specification that turns an OVI into a
   desktop application, one executable of the Solder Runtime (DT-103: Rust, wasmtime) showing the OVI's front panel in a
   window of its own and running it, on Windows and Linux, with no editor installed. *Milestone: an OVI of phase 1
   (acquisition or control with polling loops) built and run as an application on both systems.*
2. **Concurrency and events** (≈ 130). *Milestone: Core 2's lessons 1 to 3.*
   1. Queue Operations (9), then Notifier Operations, Occurrences, Semaphore, Rendezvous, Synchronize Data Flow.
      *2026-12-10: Queue Operations brought forward to the release of 2026-12-11 (DT-129) and done: the nine functions,
      computed in the module on the Run's queue table in Rust, waits parked in the scheduler (DT-130), measured in
      LabVIEW (reports/2026-12-10-queue-terminals.md, -queue-behaviour.md), `test/core/queues.test.mjs`. Left: the race
      of a timeout and the other side tested on the pool; queue refnum controls and constants; queues shared by two
      Runs at once.*
   2. The Event Structure: panel events, timeout, Value Change; dynamic registration, user events, Flush Event Queue.
      *Brought forward on 2026-12-19 (DT-136): stage A (static events, Timeout, the Edit Events dialog) after DT-135's
      step 4.3 and the bridges removed; stage B (dynamic registration, user events) after step 5's references.*
   3. Variant (To Variant, Variant To Data, attributes, Data Type Parsing); Map and Set.
   4. The user dialogs: One, Two and Three Button Dialog, Prompt User for Input, Display Message to User.
   5. References: Invoke Node, Open/Close Reference, Static OVI Reference, Call By Reference, Start and Wait On
      Asynchronous Call; recursion and shared clones.
   6. The panel controls an interface needs: Listbox, Multicolumn Listbox, Table, Tree, Tab Control.
      *2026-12-31: Listbox, Multicolumn Listbox and Table done ([DT-186](05-decisions.md#dt-186)), Tab Control ([DT-188](05-decisions.md#dt-188)) and the Tree with its methods on the Invoke Node ([DT-187](05-decisions.md#dt-187)).*
   7. Core 2's lessons 1 to 3 tried in Solder: producer/consumer, the event-driven state machine, a queued message
      handler.
2b. **Libraries and classes** (brought forward from phase 4 by the developer on 2026-12-25, [DT-105](05-decisions.md#dt-105)'s amendment of that day): after phase 2, whose recursion and shared clones
   dynamic dispatch needs, and before phase 3, which they do not need.
   1. Solder libraries (`.lvlib`): namespace, public and private scope, their palette. First, since a class is a library with private data.
   2. Solder classes (LVOOP): private data, inheritance, dynamic dispatch, To More Specific/Generic, Call Parent
      Method, the class functions of the Cluster, Class, & Variant palette.
3. **Measurement data and files** (≈ 250).
   1. Waveform: the type (DT-097 §5), its functions, Waveform Chart and Graph complete, basic signal generation.
   2. DAQ on waveforms (DT-076 stage B).
   3. File I/O: binary files, Format Into / Scan From File, configuration files, folders (List, Create, Move, Copy,
      File/Directory Info), datalog; then TDMS.
   4. Type definitions, stages (c) and (d): the Review and Update window; the coercion dot and Context Help line.
4. **Organising large code, the rest.** *Milestone: Core 3.* Malleable OVIs (`.vim`) and the Type Specialization Structure. Its libraries and classes went
   before phase 3, to 2b, on 2026-12-25.
5. **Communication** (≈ 340): TCP, UDP, HTTP Client, Network Streams, Shared Variables; the rest of VISA and Serial,
   GPIB; SMTP, FTP, SFTP, WebSockets; the Actor Framework.
6. **Mathematics and Signal Processing** (≈ 870), as OVIs of `ovi.lib` written in Solder: statistics, linear algebra,
   fitting and interpolation, filters, FFT and windows, Point By Point, the rest.
7. **The rest:** Report Generation, Graphics & Sound, Express VIs, Connectivity (Python and Database first), VI
   Scripting, and the rest of the Application Builder and the Solder Runtime (DT-103: the web server and remote panels,
   the viewer-only executable, installers, shared and packed libraries).

### Before DT-105

Before polishing each module, the goal is a **complete basic visual language**: one
where, with what is done, a real program can be written —data, decisions and
loops— and run. What only saves clicks or completes menus is postponed.

Order of work, which replaces that of the modules for now:

1. **The basics of Numeric**: the Conversion and Data Manipulation subpalettes, the
   Math & Scientific Constants constants, Enum, Ring, Range Limits and
   Expression Node (M1).
2. **Boolean for real**: Boolean controls and indicators on the panel and their
   terminals in the diagram, with the mechanical action (M2).
3. **Comparison** over numbers and Booleans (M5, no strings yet). *Done on 2026-10-01.*
4. **Structures**: While Loop and For Loop with shift registers, and Case
   Structure (M4). The decision on how it executes while running is already
   made (DT-040, 2026-10-01). *While and For done in the editor on 2026-10-01;
   the Case is missing.*
5. **String and Array/Cluster** (M3 and M6). The technical decision is already
   made (DT-042: linear memory, not WasmGC). *String done on 2026-10-01; Array/Cluster
   is missing.*

### Second stage: a usable language (decided 2026-10-02)

With data, decisions and loops already done, what is missing to write real
programs goes **before the rest of the modules**, in this order:

1. **2-dimensional arrays** (M6): Build Array of several 1Ds, Index Array with
   two indices, 2D control, indicator and constant, with the memory of DT-042.
   *Done on 2026-10-03 (DT-044, spec/04 Rule 21i, spec/05 Rule 40k).*
2. **SubOVIs** (R6): connector pane, icon editor and compiled call.
   *Core and editor done on 2026-10-08 (DT-045, spec/04 Rules 19c–19d, spec/05 §12); the other
   35 connector patterns, shared clones and recursion are missing. The icon editor is postponed
   (decided 2026-10-08): every OVI uses the standard subOVI icon.*
3. **What is used every minute in the editor:** Create ▸ Constant / Control /
   Indicator on a terminal (M1) and copy, cut and paste (Edit menu).
   *Done on 2026-10-08 (spec/05 §13, rules 72–77): Create ▸ on a node's terminals and on a wire,
   All Controls and Indicators / All Constants, copy, cut, paste (shared between open OVIs),
   Ctrl+drag, Select All and the Edit menu. Missing: Scalar ▸ and Channel Writer..., the other
   menus' Create ▸ (constants, controls, tunnels, shift registers), and the broken wire that
   LabVIEW leaves when a control is deleted on the panel (rule 77, a decision to take).*
4. **Graphs** (M8): Waveform Chart and Waveform Graph, and XY Graph.
   *Done on 2026-10-09 (spec/05 Rules 79–82, spec/06 §8): what each accepts, the chart history kept
   across Runs, autoscale, the menus; missing Scope/Sweep, cursors, plot styles and the other graphs.*
5. **Format Into String and Scan From String** (M3), with their error terminals.
   *Done on 2026-10-08 (spec/04 Rule 21j, spec/05 Rule 78): engine measured case by case in LabVIEW;
   missing %t/%T, the Edit Format String dialog and Format Value / Scan Value as nodes.*
6. **Debugging:** probes, execution highlighting and the error list.
   *Done on 2026-10-09 (DT-047, spec/05 §16 rules 83–90, spec/06 §14): Highlight Execution with its four speeds, Retain Wire Values, probes, breakpoints on nodes
   and wires, Pause and the three steps, the Debug Window, the Error list and Allow debugging. Missing: the borders of the structures report no values (tunnels,
   shift registers, "i"), breakpoints on structures, stepping into a subOVI, the custom probes, warnings (and the toolbar triangle) and several facts marked unverified.*

*Stage 1 closed on 2026-10-09 with version **0.1.0-alpha** (DT-048).*

### Road to a maintainable version (decided 2026-10-09)

The goal is a version that does what it does reliably and keeps the files it saves, not a complete
LabVIEW: **maintainable does not mean complete**. It stays a `0.x` version, not a 1.0 (decided
2026-10-09). New modules wait; these five steps go first, in order. When they are done, the
**maintainable version** is released as the first `0.N.0-beta` (`0.4.0-beta`, DT-055), followed by one month
of maintenance with fixes only (`0.N.x-beta`).

1. **Broken wires** (DT-046, to be proposed) — `0.2.0-alpha`. A wire may keep one loose end, drawn
   dashed with LabVIEW's red cross, which breaks Run: when a panel control is deleted its wire stays,
   and a caller whose subOVI lost a connector terminal **opens** with those wires broken (today it does
   not open at all: a valid file that cannot be opened is the worst failure for a stable version).
   Edit ▸ Remove Broken Wires (Ctrl+B) clears them. It changes the `.qvi`, so it goes before step 5.
   *Done on 2026-10-09 (DT-046, spec/05 §17 rules 91–95, spec/06 §15): Delete on the diagram and on
   the panel leaves the wires broken (Cut takes them), a caller whose subOVI lost a terminal opens with
   them broken, Ctrl+B, re-wiring a loose end, the drawing, the wire menu and the Error List.*
2. **The Windows installer tested** in the virtual machine: install, open, save, run, uninstall. The
   installers are built on Linux (`npm run dist`, electron-builder) and Windows was never run.
   *Done on 2026-10-09: 0.2.0-alpha tested in the VM, its problems fixed in 0.2.1-alpha (its own icon,
   `Solder.exe`, `.qvi` association, a clean uninstall, Exit, the windows of a new OVI, the two windows
   of an OVI kept in step, a dropped control saved at once, latched Booleans not saved TRUE) and
   0.2.1-alpha tested again (`labview-captures/windows-install-0.2.1*`).*
3. **Real programs written with Solder**, as a user would: two or three complete OVIs (for example a
   measurement loop with a chart, a string protocol with Format/Scan and subOVIs, a state machine with a
   Case and shift registers). Every failure or annoyance found becomes a fix; they are the test of
   whether the maintainable version is ready.
   *Written on 2026-10-09/10 ([`real-programs-0.2.md`](real-programs-0.2.md), `examples/`): Temperature
   Monitor works and matches LabVIEW; Instrument Protocol gives a wrong result (two calls of one
   non-reentrant subOVI mix their inputs); Oven Controller works with I32 states. 36 findings, eight of them
   blockers (New OVI, string selector, array constant type, Build Array, Unbundle, error cluster on the loop
   condition, enum items, shift register menu). Next: the fixes, in the order of §3 of that report, for
   0.3.0-alpha.*
   **Rule decided on 2026-10-10:** nothing else is implemented until the examples in `examples/` behave
   exactly the same in Solder and in LabVIEW. The examples are written as a LabVIEW user would (string
   selector, enum states, Unbundle By Name, no workarounds), with deterministic inputs (no Random Number) so
   their outputs can be compared value by value; LabVIEW's outputs are written down once as the reference and
   a test runs each example against them. Order: (1) the three examples built in LabVIEW and their outputs
   written down, (2) the subOVI fault (#30), (3) only what the examples need, (4) the comparison tests green.
   *(1) done on 2026-10-10: the three examples built in LabVIEW and their outputs written in
   [`examples/README.md`](../../examples/README.md).*
   *(2) done on 2026-10-10: the subOVI fault #30 fixed (a call to a non-reentrant subOVI takes its turn
   before writing its inputs; DT-045 §2, measured with `Two Calls.vi`). Next: (3), only what the examples
   need; note that the Solder `Simulated Instrument.qvi` still has the workarounds (Random Number,
   Equal? + Select) and gives a random voltage where LabVIEW gives `5.0000`.*
   *(3) in progress on 2026-10-10: the Case with a string selector (#16) and with an enum selector measured
   and compiled (spec/04 Rules 17d, 17e), errors 81–85 described (#28), and the call chain in an error's
   source (#39, Rule 21k). Also done in the editor (spec/05 Rule 40f). The enum's Edit Items… and the enum
   control and indicator (#32) were done on 2026-10-14 (DT-049, spec/05 Rule 40l: the items are the enum's
   type, the dialog and the menus measured, the Case frames by item name). Its **seam with the window**
was reviewed the same day and closed on 2026-10-14: what a key or a click means for a dialog is decided
in its own module (`editor/src/window/modal-dialog.mjs`, which also took over the Chart History dialog)
and the shell only applies it, with `test/editor/modal-dialogs.test.mjs` crossing that seam. The
dialog's Delete follows the rule measured on 2026-10-15: by the name, not the row count. Nothing more is needed by the examples.*
   *New OVI, Close and Close All (#1) done on 2026-10-15 (spec/05 rules 101–103, DT-052): measured in LabVIEW
   ([`2026-10-15-file-close.md`](../../labview-captures/reports/2026-10-15-file-close.md)); Close on the Block Diagram
   only hides it, Close All asks once about the OVI created last with "Apply same action…", and the Untitled number never
   goes back. Closing the last OVI shows the **Getting Started window**, cloned 1:1 with texts of its own
   ([`2026-10-15-getting-started.md`](../../labview-captures/reports/2026-10-15-getting-started.md)), on which Solder now
   starts; checked in the running editor (`labview-captures/solder-close-check/`).*
   *(4) done on 2026-10-15: the three examples rebuilt in the editor without workarounds and
   `test/end-to-end/examples.test.mjs` checking every value against LabVIEW's; the rebuild found three
   differences, fixed the same day (the chart of a constant, Simple Error Handler's dialog for a defined code,
   the command line on strings), and 23 editor findings to fix next (16 faults, 7 to measure first), in the order of §3 of
   [`real-programs-0.3.md`](real-programs-0.3.md).*
   *Those findings closed on 2026-10-15, the last ones E2–E4: numbers shown with LabVIEW's significant digits (13
   on a constant, 6 on a control, measured in
   [`2026-10-15-numeric-display.md`](../../labview-captures/reports/2026-10-15-numeric-display.md)), the Ring & Enum
   icons drawn anew, and Ctrl+W, which did not reproduce; checked in the running editor.*
   *Editor findings, first pass on 2026-10-15: eleven fixed and checked in the running editor (wires between Case
   tunnels, tunnel faces, Create ▸ Indicator on a wire, terminals under wires, tunnels over shift registers, short
   constants, structure handles and borders, the page title), four did not reproduce; what is left is in §3 of
   that report, the current-versus-default value of controls first.*
   *Current and default values (C4) done on 2026-10-15 (DT-053, spec/05 Rule 40m): a value typed into a panel object
   is its current value — one undo step, no modified mark, not saved —; Edit ▸ Make Current Values Default and
   Reinitialize Values to Default (Selected, on the panel with a selection) and Data Operations ▸ set and restore the
   default, which is what Save writes; a Run starts from the current values and keeps them, and the indicators keep
   what they show. Measured in LabVIEW ([`2026-10-15-default-values.md`](../../labview-captures/reports/2026-10-15-default-values.md))
   and checked in the running editor.*
   *B12 and B13 done on 2026-10-15: a constant grows to the left as it is typed into, keeping its wire, and a single
   click on an Edit Items row only selects it (typing does nothing, Enter opens a row below), both measured in LabVIEW
   ([`2026-10-15-editor-b12-b13-b7.md`](../../labview-captures/reports/2026-10-15-editor-b12-b13-b7.md)) and checked in
   the running editor; the panel enum's menu opens on its box and arrows too. B7 turned out to be LabVIEW's structure
   auto-grow and is postponed.*
   *C5 and B14 done on 2026-10-15: the enum's **Select Item…** window, cloned 1:1 from LabVIEW
   ([`2026-10-15-select-item.md`](../../labview-captures/reports/2026-10-15-select-item.md)) on the constant, the control
   and the indicator, and the hover tips no longer come back after Run or the Error list; both checked in the running
   editor.*
   *B15 done on 2026-10-15: the explanations of greyed items, the inventory's 906 texts and the core's user-facing
   messages are in English ([`real-programs-0.3.md`](real-programs-0.3.md) §2 B15).*
   *C6 done on 2026-10-15: a new wire turns 7 px after its source in either direction, and a second wire from a wired
   output is a branch on that vertical with its dot on the elbow, measured again in LabVIEW
   ([`2026-10-15-wire-bends.md`](../../labview-captures/reports/2026-10-15-wire-bends.md); spec/05 §5.4 amended) and
   checked in the running editor.*
   *C7 done on 2026-10-15: LabVIEW shows no tooltip on palette icons (Solder was right), and the palette and its
   subpalettes now keep inside the window by LabVIEW's rules, pushed up or flipped near the bottom and opened to the
   left near the right edge ([`2026-10-15-palette-edges.md`](../../labview-captures/reports/2026-10-15-palette-edges.md);
   spec/06 §6.3), checked in the running editor.*
   *Unbundle By Name (#23) done on 2026-10-15 (DT-050, spec/04 Rule 21l, spec/05 Rule 78b): Functions ▸ Programming ▸
   Cluster, Class, & Variant captured and declared (only the cluster side planned; classes and Variant greyed), Unbundle By
   Name built — the rows store the element names and take their types from the wire, grow by the bottom handle, change by
   the click list or Select Item ▸, and lose a row with Remove Element — measured in LabVIEW
   ([`2026-10-15-unbundle-by-name.md`](../../labview-captures/reports/2026-10-15-unbundle-by-name.md)) and checked in the
   running editor at LabVIEW's 55 × 17 and 58 × 49. Bundle, Unbundle and Bundle By Name stay greyed until a program needs them.*
   **The enum's seam with the window, from the review of the #32 commit** (all four found by reading
   and running, none by the 581 tests); (a), (b) and (d) done on 2026-10-14, (c) on 2026-10-15:
   *(a) done: the Edit Items dialog had taken `pan.dialogo`, the field the Chart History dialog's
   keydown writes into by mistake (`dialogo:` where it meant `graphDialog:`, there since before), so
   typing a digit in Chart History Length made the next paint call `EI.view` with that dialog and
   throw. The items dialog now has `itemsDialog`, its own field, and the old typo is gone with the
   routing that held it.*
   *(b) done: `Enter` and `Escape` were taken by the window before they reached the dialog, so the
   measured Enter — commit the row and insert an empty one below — could not be reached in the editor
   at all. Each dialog now exports `key(dialog, event)` and `click(dialog, id)` returning an intent
   (`dialog`, `accept`, `cancel`, `explain`), `editor/src/window/modal-dialog.mjs` says which dialog
   is open, and the shell only applies what it is told; the Chart History dialog follows, and its
   greyed parts explain themselves (DT-035).*
   *(c) done on 2026-10-15: the dialog's Delete was measured again
   ([`2026-10-15-enum-delete.md`](../../labview-captures/reports/2026-10-15-enum-delete.md)) because
   the two reports of 2026-10-14 contradicted each other, and both were half right: Delete goes by
   the name and the selection, not by the row count, and on the last row it empties that row instead
   of removing it, so an enum never has zero items. Solder's hard-coded "disabled with a single row"
   was wrong and is gone; the eight colours were re-measured in the main session on the full-res
   captures before changing anything. The first attempt, on the night of 2026-10-14, never reached
   LabVIEW because the VM sat on a Windows update
   ([`2026-10-14-enum-delete-not-measured.md`](../../labview-captures/reports/2026-10-14-enum-delete-not-measured.md)).*
   *(d) done: `test/editor/modal-dialogs.test.mjs` crosses the seam — the chart dialog is never
   handed to the items module, Enter while writing a row is not OK, a greyed tab explains itself.
   Its absence is what let (a) and (b) through with every test green, the shape of finding #32
   itself.*
4. **Loose ends that mislead**, left half done in stage 1: the borders of the structures report no
   values to probes and Highlight Execution (tunnels, shift registers, "i", "N"); the warning triangle
   and its list; anything step 3 finds that looks done but is not. Also: the explanation of a hole
   opened over a modal dialog does not dismiss when something else in the dialog is clicked (it
   swallows the mousedown before the click-outside rule); the same in OVI Properties, so it is fixed
   for all of them at once (seen 2026-10-14,
   [`2026-10-14-editor-dialog-check.md`](../../labview-captures/reports/2026-10-14-editor-dialog-check.md)).
   *The explanation over a modal dialog done on 2026-10-16: a click anywhere else in Edit Items, Select Item, Chart
   History or OVI Properties closes it, and a click on another greyed part opens that one in its place
   (`clicEnDialogoModal`, `test/editor/window-state.test.mjs`); checked in the running editor
   ([`2026-10-16-solder-dialog-tip.md`](../../labview-captures/reports/2026-10-16-solder-dialog-tip.md)).*
   *The borders of the structures done on 2026-10-16 (spec/05 Rule 90b): tunnels, shift registers and "i" report to probes
   and Highlight Execution as measured in LabVIEW
   ([`2026-10-16-border-probes.md`](../../labview-captures/reports/2026-10-16-border-probes.md)); an array's tag reads "#4".
   Single stepping no longer stops at constants. Checked in the running editor
   ([`2026-10-16-solder-border-probes.md`](../../labview-captures/reports/2026-10-16-solder-border-probes.md)). Found and left
   for later: the structure frames as single-step stops, the tag on N, constants tagged at the start; and for Core 1 (lesson 8)
   an array indicator cannot be built in the editor (Change to Indicator greyed, Create ▸ Indicator on a wire does nothing).*
   *Those three and the warnings done on 2026-10-16 (spec/05 Rules 89b, 90b, 90c), measured in LabVIEW
   ([`2026-10-16-warnings-frame-stops.md`](../../labview-captures/reports/2026-10-16-warnings-frame-stops.md)): Show Warnings lists
   unread constants and unwired panel terminals, the List Warnings triangle opens the list, and single stepping stops at the
   structures and at the end of the diagram; checked in the running editor
   ([`2026-10-16-solder-frame-stops.md`](../../labview-captures/reports/2026-10-16-solder-frame-stops.md)). **Step 4 is done.***
5. **The `.sdg` format frozen as version 1**: written in spec/02 that from the maintainable version on every format change
   comes with an automatic migration (the file's `"solder": 1` field is for that), with a test that
   opens the example files of each version.
   *Done on 2026-10-16 (spec/02 §4.1, DT-055): `MIGRATIONS` and `migrar` in `core/model/qvi-format.mjs`, a newer
   version refused, and `test/end-to-end/format-versions.test.mjs` opening and compiling the examples as 0.3.0-alpha
   (`.qvi`) and 0.4.0-beta (`.sdg`) saved them, kept in `test/fixtures/released/`.*

Then (DT-055, decided 2026-10-16): the maintainable **`0.4.0-beta` the weekend of 2026-10-17**, when steps 1–5
are done, and the month of maintenance (`0.4.x-beta`, fixes only).

**After the beta, first: the themes** (DT-056, decided 2026-10-16): Old School (the LabVIEW clone, for development)
and Solder (the Workbench style, the default of the releases), with LabVIEW's type colors in both. First the colors
become theme tokens with no visible change; then the Solder theme; then the Front Panel as plain HTML with panel
styles (Plain, Solder), once it is decided where a panel's style lives.
   *The tokens done on 2026-10-17 (DT-056 §9): 232 role tokens in `editor/src/themes/old-school.css`, loaded first;
   `styles.css` and `getting-started.css` keep no color, and the glyphs and views ask for a token for ink, paper,
   nodes, chrome, menus, dialogs, value tags and the Highlight Execution band. `test/editor/theme-tokens.test.mjs`
   fails on a color outside the theme or a token nobody defines, and the editor is identical pixel by pixel before
   and after ([`2026-10-17-theme-tokens.md`](../../labview-captures/reports/2026-10-17-theme-tokens.md)). Next: the
   Solder theme.*
   *A first Solder theme done on 2026-10-17 (DT-056 §1, §3 and §6 amended): `editor/src/themes/solder.css` redefines
   the tokens with the Workbench values, chosen by `SOLDER_THEME` (`editor/electron/theme.mjs`; development starts in
   Old School, a packaged release in Solder). Nodes keep their space; only primitive boxes get rounded corners, and
   wire widths stay (they say the dimension). Old School is still identical pixel by pixel. Open for review: the
   thick While Loop frame, the Case hatching, and the Old School controls on the Solder panel until step 3.*
   *Panel styles decided on 2026-10-17 (DT-058), on the branch `feature/html-front-panel`: Plain as the mother
   template, Old School, Solder and Solder Night as styles; window > project > editor through companion `.css` files;
   `SOLDER_PANEL_STYLE` until Tools ▸ Options. Next: the Plain HTML of each panel control and `plain.css`, then the
   Solder and Solder Night sheets from `docs/ideas/panel-style-mockups.html`, then the window's companion `.css`.*
   *Plain done on 2026-10-17 (DT-058 §9): `SOLDER_PANEL_STYLE=plain npm run app` draws every panel control —
   numeric and enum, string, the twelve Booleans, error in and out, 1D and 2D arrays and the three graphs — as the
   plain HTML of `editor/src/front-panel/html-controls.mjs`, in the same boxes as Old School, with
   `editor/src/panel-styles/plain.css` as the mother template under `.sd-panel`. The style is chosen in
   `editor/src/front-panel/panel-style.mjs`; Old School is untouched. `test/editor/panel-styles.test.mjs` checks the
   boxes, the hooks, the public classes and that every kind has Plain rules.*
   *One drawing only, decided on 2026-10-17 (DT-058 §5 and §9 amended): Old School becomes a panel style,
   `editor/src/panel-styles/old-school.css` over Plain's markup, and the old drawing is deleted. Next: a fixture OVI
   with every kind and state and its BEFORE capture; then, kind by kind (numeric and enum, string, the Booleans, error
   in and out, arrays, graphs), the ornament parts in `html-controls.mjs`, hidden in `plain.css`, and the Old School
   look in `old-school.css`, each proven by a pixel diff with zero changed pixels; then the old drawing and
   `drawsHtml` deleted. After that, the Solder and Solder Night sheets from the mockup, then the window's companion
   `.css`.*
   *Numeric and enum moved on 2026-10-17: Old School draws them as Plain's markup with
   `editor/src/panel-styles/old-school.css` (incrementer from `panel-styles/old-school/incrementer.svg`, written from
   `glyphs.mjs` by `scripts/old-school-art.mjs`); `OLD_SCHOOL_KINDS_OVER_PLAIN` in `panel-style.mjs` lists the kinds
   moved. Zero changed pixels in `scripts/panel-pixels/compare.sh` and in the real editor
   ([`2026-10-17-panel-old-school-numeric.md`](../../labview-captures/reports/2026-10-17-panel-old-school-numeric.md)).
   Next: string, then the Booleans.*
   *String and the Booleans moved on 2026-10-17: each Boolean style and state is an SVG of `panel-styles/old-school/`
   on the ornament part `.sd-art`, hidden in Plain. Zero changed pixels in the fixture and in the real editor
   ([`2026-10-17-panel-old-school-boolean.md`](../../labview-captures/reports/2026-10-17-panel-old-school-boolean.md)).
   Next: error in and out, then arrays, then graphs.*
   *Error in and out moved on 2026-10-17: the radix, the code's arrows and the source's scrollbar are ornament parts
   hidden in Plain; the status and the arrows are SVG files of the style. Zero changed pixels in the fixture and the
   real editor ([`2026-10-17-panel-old-school-error.md`](../../labview-captures/reports/2026-10-17-panel-old-school-error.md)).
   Next: arrays, then graphs.*
   *Arrays moved on 2026-10-17 (1D and 2D, every element type, greyed elements, typing, handles): zero changed
   pixels in the fixture and the real editor
   ([`2026-10-17-panel-old-school-array.md`](../../labview-captures/reports/2026-10-17-panel-old-school-array.md)).
   Next: the three graphs, then the old drawing and `OLD_SCHOOL_KINDS_OVER_PLAIN` deleted.*
   *One drawing done on 2026-10-17: the graphs are one classed SVG (`graph-view.mjs`), with LabVIEW's frame and
   bevels as ornament and their measured colors in `old-school.css`, and the old drawing is deleted. Every panel
   style, Old School included, draws the same markup (a test says so); Old School is identical pixel by pixel to the
   drawing it replaced, in the fixture and in the editor
   ([`2026-10-17-panel-old-school-final.md`](../../labview-captures/reports/2026-10-17-panel-old-school-final.md)).
   Next: the Solder and Solder Night sheets from the mockup, then the window's companion `.css`.*
   *Solder and Solder Night done on 2026-10-17 (DT-058 §8 amended): `editor/src/panel-styles/solder.css` dresses
   every kind with the mockup's pattern inside LabVIEW's boxes (raised controls with the incrementer inside the
   field, recessed indicators, keys and switches with volume, glowing LEDs, ISA-101 neutral "no error", flat graphs
   with the accent plot), and paints the canvas with a dot grid; `solder-night.css` imports it and redefines only
   the tokens. A new public state class `.sd-editing` gives the field being typed a halo. Both are registered in
   `PANEL_STYLES` (`SOLDER_PANEL_STYLE=solder|solder-night`); Old School is still identical pixel by pixel.
   Captures of the three examples: [`2026-10-17-panel-solder.md`](../../labview-captures/reports/2026-10-17-panel-solder.md).
   Next: the window's companion `.css` (window > project > editor).*
   *The window's companion `.css` done on 2026-10-17 (DT-058 §9): `<OVI name>.css` next to the `.sdg` styles that
   OVI's panel over the editor's style, is read again whenever it changes on disk, and follows the OVI on Save As;
   checked in the editor ([`2026-10-17-window-style.md`](../../labview-captures/reports/2026-10-17-window-style.md)).
   The project level waits for `.sdproj`. **The window style is provisional and gets no more time** (DT-058,
   priority): the styles used are Old School for development and Solder for the releases. The branch is ready to
   merge into `main` as 0.5.0-beta when the developer decides.*

**Next: the execution scheduler** (DT-061, decided 2026-10-23, amended by DT-063 on 2026-10-24), on a short
`feature/scheduler` branch from `main`: one scheduler per Run is the only thing that resumes a clump, so parallel loops
behave the same on every operating system (issue #1), and it hands ready clumps to a pool of workers over one shared
memory, so a Run uses every core as in LabVIEW (DT-063). In order:
0. Measure LabVIEW's execution systems in the VM (DT-063 §7): threads per execution system, how two loops that only
   compute spread over the cores, a reentrant subOVI called from parallel branches, and the OVI's execution settings.
   *Done on 2026-10-24 and 2026-10-25 (DT-063 "What was measured"): one thread per logical processor per execution
   system and priority; a clump resumes after a Wait on any free thread; loops of different lifetimes do not slow
   each other.*
1. `core/runtime/scheduler.mjs` with its own tests on a simulated clock: the ready queue, the timer queue ordered by
   (deadline, sequence), the inbox, Abort and deadlock as states (DT-061 §1–2, §5, §6), designed for a pool of N
   threads from the start, with N = 1 as the exact-order mode (DT-063 §1, §4).
   *Done on 2026-10-24: `createScheduler` and `createVirtualHost` (a host whose clock jumps to the next deadline), with
   `test/core/scheduler.test.mjs`: dataflow order, yields, timers by (deadline, sequence), the 1000/500 ms interleave,
   one clump at a time with N = 1 and N at once with a pool, the non-reentrant subOVI's lock in arrival order, subplans
   (`join`), answers from outside, Abort and deadlock. Nothing uses it yet: that is step 2.*
2. Every suspending import of `runtime.mjs` parks through it (`ceder`, `esperar`, `esperar_multiplo`, `entrar_subvi`,
   `correr_plan`, `correr_subvi`, the dialogs, `dep.nodo`), with the iteration budget per clump; `planificar` and
   `turn-yielder.mjs` become part of it. The existing tests stay green.
   *Done on 2026-10-24: `ejecutar` runs every clump through `createScheduler` on `createRealHost` (one thread: the
   worker is one thread of the future pool); Wait, Wait Until Next ms Multiple, the yields of a loop (budget per
   clump), subplans and subOVI calls (`join`), the non-reentrant subOVI's turn (`acquire`/`release`), the two error
   dialogs and the debugger's pauses (`waitFor`) all park through it, and Abort is a message to it. An import finds
   its clump with `currentContext()`. Highlight Execution's one clump at a time is the scheduler's
   `oneClumpAtATime`, which lets the clumps of a subplan run while their parent waits for them. `planificar` and
   `turn-yielder.mjs` are gone; issue #1's tests moved to `test/core/scheduler.test.mjs`. 804 tests green.*
3. The worker's panel writes sent at the end of each turn instead of `setTimeout(vaciar)` (DT-061 §4), and the
   editor's `worker.terminate()` when Abort gets no answer.
   *Done on 2026-10-24: the scheduler's `onTurnEnd` (the runtime's `alAcabarTurno`) comes once the clumps a turn
   resumed have parked, and when the Run ends; the worker sends its writes then (`test/core/execution.test.mjs`,
   `test/core/scheduler.test.mjs`). The editor already terminated the worker 500 ms after an unanswered Abort.*
4. The reference traces (DT-061 §8): a few OVIs with parallel waits, the order of resumes they must give, and a test
   that runs them.
   *Done on 2026-10-24: `test/end-to-end/reference-traces.test.mjs` runs OVIs with parallel loops on the virtual clock
   (`ejecutar` takes `host`) and checks every write: the 1000/500 ms loops, issue #1's waits that end together, and
   Wait Until Next ms Multiple against a plain wait, ties going to the wait made first.*
5. Node 26: the command line and `npm test` pass `--experimental-wasm-jspi` only when the running Node needs it
   (DT-061, "What was measured" 1). *Done on 2026-10-23, as a fix for 0.4 (`cli/jspi.mjs`,
   `scripts/run-tests.mjs`): `npm test` and the command line checked on Node 24.19.0, 24.22.1 and 26.12.1.*
6. Stackless clumps (DT-063 §8, decided 2026-10-25): every clump that can park, and every subOVI it calls, saves its
   live locals and resume point into a frame in the data space and returns to the scheduler, which calls it again to
   go on; JSPI is retired. Done on the single-threaded runtime first, with every existing test and the reference
   traces green, before any thread is added.
   *Done on 2026-10-25 (DT-063 §8): `core/compiler/stackless.mjs` rewrites every function that may park (a rewinding
   copy and running copies, the debugger's hooks only in the one used while debugging, only the live locals
   saved), the runtime resumes clumps through `parking` and `resumeValue`, and JSPI is gone from the runtime, the
   command line and `npm test`. A compute loop runs as fast as with JSPI with debugging off and ~35 % faster with it
   allowed. 818 tests green.*
7. The pool (DT-063 §1–3, §9: per-thread deques with work stealing, timers in the shared memory, each worker's loop
   in WebAssembly, `scheduler.mjs` kept as the reference model; §10: the panel as a transfer buffer in the shared
   memory, atomic scalars, a lock per string, array or cluster control, indicator cells and a chart ring of its
   history length walked by the coordinator): the module's memory `shared`, a stack per thread, the clumps' dependency counters with
   atomics, the lock of non-reentrant subOVIs and globals, COOP/COEP on the window that runs OVIs, and N from what step 0
   measured. The reference traces of step 4 run with N = 1 (exact order) and N > 1 (dataflow constraints and results).
   In five parts, each with its tests green: (1) the values that cross between clumps go from WebAssembly globals to
   cells of the data space; (2) the memory shared, imported and with a maximum, atomics in the encoder, a lock in the
   allocator; (3) the scheduler in the shared memory with work stealing and each worker's loop in WebAssembly,
   `scheduler.mjs` kept as the reference model (with N = 1, the same trace); (4) the panel as a transfer buffer
   (§10); (5) COOP/COEP in Electron, and N equal to the number of logical processors.
   *Parts 1–3 done on 2026-10-25, with COOP/COEP from part 5 (Chromium needs it for a shared memory)* (DT-063 §2, §3,
   §9: `core/compiler/pool-scheduler.mjs`, `test/core/thread-pool.test.mjs`). The runtime runs the module's
   scheduler on one thread, a turn per clump, and the reference traces pass unchanged; real threads are checked by
   the tests. 824 tests green.
   *Part 4 done on 2026-10-25* (DT-063 §10, `core/compiler/panel-memory.mjs`): controls, indicators and charts are
   records in the shared memory, large values under a phase-fair reader-writer lock (decided that day: "the most
   powerful"); the runtime passes over them at each turn. 827 tests green.
   *Part 5 done on 2026-10-25* (DT-063 §11, decided that day: a persistent pool in the editor): every Run of the
   editor runs on a pool of one thread per logical processor, created at the first Run, with `ejecutar` as the
   coordinator; the command line takes `--threads N`. The three examples give LabVIEW's values on one thread and on
   a pool. 840 tests green. **Step 7 is done.** Left for later: the pass over the panel at LabVIEW's pace (16 ms,
   unverified), Synchronous Display and the Value property, Highlight Execution on several threads, and the cost of
   starting Node's workers.
With stackless clumps the Rust host needs no stack switching (DT-061 §7). Measured on 2026-10-25 (DT-063 case 8): a large
array or string read by a local variable while another loop writes it is never torn in LabVIEW, so §10's lock per control stays.

**Then: hardware** (DT-064, decided 2026-10-25), before Core 1. Instruments are simulated with Crucible
(`~/Proyectos/Crucible`, SCPI over TCP today), for the measurements in the VM and for the tests alike:
1. **Instrument I/O with VISA:** first measure in the VM whether NI-VISA is installed and how the VISA palette and
   functions behave against a Crucible instrument on the host (timeouts and their codes, termination characters,
   Bytes at Port); then the resource name control, constant and wire and the VISA functions. How the native I/O
   connects to the editor (DT-039 §5) is discussed with the developer at this step, before writing it.
   *Measured on 2026-10-25: NI-VISA 26.5 is in the VM; the palettes
   ([`2026-10-25-visa-palettes.md`](../../labview-captures/reports/2026-10-25-visa-palettes.md)) and Read over a TCP
   socket against Crucible, termination, timeout and the error and warning codes
   ([`2026-10-25-visa-read-socket.md`](../../labview-captures/reports/2026-10-25-visa-read-socket.md)). Next: the
   native I/O discussion (DT-039 §5), then the resource name control and VISA Open, Write, Read and Close.*
   *Native I/O decided on 2026-10-25 (DT-065), on `feature/visa`: the `solder-io` crate (sessions over TCP sockets,
   the measured attributes and codes) and its N-API addon `solder-io-node`, built by `npm test`. Next: the Run's
   coordinator calls it as an external wait (Node first), then the `utilityProcess` in the editor, then the VISA
   resource name type, control and wire and the four functions in the compiler and the palettes.*
   *External wait and the core of the four functions done on 2026-10-26 (DT-066), on `feature/visa`: the VISA
   resource name type (`visa-resource`), VISA Open, Write, Read and Close in the catalog and the compiler, each an
   external wait that the Run's coordinator answers through the addon, on one thread and on a pool, with LabVIEW's
   measured edges ([`2026-10-26-visa-edges.md`](../../labview-captures/reports/2026-10-26-visa-edges.md): auto-open
   by name, Close of a closed session is a warning); the command line loads the addon. 848 tests green.*
   *The editor's I/O process done on 2026-10-26 (DT-065 §3): a `utilityProcess` started by the first Run with a VISA
   function and kept for the next ones, a `MessagePort` per Run handed to the run worker
   (`core/runtime/io-protocol.mjs`); a crash of it ends only it, and a Run waiting for an instrument then fails.
   Checked in real Electron against Crucible and by `test/end-to-end/io-process.test.mjs`. 854 tests green.
   *The editor done on 2026-10-26 (DT-066): the VISA resource name wire, constant, control, indicator, terminals and
   menus, Controls ▸ Modern ▸ I/O, Functions ▸ Instrument I/O with every measured subpalette (Open, Write, Read and
   Close placed, wired and run; the rest greyed with its reason), the four nodes at their measured terminals. An OVI
   built from the palettes ran in the editor against Crucible with LabVIEW's answer
   ([`2026-10-26-editor-visa-run.md`](../../labview-captures/reports/2026-10-26-editor-visa-run.md)). 890 tests green.
   *The VISA Property Node measured on 2026-10-26 (look, menus, the whole Select Property tree, and the behavior of
   Timeout Value, Termination Character and Termination Character Enable:
   [`2026-10-26-visa-property-node.md`](../../labview-captures/reports/2026-10-26-visa-property-node.md),
   [`-behavior.md`](../../labview-captures/reports/2026-10-26-visa-property-node-behavior.md)). It is the generic
   Property Node of class "Instr", so it waits for step 4 below.*
   **Order amended on 2026-10-26** (DT-064, "Amendment of 2026-10-26"); the steps from here on are:
   1. **Merge `feature/visa` into `main`** (DT-062): VISA over TCP sockets. *Done on 2026-10-26 (fast-forward,
      890 tests green).*
   2. **File I/O:** the Path type (control, constant, wire, Build Path, Strip Path), text and delimited spreadsheet
      files, the file dialogs; binary files later. Measured in LabVIEW first; each function is an external wait served
      by the I/O process (DT-065).
      *Measured on 2026-10-26 ([`file-io-palette`](../../labview-captures/reports/2026-10-26-file-io-palette.md),
      [`path-type`](../../labview-captures/reports/2026-10-26-path-type.md),
      [`file-io-behavior`](../../labview-captures/reports/2026-10-26-file-io-behavior.md)) and decided in DT-067:
      paths as a kind plus components with the host's rules, UTF-8 names, files in `solder-io`.*
      *The core of DT-067 §10 (a) done on 2026-10-26: the `path` type (one handle in memory, components in the
      `.sdg`), `core/model/paths.mjs` with the Windows rules measured, and Build Path, Strip Path, Path To String,
      String To Path, Path Type, Path to Array of Strings, Array of Strings to Path, the three constants, the path
      control and indicator terminals, and Equal?, Not Equal?, Empty String/Path? and Not A Number/Path/Refnum? on
      paths, compiled and run (`test/core/paths.test.mjs`, `test/core/path-functions.test.mjs`). 906 tests green.*
      *The editor's side of (a) done on 2026-10-26 (spec/05 §22 rules 111–112, spec/06 §19): the teal wire, the
      terminals, the three constants, File Path Control and Indicator with their browse button (the system's file
      dialog), Functions ▸ Programming ▸ File I/O laid out as measured with every subpalette (what is done placeable,
      the rest greyed with its reason), the path functions of String ▸ Path/Array/String Conversion, and the measured
      right-click menus. 945 tests green. Not checked by eye yet against LabVIEW; unverified: the function nodes'
      look and terminal positions, the constant's text width, the 32 × 32 terminal's drawing. Next: (b), the file
      refnum and the text file functions.*
      *(b) done on 2026-10-28 in the core and the editor: the `file-refnum` type, Open/Create/Replace File, Close File,
      Write to Text File, Read from Text File (Convert EOL, Read Lines), Get File Size and Delete, with all file
      semantics in `native/solder-io` (`files.rs`) and each function an external wait (`core/runtime/file-io.mjs`);
      measured again for the gaps ([`file-size-delete`](../../labview-captures/reports/2026-10-28-file-size-delete.md),
      [`file-io-gaps`](../../labview-captures/reports/2026-10-28-file-io-gaps.md)). Dialogs answer cancelled until (d)
      (DT-067, amendment of 2026-10-28). 987 tests green. Unverified: the look of the six nodes and of the refnum wire
      (being measured), the refnum control and indicator on the panel (not done), the end of line on Linux. Next:
      (c), the spreadsheet functions.*
      *(c), first half, done on 2026-10-28: Array To Spreadsheet String and Spreadsheet String To Array, measured
      ([`spreadsheet-strings`](../../labview-captures/reports/2026-10-28-spreadsheet-strings.md), which also settles the
      decimal point: always "." with LabVIEW's default), in the core (`core/runtime/spreadsheet.mjs`, spec/04 Rule 21l)
      and in Functions ▸ String with their measured terminals. 1015 tests green.*
      *(c) done on 2026-10-28: Write and Read Delimited Spreadsheet, measured again for the gaps
      ([`delimited-spreadsheet`](../../labview-captures/reports/2026-10-28-delimited-spreadsheet.md)): one external wait each
      (`file_write_spreadsheet`, `file_read_spreadsheet`), `solder-io` gains moving to the end of a file for `append to file?`,
      LabVIEW's error sources through its subVIs, Read's steps of `max characters/row`, and in the editor both nodes with
      their measured terminals and Read's instance ring (spec/05 rule 114). 1027 tests green. Not checked by eye yet against
      LabVIEW: the ring's drawing. Next: (d), the dialogs.*
      *Measured on 2026-10-29 ([`file-dialogs`](../../labview-captures/reports/2026-10-29-file-dialogs.md),
      [`file-dialog-express`](../../labview-captures/reports/2026-10-29-file-dialog-express.md)); (d) split by DT-067's
      amendment of 2026-10-29 into (d1) the functions' dialogs and (d2) File Dialog, the first Express OVI.*
      *(d1) done on 2026-10-29: an unwired path asks the Run's `dialogs` host with LabVIEW's title and mode
      (`core/runtime/file-dialogs.mjs`), the wired prompt as title; op 5 and Delete's confirm ask before replacing or
      deleting; the editor shows the system's own dialogs from Electron's main process, in the last folder chosen
      (`editor/electron/file-dialog-options.mjs`); the command line answers Cancel. Checked in real Electron under Xvfb
      ([`editor-run-dialogs`](../../labview-captures/reports/2026-10-29-editor-run-dialogs.md)). 1039 tests green.
      Departures: Delete picks only files; on Linux the "All Files" filter is not shown; an Abort leaves an open
      dialog on screen, whose answer is then ignored (unverified what LabVIEW does). Next: the DT on Express OVIs,
      measured first, then (d2) File Dialog on it.*
      *Express OVIs measured on 2026-10-29 ([`express-vi-common`](../../labview-captures/reports/2026-10-29-express-vi-common.md))
      and decided in DT-069 (lean: Time Delay, then File Dialog; dynamic data later; reviewed with the community before
      1.0). Next: the core of DT-069 with Time Delay, then the editor's expandable node and dialog, then (d2).*
      *Time Delay done on 2026-10-29 (DT-069, stage A): its runtime measured
      ([`time-delay`](../../labview-captures/reports/2026-10-29-time-delay.md)) and compiled to the scheduler's wait
      (`core/model/express.mjs`, `test/core/express-ovi.test.mjs` on the virtual host); in the editor placed from Timing,
      its configuration dialog on drop, double click and Properties, OK as one "Change Attribute" undo step, the node
      unconfigured and configured with its row, the common Express OVI menu; compared with LabVIEW's captures
      ([`editor-time-delay-compare`](../../labview-captures/reports/2026-10-29-editor-time-delay-compare.md)) and fixed.
      1061 tests green. Not matched: the title bar's icon and the rounded buttons of Windows. Next: stage B (dragging the
      bottom edge, View As Icon, the context help's configuration block), then (d2) File Dialog.*
      *Stage B done on 2026-10-29: rows grown by dragging the bottom edge (one undo step, `rows` in the `.sdg`), View As
      Icon (38 × 38, its own menu, `"view-as-icon": true` for an Express node), compared with LabVIEW
      ([`editor-time-delay-b-compare`](../../labview-captures/reports/2026-10-29-editor-time-delay-b-compare.md)) and
      fixed. 1065 tests green. Left: the context help's "configured as follows" block waits for the Context Help window
      (`configuredAsLines` is ready). Next: (d2) File Dialog.*
      *(d2) File Dialog done on 2026-10-30, which closes File I/O step 2 but binary files: measured
      ([`file-dialog-run`](../../labview-captures/reports/2026-10-29-file-dialog-run.md)), its runtime an external
      wait answered by the system's dialogs (folder, several files, filters, button label, the start folder rules),
      arrays of paths in the runtime and on the panel, its configuration dialog and node in the editor, compared with
      LabVIEW ([`editor-file-dialog-compare`](../../labview-captures/reports/2026-10-29-editor-file-dialog-compare.md))
      and fixed. 1080 tests green. Departures: Folder + New and File or folder use the system's folder picker, not
      LabVIEW's dialog with "Current Folder"; the LLB check box and Use UTF-8 are greyed with their reason. Next: step 3,
      VISA over serial; binary files when a lesson asks for them.*
      *Found on the way, to fix as its own step: an I64 or U64 indicator hands its value to the editor as a JavaScript
      number (`deWasm` in `core/runtime/runtime.mjs`), so beyond 2^53 it shows rounded digits where LabVIEW shows them
      exact; the value inside the OVI is exact.*
   3. **VISA over serial, the transport** (DT-070, amended 2026-10-30): our own serial code in `solder-io`, ASRL
      resources with their table and aliases, a new session's measured settings, and a serial transport in Crucible.
      *Measured on 2026-10-30 with a COM1 added to the VM
      ([`visa-serial-no-port`](../../labview-captures/reports/2026-10-30-visa-serial-no-port.md),
      [`visa-serial-com1`](../../labview-captures/reports/2026-10-30-visa-serial-com1.md)) and decided in DT-070.*
      *Done on 2026-10-30: `solder-io` opens ASRL resources (by number through `visa-ports.conf`, by device path, by
      alias, `COM<n>` on Windows) with termios and Win32 code of its own, the measured session settings and Read's
      stops and codes, shared ports, and the serial attributes the Property Node will write; Crucible serves a bench's
      `tipo: serial` on a real port or a pseudo-terminal. Tried in the VM: Solder's Win32 code and LabVIEW both read
      Crucible's Keithley through COM1. 1084 tests green, and 55 in Rust. Not checked by eye in the editor (the same addon runs in its
      I/O process). Next: step 4, the Property Node.*
   4. **Refnums with classes and the Property Node**, then the Invoke Node, in their own DT: classes Instr (VISA) and
      the panel controls (implicit nodes) from the start.
      *Measured on 2026-10-30 ([`panel-property-node`](../../labview-captures/reports/2026-10-30-panel-property-node.md),
      [`-behavior`](../../labview-captures/reports/2026-10-30-panel-property-node-behavior.md)) and decided in DT-072:
      one node with a class, control references in this step, Value against the panel memory waiting for the drawing,
      the other control properties answered by the editor. Next: stage (a), the catalog of properties and the core.*
      *Stage (a), first half, done on 2026-10-30: `docs/schema/properties.json` (the measured menus of GObject, Control,
      Numeric, Boolean, String, Text and Instr, with the first properties' short names, types and access), the
      `property-node` block with one terminal per row (`core/model/property-node.mjs`), Value typed by the linked
      control, the class, link, rows and Ignore Errors in the `.sdg` (`test/core/property-node.test.mjs`). 1099 tests
      green. Next: running the rows (Value on the panel memory, errors, Instr's waits).*
      *Stage (a) done on 2026-10-30: the node is one external wait (`property_node`, `core/runtime/property-node.mjs`)
      whose rows run top to bottom with the measured error rules; Value reads and writes the panel's record (an
      unwired indicator linked to a node gets one) and a write waits for `alDibujar`; Instr rows are VISA attributes
      of `solder-io` with auto-open; with no window, a panel answers Visible, Disabled, Key Focus and Label.Text
      (`windowlessPanel`). Not yet: Position and Bounds (clusters), a node inside a subOVI, the explicit control
      classes. 1113 tests green. Next: stage (b), the rows the editor's panel answers.*
      *Stage (b) done on 2026-10-30: the run worker asks the window for each panel row and for "drawn" after a Value
      write (`panel` messages), the window answers from `editor/src/front-panel/panel-properties.mjs` and shares the
      run state with the other window; the Front Panel hides an invisible object and its label, greys Disabled 2, and
      a disabled control is not operated; Position and Bounds run as clusters. Next: stage (c), the node in the editor.*
      *Stage (c) done on 2026-10-30: Create ▸ Property Node ▸ on the numeric and Boolean terminals and panel objects and
      Create ▸ Property for Instr Class ▸ on a VISA resource name, both from `properties.json` with its holes greyed; the
      implicit node drawn as measured (8 px cream header, bar, label above, 16 px rows, arrows, width around the centre)
      and the Instr one (18 px header, "Instr"); the header and row menus with Select Property, Change To Write/Read,
      Change All, Add and Remove Element, Link to ▸ Pane ▸, Ignore Errors and Create from a row, each one undo step; VISA
      Property Node in VISA Advanced; a pasted node follows its pasted control (spec/05 rules 115–119, spec/06 §20,
      `editor/src/block-diagram/property-nodes.mjs`). Next: compare it with LabVIEW by eye (stage e), then stage (d).*
      *Compared by eye on 2026-11-03 and corrected (glyphs, width, bar backing, menus that scroll). Stage (d), first
      half, on 2026-11-03: control references measured (`reports/2026-11-03-control-references.md`) and built in the
      editor: Create ▸ Reference makes a control reference constant, its Property for <class> Class ▸ an explicit node,
      Disconnect From Control turns an implicit node explicit (spec/05 rule 120). Next: measure how a node fed by a
      reference runs, then run it; the refnum control and indicator on the panel.*
      *Stage (d) done on 2026-11-03: measured how a node fed by a reference runs
      ([`control-reference-run`](../../labview-captures/reports/2026-11-03-control-reference-run.md),
      [`-errors`](../../labview-captures/reports/2026-11-03-control-reference-errors.md),
      [`-subvi`](../../labview-captures/reports/2026-11-03-control-reference-subvi.md)) and decided the strict refnum with the
      developer (DT-072, amendment of 2026-11-03): a reference is its control's index in the OVI's list, the node runs as
      the implicit one, reference out passes on with an error in, 1055 for a refnum that names no control; the control
      refnum and indicator on the panel from Create ▸ Control/Indicator, through a subOVI's connector
      (`test/core/control-reference-run.test.mjs`). 1152 tests green. Not yet: Link to on a reference, the Refnum palette,
      the refnum's menus, comparing its drawing by eye. Next: stage (e) for the explicit node and the refnum, then DT-070 §7.*
      *Stage (e) for control references on 2026-11-03: compared by eye under Xvfb
      ([`control-reference-solder-compare`](../../labview-captures/reports/2026-11-03-control-reference-solder-compare.md))
      and corrected: the refnum terminal is 38 × 38 with LabVIEW's parts, the Boolean strict node 100 px (spec/06 §20
      said 96), the glyphs redrawn, Create ▸ Control/Indicator work from the reference constant's body. Left: the strict
      nodes are 2–4 px wider by the editor's font; a submenu taller than the window does not scroll. Next: DT-070 §7
      (step 4b).*
   4b. **VISA Configure Serial Port and Bytes at Serial Port** (DT-070 §7): Configure as a polymorphic subOVI of
      Solder's own `vi.lib` built on the Property Node; greyed until then.
      *VISA Bytes at Serial Port done on 2026-11-05: measured
      ([`visa-bytes-at-port`](../../labview-captures/reports/2026-11-05-visa-bytes-at-port.md)), it is an Instr Property
      Node with the one read row "Bytes at Port", 72 × 35, placed from both Serial palettes (`test/editor/property-nodes.test.mjs`,
      `test/core/property-node-run.test.mjs`). Next: measure polymorphic VIs and vi.lib subVIs, then the DTs of `ovi.lib`
      and polymorphic OVIs, which VISA Configure Serial Port waits for.*
      *Measured on 2026-11-05 ([`polymorphic-vi`](../../labview-captures/reports/2026-11-05-polymorphic-vi.md),
      [`vilib-and-type-polymorphic`](../../labview-captures/reports/2026-11-05-vilib-and-type-polymorphic.md)) and
      decided: DT-073 (`ovi.lib`, symbolic `<ovilib>` paths, editable as LabVIEW) and DT-074 (polymorphic OVIs in a
      `.sdp` file, Automatic by the types wired, VISA classes later). Next: build them with VISA Configure Serial Port.*
      *Step 4b done on 2026-11-05 (branch `feature/polymorphic-ovis`): `ovi.lib` with symbolic `<ovilib>` paths (DT-073,
      `test/editor/ovi-lib.test.mjs`); polymorphic OVIs in `.sdp` files with Automatic, Select Type ▸, the selector ring,
      the node menu, File ▸ New... and the Polymorphic OVI window (DT-074, `test/core/polymorphic.test.mjs`,
      `test/editor/polymorphic-nodes.test.mjs`, `test/editor/polymorphic-window.test.mjs`, `test/editor/new-dialog.test.mjs`);
      LabVIEW's 36 connector patterns by their indices, the `.sdg` at version 2 with its migration (DT-075); and VISA
      Configure Serial Port in `ovi.lib/Instr/`, measured
      ([`visa-configure-serial-port`](../../labview-captures/reports/2026-11-05-visa-configure-serial-port.md)), placed from
      both Serial palettes and run against the serial test instrument (`test/core/visa-configure-serial-port.test.mjs`).
      Left: ring controls on the panel (stop bits and flow control are numeric controls), VISA classes, choosing a
      connector pattern, an icon editor (Edit Icon... takes an SVG file), the windows tried only under Xvfb. Next: step 5.*
   5. **A classic ESP32 as a DAQ by SCPI:** its command set written down with the developer, who writes the
      firmware (in parallel from step 3), and first served by a Crucible profile of it.
      *Done on 2026-11-05, in its own repository `~/Proyectos/esp32-daq` (outside Solder, as a maker's instrument):
      the SCPI command set, draft 0.1 in its `docs/scpi-commands.md`; the ESP-IDF firmware with a portable SCPI core
      tested on the host, run on an ESP32-D0WD-V3 board over USB serial (Wi-Fi/TCP untried); a Crucible profile and a
      bench that serves it on a pseudo-terminal (`crucible/`: no channel lists, digital lines or buffered acquisition,
      which a profile cannot describe); an instrument driver for Solder (`solder/ESP32 DAQ/`: Initialize, Set LED,
      Read Voltage, Set Output Voltage, Close, with the 4-2-2-4 connector), tested by Solder's runtime against that
      profile (`solder/test/driver.test.mjs`) and tried on the board; and `ESP32 LED.sdg`, a button that switches the
      board's LED. Learned: opening the port from Solder resets the board through DTR/RTS (Initialize waits 1.5 s
      and drops the boot text). Left: the command set to review with the developer; `instr.lib`, so that instrument
      drivers show in Instrument I/O ▸ Instrument Drivers (measure LabVIEW, then a DT); what NI-VISA does with DTR and
      RTS on opening a serial port; `solder run` prints a string with commas wrong (it showed `1.0` for the whole
      `*IDN?` reply); the width of a panel control is not saved (a VISA resource control cuts its text); every subOVI
      shows the same icon until the icon editor. Next: step 6.*
   6. **A DAQmx-like layer** over the ESP32, with its own DT after measuring DAQmx with a simulated NI device.
      *Decided on 2026-11-05 in [DT-076](05-decisions.md#dt-076): the layer is called **DAQ**, clones DAQmx's API one
      to one (so that NI's VIs can be opened some day) and runs on a native engine in `native/solder-io` over drivers
      that can be swapped: SCPI over VISA first, simulated by Crucible, NI-DAQmx when installed; openDAQ and Comedi as
      ideas. The notes of 2026-11-03 follow.*
      *Measured on 2026-11-06 with NI-DAQmx 2026 Q4 in the VM (a LabVIEW add-on in `C:\Program Files\NI\LVAddons\nidaqmx`)
      and simulated Dev1 = USB-6001 and Dev2 = PCIe-6361: the palette and its direct subpalettes
      ([`daqmx-palette`](../../labview-captures/reports/2026-11-06-daqmx-palette.md)) and the basic flow, all on connector
      4833 ([`daqmx-create-channel`](../../labview-captures/reports/2026-11-06-daqmx-create-channel.md),
      [`daqmx-timing-trigger`](../../labview-captures/reports/2026-11-06-daqmx-timing-trigger.md),
      [`daqmx-read-write`](../../labview-captures/reports/2026-11-06-daqmx-read-write.md)): instances, terminals, defaults,
      errors and the simulated signal. Details decided the same day (DT-076, amendment of 2026-11-06: one `daq-name`
      type with kinds, the task among them, as measured the same day; the engine and its simulated driver in `solder-io`;
      stage A). The same day DT-079 made the nodes OVIs that call a compiled `solder-daq` through a Call Library Function
      Node, so DAQ waits for step 6a.*
      *DAQ, stage A, slice 1 built on 2026-11-08 on `feature/daq` (DT-087): `native/solder-daq`, the engine apart from any
      facade, with the analog-input path (tasks, channels, Timing, Start, Stop, Clear, Wait Until Done, Read) over the
      simulated devices and a virtual clock, 14 tests. DT-087: the VIs call `nilvaiu.dll`, not `nicaiu.dll` (20 functions
      for stage A, measured), and the driver imitates it. Next: the node with LabVIEW's handles (measure first), the
      facade, the plugin's OVIs built in the editor as a user, the palette and the ESP32.*
      *DAQ, stage A, slice 2 (DT-088) on `feature/daq`: the Call Library Function Node follows LabVIEW's string and array
      formats (prototypes and dialog, measured) and passes String Handle and Array Handle at run time (`native/solder-io/src/handles.rs`,
      a library compiled by the tests). Found on the way: a 2D array parameter of the node refused a 2D wire (fixed).
      2c, the memory functions under LabVIEW's names, built on Linux on 2026-11-08 (`native/solder-memory-bridge`, loaded
      with `RTLD_GLOBAL`); measured the same day that on Windows a LabVIEW DLL looks them up in `lvrt.dll` at run time.
      On Windows the bridge is `lvrt.dll` (decided the same day), and a library linked with LabVIEW's own `labview.lib`
      found its functions there in the VM. Array elements are now aligned as `extcode.h` lays them on 64 bits (fixed).
      The Pascal string measured and built on 2026-11-12 (DT-088 §7: always 256 bytes, so a library cannot overrun it).
      Found on the way: `scripts/build-native.mjs` built nothing on Windows (fixed). The pointers to handles measured and
      built the same day (DT-088 §8): an empty value is a null handle, the library may replace it or leave it null, an
      address that is not a handle gives 1097. Every string and array format of the node now runs. Next: the facade, the
      plugin's OVIs built in the editor as a user, the palette and the ESP32.*
      *DAQ, stage A, slice 3 (DT-087, amendment of 2026-11-13) on `feature/daq`: measured the same day how a task travels
      ([`daq-taskid`](../../labview-captures/reports/2026-11-13-daq-taskid.md),
      [`daq-create-task`](../../labview-captures/reports/2026-11-13-daq-create-task.md)): Create writes the address of a
      task record LabVIEW keeps, and `taskID` is the address of the driver's own task object. Built the facade,
      `native/nilvaiu` (Solder's `nilvaiu`, its 20 exports; the analog-input path works, the rest answers -1, "not built in
      Solder yet"), the task records in the I/O process (`native/solder-io/src/task_records.rs`, offered through the memory
      bridge, version 2), and the engine's waits made outside its lock; 9 tests through `LibraryCaller`. -200088 and
      -200478 are now measured. Left: the Windows build of `nilvaiu` (its `lvrt.dll` imports) in the VM. Next: the
      `daq-name` type in the core (a task wire passes the record to an Adapt to Type parameter and the task object to a
      `uintptr_t` one), packaging `nilvaiu` in the DAQ add-on and loading it by its full path, then the plugin's OVIs built
      in the editor as a user, the palette and the ESP32.*
      *DAQ, stage A, slice 4 (DT-087 §7, decided 2026-11-13) on `feature/daq`: the `daq-name` type in the core
      (`core/model/daq-name.mjs`), one type with LabVIEW's kinds, purple and zigzag as measured; a task is laid out as
      `{ name, number, record }`, the other kinds as strings; every kind coerces to a string. The DAQ name constant, drawn
      as the VISA one. The Call Library Function Node passes a task wire as LabVIEW does: to Adapt to Type (Handles by
      Value) a cell with the record, answered by the I/O with the task it then holds; to a pointer-sized integer the task
      object (`native/solder-io/src/task_records.rs`, `node`). An OVI creates a task in Solder's `nilvaiu`, starts it and
      destroys it through the wire (`test/core/daq-task-run.test.mjs`). Not built: a string into a task (LabVIEW looks
      it up in MAX), the constant's dropdown, menus and name filter, the task control and indicator, Adapt to Type for
      anything but a task, and releasing a task when its top-level OVI stops. Left: the Windows build of `nilvaiu`. Next:
      packaging `nilvaiu` in the DAQ add-on and loading it by its full path, then the plugin's OVIs built in the editor as
      a user, the palette and the ESP32.*
      *DAQ, stage A, slice 5 (DT-087 §8, decided 2026-11-13) on `feature/daq`: the DAQ add-on's source in `addons/daq/`
      and `addons/daq-<os>-<arch>/`, with `nilvaiu` built into the platform part's `resource/` by
      `scripts/build-native.mjs`. A node naming a library without a folder (`nilvaiu.*`, as NI's VIs) loads the first
      add-on's copy by its full path (`core/model/addons.mjs`, `editor/electron/installed-addons.mjs`), in the editor's
      I/O process and on the command line; with none, the system searches as before. Found on the way: the façade's tests
      dropped their library after each call and so unloaded its tasks, failing at random (fixed in the tests; the I/O
      process always kept one). The Windows build checked in the VM the same day: `nilvaiu.dll` builds with its `lvrt.dll`
      imports, the façade's tests and the OVI that loads it from the add-on pass, and `npm test` is green there (fixed: the
      handle tests now link their library with `lvrt` and run on Windows, two tests expected `/` in paths, and the I/O
      process's Electron check imported its modules by a Windows path and hung). Left: packing the add-on for download. Next: the
      plugin's OVIs built in the editor as a user, the palette and the ESP32.*
      *DAQ, the plugin's OVIs, stage 1 (DT-087, amendment of 2026-11-13: Solder's own diagram, drawn by hand in the shape
      of LabVIEW's) on `feature/daq`: DAQ Fill In Error Info works; DAQ Start Task has its diagram but U64 stand-ins for
      the task and pattern 4815, in `addons/daq/1/ovi.lib/DAQ/`. 29 findings in
      [`daq-plugin-findings.md`](daq-plugin-findings.md); blocking: the connector pattern cannot be changed (#8) and
      there is no DAQ task control, indicator or reachable constant (#16); lost: a constant's U32 is saved as I32 (#24).
      Next: fix the blocking and lost findings, then rebuild Start Task and go on with the rest of stage A.*
      *The same day: #16 built (DAQ name controls and indicators, Create ▸ on DAQ terminals reaches the constant); #8
      fixed for Patterns ▸ after measuring LabVIEW ([`connector-pattern-change`](../../labview-captures/reports/2026-11-13-connector-pattern-change.md),
      DT-075 amendment: terminals move to the nearest cell); #24 not reproduced (a missed click). Next: rebuild DAQ Start
      Task by hand with its task terminals and 4833, run it against the add-on's `nilvaiu`, then the rest of stage A.*
      *Stage 2 the same day: DAQ Start Task rebuilt by hand with the DAQ task control and indicator and 4833, run against
      the add-on's `nilvaiu` (empty task: -200088 `<append>`; an incoming error passes through). Found and fixed: a Case
      output tunnel refused DAQ names, VISA names and arrays. Left: the DAQ control's panel menu, redrawing the task
      through the Case. Next: the rest of stage A (Create Task, Create Virtual Channel, Timing, Read, Stop, Clear, Wait
      Until Done), one family per stage, and the DAQ palette (`daq.json`).*
      *Stage 3 on 2026-11-14: Start Task's task through the Case, Stop Task and Clear Task built by hand; the three run as
      subOVIs against the add-on's `nilvaiu` (`test/core/daq-plugin-ovis.test.mjs`). Findings S3-#n in
      `daq-plugin-findings.md` (Ctrl+A in text fields, seen three times; paste position; wire direction from a tunnel).
      Next: Create Task and Create Virtual Channel (AI Voltage), which need `lvAppReference`.*
      *Fixes the same day, measured in LabVIEW first ([`editing-fixes`](../../labview-captures/reports/2026-11-14-editing-fixes.md)):
      Ctrl+A in the node's dialog and Delete on a selected text; paste centred on the last click (LabVIEW's rule, not
      the pointer); a press just past a wired tunnel starts a wire. Next: Create Task and Create Virtual Channel.*
      *Stages 4 and 5 on 2026-11-14: DAQ Create Virtual Channel (AI Voltage) and DAQ Create Task built by hand
      ([`stage4`](../../labview-captures/reports/2026-11-14-daq-plugin-stage4.md),
      [`stage5`](../../labview-captures/reports/2026-11-14-daq-plugin-stage5.md)); the whole setup Create Task → Create
      Virtual Channel → Start → Stop → Clear runs against the add-on's `nilvaiu` with LabVIEW's codes
      (`test/core/daq-plugin-ovis.test.mjs`). `lvAppReference` could not stay unwired (LabVIEW breaks an unwired Adapt to
      Type too), so the OVI Server Reference constant was measured and built, This OVI and This Application only, with
      the Application Control palette's layout (DT-090). Measured beside it: the DAQmxName class and its Controls palette
      are LabVIEW's, not the add-on's ([`daqmx-name-origin`](../../labview-captures/reports/2026-11-14-daqmx-name-origin.md)),
      so `daq-name` stays in the core. Findings S4-#n, S5-#n; the rings with free values (S4-#2) and the DAQ constants'
      palette (S5-#1) are open. Next: Timing, Read and Wait Until Done, then the DAQ palette (`daq.json`). `feature/daq` is
      merged into `main` once those are done and a whole acquisition is tried by hand (the developer, 2026-11-14), not before.*
      *Stages 6 and 7 the same day ([`stage6`](../../labview-captures/reports/2026-11-14-daq-plugin-stage6.md),
      [`stage7`](../../labview-captures/reports/2026-11-14-daq-plugin-stage7.md)): DAQ Timing (Sample Clock) and DAQ Wait
      Until Done built by hand; a finite acquisition (Create Virtual Channel → Timing at 1 kHz → Start → Wait Until Done →
      Stop → Clear) runs, and 1 MHz is -200077 at Timing. Read from `walk.json`: only the create OVIs, Start Task and
      Wait Until Done have a Case on error in; the others leave it to the node. Measured what the node does with an error
      in ([`clfn-error-in`](../../labview-captures/reports/2026-11-14-clfn-error-in.md)): it calls nothing, returns 0 and
      passes its inputs, as Solder's did (now tested, spec/04 amended); but NI's Stop Task leaves its node's error in
      unwired and so stops the task anyway: Solder's was rewired to match (a test that failed before). Start and Clear
      now run in any thread, as NI's. Next: the four analog reads of doubles, then the DAQ palette (`daq.json`).*
      *Stage 8 the same day ([`stage8`](../../labview-captures/reports/2026-11-14-daq-plugin-stage8.md)): the four
      analog reads of doubles built by hand, without a Case as NI's; they run as LabVIEW measured (a lone read starts the
      task, a finite read of -1 gives every sample, a second is -200278, two channels give a value or a row each). Fixed
      on the way: an unwired array parameter broke the node, where NI's reads leave theirs unwired. Next: the DAQ palette
      (`daq.json`), then a whole acquisition tried by hand, then the merge into `main`.*
      *Stage 9 and the palette the same day ([`stage9`](../../labview-captures/reports/2026-11-14-daq-plugin-stage9.md)):
      DAQ Create Virtual Channel, DAQ Read and DAQ Timing built by hand as polymorphic OVIs; the add-on's palette files
      (`addons/daq/1/menus/`) give Measurement I/O ▸ DAQ - Data Acquisition with LabVIEW's 6 × 4 grid, its empty cells,
      the two DAQ name constants and the rest greyed (DT-086 amendment: columns, spacers, blocks, `missing`). Next: a
      whole acquisition tried by hand from the palette, then the merge into `main`.*
      *Stage 10 the same day ([`stage10`](../../labview-captures/reports/2026-11-14-daq-plugin-stage10.md)): a whole
      finite acquisition built by a user from the DAQ palette alone runs (100 values, one cycle of the simulated sine;
      Dev9/ai0 is -200220), after fixing a DAQ name constant that lost its typed name (S10-#1). Open, not blocking: the
      command line does not find the add-on's OVIs (S10-#8), the rings, the selector's submenus and line breaks, Write,
      triggers and the Property Nodes. Next: the merge of `feature/daq` into `main` (asked of the developer).*
      *Merged into `main` and released as 0.12.0-beta on 2026-11-14, the DAQ add-on as a download of its own per platform
      (DT-081 amendment; `scripts/pack-addons.mjs`), its Windows `nilvaiu.dll` and the I/O addon built in the VM
      ([`windows-build-0.12`](../../labview-captures/reports/2026-11-14-windows-build-0.12.md)). Next: the open findings
      above, then Write, the triggers and the rings.*
      *The open findings done on 2026-11-15, each measured in LabVIEW first: rings with free values (DT-091, `.sdg`
      version 5; [`rings`](../../labview-captures/reports/2026-11-15-rings.md)), and Create Virtual Channel's two I32
      stand-ins rebuilt by hand as NI's I32 Text Rings ([`stage11`](../../labview-captures/reports/2026-11-15-daq-plugin-stage11.md));
      the selector's ':' submenus and two-line names ([`poly-selector`](../../labview-captures/reports/2026-11-15-poly-selector.md),
      DT-074 amendment); the DAQ name controls' panel menus and arrow list, and Create ▸ on a Call Library Function
      Node's parameter ([`daqname-menus`](../../labview-captures/reports/2026-11-15-daqname-menus.md), closing S5-#1);
      S10-#8 not reproduced and kept by a test. Next: DAQ Write, the triggers and the Property Nodes.*
      *DAQ Write the same day: analog output measured on both simulated devices
      ([`daqmx-ao`](../../labview-captures/reports/2026-11-15-daqmx-ao.md)) and built in the engine (`native/solder-daq`,
      split into `engine`, `input` and `output`) and in `nilvaiu`; Create Virtual Channel (AO Voltage) and the three DBL
      writes built by hand in a polymorphic DAQ Write on the palette ([`stage12`](../../labview-captures/reports/2026-11-15-daq-plugin-stage12.md),
      [`stage13`](../../labview-captures/reports/2026-11-15-daq-plugin-stage13.md)). Next: the triggers, then the Property
      Nodes; the Windows `nilvaiu.dll` is rebuilt in the VM at the next release.*
      *Stage A closed on 2026-11-15 (DT-076 §10): the digital lines and the start triggers measured on both simulated
      devices ([`daqmx-dio`](../../labview-captures/reports/2026-11-15-daqmx-dio.md),
      [`daqmx-trigger`](../../labview-captures/reports/2026-11-15-daqmx-trigger.md),
      [`daq-poly-names`](../../labview-captures/reports/2026-11-15-daq-poly-names.md)) and built in the engine
      (`native/solder-daq`: `digital`, `digital_io`, `trigger`; ports, PFI lines and digital clocks as device data) and in
      `nilvaiu` (`unbuilt.rs` is gone: every stage A function runs). Create Virtual Channel (Digital Input, Digital
      Output), the digital Bool and U32 reads, the digital Bool write and a polymorphic DAQ Trigger (Start None, Start
      Digital Edge) built by hand ([`stage14`](../../labview-captures/reports/2026-11-15-daq-plugin-stage14.md),
      [`stage15`](../../labview-captures/reports/2026-11-15-daq-plugin-stage15.md),
      [`stage16`](../../labview-captures/reports/2026-11-15-daq-plugin-stage16.md)); DAQ Trigger is no longer greyed on
      the palette. Then the editing findings that most got in the way, measured first
      ([`delete-replace`](../../labview-captures/reports/2026-11-15-delete-replace.md),
      [`terminal-hot-zones`](../../labview-captures/reports/2026-11-15-terminal-hot-zones.md)): Delete on a terminal
      selected by a click (S13-#3), the input tunnel's wire to a deleted node (S13-#4; the rest, and S11-#7, as LabVIEW),
      Replace ▸ on panel objects (S11-#1, DT-092).*
      *2026-11-16, closing stage A for 0.13.0-beta: S15-#1 (the Polymorphic OVI window's list scrolls), S14-#13 (every
      plugin OVI weighs its inputs as NI's, measured over VI Server,
      [`daqmx-weights`](../../labview-captures/reports/2026-11-15-daqmx-weights.md); the digital Create Virtual Channels
      now pass the extended error text on), S16-#9 (Timing's sample mode and active edge are I32 Text Rings), S15-#2,
      S14-#2, S16-#2 and the ring's terminal after Replace, measured in
      [`editing-small`](../../labview-captures/reports/2026-11-15-editing-small.md) and
      [`constant-wiring-zone`](../../labview-captures/reports/2026-11-16-constant-wiring-zone.md). A whole acquisition
      tried by hand from the palette ([`daq-acquisition`](../../labview-captures/reports/2026-11-16-daq-acquisition.md)):
      analog in and out, a digital line written and read, a start trigger, all without an error once Create ▸ Constant on
      a subOVI input took the control's class and default ([`create-constant`](../../labview-captures/reports/2026-11-16-create-constant.md)).
      Left for stage B: a hint when no add-on is installed (A-#2) and the findings marked so in
      [`daq-plugin-findings.md`](daq-plugin-findings.md). Next: stage B, from the waveform and timestamp types (DT-076 §10).*
   6a. **The two doors for libraries** (DT-079 §3): the Call Library Function Node (how an OVI calls compiled code when
      everything compiles to WebAssembly) and an add-ons folder like `LVAddons` (a library's OVIs, palette files, help and
      compiled code, installed as a package). Each is measured in LabVIEW first and decided in its own DT; then DAQ's
      stage A is built on them as the first library.
      *The Call Library Function Node measured on 2026-11-06
      ([`clfn`](../../labview-captures/reports/2026-11-06-clfn.md), [`clfn-run`](../../labview-captures/reports/2026-11-06-clfn-run.md))
      and decided in DT-080: LabVIEW's node and dialog, native libraries called by the I/O process, `.wasm` modules in the Run.*
      *The add-ons folder measured the same day ([`addons`](../../labview-captures/reports/2026-11-06-addons.md)) and decided
      in DT-081. Next, to build: the Call Library Function Node (core and native calls, then the editor; `.wasm` may wait
      until after DAQ), the add-ons folder, then DAQ's stage A as the first add-on.*
      *The Call Library Function Node built on 2026-11-06 (branch `feature/clfn`): the core and its native calls
      (`native/solder-io/src/library.rs`, libffi; Linux and Windows), the external wait, error 1097 when the I/O process
      ends, and in the editor Functions ▸ Connectivity, the node, its menu and its dialog (spec/04 Rule 21m, spec/05 §24
      rules 126–129, spec/06 §21). Left: comparing it by eye with LabVIEW; `.wasm` modules; a library named in the dialog
      that cannot load breaks the OVI in LabVIEW (a run-time 7 in Solder); the error in's behaviour; the Libraries &
      Executables subpalette is narrower than the measured 166 px. Next: the add-ons folder.*
      *The add-ons folder, first part, built on 2026-11-07 (DT-081 §1 to §4): the manifest, the two folders read at
      start-up and `<ovilib>` paths over ovi.lib and each add-on's `ovi.lib/` (`core/model/addons.mjs`,
      `editor/electron/installed-addons.mjs`). Left: the add-ons' palettes, then DAQ's stage A as the first add-on.*
      *Palettes decided on 2026-11-08 (DT-086), in two steps: (1) palettes read from JSON files that reproduce LabVIEW's
      `.mnu` structure, add-ons first (`.mnu` reader later); (2) palettes that show only what the files name, with no greyed
      entries, as LabVIEW's. Measured in [`mnu-format`](../../labview-captures/reports/2026-11-08-mnu-format.md).*
      *Step 1 built on 2026-11-08 (`core/model/palette.mjs`, `editor/electron/installed-addons.mjs`): Measurement I/O names
      `Categories/Measurement/daq.json` (`menu` in the inventory) and an add-on that brings it fills the palette. Left:
      the other hooks (FPGA, the entries of `root.mnu`), spacers, the `.mnu` reader, then step 2 (nothing greyed), which
      touches every palette and deserves its own plan; then DAQ's stage A as the first add-on.*
      *Open before step 5 (talked over with the developer on 2026-11-03, nothing decided): **what Solder uses instead
      of DAQmx**, its own name (DAQmx and NI-DAQ are NI's trademarks, as OVI stands for VI, DT-071) and its approach.
      Ideas: DAQmx's programming model (tasks, named channels, hardware timing, triggers, waveforms) over engines
      that can be swapped in `native/solder-io`: SCPI over VISA for our ESP32 and GateMate first, NI's NI-DAQmx C
      library only when the user installs NI's driver (as Python's `nidaqmx` does), Comedi maybe never. Copy the
      model, never NI's code, icons or texts; read the driver's licence before an NI engine. Step 5 may start with
      an instrument driver (subOVIs in `ovi.lib` over VISA). The ESP32 speaks SCPI for control and IEEE 488.2 binary
      blocks for data, read in blocks, with a binary streaming mode only if a measured need appears.*
   7. **The rest of OVI Server** (Open OVI Reference, the OVI and Application classes).

   Left over from VISA, to take up when they fit: finding VISA resources (the dropdown, Select Item, VISA Find
   Resource); the constant's text width (LabVIEW's font is not identified); greyed menu rows show no reason on hover
   (every menu of the editor). *Packaging the addon done in 0.7.0-beta (2026-10-28): one per platform, Windows'
   built in the Windows virtual machine (`scripts/build-native.mjs`).*

**OVI files are `.ovi`** (DT-094, decided on 2026-11-16). One step, on `main`. *Done on 2026-11-16; the Windows
installer's association is unverified until it is tried in the virtual machine. At the release, the DAQ add-on's
`MinimumSupportedSolderVersion` is raised to that version, the first that opens `.ovi`.*
1. `editor/src/common/ovi-paths.mjs`: `.ovi` is the extension Save As writes; `.sdg` and `.qvi` still name an OVI file,
   open and keep their names on Ctrl+S.
2. The subOVI lookup of DT-094 §3: a callee named with one of the three extensions that is not found is looked for
   with the other two (core and editor alike), with its test.
3. Rename what Solder ships (`ovi.lib/`, `addons/` and their palette files, `examples/`) and the subOVI paths inside;
   `cli/solder.mjs`'s usage; `package.json`'s file associations (`.ovi`, `.sdg`, `.qvi`, named "Solder OVI").
4. The living documentation: CLAUDE.md, README, `docs/README.md`, `spec/`, the Getting Started pages, this plan.
5. The CHANGELOG's "Unreleased": a feature, so the next release raises MINOR.

**The language's everyday types** (DT-093, decided on 2026-11-16). The hardware stage closes with DAQ's stage A; fixes
to it go on, new fronts wait for step 6.
1. **Split the compiler** (DT-089, brought forward by DT-093 §2): `core/compiler/compiler.mjs` into modules of one
   responsibility, moving code without changing what it emits (the `.wat` of the examples compared before and after).
   Try `tsc --checkJs` over `core/` in the same step; keep it only if it costs little.
   *Started on 2026-11-16, moving code without changing what it emits (every OVI of the repository, 51 files of
   `examples/`, `ovi.lib/`, `addons/` and `test/fixtures/`, compiled with `cli/solder.mjs wat` before and after:
   identical), with the names moved rewritten in English. Out so far: `instructions.mjs`, `wasm-types.mjs`,
   `host-imports.mjs`, `runtime-functions.mjs`, `memory-ops.mjs`, `panel-data.mjs`, `constants.mjs` (`constantOf`, the
   zero cluster, `ERROR_FIELDS`) and the families in `nodes/` (data manipulation, strings, Format/Scan and their
   `host-rows.mjs`, files, VISA, timing, Expression Node, Property Node, Call Library, arithmetic and comparison,
   arrays), `array-rows.mjs` (a 2D array's rows through an indexed tunnel), `subovi-calls.mjs` and `panel-io.mjs`;
   `compileOVI` is `compileOVI` and `runnableOVI` `runnableOVI` (DT-071). `compiler.mjs` is down from 3,261 to 1,705
   lines; then the table (`node-table.mjs`, `NODE_EMITTERS`), the clump ordering (`clumps.mjs`, in English), what the
   compiler knows of node kinds (`node-kinds.mjs`), and `compileOVI` (`compile-ovi.mjs`), whose inner groups became
   parts that share the OVI's state through one object, their bodies unchanged: `panel-registry.mjs`,
   `debug-hooks.mjs`, `node-emission.mjs`, `loop-structures.mjs`, `case-structure.mjs`, `sequences.mjs`.
   `compiler.mjs` is the entry point alone (172 lines). Left for DT-089 §4's limits: 27 functions over 30 lines (the
   Case's and the loops' emitters, about 150 each; `compileOVI`'s set-up, 187; `contexto`; `callLibrary`;
   `propertyNode`), the inline emitters of `node-table.mjs` (597 lines), the three files that were large before
   (`pool-scheduler.mjs` 638, `stackless.mjs` 494), and the Spanish inside the parts. *Closed on 2026-11-16 as a
   ratchet:* `test/core/compiler-limits.test.mjs` lists what was over the limits then, which may shrink and never
   grow; each long function is split by the Boy Scout rule when a later step touches it (the Case's and the loops'
   emitters with the clusters). `tsc --checkJs` is kept (2026-11-16, TypeScript 7.0.2 pinned, `tsconfig.json` over
   `core/`, 0.7 s): `test/core/typecheck.test.mjs` fails on any type error over the 48 listed when it came in (all
   JSDoc that says less than the code), so a name left behind by a rename fails the suite. **Step 1 is done.**
   The `.wat` comparison does not reach every node (no example uses Delete From Array): a name left behind shows only
   in the suite, so it runs after every move. A rename by regular expression also hits quoted names and spread calls (`"rotar"`, a host import, became
   `"rotate"` once; `...convertir(` was missed once): after each rename, look for both.*
   **Style debts seen while splitting** (2026-11-16; counts over `core/`, `editor/` and `cli/`). Each goes against a
   written rule, so each is to be changed; the ones inside the compiler go with this step, the rest by the Boy Scout
   rule or as their own step where noted:
   - **"VI" in Solder's own names** (DT-071): *done on 2026-11-16*. Every identifier, file name and comment of `core/`,
     `editor/`, `cli/`, `scripts/` and `test/` says OVI (`subOVI`, `oviName`, `openOVIs`, `ovi-paths.mjs`,
     `subovis.test.mjs`…), and the Electron channels are `ovi:…`; the inventory's test references follow. Kept on
     purpose: LabVIEW's and NI's own names (NI-VISA's `VI_SUCCESS`…, "LabVIEW's VI", `.vi`, `vi.lib`), and what the
     `.ovi` format stores — the node type `"subvi"`, a subOVI's `config.vi`, the file's `vi` key and the block
     `vi-server-reference` —, which need a format migration (DT-055) and a decision of their own.
   - **Spanish in identifiers** (CLAUDE.md "Language"): the emitting context every node emitter receives (`e.entrada`
     310 uses, `e.temporal` 182, `e.celda` 202, `e.bufer`, `e.cadena`, `e.cableada`, `e.tIn`/`e.tOut`), the graph's
     `nodo`/`nodos`/`tipo` (over 1,300) and the catalog's `puertos`/`bloque`; `compilar`, `BLOQUES`, `LARGOS`,
     `funcionesMemoria`, `CELDAS`, `CIMA`, `EXPORTADAS`, `bloqueCadena`; graph.mjs's `tipos`, `orden`, `ejecutable`,
     `requerido`; runtime.mjs's `ejecutar`. The emitting context is renamed with `compile-ovi.mjs`; the graph's names
     touch the editor and the format, so they are a step of their own.
   - **Spanish data keys that cross to the runtime**: a cluster layout's `tam`, `campos`, `off`, `nombre`, `tipo`, an
     array element's `carga`, `guarda`, `ref`, panel data's `disposicion`, `elemento`, and the imports' `modulo`,
     `nombre`. Both sides (compiler and `core/runtime/`) change in one go, or the runtime reads nothing.
   - **Spanish text a user reads**: the command line answers `se puede ejecutar` (`cli/solder.mjs`); the Electron
     channels are named in two languages (`vi:guardar` beside `vi:open-path`).
   - **Single-letter names** (rule 9): `g`, `n`, `c`, `t`, `e`, `x`, `k` across the compiler (over 250 arrow functions
     with such parameters before the split); the moved modules no longer have them.
   - **Long functions** (rule 9, about 30 lines): `compileOVI` (about 840), the inline emitters of `BLOQUES`,
     `propertyNode` (about 50) and `callLibrary` (about 75), moved as they were; they are split once the move ends.
   - **Leftovers of DT-051**: `qvi-format.mjs`, `qvi.schema.json` and "`.qvi`" in comments, for what is now an `.ovi`.

2. **Clusters made by the user**: cluster control, indicator and constant, Bundle and Unbundle, the cluster order.
   *Measured on 2026-11-16 ([`cluster-panel`](../../labview-captures/reports/2026-11-16-cluster-panel.md),
   [`cluster-diagram`](../../labview-captures/reports/2026-11-16-cluster-diagram.md)) and decided in DT-095. Core done
   the same day: `core/model/user-cluster.mjs` (type and value derived from the elements), format version 6
   (`elements`, spec/02 §4.4), the `cluster-constant` block, the cluster emitters in `nodes/clusters.mjs`,
   `test/core/user-clusters.test.mjs` (the measured run: "hi", TRUE, 3). Next, the editor, in stages: (a) the panel's
   Cluster shell, dropping controls into it, its terminal and wire; (b) Reorder Controls In Cluster and Change to
   Indicator; (c) the Cluster Constant; (d) Bundle and Unbundle from the palette, taking the wired cluster's elements.
   Stage (a) built on 2026-11-16 (`editor/src/front-panel/cluster-panel.mjs`, `-view.mjs`, `-menus.mjs`; spec/05 §26
   rules 135–137, spec/06 §22) and tried under Xvfb
   ([`cluster-shell-editor-try`](../../labview-captures/reports/2026-11-16-cluster-shell-editor-try.md)). Left: the
   subpalette's title says "Data Containers" where LabVIEW says "Data Container"; an element's own menu, label editing,
   value operating and dragging it out of the shell.*
   *Stage (b) measured and built on 2026-11-17 ([`cluster-reorder`](../../labview-captures/reports/2026-11-17-cluster-reorder.md),
   [`cluster-indicator`](../../labview-captures/reports/2026-11-17-cluster-indicator.md); spec/05 rules 138–139):
   Change to Indicator / Control on the shell, and Reorder Controls In Cluster... with its frames, badges and toolbar.
   Left: an element's own menu and the terminal's (where LabVIEW also has Change to Indicator), the darkened shell bevel,
   the title without " Front Panel", LabVIEW's reorder cursor.*
   *Stage (c) measured and built on 2026-11-17 ([`cluster-constant-geometry`](../../labview-captures/reports/2026-11-17-cluster-constant-geometry.md),
   [`cluster-constant-elements`](../../labview-captures/reports/2026-11-17-cluster-constant-elements.md); spec/05 rules
   140–142): the Cluster Constant on the diagram (`editor/src/block-diagram/cluster-constant*.mjs`), its elements dropped,
   dragged in and out, typed into and deleted, its terminal shown on hover of the frame, its eight handles, its frame menu
   (Label, Change to Control / Indicator, Create ▸ Constant / Control / Indicator, Reorder Controls In Cluster... on the
   diagram) and the element's menu (Representation ▸). Two facts of 2026-11-16 corrected: the terminal shows only while the
   pointer is over the frame, and a Boolean-only constant is magenta. Left: the element menu's Visible Items ▸ and Create ▸,
   Display Format..., AutoSizing's other modes, View Cluster As Icon, the panel place of Change to (unverified); Undo of
   Change to works in Solder where LabVIEW greys it; Create ▸ Control crashed LabVIEW and is built as on any constant. Tried by hand under Xvfb
   ([`cluster-constant-editor-try`](../../labview-captures/reports/2026-11-17-cluster-constant-editor-try.md)); found and
   left: a rubber band touching the interior selects the cluster, not the elements in the band (LabVIEW unmeasured); an
   indicator created from the constant shows its values before a run (unmeasured); the broken wire after a reorder says
   "expects cluster and the wire carries cluster", which does not say the order differs; once, after Error list dialogs,
   Create ▸ Constant did nothing and a loose-end wire appeared (not reproduced).*
   *Stage (d) measured and built on 2026-11-17 ([`bundle-unbundle`](../../labview-captures/reports/2026-11-17-bundle-unbundle.md);
   DT-098; spec/05 rules 143–144): Bundle and Unbundle keep a copy of the wired cluster's type and follow it after every
   edit (`core/model/wired-clusters.mjs`), their rows by index; Bundle wired at the top passes its unwired rows through
   (3 True yo, as LabVIEW's run), unwired it builds a cluster of its rows and stretches; type marks, menus with Add Input
   and Remove Input, Create ▸ on a cluster terminal giving a cluster of its elements. **Step 2 is done.** Left: the
   unwired Unbundle's one empty output, Add/Remove Input on a Bundle wired at the top, marks of types other than I32,
   DBL, Boolean, String and cluster, the wires of rows that vanish (unverified), Create ▸ on an Unbundle's body. Tried by
   hand under Xvfb ([`bundle-editor-try`](../../labview-captures/reports/2026-11-17-bundle-editor-try.md)): it found that
   a user's cluster on the panel showed no run values (read by label after DT-095 §1 made the value a list; fixed the
   same day, by index). Found and left: Create ▸ Indicator on several outputs stacks the terminals upward to the
   toolbar; once, deleting a created indicator left a wire with no source (steps unclear); a body Create ▸ Indicator that
   did nothing once was not reproduced.*
   *Amended on 2026-11-16 (DT-095 §1): a cluster's value is the list of its elements' values in cluster order, not a
   record by name (a Cluster Constant holding 1 and 2 gave 2 and 2); Solder's own clusters stay records. Stages (c) and
   (d) build on it.*
2b. **Projects: the Project Explorer and `.sdproj`** (DT-099, decided on 2026-11-17), brought before the editor of
   type definitions: the `.sdproj` is the `.lvproj` one to one in JSON. First the measurements DT-099 lists; then the
   core (`core/model/project.mjs`, the schema), then the window in stages.
   *Measured on 2026-11-17 ([`project-explorer-s1`](../../labview-captures/reports/2026-11-17-project-explorer-s1.md):
   the window, its eight menus, the toolbar, saving, the `.lvproj` text, Dependencies never written;
   [`project-explorer-s2`](../../labview-captures/reports/2026-11-17-project-explorer-s2.md): each item's menu, virtual,
   snapshot and auto-populating folders, the order, a VI's window title "… on P1.lvproj/My Computer", the Files tab,
   Remove From Project and the close prompt). Core done the same day: `core/model/project.mjs` (blank project, read and
   write in LabVIEW's order, Add ▸ File / Folder (Snapshot) / Folder (Auto-populating), New ▸ Virtual Folder, the
   Dependencies closure), `docs/schema/sdproj.schema.json`, spec/02 §9, `test/core/project.test.mjs`. Next, the editor,
   in stages: (a) the Project Explorer window (Items tab, tree, menus and toolbar with the rows not built greyed),
   File ▸ Create Project... / Open Project... / Save Project / Close Project with the Create Project dialog and the
   close prompt; (b) Add ▸ and New ▸ VI / Virtual Folder, Remove From Project, rename, drag into folders; (c)
   Dependencies filled from the hierarchy, refreshed, and auto-populating folders watching the disk; (d) OVIs opened
   from the project ("… on P.sdproj/My Computer", Window ▸ Show Project) and the Files tab.*
   *Stage (a), first part (a1), on 2026-11-18: the Project Explorer window as a page of its own
   (`editor/src/project-explorer/`, `editor/project.html`, `editor/electron/project-window.mjs`): the eight menus row by
   row, the toolbar, the Items and Files tabs (Files greyed), the tree with its expanders, selection and the measured
   right-click menus, Expand All and Collapse All; every row not built greyed with its reason (inventory: 268 rows).
   The `.sdproj` keeps the window's place (DT-099 §4) and the tree is kept in LabVIEW's order. A tall menu stays under
   the menu bar and scrolls (shared `menuContextual`). Tried under Xvfb
   ([`project-explorer-editor-try`](../../labview-captures/reports/2026-11-18-project-explorer-editor-try.md)). Next,
   (a2): File ▸ Create Project... (the Create Project dialog, Blank Project) in every window and in Getting Started,
   Open Project..., Save Project with "Name the Project", Close Project with its prompt, the window list of Window ▸,
   and no Getting Started after Close Project (LabVIEW shows none).*
   *Stage (a2) on 2026-11-18, after measuring what it lacked
   ([`project-explorer-s3`](../../labview-captures/reports/2026-11-18-project-explorer-s3.md)): File ▸ Create Project...
   in every window and in Getting Started with the Create Project dialog (Blank Project and Blank OVI built; templates,
   sample projects, filters and Keyword greyed) and the Open Items question (Add unmeasured, a hole); several projects
   open at once, "Untitled Project N" never reusing a number; Open Project... and File ▸ Open... of a `.sdproj`; Save
   Project with "Name the Project (…)" keeping the window's place; Close Project with its question; Exit asking about
   projects; Getting Started minimized after the last project; the Window menu's list in the explorer
   (`editor/electron/project-manager.mjs` and its pure modules, `editor/src/create-project/`). Tried under Xvfb
   ([`project-flows-editor-try`](../../labview-captures/reports/2026-11-18-project-flows-editor-try.md)). Unverified
   there: the minimized Getting Started (no window manager). Left: Recent Projects / Recent Files, the "List unsaved
   changes..." link, the Window list's underlined numbers and the OVI windows' own Window list. **Stage (a) is done.**
   Next, (b): Add ▸ and New ▸ OVI / Virtual Folder, Remove From Project, rename, drag into folders.*
   *Stage (b) on 2026-11-18, after measuring it
   ([`project-explorer-s4`](../../labview-captures/reports/2026-11-18-project-explorer-s4.md)): the core edits the tree
   by an item's place (`core/model/project-tree.mjs`: remove, rename, move, add into a folder, always in LabVIEW's
   order); the window has Add ▸ File / Folder (Snapshot) / Folder (Auto-populating) with "Unable to Add Items", New ▸
   Virtual Folder with in-place naming, F2 on folders, Remove From Project with "Remove Items", dragging into folders,
   and paths stored relative to the `.sdproj` and rebased on its first save (`editor/electron/project-paths.mjs`,
   `editor/src/project-explorer/project-explorer-edit.mjs`). Tried under Xvfb
   ([`project-tree-editor-try`](../../labview-captures/reports/2026-11-18-project-tree-editor-try.md)). Decided without
   LabVIEW's rule: a folder dropped on a folder always nests; Solder's asterisk marks every change (LabVIEW's omits Add
   and Remove, measured). Left for (d): New ▸ OVI and renaming an OVI item (LabVIEW renames its file through "Save the
   VI (…) As"). Next, (c): Dependencies filled from the hierarchy, Refresh, auto-populating folders read from the disk
   and watched, Stop Auto-populating and Convert to Auto-populating Folder....* *Stage (a2), on 2026-11-18: File ▸ Create Project...
   in the Project Explorer, the OVI windows, the Polymorphic window and Getting Started (menu and button), with the Create
   Project dialog (`editor/src/create-project/`, `editor/create-project.html`) and the Open Items question; Open Project...
   and File ▸ Open... for `.sdproj`; Save Project ("Name the Project"); Close Project with its prompt and Getting Started
   minimized after the last one; the Window menu's list; the `SOLDER_PROJECT` switch is gone. The windows and dialogs
   are `editor/electron/project-manager.mjs`, the rules pure in `project-registry.mjs`, `project-dialogs.mjs` and
   `project-window-list.mjs`. Unmeasured and greyed: what Add does in Open Items, its "Do not show again" box, the dialog's
   tree filters and Keyword, Save Project and Close Project of an OVI window (no OVI belongs to a project until (b)).*
   *Stage (c) on 2026-11-21, after measuring the auto-populating folders
   ([`project-explorer-s5`](../../labview-captures/reports/2026-11-21-project-explorer-s5.md)): Dependencies read from
   the items' files whenever the project opens, is edited, refreshed or an OVI is saved (the closure of subOVIs,
   polymorphic instances and `.octl`, `ovi.lib` in its folder first; `editor/electron/project-dependencies.mjs`), with the
   measured menus of its rows, Refresh and a dependency's Open; an auto-populating folder shows the disk (folders first,
   hidden files not, its folders with their own menu) and is watched (`editor/electron/project-disk-requests.mjs`); Stop
   Auto-populating, Convert to Auto-populating Folder... ("Select Folder to Connect", files outside it moved to My
   Computer) and a folder deleted on disk turning virtual (`core/model/auto-populating.mjs`); Open on an OVI of the
   folder. Tests: `test/editor/project-dependencies.test.mjs`, `project-auto-populating.test.mjs`; tried under Xvfb
   ([`project-stage-c-editor-try`](../../labview-captures/reports/2026-11-21-project-stage-c-editor-try.md)). Left, differing from
   LabVIEW: a watched change does not make the project unsaved (LabVIEW asks on close, with no asterisk); "Undo File
   Rename?" for a file renamed on disk; a folder created while open is sorted, not appended. Unverified: whether
   Dependencies follows unsaved edits of an open OVI (Solder reads the files), how LabVIEW marks a missing dependency
   (Solder: italics) and the titles of an OVI opened from Dependencies or an auto-populating folder. Next, (d): the Files
   tab, Window ▸ Show Project, renaming an OVI item, and Close Project closing the project's OVIs.*
   *Stage (d), first part, on 2026-11-22: Close Project closes the project's OVIs, asking about each with unsaved changes
   ("Save changes? (Close Project)", the box "Apply same action to the remaining N affected items" with Save - All /
   Don't Save - All, the OVIs created last first and the project last: s3 "Extras"), and the last OVI closing no longer
   shows Getting Started while a project is open (unverified in LabVIEW); Rename... of an OVI item ("Save the OVI (…) As",
   the file moved at once with its subOVIs' paths rebased, `editor/electron/ovi-file-rename.mjs`; s4 "Rename"). Tests in
   `projects.test.mjs` and `project-explorer-edit.test.mjs`. Tried under Xvfb
   ([`project-stage-d-editor-try`](../../labview-captures/reports/2026-11-22-project-stage-d-editor-try.md)), which found
   the page's last messages reaching the main process after its project was gone (fixed); the GTK dialog proposes
   "a.ovi" with the extension, where LabVIEW selects "a". Unverified: the order among several affected items, a
   renamed OVI's callers (Solder's keep the old path), renaming onto a file that exists (Solder refuses), Rename of a new
   OVI never saved (nothing). Left for (d): Window ▸ Show Project and the OVI windows' Window and Project menus, which
   need the OVI window's Window menu measured first, and the Files tab.*
   *Stage (d), second part, on 2026-11-22, after measuring the menus
   ([`vi-window-menu`](../../labview-captures/reports/2026-11-22-vi-window-menu.md)): the OVI windows' Window menu (Show
   Block Diagram / Show Front Panel, Show Project, Tile Left and Right, the open windows most recently active first, the
   Project Explorers as a group) and Project menu (Create, Open, Save and Close Project built, the rest greyed with its
   reason; outside a project only Create and Open enabled), File ▸ Save Project and Close Project acting on the OVI's
   project, Show Project bringing its explorer forward, restored (`editor/src/window/project-menus.mjs`,
   `common/window-list-menu.mjs`; `test/editor/ovi-project-menus.test.mjs`). Tried under Xvfb
   ([`ovi-project-menus-editor-try`](../../labview-captures/reports/2026-11-22-ovi-project-menus-editor-try.md)), which
   found the window asking for the list not counted as active without a focus event, and Save Project's questions piling
   up when clicked again (both fixed). Unverified: Show Project with two projects
   open; docked, the Window menu's list is the one read when the page last had the focus. Left for (d): the Files tab
   (Show Other Project View, Ctrl+E in the explorer).*
   *Stage (d), third part, on 2026-11-22, after measuring it ([`files-tab`](../../labview-captures/reports/2026-11-22-files-tab.md)):
   the Files tab, built from the Items tree and the project file's path (`editor/src/project-explorer/files-tree.mjs`,
   `files-view.mjs`): the drive at the root, the folders down to every file of the items, the auto-populating folders,
   the dependencies and the project file, folders first and by name; the chains to the project's folder and the
   dependencies' open the first time; its seven measured menus with Open, Show in Items View, Rename... of an OVI, Expand
   All and Collapse All built; Window ▸ Show Other Project View (Ctrl+E) and every Show in Files View carrying the
   selection; a double click opens an OVI or a folder (`test/editor/project-files-tab.test.mjs`). Decided without
   LabVIEW, which runs on Windows only: a POSIX root is drawn "/". Not built: Remove from Project, Move on Disk...,
   Explore..., Arrange By, Properties in the Files menus; the toolbar's greying follows the Items selection. Tried under
   Xvfb ([`files-tab-editor-try`](../../labview-captures/reports/2026-11-22-files-tab-editor-try.md)): as measured; it
   found the OVI window's footer showing the greyed sample instead of its project (now "P.sdproj/My Computer", its menu
   still a hole) and a Save through the GTK dialog with "first.ovi" typed writing `first.ovi.ovi`, now undone for OVIs,
   polymorphic OVIs and projects (`withoutDoubledExtension`, ovi-paths.mjs; unverified which part of the dialog adds it).
   **Stage (d) is done, and with it step 2b** (left: Recent Projects / Recent Files, Open Items' Add, the project
   rows not built).*
3. **Type definitions** and strict type definitions, in `.octl` files (DT-093 §5): Make Type Def., the control editor,
   updating the instances. *Decided in DT-096 (2026-11-16): the type on a wire stays structural and the link to the
   `.octl` lives on the object, with a copy of the definition. First, the measurements DT-096 lists.* *Measured on
   2026-11-17 ([`typedef-wiring`](../../labview-captures/reports/2026-11-17-typedef-wiring.md),
   [`typedef-update`](../../labview-captures/reports/2026-11-17-typedef-update.md)); DT-096 amended: wires stay
   structural with a red dot where the ends follow different files or kinds, a missing `.octl` breaks the OVI, and an
   update that would change a stored default waits for Review and Update from Type Def.... Next: the core (the link,
   the `.octl` format and schema, the broken state of a missing file), then the editor in stages.*
   *Core, first part, on 2026-11-17: the link `typedef: { path, strict }` on a panel object or a constant (format
   version 7, spec/02 §4.4), the `.octl` file and its schema (`core/model/type-definition.mjs`,
   `docs/schema/octl.schema.json`), the `.octl` files read with the hierarchy (command line and editor) and rebased by
   Save As, and a missing one breaking the OVI with LabVIEW's words (`test/core/type-definitions.test.mjs`). Found on
   the way and fixed: the schema refused a Cluster Constant's `elements`, and a cluster inside a cluster was written
   with the graph's names. Next, the core's second part: updating an object from its definition (silent or waiting for
   Review, DT-096 §4) and the source a wire's coercion dot and Context Help follow (§1, §5); then the editor.*
   *Core, second part, on 2026-11-17: `core/model/type-definition-update.mjs` updates an object from its definition
   (silent, or a review with the previous and proposed defaults and what is lost), `core/model/type-definition-wires.mjs`
   finds the definition a wire carries, its coercion dot and its Context Help line
   (`test/core/type-definition-update.test.mjs`, the measured cases). **The core is done.** Next, the editor, in stages:
   (a) Make Type Def. / Open Type Def. and the control editor window (title, ring, File ▸ Apply Changes, Save) writing
   the `.octl`; (b) the instances' menus (Open Type Def., Disconnect from Type Def., Auto-Update from Type Def., Review
   and Update from Type Def...) and updating the open OVIs on Apply Changes; (c) the Review and Update window; (d) the
   coercion dot and the Context Help line; then a placed `.octl` from Select a Control... First, measure what the
   editor stages need and the reports do not say (how Make Type Def. is reached, what the control editor opens with,
   where a new instance is placed).* *Measured on 2026-11-17
   ([`typedef-editor-entry`](../../labview-captures/reports/2026-11-17-typedef-editor-entry.md)): Make Type Def. (on
   panel controls and on Cluster and Numeric constants) links the object at once to an unsaved typedef "Control N",
   opening nothing; Open Type Def. opens the 616 × 413 editor `Control N Type Def *`; Advanced ▸ Customize... opens a
   panel-sized `Control N Control *` that never links; Save names the file (`Name the Control (Control N)`) and the
   link moves to it. Open question before stage (a): how an unsaved typedef is linked (DT-096 has a path only).*
   *Answered the same day by the developer in DT-096 §3: an untitled key `untitled:…`, moved to the file on its first
   save. Before stage (a), on 2026-11-22: the control editor window's menus and toolbar measured
   ([`control-editor-window`](../../labview-captures/reports/2026-11-22-control-editor-window.md)).*
   *DT-104 (2026-11-22): the control editor is the Front Panel page editing one object. Its pure part is done the same
   day: `core/model/control-editor.mjs` opens an `.octl` as the graph of a panel holding its one object and writes it
   back (`test/core/control-editor.test.mjs`). Stage (a) goes on in three parts:*
   - *(a1) The window. The registry gets `ENTRY_KINDS.CONTROL` (one window, the Front Panel; its own counter "Control
     N", shared with Customize...; its title "Control N Type Def *", from the kind it was opened with, measured: the
     title follows the ring only on reopening). The page, told the entry's kind, reads its text with
     `controlEditorGraph` and reports it with `controlEditorText`; its menus and toolbar are a prefix of their own in
     the inventory, `window.control-editor`, with the measured rows (File's Apply Changes and Control Properties,
     Window's Show Parts Window, Operate's Change to Customize Mode, the toolbar's ring "Control Type" and no Run).*
     *Done on 2026-11-22 (`feature/control-editor-window`): `ENTRY_KINDS.CONTROL` and `CONTROL_WINDOW_KIND` in
     ovi-registry.mjs (counter "Control N", title from `entry.controlKind`), main.mjs opens the one 616 × 413 window
     cascaded and a `.octl` opens as CONTROL (`kindOfFile`, `noteControlKind`), writing it back with `writeControl`; the
     page `ventana=control-editor` is a Front Panel over `controlEditorGraph`/`controlEditorText`, with the ring
     `window.control-editor.toolbar.control-type` and no Run; the inventory declares `window.control-editor.*` from
     reports/2026-11-22-control-editor-window.md. Reviewed the same day: the page saves the `.octl`'s text (not an
     OVI's), the Ctrl shortcuts whose rows are holes or never do nothing in that window (Ctrl+E, Ctrl+S, Ctrl+I, Ctrl+R,
     Ctrl+T — `shortcutBlocked` in labview-inventory.mjs, and `hasOviWindows` guards Ctrl+E/Ctrl+T in the main process),
     and the title keeps the kind it was opened with until reopening. Tests: test/editor/control-editor-window.test.mjs
     (each fix shown to fail with the bug put back), test/editor/ovi-registry.test.mjs; 1827 green. Next: (a2).*
   - *(a2) Make Type Def. and Open Type Def. Make Type Def. on a panel control or a Cluster or Numeric constant asks
     the main process for an untitled control entry holding the object (`definitionObjectOf`) and links the object to
     its key `untitled:…`, opening nothing; Open Type Def. opens the entry's window (616 × 413, cascaded), from memory
     or from the `.octl` on disk.*
     *Done on 2026-11-22 for the panel cluster (`context.cluster-control`): the page's `makeTypeDefinition` asks the
     main process (`typedef:make`) for an untitled CONTROL entry holding `definitionObjectOf`'s `.octl`, kept in
     `deferredEntries` with no window and always unsaved, and links the cluster to its key `untitled:N`; untitled keys
     pass through `resolveRelative`/`rebaseStoredPath` and the memory-first reader serves them; the caller reports the
     definitions it follows with its callees, so closing the editor offers Defer Decision; `openTypeDefinition` sends
     the key to `openPath`, which reopens an untitled entry from memory (`openUntitled`). The menu's linked rows are in
     the inventory, hidden or shown by `front-panel/type-definition-menus.mjs`. Saving an untitled control already
     moves the open OVIs' links (`relinkTypeDefinition`, `ovi:saved`'s `from`), brought forward from (a3) so that a save
     does not break them. Tests: test/editor/type-definition-menus.test.mjs; 1831 green. Not done: the Cluster and
     Numeric constants (a2b: an `.octl` holds a control, so a constant needs its control first), Make Type Def. on the
     other panel objects (their linked menus are not measured), Find ▸ in place of Find Terminal. Unverified: Make Type
     Def. greyed on an indicator (measured at half scale), where the object sits in the new editor (LabVIEW: 31,109).*
   - *(a2b) Make Type Def. on a Cluster Constant and a Numeric Constant: the `.octl` holds the control the constant
     becomes (Change to Control), the linked constant's menu as measured (reports/2026-11-17-typedef-editor-entry.md Q7).*
     *Done on 2026-11-22: `controlOfConstant` (cluster-constant-panel.mjs) turns a Cluster Constant into a cluster
     control of its elements and a Numeric Constant into a numeric control, values as defaults; the type definition's
     rows of the three menus are one place now (`typeDefinitionVariants`/`typeDefinitionMarks`, merged by
     diagram-editing's `variantes`/`marcados`), with Make Type Def. greyed on the other constants that share the Numeric
     Constant's menu. Measured in LabVIEW (reports/2026-11-22-typedef-from-constants.md): a constant gives a control,
     labelled "Numeric" or "Cluster" and shown, with the constant's values; a linked Numeric Constant greys Adapt To
     Entered Data and Representation. Tests: test/editor/type-definition-menus.test.mjs. Found and not done: the dark
     corner triangle of a linked constant (Q4); Find ▸ after Change to Array in every linked menu; Description and
     Tip... moving after Replace ▸ in a linked menu; closing a caller with an unsaved definition asks LabVIEW's "about
     to leave memory" dialog with Save - All, Don't Save - All and the affected items (Q5), Solder still asks the plain
     Close dialog (stage a3).*
   - *(a3) Saving and closing. Save names the file ("Name the Control (Control N)", Controls (*.octl)) and moves every
     open OVI's link from the untitled key to the file, relative to each OVI; saving an OVI whose definition is
     untitled asks LabVIEW's '"p1.vi" refers to new, unsaved files' (Yes / Cancel) first; closing the editor asks
     "Save changes before closing?" with Save, Defer Decision, Cancel, the entry kept in memory on Defer Decision.
     Apply Changes and the updates of the open OVIs are stage (b).*
4. **Time stamp**: control, constant, Get Date/Time, conversions. *Decided in DT-097 (2026-11-16) and measured the
   same day ([`time-stamp`](../../labview-captures/reports/2026-11-16-time-stamp.md)): 16 bytes laid out as a cluster,
   and the arithmetic LabVIEW takes, exact.*
5. **Waveform**: the type, Build and Get Waveform Components, charts and graphs fed by it. *Its layout is decided in
   DT-097 §5, with the attributes' place reserved; its behavior is measured first (DT-097 §6).*
6. **DAQ on waveforms**: DAQmx Read's waveform instances; the hardware stage may reopen here.
7. **Variant.**
8. **The rest of OVI Server** (hardware step 7 above), with Core 2.

**After it:** **LabVIEW Core 1** (DT-054, moved after the beta by DT-055 and after the hardware by DT-064): every
lesson of NI's Core 1 course can be done in Solder, the hardware lessons on the ESP32 and on simulated instruments.
The outline is in `labview-captures/core-courses/README.md`; first, list which lessons Solder misses.

*The split of `core/compiler/compiler.mjs` (DT-089) moved to step 1 of "The language's everyday types" (DT-093 §2).*

**Before 1.0, the file formats (DT-100, 2026-11-18):** stable ids, one element per line, a move touching only the
layout, English keys, in one version change of the `.ovi` with its migration, designed and asked about first; and a
`comment` on any object of any Solder file, built at the next version change of each format.

**Before 1.0:** *inplaceness* (DT-042 §5), which changes memory and speed but not
results. It was postponed until a real program ran slowly; since 2026-11-05 it is a
condition of 1.0 (DT-077 §8), done and compared with LabVIEW on large arrays before the
first release candidate.

**Pending from the pool of threads** (DT-063, left on 2026-10-25 when step 7 was merged):
- Measure in LabVIEW how often the panel is redrawn while an OVI writes an indicator; Solder's coordinator passes
  over it every 16 ms, a guess (`DISPLAY_PASS_MS` in `core/runtime/runtime.mjs`).
- Synchronous Display and the Value property (DT-063 §10): the clump parks until the editor confirms the drawing.
- Highlight Execution on several threads: today a Run debugged from the start runs on one thread, and debugging
  turned on during a pool Run does not keep one clump at a time.
- Starting Node's workers is expensive (~4.5 s of CPU for 28, plus ~2.3 s in their first Run): it weighs on the
  command line, which makes a pool for each run, and on the tests.
- Local variables of controls, which would let several loops read one large control at once (the lock allows it).

**Postponed**, but not forgotten: the icon editor (every OVI keeps the standard icon), Change to … (half captured, see M1), the *Adapt To Entered Data* switch, the
right-click menus of the panel and the 19 missing Numeric controls.

## 4. The modules, in order

### M1 — Numeric, whole

- [x] **Representation** menu of constants, controls and indicators: switch
  between I8…U64, SGL and DBL, with the color and coercion that correspond.
  *(2026-10-01.)* The grid of 15 icons, captured in LabVIEW; EXT, FXP and the
  complex types are greyed out (DT-038 §5). The value is rounded to even and
  saturated; controls and indicators carry their representation into the `.qvi` and the compiler.
  Left aside: the right-click menu of the *panel* (last step of M1), the
  *Adapt To Entered Data* switch (always on for now) and checking in LabVIEW
  the saturation between integers and how many digits an SGL shows (3.7 came out as
  "3.700000047684").
- [ ] **Create ▸ Constant / Control / Indicator** on a terminal, and **Change
  to Control / Indicator / Constant**.
  *Half captured (2026-10-01), not implemented.* On a function (Add), the
  right-click gives the same menu on an input terminal, on the body and on the
  output; there is no per-terminal menu. Its **Create** submenu has: Constant,
  Control, Indicator, Channel Writer…, | All Controls and Indicators, All
  Constants (`numeric-funcion-create.png`). **Create ▸ Control** on Add created
  a DBL control on the left, wired to input `x`, with the label "x"
  in edit mode (`numeric-funcion-create-control.png`). Repeated, it created another control
  labeled "x+y" —the name of the output— and unwired: *it is not known which
  terminal Create points at when the click is not on a terminal*. Still to capture:
  Constant and Indicator, All Controls and Indicators / All Constants, and Change to
  Control / Indicator / Constant (what happens to the panel and to the wires).
- [x] **Conversion** subpalette (To Byte Integer … To Double Precision Float, and
  whatever else it shows): capture, catalog, compile. *(2026-10-01.)* The
  whole subpalette, 27 elements in 4 columns. Done: the 10 numeric conversions
  (terminals `number` → "32bit integer", "double precision float"…,
  from the Context Help) and the three Boolean ones that also live there; EXT, FXP and the
  complex types, `todo` like everything else (before `never`, DT-038 §5; reopened on
  2026-10-01 without deciding how): Coerce To Type, To Time
  Stamp, strings/bytes, units, colors and Enum to Array of Enums. It rounds to
  even and saturates when going from float to integer; between integers the low bits are kept,
  **unverified in LabVIEW**. Its right-click menu has rows that the normal
  function does not have (*Conversion Palette*, *Replace Conversion*;
  `numeric-menu-conversion.png`): not declared.
- [x] **Data Manipulation** subpalette (Split Number, Join Numbers, Rotate,
  Logical Shift, Swap Bytes…): capture, catalog, compile. *(2026-10-01.)* 13
  elements in 4 columns; 9 done: Mantissa & Exponent, Rotate Left/Right With
  Carry, Logical Shift, Rotate, Split Number, Join Numbers, Swap Bytes and Swap
  Words, with the terminals from the Context Help. Pending (`todo`): Type Cast,
  Flatten To String, Unflatten From String (waiting for the string type, M3) and Byte
  Array Checksum.vi. The catalog types gain `entero`, `min`/`max`,
  `defecto`, `mitad` and `doble`. **Verified in LabVIEW:** the node's right-click
  menu (*Data Manipulation Palette* instead of *Conversion Palette*),
  and that an unwired Split Number is of integers (blue) with U16 on its outputs,
  that is, of U32. **From the NI help, unverified in the VM:** Split Number
  gives unsigned integers of half the bits and accepts 16, 32 and 64; Join Numbers
  accepts 8, 16 and 32; Mantissa & Exponent gives mantissa and exponent with the
  representation of the number. **Unverified:** the default type of Rotate,
  Logical Shift and Rotate With Carry when unwired (set to I32, and y to I16), what
  Logical Shift does with a y outside the width (here, zero), and the mantissa of a
  subnormal.
- [x] **Math & Scientific Constants** subpalette: capture and compile.
  *(2026-10-01.)* 17 DBL constants in 4 columns, with name, symbol and value from
  their context help (`core/model/math-constants.mjs`): π and its derivatives, e, the
  logarithms and the physical ones (h, e, c, G, N_A, R∞, R). They are drawn in the diagram
  as boxes with their symbol.
- [~] **Enum** and **Ring**: the enum type (as U16 when converting, DT-038), its
  editable constant and its compilation. *(2026-10-01.)* They compile: `enum-const`
  and `ring-const` emit their value as U16, and the compiler accepts the enum type.
  **Missing** is the editing: the *Edit Items…* dialog and the dropdown to choose a
  value, which are not captured (without them, a new enum or ring constant has
  no items). To be resumed with the Ring & Enum controls.
- [x] **Range Limits For Type** and **Expression Node** (parse the expression and
  compile it). *(2026-10-01.)* Range Limits gives the limits of the wired type;
  verified in LabVIEW that with a DBL the maximum is +Inf and the minimum −Inf (an
  enum gives its last value, according to its help; SGL, by symmetry). Expression
  Node: the expression is typed inside the node (24 × 17 px with "x", measured in
  LabVIEW), with a double click; a single variable, with whatever name you want
  (`core/compiler/expression-parser.mjs`). **Verified in LabVIEW** (2026-10-01, rule 2h of
  `spec/03`): the syntax is that of C, with `**` for power and `^` for
  exclusive or (only with integers: with a DBL, *Integer type required*); `%`, `mod`
  and `rem` truncate; the 39 functions of its context help, also the two-argument
  ones (max, min, mod, rem) and rand(); with an integer it is computed in DBL and
  rounded to even. Its terminals are called `input` and `output`, and Create on
  the node creates "Numeric N" controls, not named after the variable. Its right-click
  menu, captured and not declared: Visible Items, Help, Examples,
  Description and Tip…, Add Breakpoint, Numeric Palette, Create, Replace, Remove
  and Rewire, Properties. **Not done:** the comma as an operator,
  comparisons and logicals (unverified whether LabVIEW accepts them) and `sizeOfDim`,
  which waits for arrays.
- [ ] **Controls ▸ Numeric**: the 19 missing controls (sliders, knobs,
  dials, meters, tank, thermometer, bars). Time Stamp waits for the timestamp type:
  it is declared pending with its reason.
- [ ] Right-click menus of the panel for numeric controls (capture).
- Out by decision: complex and fixed point (DT-038 §5). Add/Multiply Array
  Elements are compiled in M6, once there are arrays.

### M2 — Boolean, whole

- [x] **Controls ▸ Boolean**: buttons, switches and LEDs, with their **mechanical
  action** (Switch/Latch When Pressed/Released…), captured in LabVIEW.
  *(2026-10-01.)* Subpalette of 13 elements in 3 columns, captured with their
  names: Push Button, Rocker, Vert Rocker, Round LED, Horizontal Toggle
  Switch, Vertical Toggle Switch, Square LED, Slide Switch, Vertical Slide
  Switch, OK Button, Cancel Button, Stop Button, Radio Buttons. 10 done (the
  LEDs are indicators; the rest, controls); Rocker and Vert Rocker wait for
  a label to be able to start hidden, and Radio Buttons, for the cluster. Right-click
  menu of the panel and of the terminal captured, with the grid of
  **Mechanical Action**: the factory default is Switch When Pressed (Push Button,
  switches, sliders), and Latch When Released on OK, Cancel and Stop.
  Only Switch When Pressed can be chosen; the other five, greyed out
  (`acciones-mecanicas`). The drawings of the ten controls were compared with
  the captures at 1:1, off and on (section 5 of `capturing-labview.md`),
  and carry their measurements in `glyphs.mjs`; the toggles are the ones that stray most
  (their shadow and perspective are a bitmap in LabVIEW).
- [x] Boolean terminals in the diagram (`bool-control`, `bool-indicator`) and their
  compilation: the panel reads and writes Booleans. *(2026-10-01.)* Green terminal
  with "TF" (icon and compact), wireable to the Boolean functions; `.qvi` with
  `style` and `mechanical-action`; the Boolean travels as i32 0/1 and Run shows the
  LED on or off.
- [x] Run mode of the panel and Latch *(2026-10-01, DT-040)*. Verified in LabVIEW
  that in edit mode a click on the body of a Boolean **does** trigger it (on
  its text it edits it and on its border it selects it; spec/05 Rule 40c), contrary
  to what had been noted. Latch When Released done: Stop, OK and
  Cancel are born with it and go back to FALSE on their own when read. Run mode in both
  windows (Rule 40d). Not done: Ctrl+M and the other four actions.
- [ ] Capture the Stop/OK/Cancel menu (it also has *Release Text*), the
  hidden label of the Rockers and the terminal menu of an indicator.
- [x] Measurement of the panel terminals *(2026-10-01)*: at 1:1 the icon one
  measures 38 × 38 px and the compact one, 32 × 16, in Numeric and in Boolean, control and
  indicator (`MEDIDAS_TERMINAL_PANEL`; captures `boolean-terminales-icono.png`,
  `boolean-terminal-compacto.png` and `boolean-terminal-compacto-indicador.png`).
  The wire leaves from the tip of the arrow, 19.5 px from the top (icon) or 8.5
  (compact). Pending: the interior of a numeric terminal (box and
  incrementer) is still that of the capture at 150 %, only shifted.
- [ ] Menu of the Boolean constant and that of the logic functions (capture).
- The functions over arrays of Booleans are compiled in M6.

### M3 — String

- [x] **The string type in WebAssembly** *(2026-10-01)*: DT-042 (blocks
  `[longitud][bytes]` in linear memory, one buffer per node, no collector) and its
  update: the functions that depend on LabVIEW's format are JavaScript
  imports over the same memory.
- [~] **Functions ▸ Programming ▸ String** *(2026-10-01)*: captured in full
  (`labview-captures/string/`: 28 elements in 5 columns; Number/String Conversion,
  12 in 7 columns; Additional String Functions, 13 in 4; Path/Array/String
  Conversion, 6 in 4; Flatten/Unflatten String, 9 in 2; with the context help of
  each one) and declared in the inventory. **Done (27):** String Length, Concatenate
  Strings (expandable), String Subset, Trim Whitespace.vi, Replace Substring, Search
  and Replace String, To Upper Case, To Lower Case, String Constant and the six
  fixed constants, Rotate String, Reverse String, Number To Decimal / Hexadecimal /
  Octal / Fractional / Exponential / Engineering String, and Decimal / Hexadecimal /
  Octal / Fract-Exp String To Number. **Verified in LabVIEW** (rules 21b–21f of
  `spec/04`, tests in `labview-captures/string/prueba-*.png`): String Subset and
  Replace Substring with out-of-range offsets and lengths, Search and Replace String
  (first, all, case-insensitive, offset, empty string), Number To
  Decimal / Hexadecimal / Fractional / Exponential / Engineering String (rounding to
  even, widths, hexadecimal zeros, exponent without zeros), Decimal and Fract/Exp
  String To Number (blanks, sign, saturation, `1,5` gives 1) and string
  comparisons (byte by byte). **Greyed out** (with their reason in the inventory): Normalize End
  Of Line, Match Pattern and Match Regular Expression (regular expressions), Scan
  From String, Format Into String, Format Value and Scan Value (the Edit Format
  String dialog and inputs that grow), Format Date/Time String (time stamp), Build Text
  (Express OVI), Spreadsheet String To Array and Array To Spreadsheet String (arrays), the
  Additional String Functions with arrays or regular expressions, and the
  Path/Array/String Conversion (paths) and Flatten/Unflatten String folders.
  **Unverified in LabVIEW:** the order of `location` in Trim Whitespace.vi, Replace
  Substring with offset equal to the length and with negative length, Octal String To
  Number and Hexadecimal String To Number (prefixes), the rounding of a DBL in Number To
  Decimal String (the control created was I32), the format of Number To Octal String, and
  the End Of Line constant, which on Windows is CR LF (here, LF).
- [x] **Comparison with strings** *(2026-10-01)*: Equal?, Not Equal?, Greater?, Less?,
  Greater Or Equal?, Less Or Equal? and Select accept strings (spec/03 Rule 2j);
  done: Empty String/Path?, Decimal Digit?, Hex Digit?, Octal Digit? and White Space?.
  Printable? and Lexical Class remain greyed out (which bytes count has not been measured).
- [x] **Controls ▸ Modern ▸ String & Path** *(2026-10-01)*: captured (5 elements in 3
  columns) and String Control and String Indicator done, writable on the panel (in
  edit mode and in Run mode) with Enter as line break; Combo Box, File Path Control and
  File Path Indicator, greyed out. **Greyed out:** the control's display modes
  (`\` Codes, Password, Hex Display) and their right-click menus, not captured.
- [x] **Editable string constant in the diagram**, multi-line *(2026-10-01)*:
  15 × 19 px empty and 22 × 34 with two lines, measured in LabVIEW; just dropped it is
  ready to type; Enter goes down a line, it is confirmed with Enter Text or a click
  outside. An OVI with strings is saved, opened and runs (`qvi-round-trip.test.mjs`).

### M4 — Structures: sequences and loops

- [~] **Flat Sequence** and **Stacked Sequence** *(2026-10-01)*: captured in the VM
  (`labview-captures/structures/secuencia-*.png`: the film border, the frames
  with their widths, the wire between frames, the selector and the local variable of the
  Stacked, and the menus of both) and done in the editor (spec/05 Rule 40g), with
  the border compared pixel by pixel: they are placed, stretched by their end frames, a
  node falls into the frame below it, Add Frame After/Before,
  Delete This Frame and Replace with Stacked/Flat Sequence work, and a sequence
  made with the mouse compiles and runs. The widths of the frames go in the
  `.qvi` (`frame-widths`). **Measured in LabVIEW, and different from the core:** the output
  tunnel of a Flat gives its value when the frame it leaves from ends, not when
  the sequence ends (DT-041 §9). **Missing:** Add Sequence Local and wiring in a Stacked with
  the mouse (for now only the wires that come from a Flat or from a file are seen),
  Duplicate Frame, Show Frame and Make This Frame, Remove Sequence, Replace with
  Timed Sequence or Case, tunnels on the top and bottom border, and
  fixing the core.
- [~] **While Loop** and **For Loop**: iteration terminal, condition, count,
  tunnels and **shift registers**. Compilation with `block`/`loop`/`br_if`.
  *(2026-10-01.)* Captured in LabVIEW (`labview-captures/structures/`: the
  16-element subpalette, the two loops at 1:1 with their border, terminals,
  tunnels, shift register, selection and the menus of each border node) and done
  in the editor, with the measurements compared pixel by pixel (spec/05 Rule 40e): they are
  placed with two clicks, by dragging or with one click (48 × 48), moved and
  stretched, a node dropped inside or outside enters or leaves, wires create tunnels
  when they cross, and Add Shift Register, Stop if True and Continue if True work; a
  loop made with the mouse compiles and runs. The whole Structures subpalette
  is in the inventory. The core (DT-041): flat model with `dentro`,
  types, inline compilation inside its clump, adaptive yielding and nested `.qvi`
  with exact round-trip (`test/core/structures.test.mjs`); the example
  `while-loop-suma` gives 45 in the editor and on the command line. **Missing:** the Indexing, Concatenating and
  Conditional tunnel modes (arrays, M6), stacked shift registers, the For's
  condition terminal and the fact that LabVIEW pushes aside a loop that overlaps
  another; Remove, Replace and Remove and Rewire; Visible Items; tunnels on the
  opposite side; and **unverified in LabVIEW**: stretching a loop over nodes (does it
  enclose them?) and why, when a loop was dropped around a node wired on both
  sides, LabVIEW created a shift register instead of tunnels.
- [~] **Case Structure** *(2026-10-01)*: captured and done in the editor (spec/05
  Rule 40f): frame, frame selector with arrows, list and text editing,
  "?" terminal, input and output tunnels (placeholder, filled, Use Default),
  only the active frame is shown; menus Add Case After/Before, Delete, Default and Show
  Case True/False. Verified in LabVIEW: DBL into the selector rounds to even (2.5 → 2,
  1.5 → 2) and For with N = 0 or -1 gives 0 in the tunnel; both match the core.
  **Missing:** string selector, Duplicate, Swap/Shift/Rearrange, Show Case...,
  Remove Empty Cases, Make This Case True/False, Radix, unwiring
  the selector.
- [~] **Run while running**: indicators that update inside a
  loop and the **Abort** button. *(2026-10-01.)* Decided and done outside the
  loops (DT-040): dataflow clumps with JSPI, live indicators, parallel
  branches, Abort, Latch When Released and Run mode, measured in LabVIEW
  (`labview-captures/run/`). With loops *(2026-10-01, DT-041)*: each iteration
  yields with an adaptive budget (a million iterations, ~10 ms), the
  indicators inside are live, the Stop is read on every iteration, the output
  tunnel gives its value at the end and Abort stops an infinite loop. Two waits in the
  same body overlap, as in LabVIEW: the body goes in a subplan (DT-041
  b; 4 iterations with Wait of 50 and 30 ms take ~200 ms). The tunnel of a For with N
  = 0, verified in LabVIEW: gives 0. **Missing:** Ctrl+M.
- Event Structure, later (with Dialog & User Interface).

### M5 — Comparison

- [x] **Over numbers and Booleans** *(2026-10-01)*. Subpalette of 29 elements in
  3 columns, captured with their names and terminals (context help,
  `paletas/functions-comparison*.png`). 16 done: Equal?, Not Equal?, Greater?,
  Less?, Greater Or Equal?, Less Or Equal?, the six "To 0?", Select, Max & Min,
  In Range and Coerce and Not A Number/Path/Refnum? (numbers only). Look measured
  at 1:1 (triangle of 19 × 20 px; Max & Min, 30 × 30; In Range, 30 × 22) and
  right-click menus captured (Comparison Mode, Include upper/lower limit). The inherited
  `gt-op`, `lt-op` and `eq-op` have been replaced with LabVIEW's names.
  Verified in the VM and carried into tests and into Rule 2i of spec/03: NaN
  in all comparisons, coercion of integers and DBL, FALSE < TRUE, Select with
  different types, Max & Min with NaN and the extremes and the NaN of In Range.
- [ ] **Missing, after M3, M6 and the other types:** comparing strings (Equal?, Select,
  Max & Min… with strings), Empty String/Path?, Decimal Digit?, Hex Digit?, Octal
  Digit?, Printable?, White Space? and Lexical Class (they accept a string or a
  number, which they read as an ASCII code: the numeric ones could be done now, but
  they wait for strings), Empty Array?, comparing arrays and clusters with *Comparison
  Mode* (Compare Elements / Aggregates), Is Path and Not Empty?, Fixed-Point
  Overflow? (FXP) and the three that are not simple functions: the Comparison
  Express OVI, Assert Type and Is Value Changed.vim (malleable OVIs).
- [ ] **Not tried in LabVIEW:** In Range and Coerce with a NaN only in the upper
  limit (with x or with the lower one it is NaN), and Max & Min with integers of
  different sign (the common-type rule is assumed).

### M6 — Array and Cluster

- [x] **Clusters** *(2026-10-02, DT-042 c)* on the memory of DT-042 (scalars inside, strings and
  arrays by handle): Bundle, Unbundle, By Name, constants, controls and
  indicators.
- [x] **The error cluster** *(done on 2026-10-02, DT-043)*. The core
  (`test/end-to-end/error-cluster.test.mjs`): the type, the constant, Clear Errors, Merge
  Errors, Error Cluster From Error Code, error passing, automatic
  handling and **Simple Error Handler** (a suspendable import,
  `opciones.alDialogoError`), with the texts of `core/runtime/error-codes.mjs` (LabVIEW
  codes, our own texts). The editor: the yellow wire with black
  dashes, **Error In and Error Out** on the panel (Controls ▸ Modern ▸ Data
  Containers, its other six elements greyed out), the terminal and the editable
  constant in the diagram, the **Dialog & User Interface** subpalette (23
  elements, 5 done), and the two modal dialogs (automatic handling and Simple
  Error Handler) that the page answers to the worker. Search and Replace String
  gains `error in`/`error out`; it is the only String function with error
  terminals among those done (Scan From String and Format Into String will carry them
  when they exist). Not done: Help ▸ Explain Error…, General Error Handler,
  Find First Error, Error Ring, the right-click menus of the controls, and
  whatever is marked "unverified" in spec/05 Rule 40i. It is the basis of hardware
  I/O.
- [~] **Arrays** *(1D, core, auto-indexing and editor done on 2026-10-02, DT-042 d;
  missing: 2D, inplaceness, Array To
  Cluster/Cluster To Array, Interleave/Decimate, Interpolate/Threshold, Shuffle,
  Remove Duplicates and the array functions that depend on strings)*. **Done:**
  the Array subpalette (grid of 5 columns with its placeholder, 34 elements), Replace
  Array Subset, Insert Into Array, Delete From Array, Sort 1D Array, Rotate 1D
  Array, Split 1D Array and Increment/Decrement Array Element (in JavaScript over
  the memory, module `arr`; only with fixed-size elements), the array control,
  indicator and constant (index, visible elements that stretch,
  editable elements), the array terminal, the 2 px wire, the indexed
  tunnels with their bracket and their menu, and the `.qvi` (`visible-elements`, `index`,
  `indexed`). **Edge cases measured in LabVIEW** *(2026-10-02, spec/04 Rule 21h)*: out of range, Replace, Insert and Delete leave the array unchanged (before they were clamped); Array Max & Min does not count NaNs; the While does not index; the rest already matched.

### M7 — Timing

- [~] Wait (ms), Wait Until Next ms Multiple, Tick Count, Get Date/Time. Waiting
  without freezing the worker: decision written down (Atomics.wait or JSPI, DT-039 d).
  *(2026-10-01.)* Subpalette captured (15 elements, 4 columns) and Tick
  Count (ms), Wait (ms) and Wait Until Next ms Multiple done, with JSPI (DT-040). The
  rest waits for the time stamp (`tipo-timestamp`), for strings, for clusters,
  for subOVIs or for Express OVIs.

### M8 — Waveform and graphs

- [~] Controls ▸ Graph (Waveform Chart, Waveform Graph, XY Graph) and the Waveform
  subpalette. *The three graphs done on 2026-10-09 (§3b step 4); missing Scope/Sweep, cursors, plot styles, the
  other graphs and the Waveform subpalette.*

### M6, notes from 2026-10-02 on arrays

- Measured at 1:1 (`labview-captures/array/`): empty array constant 52 × 25 px (index of 33 × 21 and element box
  with two borders, element of 15 × 21); panel array with a DBL 114 × 36 (index 41 × 26, box 72 × 33); indexed
  tunnel of 9 × 9, background `#ffffcc` and bracket in the color of the type; 1D array wire, 2 px; array terminal
  of 37 × 37 with border in the color of the element and the cells i, j, k.
- A For lets an **indexed** output tunnel be born (verified in LabVIEW). Output tunnel menu: Tunnel Mode ▸
  Last Value, Indexing, Concatenating, —, Conditional; function rows: Visible Items, Help, Examples,
  Description and Tip…, Add Breakpoint, Array Palette, Create (with All Controls and Indicators and All Constants),
  Replace, Remove and Rewire, Properties. Panel array menu: Visible Items (Label, Caption, Index Display,
  Vertical and Horizontal Scrollbar), Find Terminal, Change to Indicator, Change to Element, Make Type Def.,
  Description and Tip…, Create, Replace, Data Operations, Advanced, Fit Control to Pane, Scale Object with Pane,
  Add Dimension, Remove Dimension, Add Element Gap, Export, Properties. Neither is in the inventory.
- **Pending:** it was not possible to stretch the panel array with the mouse in LabVIEW (the handles moved the object), so
  the growing gesture was cloned from the documentation, not from a capture. The panel array is born with one DBL element; the
  LabVIEW one is born empty and takes the type of the control dropped inside it (Change to Element, not done).
- **Pending (reported by the developer, 2026-10-22):**
  - Once a control is dropped into a panel array, it can be neither taken out nor deleted: the only way back is to
    delete the array and place a new one. What LabVIEW allows is unverified
    (`labview-captures/reports/2026-10-18-array-typing-stage2.md` Q5d: dragging it out was not achieved, Cut and
    Delete were not tried): measure it first, then clone it. *Done on 2026-10-23, as a fix for 0.4: measured
    (`reports/2026-10-23-array-remove-element.md`: LabVIEW lets the element be selected alone, dragged out, cut and
    deleted) and cloned (spec/05 Rule 40j bis); the array is empty again, `{ "array": "void" }` (DT-060).*
  - In the Block Diagram, a right-click on a panel array's terminal does not open its menu, so View As Icon cannot be
    turned off for it. *Done on 2026-10-23, as a fix for 0.4: the terminal's menu as measured
    (`reports/2026-10-23-array-terminal-menu.md`, spec/05 Rule 40j bis) and its compact view.*
- **Array coercion (resolved):** an array of I32 that enters where one of DBL is expected is converted element by
  element into a new buffer, like LabVIEW's coercion point (`test/core/arrays.test.mjs`).

### Afterwards, in this order

- **SubOVIs:** connector pane, icon editor, compiled call (R6).
- **Dialog & User Interface**, **File I/O** (with their gates, R7).
- **Instrument I/O:** serial and VISA, with the host in Rust (DT-039 §5).
- **Projects:** `.sdproj` and Project Explorer — *brought forward to step 2b of "The language's everyday types" (DT-099).*
- **Classes** (LVOOP), libraries and everything else LabVIEW shows.

### Cross-cutting, when a module asks for it

Edit menu (undo, copy, paste), View, Window (Ctrl+E), Operate (Run
Continuously, Abort), Tools ▸ Options, the context help window, the error list,
probes and execution highlighting.

**Resizing controls (issue #21, 2026-11-19), measured on 2026-11-24.** Every control and indicator has resize handles
(`editor/src/front-panel/control-resize.mjs`), all by LabVIEW's measured rules (labview-captures/reports/
2026-11-19-control-resizing.md, 2026-11-24-control-resizing-2.md, -3.md). Left unmeasured: the Menu Ring's arrow height
when taller, text wrapping in a taller enum, a small Round LED's 4 handles, refnums other than the file refnum.

**TypeScript, erasable, with no build** ([DT-135](05-decisions.md#dt-135), accepted 2026-12-19). Steps, each with the
whole suite green and the `.wat` of every OVI the same before and after a move:
1. *Done 2026-12-19:* the infrastructure. `tsconfig.json` (strict, erasable, Node's types) and `editor/src/tsconfig.json`
   (the browser's) checked with no error by `test/core/typecheck.test.mjs`, the `.mjs` of `core/` kept on DT-093's
   ratchet (`tsconfig.checkjs.json`); `solder://` serves a `.ts` with its types deleted
   (`editor/electron/typescript-source.mjs`); a `.ts` loaded in every kind of process, in real Electron
   (`test/end-to-end/typescript-processes.test.mjs`) and under both Nodes (`test/core/typescript-loading.test.mjs`).
   TypeScript 7.1.2, `@types/node` 24. From now on new files are `.ts`.
2. *Done 2026-12-19:* `core/model`, whose types everything else imports: its 55 files are `.ts` (the four schema
   validators generated, unchecked), strict, with the model's shapes in two modules of types,
   `core/model/graph-shapes.ts` (nodes, wires and their ends, the configuration) and `core/model/catalog-shapes.ts`
   (the catalog's blocks, ports and type patterns), and LabVIEW's types as a discriminated union in `types.ts`; `qvi-format` became
   `ovi-format.ts` (DT-094's name for the file). The
   `.wat` of the repository's 51 OVIs is the same before and after. The types found one wrong result: an enum wired
   to Split Number or Join Numbers threw when the types were worked out; fixed, the enum taken as its U16.
3. *Next (DT-136, after the 0.17.1 fix):* `core/compiler`, DT-093 §3's new types as discriminated unions as they come, and DT-134's messages as one module of
   types both ends import.
4. `core/runtime` and `cli/`.
5. `editor/`, file by file when a task touches it (the Boy Scout rule).

## 5. Log

- 2026-09-30 — Plan written. Vertical slice closed: save, open and Run.
- 2026-10-01 — M1, first step: Representation. Submenu captured (grid of
  4 columns at 48 px) and the full menu of the constant; verified that 3.7 →
  I32 gives 4 and 2.5 → 2. Controls and indicators now take their type from the
  configuration (`type-from: config`).
- 2026-10-01 — New priority (§3b): a basic language that can program before the Create/Change shortcuts.
- 2026-10-01 — M1: Conversion subpalette, captured and compiled (10 numeric conversions).
- 2026-10-01 — M1: Data Manipulation subpalette, captured and compiled (9 functions).
- 2026-10-01 — M1: Math & Scientific Constants, Range Limits For Type and Expression Node done; Enum and Ring compile, without their editing.
- 2026-10-01 — M1: Expression Node verified in LabVIEW and fixed (`**` is power, `^` is exclusive or; 39 functions). Range Limits with DBL: −Inf/+Inf. The part of M1 that §3b asks for is closed; what was postponed stays unchecked. Next: M2, Boolean for real.
- 2026-10-01 — M2, first step: Controls ▸ Modern ▸ Boolean captured (13 elements, 3 columns, menus and the 6 mechanical actions), 10 controls done with their green "TF" terminal, `bool-control` and `bool-indicator` compiled (i32 0/1) and `.qvi` with class and mechanical action. Only Switch When Pressed is selectable; Run mode of the panel and Latch, pending the execution decision (M4).
- 2026-10-01 — M2: drawings of the ten Boolean controls compared with LabVIEW at 1:1 (off and on) and fixed; panel terminals at 38 × 38 (icon) and 32 × 16 (compact), with the label of a Boolean 4 px from the drawing. Unresolved: the exact box of the toggles and the position of their labels.
- 2026-10-01 — M5: Functions ▸ Comparison captured (29 elements, context help and five menus) and done over numbers and Booleans: 16 functions placed, wireable and compiled, with behavior measured in LabVIEW (NaN, coercion, FALSE < TRUE, Select, Max & Min, In Range and Coerce); the rest greyed out until strings (M3), arrays (M6) and malleable OVIs. Next: M4, structures.
- 2026-10-01 — Run like LabVIEW (DT-040, decided): circuits built in LabVIEW (While with Stop and Wait, output tunnel, two Waits in parallel; Abort; the click on a stopped Boolean) and cloned. The compiler splits the diagram into clumps and the host runs them by dataflow with JSPI: parallel branches, live indicators, immediate Abort, Latch When Released (and Stop, OK and Cancel are born Latch), Run mode in both windows. Timing: Tick Count, Wait and Wait Until Next ms Multiple. Tested in the real editor in Xvfb. Next: M4, with the loops on this scheduler.
- 2026-10-01 — M4, While Loop and For Loop in the editor: Functions ▸ Programming ▸ Structures captured (16 elements, 4 columns) and declared in full in the inventory (While and For done; Case, sequences, Event, Timed, Formula Node and the rest, greyed out with their reason), along with the border menus of each loop and of "i", the condition, "N", the tunnels and the shift registers. The two loops, drawn at 1:1 (frame, terminals of 16 × 16, tunnels of 9 × 9, shift registers of 16 × 12, handles of 6 × 6; compared pixel by pixel with LabVIEW) and editable: place with two clicks or a rectangle (minimum 48 × 48), move with what is inside, stretch, move nodes in and out, tunnels when wiring across the border, Add Shift Register and Stop/Continue if True. Rule 26 of spec/05 is amended (dragging between scopes reassigns, as in LabVIEW). Next: Case Structure and the sequences (M4), or arrays (M6) for the tunnels with Indexing.
- 2026-10-01 — M4, the core of the loops (DT-041): structures in the flat model with `dentro`, tunnels and shift registers as border nodes, inline compilation inside the loop's clump with adaptive yielding, and nested `.qvi` (spec/02 amended: condition, N and initial value are wired). 13 behavior tests; the sum example gives 45.
- 2026-10-01 — M4, Case Structure in the editor: captured (hatched frame, frame selector, "?", tunnels, menus of the border, the selector and the tunnels), verified in LabVIEW (DBL into the selector rounds to even; For with N = 0 gives 0) and done with measurements compared pixel by pixel; the frames become "0, Default" and "1" when an integer is wired. A Case made with the mouse compiles and runs. Next: sequences, or arrays (M6).
- 2026-10-01 — M4, the core of the Case (DT-041 §6–8: frames in the plan, selector, tunnels with one input per frame and Use Default If Unwired, if/else chain, `.qvi` with `frames`) and the subplans: two waits in the same body overlap.
- 2026-10-01 — M4, Flat and Stacked Sequence in the editor: captured in LabVIEW (film border of 250 × 200 with frames, separators of 5 px and holes every 12; minimum frame of 38; tunnels of 9 × 9 on the separators; selector "0 [0..1]" of 72 × 17; local variable of 13 × 13 with write arrow, read arrow and in checkerboard; menus of both) and done with the border compared pixel by pixel (66 px of difference, all from the tunnel and the wire that LabVIEW did not have in that capture). Verified by building and running the OVI in LabVIEW: the output tunnel of a Flat writes the indicator when its frame ends (at ~1 s with a Wait of 1000 ms in frame 0), not when the sequence ends as the core did; fixed the same day (each frame of a Flat is an element of the dataflow, DT-041 §9). Next: Add Sequence Local, or arrays (M6).
- 2026-10-01 — M3, String: Functions ▸ Programming ▸ String captured in full (28 elements in 5 columns, plus Number/String Conversion of 12, Additional String Functions of 13, Path/Array/String Conversion of 6 and Flatten/Unflatten String of 9, with the context help of each function), Controls ▸ Modern ▸ String & Path (5) and the string constant and control (measured at 1:1: constant of 15 × 19 px empty and 22 × 34 with two lines; control of 100 × 24 px). 27 functions and constants and the two controls done; the rest greyed out with their reason. Results measured by building each function in LabVIEW (String Subset, Replace Substring, Search and Replace String, the Number To … String and … String To Number, and the string comparisons, byte by byte) and carried into `spec/04` (rules 21b–21f) and into tests. The functions that depend on LabVIEW's format are JavaScript imports over the memory of DT-042 (`cad.*`), with round-to-even for exact numbers; the allocator and the cells do not change. Comparison accepts strings and gains Empty String/Path?, Decimal/Hex/Octal Digit? and White Space?. The editor writes the constant and the control with Enter as line break; a string OVI is saved, opened and runs. 248 tests. Next: M6 (arrays and clusters), or the right-click menus of the string constant and control, and Format Into String.
- 2026-10-02 — Decided: the error cluster goes into M6, after the basic clusters and before arrays. Arrays and clusters go on the memory of DT-042, not on WasmGC.
- 2026-10-02 — M6, the error cluster in the editor (DT-043): captured in LabVIEW the Controls ▸ Modern ▸ Data Containers subpalette (2 columns, 8 elements: Array, Cluster, RealMatrix.ctl, ComplexMatrix.ctl, Set, Map, Error In 3D.ctl and Error Out 3D.ctl) and the Error Out control at 1:1 (155 × 121 px). Done: the wire (3 px, olive border and yellow and black dashes), the Error In/Out controls with their terminal, the editable error constant (22 × 57 px), Dialog & User Interface declared in full (23 elements, 4 columns; 5 done), Simple Error Handler, the two modal dialogs (the automatic handling one with Continue and Stop, and the Simple Error Handler one with OK), `core/runtime/error-codes.mjs` with codes 1, 2, 7, 8, 42, 43, 56, 63 and 66 and the paragraph for the undefined code, and the error terminals of Search and Replace String. 266 tests. Next: arrays (M6), the basic clusters with their controls (Bundle, Unbundle, Cluster) or Explain Error.
- 2026-10-02 — M6, arrays in the editor: Functions ▸ Programming ▸ Array captured in full (34 elements, 5 columns, context help of each one, measurements of each function dropped in the diagram) and Controls ▸ Modern ▸ Data Containers ▸ Array; the panel array menu, the indexed output tunnel menu and that of a function, captured. Done: Replace Array Subset, Insert Into Array, Delete From Array, Sort 1D Array, Rotate 1D Array, Split 1D Array and Increment/Decrement Array Element (JavaScript module `arr`), the array control, indicator and constant, indexed tunnels with their menu and the 2 px array wire; the `.qvi` saves `indexed`, `visible-elements` and `index`. LabVIEW's edge cases remain unverified (see M6). 287 tests.
- 2026-10-03 — M6, 2D arrays (second stage, item 1). Researched how LabVIEW types arrays (type descriptor: element plus dimension count, no arrays of arrays) and decided DT-044: `{ array: E, dims: N }` and one block `[rows][columns][elements]`. Captured in LabVIEW (`labview-captures/array-2d/`): the 2D constant, panel array, terminal and 3 px wire at 1:1, the menus with Add/Remove Dimension, and the results of Array Size, Index Array (element, row, column, out of range), Build Array (padding, 2D + 1D, Concatenate Inputs), Initialize Array, Transpose, Reshape and nested Fors; Add Dimension still enabled at 34 dimensions. Core: types, memory, panel, coercion, Array Size, Index Array, Build Array, Initialize Array and auto-indexing in 2D. Editor: the wire, the 2D constant and panel array (editable, stretchable), Index Array and Initialize Array with two inputs. Unverified: Index Array with no index wired, ragged rows out of a loop. Not done: more than 2 dimensions, Transpose/Reshape, Index Array's extra index groups, Build Array's Concatenate lock. 327 tests. Next: subOVIs (R6).
- 2026-10-08 — SubOVIs, stages (a) and (b) of DT-045. Researched how LabVIEW calls a subVI (separate compiled code, one data space when non-reentrant, clones when reentrant, recursion only with shared clones), checked again by an independent review, and decided DT-045. Captured in LabVIEW (`labview-captures/subvi/`): the 4-2-2-4 connector pane and its menus, Recommended by default and no Required outputs, the subOVI node and its menu, the unwired input taking the control's default (5 + 3 = 8), the broken Run with a Required input unwired, the functional global counting 1, 2 and then 3, 4 in the next Run (1, 1 and 2, 2 with preallocated clones), OVI Properties ▸ Execution, the icon editor and the recursion error. Core: one module per hierarchy with a data space per instance, direct calls or JSPI plans, a queue per non-reentrant OVI, uninitialized shift registers that keep their value, state kept between Runs, the hierarchy loaded from relative paths, the command line. Editor: several OVIs open, connector pane, Select an OVI..., the subOVI node, double click to open, OVI Properties ▸ Execution. DBL orange corrected to the measured `#ff7f00`. Unverified: the total time of two parallel calls. Not done: the icon editor (stage c), the other connector patterns, View As Icon off, shared clones, recursion; a caller whose saved wires point to ports its subOVI no longer has does not open. 360 tests.
- 2026-10-09 — Debugging (second stage, item 6, the last of it). Measured in LabVIEW (`labview-captures/debugging/`): one Debug Window for probes and breakpoints, Highlight Execution with four speeds, the stops before a node, the Error list. Core (DT-047): hooks after each node. Editor: a controller in the run worker that stops, steps and paces the OVI, the toolbar buttons with their states, probes, breakpoints, the Debug Window and the Error list as floating windows, Allow debugging in OVI Properties. Unverified: the pace of Fast and Very Fast, Step Out, wire breakpoints, what Pause and Start Single Stepping do in edit mode. 500 tests.
