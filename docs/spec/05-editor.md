# 05 — Editor interaction

> Status: **DRAFT** — pending review
> Normative. Defines **how an OVI is manipulated**: mouse, keyboard, dialogs.
> [`06-visual.md`](06-visual.md) defines how it **looks**; this one, how it is **used**.

## 1. Scope

Covers the two canvases —*Block Diagram* and *Front Panel*— in edit mode. Execution
is defined by [`04-dynamic-semantics.md`](04-dynamic-semantics.md).
§9 also covers what surrounds the canvases —menus, toolbars, palettes and
windows— in what the editor shows of the *reference* without doing it.

This document is based on the current behavior of the editor in Red, but
**does not replicate it unfiltered**: §2 lists what is expressly not ported.

## 2. What is NOT ported

Six restrictions of the current editor **are not product decisions: they are patches
for failures of the graphics engine**. None of them appears in `06-visual.md`; they only live
in the code and in `GTK_ISSUES.md` (from the Red stage, outside this repository). See [`whitelist.md`](../reference/history/whitelist.md) §11.3.

| Current restriction | Cause | What the new editor MUST do |
|---|---|---|
| Fixed 900×600 windows | GTK-014, **patch already declared unnecessary** | Resizable windows |
| Non-modal dialogs | GTK-007: the modal lost keyboard focus | Normal modal dialogs |
| **`Tab` does not navigate** | GTK-015: pressing `Tab` **caused an unexpected crash** | Full keyboard navigation |
| Fixed colors, no system theme | GTK-005: the color query returned empty | Respect the light/dark theme |
| No HiDPI, everything assumes 96 dpi | GTK-001/002: the dpi query returned empty | Scaling by screen density |
| Hand-drawn scrollbars | Consequence of the fixed windows | Standard scroll area |

> The third is the most important and the easiest to overlook. **The absence
> of keyboard navigation is not a design choice: it is a failure of the graphics
> engine that was accepted as a limitation.** Replicating it would be inheriting an
> accessibility problem for no reason at all.

## 3. Interaction model

### 3.1 Selection

> **Rule 22.** A click on an element selects it and deselects the
> others. A click on the empty background clears the selection.

> **Rule 22b — Stretch handles** (measured 2026-10-15, `labview-captures/reports/2026-10-15-editor-wide.md` Q1). A node that
> can be stretched (Build Array, Compound Arithmetic, Format Into String, Scan From String, Initialize Array, Unbundle By Name,
> an array constant) shows its handles while the mouse is over it **and it is selected**, or, selected or not, while the mouse
> is on one of its handles; they are always there, unseen, so that hovering one finds them. A selected node with the mouse
> elsewhere shows only its selection, and the body of an unselected one shows its terminals but no handles. They stay while one is
> dragged. Before that day Solder showed them on every selected node and only there. Code: `showsStretchHandles`
> (`diagram-view.mjs`) and `sobrevolar` (`diagram-editing.mjs`), which keeps a handle's node hovered; test: "the stretch handles
> show while the mouse is over a selected node or on a handle" (`test/editor/format-nodes.test.mjs`). **Not done** (measured): the
> handles' size follows the node (6 × 6 px, 3 × 3 on Compound Arithmetic, 2 × 2 on Build Array) with a white 1 px halo, in
> `#0078D4`; Format Into String also has a top handle; the selection is a 1 px dashed ring (`#4386B9` / `#BFDBF1`) 1 px outside
> the node. **Unverified:** the cursor over a handle; whether Build Array's and Compound Arithmetic's tiny handles show on their own
> when hovered unselected (not triggered in LabVIEW); a bottom handle hovered alone on Format Into String (inconsistent).

> **Rule 23.** The selection **MUST** be able to contain several elements, and all
> the operations that act on the selection —move, delete— **MUST**
> act on all of them at once.

### 3.2 Hot zones

A point of the canvas belongs to **a single** zone. They are resolved in this order, from
most specific to most general:

1. *Shift register* terminal
2. *Port* of a node
3. Control terminal of a structure (`condition`, `count`, `selector`)
4. *Tunnel* of a structure
5. Label of an element
6. Body of a node
7. Border of a structure
8. Interior of a structure
9. Canvas background

> **Rule 24.** The resolution order **MUST** be stable and not depend on the
> creation order of the elements. Two overlapping elements **MUST**
> always be resolved the same way.

### 3.3 Dragging

> **Rule 25.** Dragging an element changes only its *presentation layer*.
> It **MUST NOT** alter the compiled program ([`02-syntax.md`](02-syntax.md) §2).

> **Rule 26.** Dragging a node **into or out of** a structure
> **changes which scope it belongs to**, as in LabVIEW: when dropped, the node belongs to
> the smallest structure whose inside (6 px in from its edge) is **under the pointer**, wherever the node's own
> centre is, or to the OVI's diagram if there is none. The same applies when placing a node from the palette. What is
> pasted, and several objects dragged at once from different scopes, go by their centres (not measured).
> A structure dropped around nodes takes every one its rectangle touches, grows to hold them whole, and moves away what
> would end up under it. What is over a structure and is not in it has a black shadow, 4 px right and 4 px down,
> clipped to the inside of the structure (measured, DT-164). A structure grows by itself to hold what is put, moved or made
> larger in it, and pushes what is beside it (Auto Grow, DT-166). The
> membership is still explicit in the file (`dentro`, DT-041): what
> changes is who decides it.

*(Amended on 2026-10-01. The previous version said the opposite, so as not to lose
rule 25 —if position decided the scope, moving a node would change the
program—. It was verified in LabVIEW 2026 Q3 that it reassigns by geometry
(`labview-captures/structures/`: a node dragged into a loop enters, and
dragged out, leaves), and LabVIEW rules. Moving a node **within the same scope** still
does not change the program. When the scope changes, the wires that cross the border
go through tunnels and the tunnels that are no longer needed are removed: rule 40e.)*

## 4. Nodes

### 4.1 Create

> **Rule 27.** Right-click opens the palette. Inside a structure, the
> palette creates the node **in the scope of that structure**; on the background, in the
> root scope.

### 4.2 Delete

> **Rule 28.** Deleting a node **MUST** also delete all the wires
> connected to it. No wires **MUST** be left dangling.

> **Rule 29.** Deleting a structure **MUST** delete its entire body, and
> **MUST** ask for confirmation if the body is not empty.

*(The confirmation is new: today there is none, and a structure can take a dozen nodes
with it without warning.)*

### 4.3 Edit values

Double-clicking a node opens the dialog that corresponds to its type:

| Node type | What it edits |
|---|---|
| `const`, `str-const`, `bool-const`, `arr-const` | Its value |
| `arr-control`, `str-control` | Its default value |
| `bundle`, `unbundle`, `cluster-*` | The cluster's field list |
| *Shift register* terminal | Its initial value |
| Any other | Its label |

> **Rule 30.** Editing a cluster's field list **MUST** invalidate the
> wires left without a port, and **MUST** warn how many before applying.

## 5. Wires

### 5.1 Create

Clicking on a *port* starts a wire; releasing over another port completes it. The
connection is accepted if it satisfies `can_connect`
([`03-static-semantics.md`](03-static-semantics.md) rule 5).

> **Rule 31.** If the connection is not valid, the editor **MUST** indicate **why**
> —incompatible types, input occupied, wrong scope, cycle— and not
> just reject it silently.

*(Today a "broken wire" is drawn with no explanation. With rule 1 of `03` —an unknown
port is an error instead of a default type— cases that are accepted today by accident
will also start being detected.)*

### 5.2 Dropping onto an already occupied input

The model forbids *fan-in* ([`03`](03-static-semantics.md) rule 7). What the editor does
is still to be decided, and today it does **three different things**: reject on
normal ports, **replace** on the `count` terminal, and **overwrite** on the
`condition` terminal.

> **Rule 32.** Dropping a wire onto an input port that is already connected
> **MUST replace** the previous wire.

*(Replacing is chosen, rather than rejecting, for three reasons: it is what LabVIEW does; it is
what the `count` terminal already did, so it breaks no habit; and rejecting
forces the user to delete first, which is a step with no use at all. What
matters is that there is **one** rule, not three.)*

### 5.3 Delete

> **Rule 33.** A wire is selected by clicking on it and is deleted like
> any other element.

*(As in LabVIEW, the click selects the **segment** clicked, not the whole wire;
deleting it deletes the whole wire, which is a difference: LabVIEW leaves the pieces
loose. See §5.4.)*

### 5.4 Pulling a wire and repositioning it

*(informative)* Cloned from the video
`labview-captures/block-diagram/numeric-cablear.mp4` and done in the editor
(`editor/src/block-diagram/diagram-editing.mjs`):

- While pulling, the wire is a **black dotted** line that leaves the
  terminal horizontally up to the mouse's x and then goes vertically to it.
- A new wire turns **7 px after its source**, whichever end it was drawn from and however far the input is
  (measured 2026-10-15, `labview-captures/reports/2026-10-15-wire-bends.md` §1, §2, §5; the "4 px from where it is
  released" read from the video was wrong). A second wire from an output that already has one is a **branch** of it:
  they share that vertical, which grows to the farthest sink.
- **A wire with several sinks is a tree** (DT-068): a **junction dot** is drawn wherever two branches part, never at
  the source terminal, and it is not stored, so it stays on the wire when nodes move or segments are dragged; a
  segment two branches share is dragged as one, with its dots. A wire pulled from an input and finished on another
  wire's horizontal comes down at the click when the input is below, no closer than 3 px to the input, and goes up
  next to the input when it is above; finished on a vertical, it leaves from the point of the segment nearest the
  input (measured 2026-10-28, `labview-captures/reports/2026-10-28-wire-junctions-a.md`, `-b.md`). Tests in
  `test/editor/diagram-editing.test.mjs` and `test/editor/wire-tree.test.mjs`. **Unverified:** the source moving
  right takes the shared vertical with it in LabVIEW, not in Solder; deleting one branch.
- A **segment** is selected with a click, with marching ants only on it, and is
  dragged sideways: vertical ones horizontally and horizontal ones
  vertically. Dragging the first or the last, which are attached to a terminal,
  adds an elbow. Elbows are presentation layer (rule 25) and are kept when
  moving the nodes.

- **Moving a node** (measured on 2026-12-10, `labview-captures/reports/2026-12-10-wire-move.md`): the wires follow live
  during the drag. A wire keeps its bends while they still lead the right way, so only the segment next to the moved
  node stretches; a bend left behind its source, or past its sink, is redone as the automatic route; the automatic route
  of a wire whose sink is behind its source leaves 7 px, goes 5 px outside the sink's node (above it when the source is
  level with or above its centre) and enters from 5 px left of the sink. Wires pass behind node icons: nothing is
  avoided. Tests: `test/editor/wire-reroute.test.mjs`. **Unverified:** the Add's lower input entered by a vertical, the
  jog at the midpoint when a level wire becomes uneven, the end of a backward route hidden behind the sink's icon.

### 5.5 Typing into a constant

Double-click on a numeric constant: the text comes out selected and what is typed
replaces it; the box grows with the text, to the left: its right edge and its wire stay
(measured 2026-10-15, `labview-captures/reports/2026-10-15-editor-b12-b13-b7.md` §1; test in
`test/editor/create-and-paste.test.mjs`). Enter, a click outside or the
*Enter Text* button —which only appears in the toolbar while typing, to the left
of Run— confirm it; `Esc` leaves it as it was. A number with decimals in an
integer constant turns it into DBL, as LabVIEW does. What is not a number
changes nothing. Both comma and period are accepted, and it is shown with the
system separator.

How a number is shown (LabVIEW's default format, "Automatic formatting" with trailing zeros hidden,
measured 2026-10-15, `labview-captures/reports/2026-10-15-numeric-display.md`): an integer in full; a
floating-point value as C's `%g` with **13 significant digits on a block diagram constant** and **6 on a
front panel control or indicator**, so the exponent appears when the decimal exponent reaches the digits or
falls below −4, written `E+8` / `E-5` without padding. A DBL constant typed 123456789 shows `123456789`; a
DBL control shows `1.23457E+8` and keeps 123456789 (confirming the text shown untouched does not round it).
Tested in `test/core/types.test.mjs` and `test/editor/front-panel.test.mjs`. **Unverified:** SGL (Solder
uses 6 digits), the array constant's elements (taken as a constant's 13), and the side an **unwired**
constant grows to: on 2026-10-15 one grew to the right, unlike the wired one measured above. LabVIEW also cuts
a control's text at its box with a small mark; Solder does not yet.

A **string** constant is something else (rule 40h): Enter starts a new line and does not
confirm; it is confirmed with *Enter Text* or with a click outside.

## 6. Navigation

> **Rule 34.** The mouse wheel scrolls vertically; with `Shift`, horizontally.
> The scrollable area **MUST** fit the real content.

> **Rule 35.** There is no zoom. *(Explicit product decision, inherited from
> `06-visual.md` §1.1.)*

*(It is a difference from LabVIEW, not a coincidence: LabVIEW has zoom in the
diagram since 2023 Q3 —View ▸ Zoom In, Zoom Out, Actual Size, Toggle Zoom, and
`Ctrl`+wheel—, according to NI's help. It was decided on 2026-09-29 to keep it out, so as not to
complicate the editor; changing it requires a new decision. When the View
menu is broken down, its zoom entries will go as `never` citing this rule.)*

> **Rule 36.** The keyboard arrows move the selection one pixel; with
> `Shift`, a larger jump.

> **Rule 36 is implemented in the web editor** (2026-09-29,
> `editor/src/block-diagram/diagram-editing.mjs`): one pixel, and 8 with `Shift`, provisional until
> the jump is verified in LabVIEW (§11, issue 3).

> **Rule 37.** `Tab` **MUST** cycle through the elements of the canvas. See §2.

## 7. Synchronization between canvases

Front Panel and Block Diagram are two views of the **same** OVI, not two documents.

> **Rule 38.** Creating a control or indicator on the Front Panel **MUST** create its
> terminal node on the Block Diagram, and vice versa.

> **Rule 39.** Deleting an element in either of the two canvases **MUST**
> delete it from the other, with its wires.

> **Rule 40.** Changing a control's *data type* **MUST** invalidate the
> wires that stop being valid, warning beforehand.

> **Rules 38 and 39 are implemented in the web editor** (2026-09-30,
> `editor/src/front-panel/front-panel.mjs`) for the numeric control and indicator: a control
> is a single node of the graph with its place in each canvas and a single label,
> so placing it on the panel puts its terminal on the diagram, and deleting it in
> either of the two deletes it from the other, with its wires. Each window has its
> own copy of the graph and sends it to the other through a `BroadcastChannel` every time it
> comes to rest. Creating a control from the diagram (Create ▸ Control) is still
> a placeholder. Rule 40 is half done: Representation (2026-10-01,
> right-click menu of numeric constants, controls and indicators) changes
> the terminal's type and resolves the wires again, but between numerics a
> wire is never broken —a coercion dot wins—, so the prior warning
> waits for the types that do not convert.

> **Rule 40b.** A **boolean** control or indicator (Controls ▸ Modern ▸
> Boolean) is a green terminal with "TF" on the diagram, and its value travels as
> an `i32` 0/1 through the panel imports, like the numeric one. What kind of
> control it is (`style`: Push Button, Round LED, Stop Button…) and its **mechanical
> action** (`mechanical-action`) are saved in the `.ovi`'s `front-panel`: the
> second is semantic, because it says when the value changes. LabVIEW makes the
> LEDs indicators and everything else controls; the factory action is
> Switch When Pressed except on OK, Cancel and Stop, which are Latch When Released
> (captured in LabVIEW 2026 Q3, 2026-10-01). An indicator has no mechanical
> action: its row comes out disabled.

> **Rule 40c — the click on a stopped boolean.** In edit mode, LabVIEW's
> automatic tool **actuates** a boolean if its body is clicked (a Push Button
> changes on every click), **edits its text** if the text is clicked
> (the "STOP" of the Stop Button) and **selects it** if its border is clicked.
> Verified in LabVIEW 2026 Q3 (`labview-captures/run/e-stop.png`,
> `e2-stop.png`, `e4.png`). The editor actuates with a click without dragging and
> selects; editing the button's text is not done yet.

> **Rule 40c bis — the edge of a value box moves the control.** In edit mode, a press
> 1–4 px inside the outer edge of a numeric control, numeric indicator or string
> control moves it; deeper inside the value box, a press puts the caret there and a
> drag selects text. On a numeric control the incrementer owns its whole left strip:
> a press there steps the value and never moves. Dragging the owned label moves only
> the label. A Push Button moves from a band about 5 px inside its visible edge and
> toggles deeper in, even when dragged. Measured in LabVIEW 2026 Q3
> (`labview-captures/reports/2026-10-17-panel-move-zones.md`). The editor does the
> 4 px band on numeric and string controls (`test/editor/front-panel.test.mjs`, "a press
> near the edge…"); the indicator's caret and the Push Button's band are not done
> (Solder moves an indicator from anywhere and a Boolean on any drag).
>
> **Once selected, the whole control moves.** A press + drag anywhere in a selected
> numeric control, value box included, moves it; a single click there neither types nor
> changes the selection; a double click inside the value box types over the whole value.
> A single click on the band of an unselected control only selects it. Dragging the label
> of a selected control moves the control with it. Measured in LabVIEW 2026 Q3
> (`labview-captures/reports/2026-10-18-numeric-hover-selected.md` §3–4); the editor
> does it on numeric and string controls (`test/editor/front-panel.test.mjs`, "a selected
> control moves…", "dragging the label of a selected control…"). Not done: a double click
> on the band opens the Block Diagram at the terminal; LabVIEW's move also shifted the
> control ≈ 11 px down on a horizontal drag (cause unverified, not copied).
>
> **The pointer says what a press will do** (edit mode, automatic tool): the positioning
> arrow on the 4 px band and on the label, the I-beam inside the value box, the operating
> finger over the incrementer's arrows, and the arrow over all of a selected control
> (no I-beam, no finger). While a value is typed in an unselected control, the I-beam and
> the finger stay. Measured with LabVIEW's own cursor ids
> (`2026-10-17-numeric-cursor-map.md`, `2026-10-18-numeric-hover-selected.md` §1–2); the
> editor shows them on numeric and string controls (`test/editor/front-panel.test.mjs`,
> "the pointer over a control…"), with the system's arrow, I-beam and hand. Not done: the
> resize cursors on the value box's left and right edges and the label's corners (LabVIEW
> shows them selected or not, except while typing), and the string control's own map
> (taken as the numeric's, unverified).

> **Rule 40d — Run mode.** While the OVI runs, both windows are in Run
> mode: the Run arrow is filled, Abort lights up, the editing
> tools disappear (font, align, distribute, size, order) and the panel
> loses the grid. On the panel, a click **actuates** the controls according to their
> mechanical action and nothing is moved, selected or deleted; the diagram is not
> edited. Ctrl+R does nothing while it runs and Ctrl+. is Abort. When it finishes, edit
> mode returns. Verified in LabVIEW 2026 Q3 (`labview-captures/run/r1.png`,
> `r2.png`). Switch When Pressed and Latch When Released are done; the other four
> actions, greyed out. Ctrl+M (Run mode without running) and the right-click menu in
> Run mode, not done.

> **Rule 40m — An object exists when it is dropped; typing a value or running does not change the saved OVI.**
> A control or indicator dropped on the panel (and a string constant dropped on
> the diagram) is in the OVI at once, with its terminal in the diagram, in both
> windows and with the modified mark; the label (or text) that opens in edit mode
> only changes it, as LabVIEW does. Save, Save As, Exit, Run and switching
> windows first commit whatever is being typed (tests in
> `test/editor/front-panel.test.mjs`).
>
> **Current value and default value (DT-053).** Each panel object has a *default*
> value, the one the file saves, and a *current* value. Operating a control, in
> edit mode (Rule 40c) or while the OVI runs, changes only its current value: it is
> one step to undo (LabVIEW calls it "Data Change") and does not mark the OVI
> modified; after save and reopen the object shows its default again. The Run
> starts from the current values, and when it ends the controls keep what was
> operated and each indicator keeps what it shows as its current value; a Latch
> that was read is FALSE again in both windows (Rule 20e). Only these change the
> default, each as one step to undo that marks the OVI modified: Edit ▸ Make Current
> Values Default (every object) and, on the panel with a selection, Make Selected
> Values Default (the selection); Data Operations ▸ Make Current Value Default (the
> object right-clicked, control or indicator). Edit ▸ Reinitialize Values to Default
> (on the panel with a selection, Reinitialize Selected Values to Default) and Data
> Operations ▸ Reinitialize to Default Value put the current value back to the
> default, without the modified mark. The Edit rows are always enabled; the
> Operate menu has neither. Data Operations ▸ Cut Data is greyed in edit mode, and
> Copy Data and Paste Data are not done (LabVIEW's data clipboard is its own).
> Measured in `labview-captures/reports/2026-10-15-default-values.md`; tests in
> `test/core/control-values.test.mjs`, `test/editor/default-values.test.mjs`,
> `test/editor/edit-menu.test.mjs` and `test/editor/run-values.test.mjs`. Not
> verified: whether a Run's changes are one step to undo, and whether a Latch that
> was never read stays TRUE after the Run (Solder sets it FALSE).

> **Rule 40e — While Loop and For Loop on the diagram.** Captured in LabVIEW 2026
> Q3 (`labview-captures/structures/`), at 1:1, and done with the measurements below
> (tests in `test/editor/diagram-view.test.mjs` and `diagram-editing.test.mjs`):
>
> - **Placing.** It is taken from Functions ▸ Programming ▸ Structures. The first click on
>   the canvas fixes one corner and the second, the opposite one (a 1 px gray rectangle
>   on white follows the cursor); pressing, dragging and releasing also
>   works. A click without moving leaves the minimum size, **48 × 48**, centered on the
>   click, and no structure goes below it. Freshly placed it is not selected.
>   What the rectangle touches enters the loop, which grows to hold it (rule 26).
> - **Appearance.** A loop measures what its box does: the While is a `#7f7f7f` gray frame
>   of **6 px** with rounded corners (stepped row by row) and, at the bottom
>   right, the stretch mark, which sticks out 1 px; the For is **three sheets**
>   of 1 px black line offset by 2 px, with the fold at the bottom right
>   (the box is that of the three together: the front sheet measures 4 px less). Inside
>   it there is no fill: a click in its interior is a click on the background, and it is
>   grabbed by the border.
> - **Loop terminals**, **16 × 16**: the "i" (2 px blue border) 10 px
>   from the left and 26 from the bottom; in the While, the condition (1 px green border;
>   Stop if True, stop sign; Continue if True, circular arrow) 26 from
>   the right and from the bottom; in the For, the "N" in the top left corner. They are not
>   moved or deleted, and they follow their corner when stretching.
> - **Tunnels** of **9 × 9**, `#4c4c3d` 1 px border and fill in the color of their
>   type, attached to the outer side of the loop (the input one, on the left; the
>   output one, on the right), at the height of the inner terminal they go to. **Shift
>   registers** of **16 × 12**, 2 px black border (in the type's color if
>   wired) with a ▼ arrow on the left and a ▲ on the right, at the same
>   height; Add Shift Register puts them at the height of the click. A tunnel or a
>   shift register slides along its border without leaving it, and stays on its side
>   when moving or stretching the loop.
> - **Selecting** a loop (click on its border) tints it `#f5f5fc`, gives it a
>   contour of blue dashes and eight blue handles of 6 × 6, set into the corners and
>   the center of the sides. The handles stretch (minimum 48 × 48); what is inside does not move when
>   stretching. Moving the loop by its border takes everything it contains with it.
> - **Wiring across the border.** A wire between two scopes goes through a tunnel
>   at each border it crosses, at the height of the inner terminal; a tunnel that
>   is no longer needed (its ends are now in the same scope) is removed and the
>   wire is left direct. A wire within its own scope carries no tunnel.
> - **Handles of an unselected structure** (measured 2026-10-15, `labview-captures/reports/2026-10-15-editor-gestures.md`
>   §2, for the While; the same is applied to the For, the Case and the sequences). Hovering any point of the **border** shows
>   its eight handles (6 × 6, `#0078d4`), the same as when it is selected; hovering the interior shows nothing. Dragging a
>   handle resizes it without selecting it; dragging the border away from a handle moves it; a click inside does not select it,
>   and a click on the border does (a rubber band only when it encloses it). Code: `structureShowsStretchHandles`
>   (`diagram-view.mjs`; the handles are always drawn, hidden, so that hovering one finds them, as in Rule 22b); tests: "hovering
>   the border of an unselected structure shows its eight handles…" and "dragging a handle of an unselected structure resizes it…"
>   (`diagram-editing.test.mjs`).
> - **A wire released on the border** (§3 of the same report; While and Case measured) makes a tunnel at the release height:
>   from inside to the border, an output tunnel (`case-tunnel-out` on a Case) wired from the source; from outside, an input
>   tunnel. Dragged from an input terminal it is the other way round. It never lands on another object of the border. A source
>   nested deeper than the structure ends silently. Code: `dropWireOnStructureBorder` (`diagram-editing.mjs`); test: "a wire
>   released on a structure's border makes a tunnel…".
> - **The structure's menu** answers on the whole **6 px** band of the border (§4: 0 px tolerance either side) and only there;
>   the handles lying on the band give the same menu.
> - **Right-click menus** of the loop border, of "i", the condition, "N", the
>   tunnels and the shift registers: Add Shift Register, Stop if True and Continue if
>   True done; Tunnel Mode shows Last Value (the only mode) checked; the rest,
>   greyed out. Deleting a loop deletes what is its own; deleting a shift register, its partner.
>
> - **Stacked shift registers** (DT-149): each element is a box of 16 × 12 with its own arrow, touching the next, and the
>   right terminal stays beside the top one. Add Element puts one below the one clicked (on the right terminal, at the
>   bottom); Remove Element takes the one clicked (on the right terminal, the bottom one) and leaves its wires broken; the
>   handles on both edges add elements, those added on top being the most recent, and remove them down to the wired ones.
>   Code: `stacked-registers.mjs`; tests: `stacked-registers.test.mjs`. Remove All
>   takes the whole register off and leaves its wires broken. Unverified: shrinking by the top.
>
> *Unverified or not done:* whether stretching a loop over nodes encloses them (in the
> capture the node stayed outside, but it is not conclusive); that LabVIEW **pushes aside** a
> loop that overlaps another when stretching it (the For shifted 20 px); that when
> dropping a loop around a node wired on both sides LabVIEW created
> **a shift register** and not tunnels (not reproduced: tunnels are placed); tunnels
> on the opposite side; Indexing, Concatenating and Conditional modes (they wait for
> arrays); the For's condition terminal; Auto
> Grow; Remove, Replace, Remove and Rewire and Visible Items.

> **Rule 40f — Case Structure on the diagram.** Captured in LabVIEW 2026 Q3
> (`labview-captures/structures/case-*.png`), at 1:1 and compared pixel by pixel
> (tests in `diagram-view.test.mjs` and `diagram-editing.test.mjs`):
>
> - **Placing** like a loop (two clicks or drag). A rectangle smaller than
>   48 × 48 is enlarged about its center. Freshly placed it comes with False and True and True is shown.
> - **Frame:** 1 px black line and 5 px of dot pattern (4 × 4 tile that
>   starts at (1, 1)). Selected it shows only the eight handles, with no tint or contour.
> - **Frame selector:** 17 px high, centered on the top border: previous
>   arrow (7 px), text, dropdown triangle and next arrow; width = that
>   of the widest text of its frames + 17 + 18 (45 + 18 with True and False). The
>   arrows wrap around; the triangle opens a list at the click point with
>   ✓ on the frame being shown; a double click on the text edits it ("2..4", "7, 9",
>   "Default"; Default passes from one frame to another).
> - **Selector terminal** of 8 × 12 with its base at the middle of the left side, green
>   "?" when unwired and blue with an integer (a DBL carries a coercion wedge). With an
>   integer wired, False and True become "0, Default" and "1".
> - **Tunnels:** input ones like those of a loop; output ones, hollow if some frame
>   does not wire them, and with *Use Default If Unwired* filled with a dot.
> - **Only what is in the active frame is seen and clicked.**
> - **Menus** (border and frame selector): Add Case After/Before (the new one takes the
>   first free integer after the previous frame; on a boolean, empty), Delete
>   This Case, Make This The Default Case / Remove Default, Show Case True/False
>   and Use Default If Unwired, done; the rest, greyed out.
> - **String and enum selectors** (measured in LabVIEW 2026 Q3:
>   `labview-captures/reports/2026-10-10-string-case.md` and
>   `labview-captures/reports/2026-10-10-enum-case.md`; tests in
>   `test/editor/case-selector-kinds.test.mjs`). The kind is read from the wire into
>   the selector. Wiring a string turns False and True into `"False", Default` and
>   `"True"`; wiring an enum, into `"Init", Default` (item 0) and `"Heat"` (item 1).
>   Labels: strings quoted (`"abc"`, `""`, range `"a".."c"`); enum items by quoted
>   name, a range as `"Init".."Done"`, and two adjacent items as the list
>   `"Init", "Heat"`. Editing the label: for a string, a bare word is that string,
>   commas inside quotes belong to the string; for an enum, an item name or number
>   (shown afterwards as the name). Add Case After/Before on a string Case adds a frame
>   with no value (blank label; the core reports the OVI broken); on an enum Case it takes
>   the first item without a frame. Border menu: *Case Insensitive Match* (check item,
>   string only, between Make This The Default Case and Remove and Rewire; on, it
>   draws a small pink `A=a` at the bottom-left corner of the frame); Radix is
>   hidden for both kinds. For an enum with an item without a frame, *Add Case for
>   Every Value* (one frame per uncovered item, in item order, at the end) and
>   *Remove Empty Cases* appear after Delete This Case; with every item covered both are absent.
>
> *Unverified or not done for these kinds:* Remove Empty Cases (shown greyed); the look of the `A=a`
> marker (only described, drawn anew); escapes inside quoted strings; open-ended string ranges;
> the frames after changing the type of a wired selector; unwiring. A name that is not an item is
> accepted, drawn in red, and breaks the Case with "Case Structure: Selector values have wrong
> type", as LabVIEW does (measured; it was rejected here until DT-049); the value a new enum frame
> gets is the first item without a frame, by name.
>
> *Unverified or not done:* what Add Case Before gives on the first frame, Delete
> with a single frame, Make This Case True/False, Duplicate Case, Swap/Shift/
> Rearrange, Show Case..., Radix, the clipping of the selector in a narrow Case,
> going back to boolean when unwiring, the exact width of the text (it depends
> on the font).

> **Rule 40g — Flat and Stacked Sequence on the diagram.** Captured in LabVIEW 2026
> Q3 (`labview-captures/structures/secuencia-*.png`), at 1:1; the film border,
> compared pixel by pixel (tests in `diagram-view.test.mjs` and `diagram-editing.test.mjs`):
>
> - **Placing** like a loop (two clicks or drag; minimum 48 × 48). Freshly
>   placed it has a single frame. The Stacked is not in the palette: it comes from
>   *Replace with Stacked Sequence* on a Flat.
> - **Film border:** gray #e2e2e2 with a 1 px black line at the top and bottom
>   (9 px band at the top and bottom, 5 on the sides), 2 px zigzag on the
>   sides and 6 × 6 holes every 12 px, the first whole one 9 px from the corner.
>   Each frame is a rectangle with a 1 px black border; between two frames, a 5 px
>   separator. Minimum of one frame: 38 × 30.
> - **Flat:** all frames at once, each with its own width (`marcos[k].ancho`,
>   border included; it is saved in the file as the layout's `frame-widths`). The
>   structure measures 10 + the frames + 5 for each separator. It is stretched by the right
>   handle (last frame) or the left one (first). A node falls in the
>   frame beneath it (the separator, halfway); if when changing frame the wire
>   would go backwards, it breaks.
> - **Wire from one frame to the next** (Flat): it crosses each separator through a
>   9 × 9 tunnel in the type's color, at the height of the wire.
> - **Stacked:** a single frame, as wide as the widest, with the Case's frame selector
>   (arrows with wraparound, dropdown list) and the text "k [0..n-1]", which is not
>   edited. Only what is in the active frame is seen and clicked. A wire from one frame to a
>   later one is seen as its **sequence local variable**: a 13 × 13 box,
>   attached to the border, with an arrow toward the border in the frame that writes, inward in
>   the later ones and checkered in the earlier ones.
> - **Menus** (border): Add Frame After/Before (the new one measures 38; in a Flat, next to the
>   frame where the click was made and what is on the right shifts; in a Stacked, next to the
>   one being shown, and it becomes the one shown), Delete This Frame (the last one is not deleted) and Replace
>   with Stacked/Flat Sequence (a Stacked measures the widest frame; a Flat distributes
>   the frames with that width each), done; the rest, greyed out.
> - **Execution, measured in LabVIEW:** the output tunnel of a Flat gives its value **when
>   the frame it comes from finishes**, not when the sequence finishes; the core does it that way
>   (DT-041 §9, spec/04 rule 17c).
>
> *Unverified or not done:* Add Sequence Local and wiring in a Stacked (only
> the wires coming from a Flat or from a file exist), Duplicate Frame,
> Show Frame / Make This Frame, Remove Sequence, Replace with Timed Sequence / Case,
> tunnels on the
> top or bottom border (here they go on the sides, as in a loop), the selector's list of
> a Stacked, Visible Items of the Flat and the size of the Stacked when
> changing its shape with frames of different widths beyond "the widest".

> **Rule 40h — Strings on the diagram and on the panel.** Captured in LabVIEW 2026 Q3
> (`labview-captures/string/`), at 1:1:
>
> - **Palettes:** Functions ▸ Programming ▸ String is a grid of 5 columns and 28
>   elements (`string-subpaleta.png`), with the folders Path/Array/String Conversion,
>   Number/String Conversion (7 columns, 12 elements; Scan Value in the last
>   cell of the second row), Flatten/Unflatten String (2 columns, 9) and Additional
>   String Functions (4 columns, 13). Controls ▸ Modern ▸ String & Path
>   (`controls-string-path.png`): String Control, String Indicator, Combo Box, File
>   Path Control and File Path Indicator, in 3 columns; the last two and the Combo Box
>   are greyed out.
> - **String functions** (`bd-funciones-1.png`): yellow boxes of 32 × 17 (String
>   Length), 44 × 17 (Rotate String), 44 × 20 (Trim Whitespace), 44 × 32 (String
>   Subset, Replace Substring, Number To Decimal String, Decimal String To Number),
>   44 × 38 (Number To Fractional String), 32 × 37 (Search and Replace String) and 37 × 11
>   (To Upper/Lower Case); wider than the 32 × 32 grid of the palette. The
>   drawings inside are our own. Concatenate Strings measures 31 × 17 with two inputs
>   (15 of terminals, 16 of symbol, 8.5 per input) and is stretched by its handles.
> - **String constant:** box with a 2 px pink border and white background, 15 px
>   high per line plus 4 and as wide as the text plus 8 (minimum 15): 15 × 19 empty and
>   22 × 34 with "ab" and "cd". Freshly dropped it is ready to type in (with the cursor);
>   **Enter starts a new line**; it is confirmed with *Enter Text* or with a click outside, and Esc leaves it
>   as it was. The fixed constants (Empty String, Space, Tab, Carriage
>   Return, Line Feed, End Of Line) carry a sign and are not edited.
> - **String control and indicator** (`panel-string-editando.png`): a box of
>   100 × 24 px with the bevel of the numeric ones, white on the control and gray on the
>   indicator, with the label "String" above (and "String 2"…). It is typed into the
>   control with a click, in edit mode **and in Run mode** (the OVI reads the new value);
>   Enter starts a new line; *Enter Text* or a click outside confirm. In edit mode the
>   toolbar shows the *Enter Text* mark. Its terminal on the diagram is pink, with
>   "abc".
> - **Not captured:** the right-click menus of the string constant, control and
>   indicator (they open no menu), *Normal / '\' Codes / Password / Hex
>   Display* of the control (only Normal Display) and the dropdown of the string
>   constants. Concatenate Strings does not have the *Add Input* menu: it is stretched by the handles.

> **Rule 40j — One-dimensional arrays on the diagram and on the panel.** Measured in LabVIEW 2026 Q3 at 1:1
> (`labview-captures/array/`, `labview-captures/array-typing/`; re-measured on 2026-10-22 from `const-num.png`,
> `panel-all-top.png` and `panel-array-1a1.png`, and the elements with a value from `defined-ctl.png` and
> `defined-const.png`, report `labview-captures/reports/2026-10-22-array-defined-elements.md`). Old School style:
> - *Array constant.* 51 × 25 px. The index, 32 × 21: a line in the type's color, 1 px of white and a second line round
>   a 5 × 15 column of arrows (an up arrow, a bar, a double bar, a bar and a down arrow, in the type's color) and the
>   19 × 15 field, divided by a 2 px line; the position is black. Against it, with no shared line, the shell: a double
>   line in the type's color (line, 1 px of white, line, 3 px on each side) round the elements, which abut: each is a
>   13 × 19 tile (for one digit), a 2 px frame in the type's color round a 9 × 15 white window with black text, so
>   [5, 7] shown in three is 77 × 25. One past the end (greyed) has its frame in the type's color lightened to 40 %
>   (`#9999ff` for an I32) and grey text (`#999999`). An empty constant's index is the same in black. It is typed into each element with a double
>   click (a boolean is toggled) and stretched by its right handle to show more.
> - *Panel array.* The index column is 41 px wide: a 13 × 28 incrementer and, 3 px lower, a 28 × 25 box in a 4 px
>   bevel with a `#fafafa` field and a black position. The shell is level with the box: a 4 px bevel (`#d3d3d3`,
>   `#c2c2c2`, `#b7b7b7`, `#b1b1b1` on the top and left and `#eeeeee`, `#f2f2f2`, `#ededed`, `#eaeaea` on the bottom
>   and right, from the outside in) round the elements, on a `#a6a6a6` interior; the elements abut, with no gap. A
>   numeric control's element is 65 × 26 (its incrementer and, 1 px down, a 54 × 25 field in a 4 px bevel), so with a
>   DBL control the shell is 73 × 34 and the array 114 × 37; a numeric indicator's is 53 × 25 (a 61 × 33 shell); a
>   string's is 100 × 25 (a 108 × 33 shell). With a value the field is not drawn like a loose control: its bevel is
>   darker, `#979797`, `#868686`, `#7b7b7b`, `#757575` on the top and left and `#b2b2b2`, `#b6b6b6`, `#b1b1b1`,
>   `#aeaeae` on the bottom and right, from the outside in, its interior `#fafafa` on a control and `#d2d2d2` on an
>   indicator, its text black. Greyed, the field's bevel is `#c3c3c3`, `#bdbdbd`, `#b8b8b8`, `#b6b6b6` and `#cecece`, `#d0d0d0`,
>   `#cecece`, `#cdcdcd`, its interior `#ebebeb` on a control and `#dbdbdb` on an indicator, its text `#878787`,
>   on a `#c9c9c9` body. It is typed into its elements, the index scrolls through them and a handle stretches the shell.
> - Its terminal on the diagram (37 × 37) carries the border in the element's color and the cells i, j and k. The
>   one-dimensional array wire measures 2 px. An indexed loop tunnel is drawn 9 × 9 with `#ffffcc` background and a
>   bracket in the type's color; a For lets it be born indexed; the input's menu says Enable or Disable Indexing (it
>   only turns on if what arrives is an array) and the output's, Tunnel Mode ▸ Last Value, Indexing, Concatenating and
>   Conditional (the last two, greyed out).
> - **Unverified:** the gesture of stretching the panel array with the mouse (the handles moved the object in the VM);
>   a numeric indicator array's element measured 54 px wide with two of them (a 116 × 33 shell; Solder keeps 53); the
>   width of a constant's tile with a longer value (Solder widens it as a 2D constant's); the incrementer's own
>   colours; the greyed constant element showed "5" in grey, apparently the element's default (not compared with Solder); a Boolean
>   element (an LED is 21 × 25; Solder keeps its 30 × 25 T/F field); where the arrows sit in the index's incrementer.
>   How it is born and typed: Rule 40j bis.

> **Rule 40j bis — An array is born empty and its element types it (DT-060).** Measured in LabVIEW 2026 Q3
> (`labview-captures/reports/2026-10-18-array-typing-stage1.md` and `-stage2.md`).
> - *Born empty.* The palette's Array (panel) and Array Constant (diagram) are `{ array: "void" }`. The panel shell is
>   80 × 80 px with a 4 px bevel round `#a6a6a6`, the index on its left and level with it (Rule 40j); its terminal is 38 × 38 with a black frame,
>   the generic array drawing and no type tag. The constant is 82 × 50: a 50 × 50 shell with a black double line and a
>   white interior, the index (about 32 × 21) on its left. The OVI is broken: "Array 'Array': Control contains no
>   elements and is undefined" under **Front Panel Errors**, and "Array Constant: Constant has undefined type".
> - *No adaptation.* An empty array never takes a type from a wire: into a typed array the wire breaks ("array of
>   void"); into Array Size, which takes any array, the wire is a 1 px dashed black line and Array Size has
>   "Contains unwired or bad terminal".
> - *The element types it.* A control or indicator dropped from the palette inside an empty panel shell becomes its
>   element: a numeric gives its representation, a string, a Boolean, an enum its items; **a control element makes
>   the array a control and an indicator element an indicator**, keeping its wires. On the diagram a Numeric Constant
>   gives I32 (the DBL Numeric Constant, DBL), a String or Boolean constant its type; a loose constant dragged onto an
>   empty array constant nests the same way. An Array, a chart or graph, a cluster, a terminal or a function is not
>   nested: it lands on top, with no message. Each drop is one undo step.
> - *The element has its own menu.* A right-click on a cell of a typed array opens the element's menu
>   (`context.panel-array-element`, `-string`, `-boolean`; `context.array-constant-element`, numeric only); the index and
>   the margin of the shell keep the array's, and an empty array has no element (its constant's menu then has no Numeric
>   Palette nor Change to Element). **Representation** on a numeric element retypes the WHOLE array, keeping its
>   dimensions and converting every value; **Change to Indicator / Control**, from the array's menu or the element's,
>   flips the whole array keeping its wires. Dragging the element of a typed array constant out of the constant
>   leaves it empty (value lost, wires kept to break) and puts a loose constant where it was released. Each change is
>   one undo step.
> - *The panel element comes out* (`reports/2026-10-23-array-remove-element.md`, which corrects the earlier "cannot be
>   dragged out nor cut": a fast drag moves nothing). A press on the 4 px edge of a control's element selects the element
>   alone, with its own marching ants (inside it, the element is typed into); an indicator's element is selected wherever
>   it is pressed. With the element selected, Edit ▸ Cut, Copy and Delete are enabled: **Delete** and **Cut** leave the
>   array empty again, `{ "array": "void" }`, with its value lost and its wires kept to break, so the OVI is broken again
>   ("Control contains no elements and is undefined"); Cut keeps the element on the clipboard as the loose control it
>   would become. **Dragging** the element out of the array and releasing it outside makes it a loose control or
>   indicator of its type where it was dropped (label "Numeric"), with its own new terminal, and empties the array the
>   same way; released inside, nothing changes. Each is one undo step. Deleting the selected array takes its element
>   with it. Not built, greyed: Replace, Create, Data
>   Operations and the rest of the rows (inventory).
> - *The terminal has its own menu* (`context.panel-array-terminal`, `reports/2026-10-23-array-terminal-menu.md`). A
>   right-click on a panel array's terminal on the diagram opens: Visible Items ▸, Find Control | Make Type Def. | Hide
>   Control, Change to Indicator, Change to Element, Change to Constant, Description and Tip... | Numeric Palette ▸, Array
>   Palette ▸, Create ▸, Data Operations ▸, Advanced ▸ | Export ▸ | View As Icon (ticked) | Representation ▸ | Properties
>   (165 × 390 for a DBL control). A Boolean element has Boolean Palette instead and Export greyed; a string element
>   neither palette; only a numeric one has Representation, which retypes the whole array. An indicator says Find
>   Indicator, Hide Indicator and Change to Control, and has Adapt To Source opening the group of Representation. An
>   empty array has no palette, no Change to Element and no Representation, and Export greyed (stage 2, Q4). **View As
>   Icon** turns the 38 × 38 icon into the compact 32 × 16 terminal: a 2 px frame in the element's colour, its type
>   after an opening bracket, and at the data end a patch of that colour with 70 % white holding the closing bracket (30 %
>   white) and the arrow. Built: View As Icon, Representation, Change to Indicator / Control; the rest is greyed.
> - **Unverified:** for the panel element: string and Boolean elements (measured on a numeric), the width of the edge
>   that selects it (taken as a scalar's 4 px), selecting an indicator's element anywhere, the value the loose control
>   takes (its default here), what Paste gives after Cut; and the order of the Front Panel and Block Diagram groups in
>   the Error list; the indicator's error
>   text (taken as the control's); what happens to the wires of a loose constant dragged into a shell (here, deleted);
>   the compact terminal of an indicator array (drawn as the control's, mirrored), of an empty array (drawn black with
>   no type) and of string and Boolean arrays (drawn with `abc` and `TF`); whether an empty indicator array has Adapt To
>   Source (not shown).
> - Tested in `test/core/array-typing.test.mjs`, `test/editor/front-panel.test.mjs` and
>   `test/editor/diagram-editing.test.mjs`.

> **Rule 40k — Arrays with two dimensions in the editor.** Measured in LabVIEW 2026 Q3 at 1:1
> (`labview-captures/array-2d/`); the semantics are DT-044 and Rule 21i. The editor handles one and two dimensions
> (`MAX_EDITOR_DIMENSIONS`, `editor/src/common/array-grid.mjs`); more would need a decision of their own.
> - *Menu.* The right-click menu of an array constant (`context.array-constant`: `constant-2d-menu-index.png`,
> `constant-2d-menu-shell.png`, `constant-1d-menu-index.png`; the same on the index and on the shell) and of a panel array
> (`context.panel-array`: `panel-array-menu-index.png`, which has no Size to Widest Element) gains **Add Dimension** and
> **Remove Dimension**, in that order, after Advanced (and Fit Control to Pane and Scale Object with Pane on the panel).
> Remove Dimension is greyed on a 1D array. Add Dimension turns `{ array: E }` into `{ array: E, dims: 2 }` and `[a, b, c]` into
> `[[a, b, c]]` (the box shows one row and the same columns); Remove Dimension keeps the first row
> (`constant-remove-dimension-2x3-to-1d.png`: `[[1,2,3],[4,5,6]]` becomes `[1,2,3]`). On a 2D array Add Dimension is a
> placeholder (`context.array-dimensions-limit`, need `arrays-mas-de-2d`): the compiler handles two. The rest of the rows
> of both menus are placeholders with their captures. The indicator's menu was not captured: it is taken as the control's
> with Change to Control (**unverified**).
> - *Presentation settings.* `config.visibles` is how many elements the box shows: a number in 1D (unchanged) and
> `[rows, columns]` in 2D; `config.indice`, the first position shown: a number in 1D and `[row, column]` in 2D. They
> are saved in the `.ovi` (`visible-elements` and `index` of a panel item, `visibles` and `indice` of a diagram constant) and
> come back equal. A cell is addressed by its position in 1D and by `"row,column"` in 2D.
> - *Cells.* A tile the value defines (inside its rows and its widest row) is solid in the type's color with a white cell and
> black text; one outside the value is pale (`#ffcc99` for DBL) with a grey default. Typing into a tile defines it, and
> there are no gaps: a row or column beyond the value grows it, padding with the default of the element
> (`constant-2d-2x3-values.png`). An indicator ignores the value of a run that does not have its dimensions (the one
> left before an Add Dimension).
> - *Stretching.* The constant is stretched by its right handle (columns, 13 px each), its bottom one (rows, 19 px
> each) and its corner (both), as in `constant-2d-stretched-4x9-empty.png`; the panel array, by the same three
> handles (65 px across and 26 px down for a numeric element, `panel-array-2d-stretched.png`). How a mouse gesture
> selects the handles in LabVIEW and the 2D stretch of the panel were not recorded as a video: **unverified** as a
> gesture; the measures are of the result.
> - *Index Array.* With a 2D array wired it is 32 × 35 instead of 32 × 27, with the array input and then the row and the
> column index (8 px apart); the output drawing is a 2D grid with no index wired, a 1D row with one and a single
> square with both (`indexarray-2d-node-icon.png`, `indexarray-2d-wired-array-only.png`). Stretching to more index groups
> (`indexarray-2d-stretched.png`) is **not done**.
> - *Initialize Array.* It is stretched downwards by a handle and gets a dimension size input for each 8 px, up to two
> (`config.dims`); shrinking it removes the wire of the size that goes. 32 × 35 with two sizes is taken from Index
> Array's size (**unverified**); in `initializearray-contexthelp.png` the 1D node measures 32 × 27, not the 21 that
> a first reading of the notes gave.
> - *Not done.* The concatenation lock of Build Array between a 2D and a 1D input (`buildarray-concat-2d-1d.png`);
> Reshape Array, Transpose 2D Array and Sort and Shuffle 2D Array stay as placeholders (need `arrays-2d`);
> Add Element Gap and Size to Widest Element.

> **Rule 40l — The enum in the editor: items, Edit Items…, menus and panel.** The items of an
> enum are its type (DT-049); measured in LabVIEW 2026 Q3
> (`labview-captures/reports/2026-10-14-enum-edit-items.md` and `-2`, captures `enum-edit/`;
> tests in `test/editor/enum-edit.test.mjs` and `test/core/enum-items.test.mjs`):
>
> - **The constant on the diagram** is born with one empty item, and its item-name editor opens
>   right after the drop; what is typed renames the item (which also renames it in the frames of
>   the Cases the enum feeds, Rule 17e). The box shows the current item's name and widens with
>   it. A click on the constant when it is **not** selected opens the list of items, with the
>   check mark on the current one; selected, the click only re-selects it (automatic tool,
>   measured); typing and the arrow keys change nothing.
> - **The right-click menu of the constant** (`context.enum-constant`) has the measured rows in
>   their order; *Edit Items…* and *Select Item…* are done and the rest is greyed with its reason. Before this rule
>   the right-click opened the Functions palette (finding #32).
> - **Select Item…** (constant, control and indicator; measured 2026-10-15,
>   `labview-captures/reports/2026-10-15-select-item.md`; tests in `test/editor/select-item.test.mjs`)
>   opens a 304 × 215 window "Select Item" with a filter field over the list of items and no OK or
>   Cancel. It opens with the field empty and **no row highlighted**, not even the current item.
>   Typing filters the items that contain the text anywhere, ignoring case, and highlights the
>   first; with no match one greyed row stays (the item highlighted last, or the first) and Enter
>   picks it. Up and Down move the highlight and wrap; a click highlights, a double click or Enter
>   picks and closes; Escape and the X close with no change, and a click outside does not. Picking
>   is one step to undo: on the constant it changes the value and marks the OVI modified, on a
>   control or indicator only its current value (DT-053). *Differences:* the window is centred on
>   the OVI window, not on the screen; the undo label is "Undo"; Enter with nothing highlighted
>   closes it with no change (unverified in LabVIEW).
> - **Edit Items…** is one dialog for the constant, the control and the indicator: "Enum Constant
>   Properties" (the panel objects' title is unverified), 500 × 500, five tabs — Appearance, Data
>   Type, Display Format, Edit Items, Documentation; the other four are present and greyed —, an
>   Items|Values list (Values sequential 0, 1, 2…, read-only), Insert / Delete / Move Up / Move
>   Down, *Disable Item* always greyed on an enum, the checkbox *Allow undefined values at run
>   time* greyed, and OK / Cancel / Help (Help greyed). *Not done:* clicking the blank space of the
>   list to choose no row, which in LabVIEW greys Delete (measured); here a row is always chosen.
>   Enter commits the row being edited and
>   inserts an empty one below with the editor in it, and Escape drops what was being written and
>   leaves the dialog open. A single click on a row only selects it; typing then does nothing and
>   Enter inserts an empty row below it with the editor in it; a double click edits the row
>   (measured 2026-10-15, `labview-captures/reports/2026-10-15-editor-b12-b13-b7.md` §2). Before
>   any row is clicked, Enter is OK and Escape is Cancel, the window's default buttons
>   (unverified). Clicking another row commits without inserting; duplicates, empty
>   names and any characters are accepted verbatim. **Delete** goes by the name and not by the row
>   count (measured 2026-10-15, `labview-captures/reports/2026-10-15-enum-delete.md`): it works
>   whenever a row is chosen, except on a single row whose name is empty, and on the last row it
>   **empties that row instead of removing it**, so an enum never has zero items. OK writes
>   the items: renames reach the frames of the Cases the
>   enum feeds (Rule 17e); the value stays, and only falls back into range when it names no item
>   (measured: deleting the item under a middle value keeps the number; deleting the last item
>   under the value clamps it to 0).
> - **The panel.** Controls ▸ Modern ▸ Ring & Enum holds five entries in two rows (Text Ring,
>   Menu Ring, Enum, Pict Ring, Text & Pict Ring), each with an icon of its own drawn anew (the
  rings greyed; `test/editor/palettes.test.mjs`); only **Enum** is done: a control 61 × 25 px
>   (its box 49, next to the Numeric Control's 55) with the increment arrows on the left,
>   showing the current item's name; the indicator is the same without arrows and with a grey
>   box. The arrows move to the next or the previous item. Their right-click menus
>   (`context.enum-control`, `context.enum-indicator`) have the measured rows; *Edit Items…* is
>   done and the rest is greyed. Create ▸ Control / Indicator on an enum terminal makes these.
> - *Unverified:* whether emptying the last row's name reaches the frames of the Cases the enum
>   feeds, as a rename does (here it does); whether Enter and Escape with no row being written are
>   OK and Cancel in LabVIEW too, or only the Windows default; whether the panel arrows wrap around at the ends (here they stop); the title of
>   the panel objects' dialog; the selected-row colour of the list; the exact px of the dialog
>   (derived from a ≈1.62× capture). *Not done, measured:* Add Item After / Before (an empty item
>   made current with an inline name editor), Remove Item (removes the current item; the last one
>   can never be removed).

> **Rule 40i — The error cluster on the diagram and on the panel.** Captured in
> LabVIEW 2026 Q3 (`labview-captures/errores/`, `docs/reference/labview-errors.md`),
> at 1:1; the behavior is DT-043:
>
> - **Wire:** 3 px, olive #7f7f00 border at the top and bottom and, in the center, 2 px strokes of
>   yellow #ffff00 and black #000000 alternating. The terminal of an error control or
>   indicator is the 38 × 38 one with an olive frame and inside it the gray box with the
>   colored bars of its fields; the tab carries three strokes, not a text.
> - **Error constant** (`202.png`): 22 × 57 px, 1 px olive frame and three cells:
>   status (F, green border), code (0, blue border) and source (pink border). A click on the
>   status cell toggles it; with a double click on code a number is typed (Enter
>   confirms) and on source, several lines (Enter starts a new line; Enter Text or a click
>   outside confirm).
> - **Error In and Error Out controls** (Controls ▸ Modern ▸ Data Containers, 2 columns,
>   8 elements: Array, Cluster, RealMatrix.ctl, ComplexMatrix.ctl, Set, Map, Error In
>   3D.ctl and Error Out 3D.ctl; the first six, greyed out): 155 × 121 px, gray with
>   relief, with "status" (20 × 19 button with green ✔ if FALSE and red ✘ if TRUE),
>   "code" (prefix "d"; on the control, with ▲▼) and "source" (box of ~4 lines with a bar).
>   They are born with the label "error in (no error)" and "error out", with status FALSE, code 0 and
>   empty source. On the control, a click on status toggles it and a click on code or on
>   source types into it (on source, Enter starts a new line and **Ctrl+Enter confirms**), in
>   edit mode and in Run mode; on the indicator, a click does not type.
> - **Dialog & User Interface** (`59-paleta-dialog-ui.png`): 4 columns and 23 elements
>   in LabVIEW's order. Done: Simple Error Handler, Clear Errors, Merge Errors
>   (stretched like Compound Arithmetic, born with 2 inputs and measures 32 × 18),
>   Error Cluster From Error Code and Error Cluster Constant; the rest, greyed out with their
>   reason; the five folders (Multiple Errors, Events, Menu, Cursor and Help), not opened.
> - **The two error dialogs** are modal over the window that launched the OVI, with no
>   title text (program icon and ✕ in its bar), and the OVI **waits** until they are
>   answered. The automatic handling one (`44b-dialogo-x3.png`): red ✘ icon, "Error N
>   occurred at …" and "Possible reason(s):" in bold, the text, the detail of the
>   source, "Search ni.com for error" (greyed out) and the buttons **Continue**, the factory default
>   (Enter), and **Stop**; Stop aborts the OVI. The Simple Error Handler one
>   has two forms: for a **defined code** it looks like the automatic one (icon, bold, the source
>   with its call chain, the greyed link) but its only button is **Continue**, which closes it
>   (`labview-captures/reports/2026-10-15-seh-85.md`, Instrument Protocol with `FOO`); for an
>   **undefined code** (`102b-dialogo-x2.png`) it has no icon or bold, with **OK** and
>   "Why not found?" (greyed out). Abort with a dialog open closes it. The text comes from
>   `core/runtime/error-codes.mjs`: the codes are LabVIEW's and the texts, our own (DT-043 §5).
> - **Unverified or not done:** the right-click menu of the error controls and
>   constant (Explain Error…), Help ▸ Explain Error… (greyed out), Run mode with
>   several dialogs at once, values of "type of dialog" other than 1 and a warning
>   (status FALSE, code ≠ 0) at the input of Simple Error Handler, the contents of the
>   folders Multiple Errors, Events, Menu, Cursor and Help, and Error Ring, General Error
>   Handler and Find First Error (only their terminals were measured).

*(The coupling between the two canvases belongs to the domain, not technical debt: they are a
1:1 unit. What is debt is how it was implemented —a global model mutated
through a generic field of the interface, with no notification
mechanism.)*

## 8. Editing state

> **Rule 41.** The editor **MUST** distinguish an OVI with unsaved changes and
> **MUST** ask for confirmation before discarding them.

> **Rule 41 is implemented in the web editor** (2026-09-30,
> `editor/electron/main.mjs`): each window tells the main process how
> the OVI stands after each change; if it does not match what is saved, the title carries
> an asterisk, as in LabVIEW, and before opening another OVI or closing the panel it
> asks whether to save, not save or not continue. An automatic test is missing: it has been
> verified in the application.

> **Rule 42.** The editor **MUST** offer undo and redo on every
> operation that modifies the OVI.

> **Rule 42 is implemented for the diagram** (2026-09-30,
> `editor/src/block-diagram/undo-history.mjs`): since the graph is never mutated, each stable state
> is a snapshot, and a gesture —dragging a node or a segment, typing into a
> constant— is a single step. `Ctrl+Z` undoes and `Ctrl+Shift+Z` redoes. The
> Edit menu names each step as LabVIEW does. The two windows of an OVI have one
> history, a Run is no step of it, and 99 steps are kept (DT-165, measured;
> `test/editor/undo-shared-history.test.mjs`).

## 9. What the editor does not do

*(informative)* The editor clones LabVIEW's information architecture
—menus, toolbars, palettes and windows, with their names and their order—
and declares in its place what Solder does not do, so that the interface itself is
the guide to what is missing. The decision, its scope and its rationale are in
[DT-035](../design/05-decisions.md#dt-035). The verdict on each element lives
in the *LabVIEW inventory*,
[`../schema/inventario-labview.json`](../schema/inventario-labview.json), and not in
the editor's code.

> **Rule 52.** Everything the *reference* shows within the scope of DT-035
> **MUST** appear in the editor where LabVIEW puts it and with its name, at the level
> of detail the inventory declares, **even if Solder does not do it**. A
> *placeholder* is shown disabled; it **MUST NOT** be omitted.

> **Rule 53.** An element whose *verdict* is not `built` **MUST NOT** modify the
> OVI or start any action. Activating it —with the mouse, from a menu or with
> its keyboard shortcut— only shows its explanation.

*(The shortcut matters. Someone coming from LabVIEW will press `Ctrl+Z` without looking at the menu. A
shortcut that does nothing reads as a failure; one that says "this does not exist yet, and
is waiting for such-and-such" reads as what it is.)*

> **Rule 53b.** A container —a menu, a palette, a palette category—
> whose content is declared in the inventory **MUST** be openable even if
> it is a placeholder: opening it does nothing, it only shows what it contains, which responds
> according to its own verdict. If its content is not declared, activating it only
> shows its explanation, as rule 53 requires.

> **Rule 54.** The explanation of a placeholder **MUST** say what LabVIEW does there and
> what its verdict obliges to declare: what is missing (`todo`), how it is done in
> Solder (`elsewhere`) or what decision excludes it (`never`).

> **Rule 55.** The editor **MUST** take the verdict of each element from the
> inventory, and **MUST NOT** decide in its own code whether something is done.

> **Rule 56.** An inventory entry **MAY** only become `built` when
> what is behind it is implemented and verified **without an interface**, and **MUST**
> name the test that proves it. If it is a function or a control of the
> palettes, its block **MUST** exist in
> [`../schema/blocks.json`](../schema/blocks.json).

*(It is the rule that closes the way to the false green: `waveform-chart` and
`waveform-graph` appeared as completed without doing anything —see
[`whitelist.md`](../reference/history/whitelist.md) §6.2—. With this rule, declaring them done
would have required naming a test that did not exist.)*

## 10. Verification

| Rule | Mechanism | Status |
|-------|-----------|--------|
| 22, 23 selection | Tests in `test/editor/diagram-editing.test.mjs`: the click selects, `Shift` adds, the rectangle selects what it touches, everything selected is moved | **Verified** on the diagram, without structures |
| 24 stable zone order | Hit-test test with overlapping elements. The editor resolves terminal, node, wire and background, in that order (`app.mjs`); the test is missing | Pending |
| 25 dragging does not change the program | Compile before and after moving: same bytes | Pending |
| 26 dragging between scopes reassigns | Tests "dropping a node inside a loop puts it in and outside takes it out" and "wiring across the border creates the tunnel" (`test/editor/diagram-editing.test.mjs`) | **Verified** (amended: LabVIEW rules) |
| 40e While Loop and For Loop | Tests in `test/editor/diagram-view.test.mjs` (measurements at 1:1, compared pixel by pixel against the captures) and `diagram-editing.test.mjs` (place, move, stretch, tunnels, menus and a loop made with the mouse that runs) | **Verified**; what is unverified, in the rule itself |
| 28, 29 deleting takes the wires with it | Test: after deleting no orphan wire remains | **Rule 28 verified** ("deleting a node deletes its wires"); rule 29: a loop goes with everything that is its own, but still without asking for confirmation |
| 40f Case Structure | Tests in `diagram-view.test.mjs` and `diagram-editing.test.mjs` (measurements, frames, menus, compile and run) | **Verified**; what is unverified, in the rule itself |
| 40g Flat and Stacked Sequence | Tests in `diagram-view.test.mjs` (film border, frames, tunnels, selector and local variables), `diagram-editing.test.mjs` (place, stretch, frames, menus, change shape, compile and run) and `structures.test.mjs` (widths in the file) | **Verified**; what is unverified, in the rule itself |
| 40h Strings on the diagram and on the panel | Tests in `palettes.test.mjs` (each String function with its terminals and measurements), `window-state.test.mjs` (the four palettes), `front-panel.test.mjs` (control and indicator), `diagram-editing.test.mjs` (multi-line constant, Concatenate Strings, a string OVI made with the mouse that runs) and `qvi-round-trip.test.mjs` (save and open) | **Verified**; what is unverified, in the rule itself |
| 40i The error cluster | Tests in `error-cluster.test.mjs` (the wire, the constant and its edits, the two dialogs, Simple Error Handler and Merge Errors at 32 × 18), `front-panel.test.mjs` (Error In and Error Out) and `window-state.test.mjs` (the two palettes) | **Verified**; what is unverified, in the rule itself |
| 40j One-dimensional arrays | Tests in `front-panel.test.mjs` (array control and indicator, their shells and index), `diagram-view.test.mjs` (the constant's index and greyed element), `diagram-editing.test.mjs` (array constant, menu of the indexed tunnels), `window-state.test.mjs` (the Array subpalette), `palettes.test.mjs` (its functions) and `qvi-round-trip.test.mjs` | **Verified** for what was measured; the gesture of stretching the panel array and the array's menu, unverified (see the rule) |
| 40j bis An array is born empty and its element types it | `test/core/array-typing.test.mjs`, `front-panel.test.mjs` and `diagram-editing.test.mjs` (empty shells, dropping an element, no nesting, the terminal's menu and View As Icon, taking the panel element out) | **Verified** for what was measured; see the rule's unverified points |
| 40k Arrays with two dimensions | Tests in `array-grid.test.mjs` (cells, Add and Remove Dimension), `diagram-editing.test.mjs` (menu, constant, stretching, wire, Index Array, Initialize Array), `front-panel.test.mjs` (panel array), `qvi-round-trip.test.mjs` (pairs saved) and `labview-inventory.test.mjs` (the menus) | **Verified** for the measurements; the stretching gestures, the indicator's menu and Initialize Array's second size, unverified (see the rule) |
| 78 Format Into String and Scan From String | Tests in `format-nodes.test.mjs` (size, terminals, stretching, type boxes, menus, Add and Remove Parameter) and `palettes.test.mjs` | **Verified** for the size, the stretching and the menus; the terminals' exact heights, unverified (see the rule) |
| 78b Unbundle By Name | Tests in `unbundle-by-name.test.mjs` (palette, size and look, terminals, handle and undo, list of names, both menus, Select Item, Remove Element, Create) | **Verified** for what the two reports measured; what is unverified, in the rule |
| 72–76 Create ▸, the clipboard and the Edit menu | Tests in `terminal-creation.test.mjs` (placement), `create-and-paste.test.mjs` (menus, copy, cut, paste, duplicate) and `edit-menu.test.mjs` (rows and what is greyed) | **Verified** for what was measured; what is unverified, in the rules |
| 31 the rejection explains the reason | Test: each cause of `can_connect` produces its message | **Verified** for two outputs, two inputs, incompatible types and cycle (`palettes.test.mjs`); the scope one no longer comes out in the editor: a wire between scopes creates the tunnel (rule 40e); the rejection remains in `Gr.conectar` |
| 32 replace on fan-in | Test "a wire to an occupied input replaces the previous one" | **Verified** |
| 36, 37 keyboard | Interaction test | **Rule 36 verified** ("the selection moves with the arrows…"); rule 37, pending |
| 38–40 synchronization | Test: create, delete and retype from each canvas | Pending |
| 42 undo | Test "undo goes back a whole gesture" (`test/editor/diagram-editing.test.mjs`) | **Verified** on the diagram |
| 52, 55 what is declared is painted, and what is painted is declared | Screenless painting test against the inventory: each painted element has its entry, and each entry is painted in its order (`test/editor/window-view.test.mjs`) | **Verified** for the *Front Panel* and the *Block Diagram* |
| 52 where LabVIEW puts it | Position test: each element of the toolbar, within 2 px at most of its place in the captures ("the toolbar falls where it does in LabVIEW") | **Verified** for the *Front Panel* and the *Block Diagram* |
| 53 a placeholder does not act | Interaction test: the click, the right-click on the canvas and a shortcut only open the explanation, and Esc closes it (`test/editor/window-state.test.mjs`) | **Verified**. That it does not change the OVI is trivial as long as there is no model |
| 53b a declared container opens | Tests of the function palette: right-click on the diagram opens it; a category with content opens and closes; one without content is only explained (`test/editor/window-state.test.mjs`) | **Verified** |
| 54 the explanation is complete | Inventory schema: each verdict requires its field and only its own; explanation test (`test/editor/labview-inventory.test.mjs`) | **Verified** |
| 56 `built` requires proof | Schema: `built` requires `prueba`. Test: the proof exists and the block is in `blocks.json` | **Verified**. The only `built` ones are the palette's double arrows, with their test |

## 11. Pending

| # | Issue | Blocks |
|---|----------|---------|
| 1 | **Undo and redo** (§8) | Nothing in the spec, but it is the biggest functional debt |
| 2 | Explicit "move to scope" command (§3.3) | Nothing; it is a refinement of rule 26 |
| 3 | Exact jump of `Shift`+arrow: 8 px or 12 px? | Nothing. Open in `06-visual.md` §1.3 since the beginning. The editor uses 8, provisional: it still has to be verified in LabVIEW |
| 4 | Selection by drag rectangle | Unspecified. The web editor has it like LabVIEW: it selects what the rectangle touches, and `Shift` adds |
| 5 | Break the inventory down area by area, with captures of the reference in front (DT-035 §5 and §8). **Started**: the *Project Explorer*, the *Front Panel*, the *Block Diagram* and the function palette, 127 entries; the contents of the menus, not yet | That rules 52–56 have something to check |

## 12. SubOVIs (DT-045, 2026-10-03)

Measured in LabVIEW 2026 Q3 (`labview-captures/subvi/`).

> **Rule 66 — Several OVIs open.** Each open OVI has its own Front Panel and Block Diagram, its own file and its
> own unsaved changes (asterisk and "Save changes?" per OVI). File ▸ Open opens another OVI in new windows, or
> brings forward the windows of one already open; File ▸ Exit asks about each OVI with unsaved changes and quits (rule 98). Tested in
> `test/editor/ovi-registry.test.mjs`.

> **Rule 67 — Connector pane.** The Front Panel shows the pattern 4-2-2-4 (cells 0-3 left, 4-5 and 6-7 middle,
> 8-11 right) left of the icon. Click a cell, then a control or an indicator: it is assigned (a control is an
> input, an indicator an output) and the cell is filled with the type colour; an output cell is black with a
> small square of that colour. Right-click: Disconnect All Terminals, Disconnect This Terminal and This
> Connection Is ▸ Required / Recommended (default, checked) / Optional work; the last two are greyed without a
> terminal under the cursor, and Required is greyed for an output. Add/Remove Terminal, Rotate and Flip
> are placeholders (LabVIEW keeps a turn or flip apart from the pattern number). Patterns ▸ opens, on hover, a grid of
> 36 icon-only thumbnails (6 × 6, `connector-menu-patterns.png`) with the pattern in use outlined in blue; choosing
> another one changes the pane's pattern with no dialog, and each assigned terminal moves to the new cell nearest
> (centre to centre) to where it was, nearest pairs first, one per cell; a terminal left without a cell is dropped and
> its control stays on the panel (measured, `reports/2026-11-13-connector-pattern-change.md`; ties go to the lower
> new index, then the lower old one, unverified). Choosing the pattern in use only closes the menu. The shapes are in
> `core/model/connector-patterns.ts`. Unverified: LabVIEW's names for the 35 other patterns. Not built: LabVIEW
> marks every caller of the OVI broken after its pattern changes, even when the wired terminals survive. A deleted
> control leaves the connector. Written as `vi.connector`.
> Unverified: how LabVIEW marks the cell that waits for an element (ours: blue frame); the edge of the icon for the
> middle cells (ours: top for 4 and 6, bottom for 5 and 7); the default cell of a terminal written without one.
> Tested in `test/editor/connector-pane.test.mjs` and `test/editor/connector-patterns.test.mjs`.

> **Rule 68 — SubOVI node.** Select an OVI... (Functions palette) opens the file dialog; the OVI follows the cursor
> and a click drops it. The node is the 32 × 32 icon of the callee; its terminals sit on the edge next to their
> connector cell, with the wire touching the border. Double click or Open Front Panel opens the callee's windows.
> The other menu rows are placeholders. Tested in `test/editor/subovi-nodes.test.mjs`.

> **Rule 69 — Stored path.** `config.vi` is relative to the caller's file. A caller never saved stores the
> absolute path, and every save (first save or Save As elsewhere) rebases it relative to the new file. An OVI on a
> server that its caller is not on is not looked for there (DT-045, amendment of 2026-12-26).
> Tested in `test/editor/ovi-paths.test.mjs`.

> **Rule 70 — Hierarchy in the editor.** An OVI is loaded with its subOVIs (`loadHierarchy`); Run compiles what is on
> disk and keeps one `estado` per top-level OVI between Runs. When a subOVI is saved, the open callers rebuild their
> view; wires to ports that no longer exist **stay, broken, with a loose end where the terminal was drawn**, and the caller is
> not marked modified (rule 91; measured, DT-046). A missing subOVI or a recursive call breaks the Run arrow and Run reports why.
> Tested in `test/end-to-end/subovi-editor.test.mjs` and `test/editor/subovi-nodes.test.mjs`.

> **Rule 71 — OVI Properties.** File ▸ OVI Properties (Ctrl+I) and the connector and icon menus open a modal dialog on
> Execution; Non-reentrant and Preallocated clone work and write `vi.execution`; the rest is greyed with its reason.
> Tested in `test/editor/ovi-properties.test.mjs`.

## 13. Create ▸ and the clipboard (2026-10-08)

Measured in LabVIEW 2026 Q3 (`labview-captures/create-paste/`, with `REPORT.md`). What the report marks
unverified is unverified here too.

> **Rule 72 — Create ▸ on a terminal.** The right-click menu of a function node (body, inputs and outputs alike)
> has Create ▸ Constant, Control, Indicator, Scalar ▸ (Constant, Control; only on an array terminal), Channel
> Writer..., | All Controls and Indicators, All Constants. It acts on the terminal under the pointer when the menu
> opened; on the body of a node Constant, Control and Indicator are greyed (`subvi-node-menu-create.png`) and the
> two All items work. Constant, Control and Indicator on a terminal of the right direction make an object of the
> terminal's type (`core/model/create-on-terminal.ts`), wired, and one undo removes all of it. On an input a
> constant is `gap` px left of the node's left edge, centred on the terminal, with its value typed in (selected, not
> an object selection); `gap` is 16 for Add, Quotient & Remainder and And and 8 for Index Array, String Length, Array
> Size, Unbundle and Simple Error Handler (`CONSTANT_GAP_BY_BLOCK`; why they differ is unknown, and a block that was
> not measured gets 16: unverified). A control is a 38 × 38 terminal 16 px left of the node, centred, labelled with
> the terminal's name (typed in; numbered if taken, "x 2") on its left; an indicator, 16 px right of an output, label
> on its right. A constant or a control on an output, or an indicator on an input, is created of that type and left
> unwired: constants and controls above the node's upper left corner, the indicator touching its right edge (the
> exact offsets: unverified). An object that would sit on another one is pushed up until their boxes touch, and its
> wire turns 5 px inside the node (`create-two-constants-on-add-collision-avoidance.png`; only measured for
> constants). On the panel a control goes to the first free place of a grid at the top left (66 px across, 42 down,
> the first box at (2, 21)) and an indicator to the first free place of a row that starts at the panel's horizontal
> centre, one box (minus a pixel) apart; how many rows a column holds and the order indicators fill are unverified
> (ours: as many rows as fit; along the rows), and since the diagram cannot see the other window it takes the
> size of its own canvas for the panel's. All Controls and Indicators and All Constants make one object for each
> terminal that has no wire yet (the last terminal first, so the stack keeps their order, 2 px apart); only the
> inputs get a constant. Whether LabVIEW skips the wired terminals is unverified. A type with no block yet (a
> generic cluster) says so in a notice; Scalar ▸ and Channel Writer... are greyed with their reason. An object made
> next to a node inside a structure is inside it. The step of undo closes before the typing: what is typed afterwards
> is a step of its own. Tested in `test/editor/terminal-creation.test.mjs` and `test/editor/create-and-paste.test.mjs`.

> **Rule 73 — The wire menu.** Right-click on a wire, or on a terminal that has one (not a structure's border), opens
> the wire's menu (`context.wire`): Clean Up Wire, Create Wire Branch, Delete Wire Branch, | Visible Items ▸,
> | Insert ▸, | Numeric Palette ▸, Create ▸, | Add Probe, Custom Probe ▸, Add Breakpoint, | Description and
> Tip.... Create ▸ is Constant, Control, Indicator, Create SubOVI from Selected Wires and Channel Writer...; the three
> that work make the object of the wire's type, centred on the click's x: the **Indicator is wired** to the wire's source
> (a branch) and the Control and the Constant are left unwired; a control or indicator starts 1 px below the click and is
> named after the source's output, or by its default name ("Numeric 2") when the source has none, as a tunnel; a constant
> starts 11 px below and has no label (`labview-captures/reports/2026-10-15-editor-gestures.md` §1; the branch dot at the
> click is not drawn yet). The rest of the menu is greyed with its reason. Tested in `test/editor/create-and-paste.test.mjs`
> and `test/editor/terminal-creation.test.mjs`.

> **Rule 74 — Copy, cut, paste, delete and select all.** On the diagram and on the panel, Ctrl+C, Ctrl+X, Ctrl+V,
> Ctrl+A and the Edit menu (Delete has no shortcut but the key). While a text is being typed (a control's box, an array element, a
> constant or a label), Ctrl+A selects all of it and the next key replaces it (LabVIEW: click in the box, then Ctrl+A; tested for the path
> control, a string control and a constant). Copy takes the selected nodes with everything inside
> a structure among them and the wires whose two ends are in the copy; the wires to what is left out are not copied
> (`core/model/clipboard.ts`). Cut removes the nodes and their wires (no broken wire is left; Delete, in contrast, leaves them
> broken: rule 91) and one undo brings them back. Paste puts the copy, by the centre of its box with the labels, on the last click on the canvas (its middle before any
> click), not where the pointer is now (measured, `reports/2026-11-14-editing-fixes.md` §1; Edit ▸ Paste uses the
> same; unverified: LabVIEW's place for the menu), selects only the copy, makes every pasted node a new id and name, and
> puts each copy of a structure's contents in the structure it fell in (rule 26). Pasting again with no click in
> between shifts the copy 8 px down and to the right each time (measured the same day; this explains what an earlier
> capture took for landing on the place the selection was made: that was the last click). A pasted control gets its panel object in the first free place of the
> panel's left column, with a numbered label ("x 5"); pasted on the panel, a control is centred on the last click, numbered,
> and gets its terminal on the diagram, unwired, 8 px down and to the right of the original's (unverified); a
> diagram-only fragment pasted on the panel takes just its controls and indicators. One paste is one step of undo. The
> clipboard is shared by every open OVI through the main process (`clipboard:write` and `clipboard:read`; it is kept as
> JSON text, not on the system clipboard, so what else the user copied does not matter): a subOVI node pasted in
> another OVI has its stored path rebased to the file it is pasted in and its callee read first. Cut, Copy and Delete
> are greyed with nothing selected (Delete also works on a selected wire); Paste is greyed with nothing copied
> (unverified: the captures had something copied). Select All selects every node and wire of the diagram, or every
> panel object. Tested in `test/editor/create-and-paste.test.mjs`.

> **Rule 75 — The Edit menu.** Undo Ctrl+Z, Redo Ctrl+Shift+Z | Cut, Copy, Paste, Paste Special Ctrl+Shift+V, Delete,
> Select All | Make Current Values Default, Reinitialize Values to Default | Customize Control..., Import Picture to
> Clipboard..., Set Tabbing Order... | Remove Broken Wires from Selection Ctrl+B, Clean Up Selection Ctrl+U, Remove
> Breakpoints from Hierarchy, Create OVI Snippet from Selection, Create SubOVI | Enable Diagram Grid Alignment Ctrl+#,
> Show Hidden Controls While Editing, Align Items Ctrl+Shift+A, Distribute Items Ctrl+Shift+D | OVI Revision History...
> Ctrl+Y, Run-Time Menu..., Adjust Pane Origin | Find and Replace... Ctrl+F, Show Search Results Ctrl+Shift+F. On the
> panel: Make Selected Values Default, Reinitialize Selected Values to Default, Clean Up Panel, Disable Panel Grid
> Alignment; Customize Control... and Adjust Pane Origin are enabled there and greyed on the diagram (ours: all are
> placeholders with their reason). With nothing selected the diagram's "...from Selection" rows read "Remove Broken
> Wires" and "Clean Up Diagram", and Create OVI Snippet and Create SubOVI are greyed. Undo and Redo work (greyed with no step).
> Unverified: LabVIEW names the step in the row ("Undo Create"); ours says "Undo". Tested in `test/editor/edit-menu.test.mjs`.

> **Rule 76 — Ctrl+drag.** Dragging the selection with Ctrl held leaves the originals and carries copies of them,
> without the wires to what is left out; on the diagram a copied control gets its own place on the panel, on the panel
> a copy is numbered and gets its terminal on the diagram. The whole drag is one step of undo. Tested in
> `test/editor/create-and-paste.test.mjs`.

> **Rule 77 — Deleting a control on the panel.** LabVIEW removes its terminal and leaves the wire BROKEN on the
> diagram (`panel-delete-control-diagram-leaves-broken-wire.png`). Solder does the same since DT-046: the wire stays,
> still attached to the terminal that remains, with a loose end at the point of the diagram where the deleted terminal was
> drawn (rule 91). One delete is one step of undo. Tested in `test/editor/broken-wires.test.mjs`.

## 14. Format Into String and Scan From String (2026-10-08)

> **Rule 78 — The two nodes with rows.** Format Into String and Scan From String are placed from Functions ▸ Programming ▸
> String, centred on the click. Measured in LabVIEW 2026 Q3 (`labview-captures/format-scan/`, 1:1): Format Into String is
> 32 × 29 px (`03z.png`) and Scan From String 32 × 37 px (`31z-scan-placed.png`), with a 1 px border `#4C4C3D` and fill
> `#FFFFCC`. Terminals: the format string on top, in the middle; on the left, initial string and error in
> (Format) or input string, initial scan location and error in (Scan), and then the rows (an input per row, `input N` in
> Format and `default N` in Scan); on the right, resulting string and error out (Format) or remaining string,
> offset past scan and error out and then one `output N` per row (Scan). Each row has the box of its type (DBL orange,
> I32 blue, string pink `abc`, Boolean green `TF`): on the left in Format, on the right in Scan, following what is wired
> (an unwired row is DBL). The tips are the names of the context help (`02-qd.png`, `30-scan-context-help.png`).
> Stretching the bottom handle adds rows of 8 px (`16-node-stretched.png`, `36-scan-created.png`); the width does not
> change, and shrinking only removes unwired rows, from the bottom, down to one. On Scan, right-clicking a row's
> terminal (`default N` or `output N`) adds **Add Parameter** (a row right below it) and **Remove Parameter** to the menu
> (`32b-scan-menu-param.png`); Remove Parameter takes the row's wires with it and is greyed when only one row is left.
> The menus (`04-fmt-menu.png`, `32-scan-menu.png`) have LabVIEW's rows in its order; Create ▸ is the generic one
> (rule 72); everything else is a hole, and Edit Format String / Edit Scan String is greyed because the dialog
> (`05-edit-format-dialog.png`, `33-scan-dialog.png`) is not built.
> Tests: `test/editor/format-nodes.test.mjs` and `palettes.test.mjs`.
>
> **Unverified:** the exact vertical position of the fixed terminals (read from the captures at about 8x, to half a
> pixel); the terminals of Scan From String are placed from the context help (`30-scan-context-help.png`) because the
> capture of the placed node (`31z-scan-placed.png`) does not show them; where Add Parameter inserts the row (below the
> clicked one is our choice); whether Remove Parameter of the last row is greyed in LabVIEW; whether a row keeps its type after its wire is
> deleted (here it does once it has been stretched or added, from `config.rowTypes`). **Measured:** a stretched or
> added row takes the type of the row above it (`16-node-stretched.png`, I8 rows after an I8 one); the mark of
> the default of each row and the icon on the top are our own drawings (diagonal and `!` marks of the original are
> not reproduced); there is no Context Help window yet, so the terminal texts are only the tips.

> **Rule 78b — Unbundle By Name.** Placed from Functions ▸ Programming ▸ Cluster, Class, & Variant (the first icon), centred
> on the click. Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-10-15-cluster-palette.md`, stage 1, and
> `2026-10-15-unbundle-by-name.md`, stage 2; core: DT-050 and Rule 21l). **Look:** fresh and unwired it is 30 × 17 px, a yellow
> (`#FFFFCC`) arrow cell on the left with a black right-pointing arrow, a plain white part and a `#4C4C3D` outline, with only the
> input terminal (`cluster of named`) on the left edge. Wired, the arrow cell is 16 px (1 px of outline and 15 px of yellow) followed by a
> 1 px black divider and the names; rows are 16 px apart with a 1 px black line between them, so the height is 16 × rows + 1; the
> width follows the longest name (55 px with `status` and `code`, 58 px once `source` is among them: the width is the cell, the
> divider, the width of the widest name measured in the window's font, and 5 px of room). Each name is written in the colour of the type
> of its element, taken from the colours of the types (Boolean green, I32 blue, string pink); measured `#007F00`,
> `#0000FF` and `#FF00FF`, the type colours since 2026-10-15 (spec/06 §4.2). One output terminal per named row sits
> on the right edge, centred on its row, with the name as its tip. **Growth:** the node shows a 6 × 6 px handle at the middle
> of the bottom edge, its top 3 px above it; dragging it changes the number of rows in steps of 16 px (`resizeUnbundleRows`: a new
> row takes the element after the one above, and past the last element repeats it); one drag is one step of undo. The handle shows as for every
> stretchable node (Rule 22b). **Click on a name
> row** (normal tool) drops a list of the names of the elements of the wired cluster, in the cluster's order, with a check mark on the
> one the row shows (83 × 61 px for three names, background `#F0F0F0`, border `#A0A0A0`); choosing one is *Select Item*. Unwired, there is
> no list. **Menus:** a name row and its output terminal have `context.unbundle-by-name-row`: Visible Items ▸, Help, Examples, Description
> and Tip..., Add Breakpoint, Select Item ▸ (the names, a check on the current one), Add Element, Remove Element, Cluster, Class, &
> Variant Palette ▸, `<type> Palette` ▸ (Boolean, Numeric or String Palette after the type of the row), Create ▸, Replace ▸, Hide Full
> Names, Remove and Rewire, Properties. The arrow cell (and the input terminal) has `context.unbundle-by-name`: the same without Select
> Item, Add and Remove Element and the type palette, and with the palette of the wired cluster (*Dialog & User Interface Palette* for the
> error cluster) before Cluster, Class, & Variant Palette. Done: Select Item, Remove Element (the row goes with its wire; the last one
> cannot be removed and is greyed), Create ▸ (the generic one, rule 72, on the row's output terminal), Add Breakpoint; the rest are holes
> that say what they wait for. Tests: `test/editor/unbundle-by-name.test.mjs` and `test/core/unbundle-by-name.test.mjs`.
>
> **Measured again in the main session** (`w4`, `w6`–`w9`, `w11`): 55 px wide with one and two rows (`status`, `code`), 58 once
> `source` is a row; the stage 2 table's 58 for two rows was wrong. In the running editor (2026-10-15,
> `labview-captures/reports/2026-10-15-unbundle-by-name-editor.md`) the node came out 57 and 60 with 7 px of room, so the room is
> now 5 px; the tests use the editor font's widths of `status` and `source` measured there. Re-measured after that change: 55 × 17 and
> 58 × 49, and Select Item ▸ from the menu changes the row (`editor-fix-*`). Since 2026-10-15 the click list has LabVIEW's 83 × 61 and border (spec/06 §16). **Unverified:** that the input terminal sits at the middle of the node's height
> (it is the one row's middle in every measured case); the colour of a name with no type (drawn in black); the arrow's exact shape (our
> own drawing); what the click does on a row once the node is selected; Add Element; Remove Element on a row that is not the last;
> the submenus Visible Items, Replace and the palettes; Hide Full Names; that the body menu's palette row is the palette of the wired
> cluster (it is the only one measured, the error cluster's), and what the other types' type palettes are called (only Boolean and
> String were read; Numeric and Array are by analogy); growing past five rows; shrinking the node (here it deletes the wires of the
> rows that go away).

## 15. Waveform Chart, Waveform Graph and XY Graph (2026-10-09)

Measured in LabVIEW 2026 Q3 (`labview-captures/graphs/`, with `REPORT.md`); how they look is in
[`06-visual.md`](06-visual.md) §8. What the report marks unverified is unverified here too.

> **Rule 79 — Placing and wiring.** Controls ▸ Modern ▸ Graph is a 4 × 4 grid (`01-palette-graph-grid.png`): Waveform Chart,
> Waveform Graph, XY Graph, Express XY Graph | Intensity Chart, Intensity Graph, Digital Waveform Graph, Mixed Signal Graph | Compass
> Plot, Error Bar Plot, Feather Plot, XY Plot Matrix | the folder Controls (`02-palette-graph-subfolder-controls.png`: Polar Plot,
> Smith Plot, Min-Max Plot, Distribution Plot and Radar Plot Indicators, 2D Picture and the folder Datatypes), a free cell, 3D Picture
> and 3D Graph. The three first are built; the others are greyed with their reason. A graph is placed as any control (it hangs from
> the pointer by its centre), with its label ("Waveform Chart", "Waveform Graph", "XY Graph") and its terminal on the diagram. The
> terminal is an indicator that takes the wire in; it accepts what `graphAccepts` (`core/model/types.ts`) says and breaks
> any other wire with "This waveform chart does not accept …": a chart takes a number, a 1D or 2D array of numbers or a cluster of
> numbers (a cluster of arrays breaks it, 73); a graph, a 1D or 2D array or a cluster of x0, dx and an array (87); an XY Graph, a
> cluster of two arrays (85). Unverified: an array of timed clusters on the graph, an array of points on the XY Graph, a 2D array on the chart.
> Tested in `test/editor/graphs.test.mjs`.
>
> **Rule 80 — A chart keeps its history.** Each write to a Waveform Chart adds points to its history (a number, one; a 1D array, all of
> them at once, 72; a cluster, one per plot, 74); the history lasts after the OVI stops and through the next Runs (the X axis goes on, 71),
> and is cleared by Data Operations ▸ Clear Chart (75) and when the type of its wire changes (71). Its length is 1024 by default
> (Chart History Length..., `50-chart-history-length-dialog.png`: "Number of data points in chart history buffer", OK, Cancel, Help;
> here a whole number of at least 1; what LabVIEW does with another value is unverified). The history belongs to the window, not to the OVI:
> it is not saved in the `.ovi`. The run worker sends the chart **every** write, in order, and the other indicators only the last
> one of each pause. A Waveform Graph or an XY Graph keeps the last value it received (Clear Graph empties it).
>
> **Rule 81 — The menus.** Right-click on a graph in edit mode opens its menu (`10`–`23`, `30`–`35`, `40`–`45`); the rows and their
> order are the inventory's (`context.waveform-chart`, `context.waveform-graph`, `context.xy-graph`). Done: Visible Items ▸
> Label, Plot Legend, X Scale and Y Scale (hide or show), Data Operations ▸ Clear Chart / Clear Graph, X Scale ▸ and Y Scale ▸
> AutoScale (switching it off keeps the range the axis showed; switching it on again follows the data), Loose Fit (greyed while its
> axis does not autoscale, as in 14) and Visible Scale Label (the name of the axis), and the chart's Chart History Length.... The
> chart's X is the Strip window and has AutoScale X unchecked; switching it on fits the whole history (unverified). Everything else is
> a hole with its reason (rule 55), among them the legend's and the plot swatch's menus (`90`–`98`, `context.plot-legend`,
> `context.plot-swatch`: opened by right-clicking them, all greyed), Update Mode (Scope and Sweep), Stack Plots, markers, cursors
> and annotations, Export and Create ▸. While the OVI runs, right-click on a chart or a graph opens its run-time menu (`88`, `89`:
> `context.run-chart`, `context.run-graph`; the XY Graph takes the graph's, unverified) with Clear Chart / Graph, AutoScale X and Y
> and Visible Items ▸ (its content unverified: the same four toggles); the rest is greyed.
>
> **Rule 82 — In the file.** What a user can change is saved with the panel item as `graph` (`docs/schema/qvi.schema.json`):
> `autoscale-x`, `autoscale-y`, `loose-fit-x`, `loose-fit-y`, `scale-x` and `scale-y` (the range kept when an axis does not
> autoscale), `history-length` and `hidden` (what Visible Items hid). Only what differs from the defaults is written
> (chart: AutoScale X off; every other axis on, with Loose Fit; 1024 points).
>
> **Unverified:** that hiding a scale leaves the plot where it is (here it does); the compact view of the terminal; the legend of
> several plots (it always shows Plot 0); what the chart does with AutoScale X on and with a 2D array; the behaviour of the mouse over the
> plot at run time (not determined in the report); the exact rule of autoscale (see `06-visual.md` §8.3).

## 16. Debugging (2026-10-09, DT-047)

Measured in LabVIEW 2026 Q3 (`labview-captures/debugging/`, with `REPORT.md`; the numbers of the captures are cited); how it
looks is in [`06-visual.md`](06-visual.md) §14. What the report marks unverified is unverified here too. Code: `editor/src/debugging/`
(`debug-controller.mjs` in the run worker, `debug-state.mjs`, `debug-view.mjs`, `debug-plan.mjs`, `error-list.mjs`), tested in
`test/editor/debugging.test.mjs`, `test/editor/debug-controller.test.mjs` and `test/end-to-end/debugging-worker.test.mjs`.

> **Rule 83 — The debugging buttons.** The diagram's toolbar has, after Pause, Highlight Execution, Retain Wire Values, Step Into,
> Step Over and Step Out (`10b`); the panel's has Pause. Edit mode: all enabled but Step Out; Step Into and Step Over read "Start
> Single Stepping" (13, 14). Running: Run reads "Running", Abort `Abort execution of "<OVI>"` (75), Pause is black, the steps are
> greyed. Stopped: Pause is red and reads "Continue", Step Into and Over read "Step over <node>", Step Out "Finish Iteration" inside a
> loop (75, `74b`). A broken OVI shows the broken Run arrow, "List Errors" (98), and greys Run Continuously, Abort and the steps (91c).
> With OVI Properties ▸ Execution ▸ Allow debugging off, Highlight Execution, Retain Wire Values, Pause and the steps are greyed and
> their tooltip says why (unverified in LabVIEW). **Unverified:** what Pause does in edit mode (here, nothing), what Start Single
> Stepping does (here: the OVI starts and stops before its first node), "Step out of <OVI>" at the top level (here also "Finish
> Structure" in a Case or a sequence), the tooltips of the steps while the OVI runs, and Step Into on a subOVI node (greyed here:
> the subOVI is not stepped into yet).
>
> **Rule 84 — Highlight Execution.** A toggle (no pressed frame, `20`); pressing and holding it for 1.5 s opens a menu Slow, Medium
> (default), Fast, Very Fast with a check on the current one; releasing over a speed picks it, releasing elsewhere closes the menu
> and leaves the bulb on (22, 42). It can be turned on before or during a Run. While it is on the diagram is dimmed (60 % toward
> white) for 0.6 s, each node returns to full color when it runs, a 5 px band grows along each of its wires and a value tag
> appears at the source when the band arrives; when a node runs again everything dims anew; when the OVI ends everything returns to
> normal (30–35). Parallel clumps run one at a time. **Pace:** the worker holds the OVI after each node for the length of the
> longest wire that leaves it divided by the speed (500 and 1000 px/s for Slow and Medium, measured as estimates; 3200 and 5300
> px/s for Fast and Very Fast, extrapolated from the iteration times: **unverified**), with a floor per node (120, 50, 15 and 5 ms:
> unverified). LabVIEW's pace is not fixed per node: it grows with wire length and node count (REPORT §1).
>
> **Rule 85 — Probes.** Add Probe in a wire's menu puts a numbered probe on it and opens the Debug Window with the new row selected
> (55). Probes and breakpoints share one numbering (71d). The label sits on the wire, with the live value tag beside it (55c); Show
> Values on Wires turns the tags off. Custom Probe ▸ lists the five kinds and New Custom Probe...; the names carry the type of the wire (53); only
> Generic Probe is done, which is the same probe, and the others are holes. Retain Wire Values keeps the last value of every wire
> after the Run, so a probe added later shows it (50, 59); without it a probe keeps the value it showed and nothing else is kept
> (unverified). **The value of a wire that starts at a border of a structure (a tunnel, a shift register, "i", "N") is not reported:
> the compiler does not hook those nodes yet (DT-047); the probe shows no value.** Probes are not saved in the `.ovi`.
>
> **Rule 86 — Breakpoints.** A node's menu and a wire's menu offer Add Breakpoint; with one, "Remove Breakpoint" and "Disable (Enable)
> Breakpoint" take its place (79). On a node it is a 3 px red frame outside the node, 2 px red and 1 px white when disabled (73, 80);
> on a wire, a red disc of 19 px with the number (71). The OVI stops **before** the node, drawn inverted with the marching frame
> (74). The compiled OVI only reports after a node, so the worker recovers "before": a node is ready when every wire from a reporting
> node has delivered its value, and the stop happens in the report that made it ready. A node with no reporting inputs (a constant)
> stops right after it; inputs that come through a border of a structure do not count. With parallel clumps another clump may run the
> node before the stop (Highlight Execution serializes them, breakpoints do not). A breakpoint on a wire stops after the node it
> starts at ("not distinctly observed in LabVIEW": **unverified**). Breakpoints on structures are holes. Breakpoints are
> not saved and are listed in the Debug Window. Edit ▸ Remove Breakpoints from Hierarchy clears them (this OVI only: subOVIs are not debugged).
>
> **Rule 87 — Stopped.** The Run arrow stays "running", Pause is red (Continue) and Abort is enabled (74b). Continue goes on to the next
> breakpoint; Step Over (and Step Into) runs the node and stops before the next one that is ready (76, 78); Step Out finishes the iteration of
> the loop (or the structure) the node is in and stops at the next node outside it (REPORT §4: tooltip only; the behavior is
> **unverified**). Pause stops before the next node that is ready. Abort frees a stopped OVI.
>
> **Rule 88 — The Debug Window.** View ▸ Debug Window (Ctrl+D), Add Probe and the diagram open it: 682 × 338, toolbar (Remove Selected Probes and
> Breakpoints, Enable/Disable greyed without a selected breakpoint, Project Environment Settings and Help as holes, Debug Options), the
> list "Probes and Breakpoints | Value | Last Update" with the OVI as a group, zebra rows and the selected row in blue, and the
> Probe Display pane with its Probe Options (the Custom Probe list). Debug Options: Hide Probe Display, ✓Keep Window on Top, ✓Show Values
> on Wires, Wrap Text (55–58). Last Update is `h:mm:ss,mmm` with the decimal separator of the system. Closing it asks "This operation will close all
> probes in OVIs that are open outside of projects. Do you wish to continue?" and, with Yes, removes the probes (63, 64); "Do not
> ask again" is a hole. **Here it is a floating window drawn over the Block Diagram, like the dialogs, not an operating-system window;
> from the Front Panel, Ctrl+D asks the diagram to open it.** It can be dragged by its title bar; Keep Window on Top is always so.
>
> **Rule 89 — The Error list.** View ▸ Error List (Ctrl+L) or the broken Run arrow open it: 661 × 412, "Items with errors" (the OVI with
> a red cross), "N errors and warnings", Show Warnings, the group "Block Diagram Errors" with one row per object ("Wait (ms): Contains
> unwired or bad terminal"), Details, Close, Show Error (default) and Help (92). Show Error and a double click bring the diagram to the
> front and frame the object with the marching frame, until something is clicked on the diagram (93, 95; how LabVIEW clears it is
> unverified). Rows come from the required inputs nobody wired, the broken wires (with their reason), what the hierarchy cannot
> load and what the compiler refuses. Run on an OVI that cannot run opens the Error list instead of a message box. Unlike LabVIEW's, the
> text of Details is our own.
>
> **Rule 89b — Warnings** (2026-10-16, `labview-captures/reports/2026-10-16-warnings-frame-stops.md` §A). With **Show Warnings**
> checked the list adds, after the errors, one group "Block Diagram Warnings" (also for panel terminals) with a row per constant that
> nothing reads ("Diagram Constant: unwired block diagram constant") and per panel terminal with no wire ("Front Panel Terminal
> '<label>': unwired front panel terminal"); the count label counts them; an OVI with warnings only has no red cross. Warnings never break
> the OVI. Show Warnings is one setting for the whole session, shared by every OVI and starting unchecked (the main process keeps it).
> While it is on and the OVI has warnings, both toolbars show the yellow triangle **List Warnings** left of Run, which opens the Error
> list. Tested in `test/editor/debugging.test.mjs`. **Unverified:** the Boolean, enum, ring, array and error cluster constants warn like
> the numeric and string ones; the named constants of the palettes (pi, Tab…) and hidden objects give no warning here; Tools ▸ Options
> ▸ Environment ▸ "Show warnings in Error List dialog by default" is not cloned.
>
> **Rule 90 — Allow debugging.** OVI Properties ▸ Execution ▸ Allow debugging (on by default) writes `vi.execution["allow-debugging"]` (only when false). With it
> off the compiler emits no debug hooks and Rule 83's buttons are greyed.
>
> **Rule 90b — The borders of the structures** (2026-10-16, `labview-captures/reports/2026-10-16-border-probes.md`). A loop's input
> tunnels, the left terminals of its shift registers and its "i" show their values on the wires they feed at the start of every
> iteration (i 0, 1, 2…; the register its running value); its output tunnels and the right terminals of its shift registers show
> theirs once, when the loop ends, and nothing during the iterations. A Case's input tunnels show theirs once the selector has
> arrived, its output tunnels when its frame ends; a sequence's, as its frames read and write them. Probes on these wires show
> the last value (inside a loop, the last iteration's). The tag of an array wire reads "#" and its element count ("#4"); the
> Debug Window lists the values. Single stepping never stops at a tunnel, a shift register, "i", N or a constant. Tested in
> `test/editor/debug-controller.test.mjs` (borders) and `test/editor/debugging.test.mjs` (the "#4" tag). **Not done yet:** the tag
> on N, LabVIEW's single-step stops at the structure frames themselves (the loop before it starts and at the end of each
> iteration, the Case before and after its frame, the whole diagram at the end; Solder stops "at" the last node instead, also
> once more at each indicator when the OVI ends), and constants tagged at the start of the Run. Checked in the running editor
> (`labview-captures/reports/2026-10-16-solder-border-probes.md`). *Done since:* the tag on N (once, it stays through the iterations),
> constants tagged as their band starts, and the stops of Rule 90c.
>
> **Rule 90c — Single stepping stops at the structures** (2026-10-16, `warnings-frame-stops.md` §B). Besides before each node (never at
> a constant, a panel terminal or a border), single stepping stops at: a structure before it runs (its inside tinted #f5f5fc under the
> marching frame; Step Into and Step Over both go to the first node inside, "Step into / Step over <structure>", Step Out "Finish Block
> Diagram"); the end of each iteration of a loop (its border blinks 1 ↔ 3 px every 0.7 s; "Step to next iteration", Step Out "Finish
> For Loop", which finishes the whole loop); a Case after its frame (all three "Finish Case Structure"); a Flat Sequence at the end of
> each frame (that frame's border blinks; "Step to next frame", Step Out "Finish Flat Sequence Structure"; after the last frame all three
> say so) and between frames (the whole structure's border blinks); and the end of the diagram (a 2 px line blinks at the inner edge of
> the canvas; only Step Out, all three `Finish OVI "<name>"`). Tested in `test/editor/debug-controller.test.mjs` and
> `test/editor/debugging.test.mjs`; checked in the running editor (`labview-captures/reports/2026-10-16-solder-frame-stops.md`).
> **Unverified:** the While Loop and the Stacked Sequence (the Stacked has no frame stops yet), a
> structure inside another (Step Out from its start finishes the outer one here), the greyed second frame of a Flat Sequence at its
> start (not drawn).

## 17. Broken wires with a loose end (DT-046, 2026-10-09)

Measured in LabVIEW 2026 Q3 (`labview-captures/broken-wires/REPORT.md`, cited by section). The model is in `core/model/graph.ts`
(`{ suelto: [x, y] }`, `borrarDejandoCables`, `aflojarCablesHuerfanos`, `quitarCablesRotos`); the editor, in
`editor/src/block-diagram/diagram-editing.mjs` and `broken-wire.mjs`. Tested in `test/editor/broken-wires.test.mjs`.

> **Rule 91 — When a wire is left with a loose end.** (1) **Delete** on the diagram (key, Edit ▸ Delete) removes the selected nodes,
> constants or structures with everything inside and their tunnels, and **every wire to the rest stays, broken, with a loose end
> where the terminal was** (REPORT §1: `13`, `15`, `19`); one delete is one step of undo, and Ctrl+Z restores node and wires (`14`).
> (2) **Ctrl+X** (Cut) takes the wires with the nodes and leaves nothing broken (measured). (3) **Deleting a control or indicator
> on the Front Panel** leaves its wires on the diagram broken (rule 77). (4) A subOVI saved without a connector terminal leaves
> the wires of its open callers, and of a caller opened later, broken with the loose end at the old terminal; the caller is not
> marked modified and the OVI always opens (REPORT §2). A wire whose two ends would be loose is not kept. Selecting a wire and
> deleting it removes the whole wire.
>
> **Rule 92 — Where the loose end is and how the wire goes.** The loose end is the point where the terminal was drawn (the
> measured position: where the dashes end). The route is the one the wire had, or the default one if it had none; the end that
> is still wired follows its node when it moves; the loose end stays where it is. A wire with no source cannot be branched from
> (the reason is shown). **Unverified:** what LabVIEW does with the wire's `union` (branch point) when a source is deleted, and the
> two-source networks of REPORT §4, which Solder cannot make (a wire has one source).
>
> **Rule 93 — The reason, the tooltip, List Errors and the Error list.** A broken wire says why: a wire with a loose sink has
> "a loose end"; one that lost its source has "no source" (our words, `LOOSE_WIRE_REASONS`; LabVIEW tells the same cases apart,
> REPORT §6). The reason is the tooltip of the wire and of its loose end (`20`; the Context Help title "Broken wire" is not
> done). The right-click menu of a broken wire starts with **List Errors**, and has no Visible Items, Add Probe or Custom Probe,
> a greyed Add Breakpoint and, only on a wire broken by types that do not match, Clean Up Wire (`51`, `58`); a healthy wire has no
> List Errors. List Errors opens the Error list (rule 89) with that wire's row selected; the row is under Block Diagram Errors with
> the reason and a Details text of our own; Show Error frames the wire all the way to its loose end. **Unverified:** the Context
> Help text, the Details of the "both ends loose" case (Solder does not keep such a wire), and the Numeric Palette item (it names the
> wire's data type in LabVIEW; here it is the generic hole).
>
> **Rule 94 — Remove Broken Wires (Ctrl+B).** Edit ▸ Remove Broken Wires (with a selection, "Remove Broken Wires from Selection";
> `43`, `44`) removes every broken wire of the diagram: loose ends and types that do not match. With a selection, only the broken
> wires that are in it (wires or segments of wires selected; Select All takes them); **selecting a node does not select its wires**, so
> nothing goes (`45`, `46`). One undo step restores them all (`50`). **Unverified:** the name Undo shows right after Ctrl+B (the
> report did not capture it); the item is not greyed when there is nothing broken (not measured). On the Front Panel the same
> row stays a placeholder.
>
> **Rule 95 — Wiring a loose end again.** LabVIEW does it with the Wiring tool: click on the loose end, move to a compatible
> terminal, click: the wire becomes a normal one, from either side (`31`-`37`); the Automatic tool never connected it in three
> tries (undetermined). Solder has no tool palette, so **a click, or a press and drag, on the loose end starts a wire from it**
> (a dotted wire follows the pointer; Esc cancels) and the click or release on a terminal connects it with the same rules as a new
> wire: the wire is replaced by a normal one with the usual route; if the terminal is not accepted (wrong direction, types, an
> input already wired) the reason is shown and the wire stays broken. The loose end is a 4 px target that is not drawn.

## 18. Windows, Exit, Ctrl+E and Create on the loop terminals (2026-10-09)

Measured in LabVIEW 2026 Q3 (`labview-captures/editor-checks/REPORT.md`; the captures are local evidence and are not committed).

> **Rule 96 — The two windows of an OVI always hold the same graph.** Each window keeps its own copy and sends it to the other when it
> comes to rest; the copies are **stamped** (a revision number and the window that made it, `editor/src/window/graph-sync.mjs`).
> A window takes an incoming copy only if its stamp is newer than the one it holds; an older copy is not taken and is answered
> with the newer one. Two changes made at the same time carry the same revision and the window name decides, the same in both,
> so both windows end up on one graph (the other change is lost, as there is nothing to merge it with). Before this, two copies
> that crossed on their way swapped for good and Save wrote a different OVI depending on the window it was pressed in. Undo and a
> hierarchy rebuild that changes the graph (Run) are copies like any other. Tested in `test/editor/graph-sync.test.mjs`.
> **Not reproduced:** the `.ovi` of the Windows tester, whose diagram showed an out-and-back wire after dragging the Stop
> terminal into a While Loop, could not be obtained from the editor with pure drags (15 912 drops and 16 000 random drags
> in a fuzz, and the same steps in the real window under Xvfb); the cause of that drag is unknown (see the report of this change).
> A wire out of a structure and back into it is a broken wire (STRUCTURE_CYCLE_REASON), as in LabVIEW (`§1f`).

> **Rule 97 — Delete inside a loop.** A node inside a While or For Loop is deleted by clicking it and pressing Delete, or by
> a rubber band started on an empty point of the loop interior (the band does not move the loop) and Delete (REPORT §2).
> Tested in `test/editor/diagram-editing.test.mjs` and checked in the real window.

> **Rule 98 — File ▸ Exit (Ctrl+Q).** With OVIs running it first asks **"Abort Running OVIs"** (LabVIEW's "Abort Running VIs",
> DT-071): that quitting aborts every running OVI, a warning about outside resources and the list "Top-Level Running OVIs", with
> **Quit** and **Cancel**; Cancel ends the Exit and the Runs go on. Quit is only a step. Then every modified item in memory (the
> open OVIs created last first, the subOVIs kept in memory, the projects) is asked about as in rule 103, titled "Save changes?
> (Exit)", Cancel in its subtitle ending the Exit; with one item there is no box. A Cancel anywhere leaves everything open and
> every Run going on; nothing is aborted until every question is answered. Then it **quits the application**, which aborts the
> Runs: no blank OVI is opened afterwards. With nothing modified and nothing running it quits at once (REPORT §3;
> `labview-captures/reports/2026-12-18-window-close-labview-2.md`, `-3.md`). The "List unsaved changes..." link is not there.
> **Unverified:** Exit with a new untitled OVI that was never modified; whether Save writes at once or after the last answer;
> whether the Runs go on behind the save questions (here they do); the order of the items (consistent with the one
> measured); Quit as the default button. Tested in `test/editor/exit-flow.test.mjs` and `test/editor/save-questions.test.mjs`.

> **Rule 99 — Where the windows of an OVI go.** A new OVI (and the first start) opens its Front Panel in front and its Block Diagram
> behind it, 49 px to the left and 30 px up, both 1090 x 696 outer; scaled down if the screen is smaller. The pair starts where
> LabVIEW put it on a 1920 x 1080 screen (61 % of the free width, 39 % of the free height: unverified for other screens) and each
> OVI opened later sits 30 px down and right of the one before. **Ctrl+T** (Window ▸ Tile Left and Right) puts the Front Panel
> on the left and the Block Diagram on the right, side by side, no overlap (12 px at the sides, 3 px above and below, 20 px
> between: 938 x 1018 each on the measured screen). **Ctrl+E** brings forward the other window of the OVI, from either one, a pure
> toggle. The Window menu itself is not captured yet, so only these two shortcuts exist (`editor/electron/window-layout.mjs`,
> `editor/src/window/shortcuts.mjs`; `test/editor/window-layout.test.mjs`).

> **Rule 100 — Create on the terminals of a loop.** Their menus have the rows directly (not under a "Create" submenu): Create
> Constant, Create Control, Create Indicator, Create Channel Writer... (greyed with its reason), then Stop if True / Continue
> if True (only on the condition), Boolean Palette (greyed) and Properties. **Create Control on the condition** makes the Stop
> button of the Boolean palette (`style: stop-button`, Latch When Released) labelled `stop`, inside the loop to the left of the
> condition, wired to it, with the label in edit mode; **Create Constant** makes a Boolean constant wired to it. **Create
> Indicator** on the condition was not clicked in LabVIEW: it follows Create on any input (the indicator is made and left unwired,
> **unverified**). On the For Loop's **count** and on the **iteration** terminal the rows work like those of a node's terminal
> (the object made of the terminal's type, wired when it fits; the constant of the count goes outside the loop, where its wire
> comes from); their labels and places are **unverified**. Tested in `test/editor/loop-terminals-create.test.mjs`.

## 19. New OVI, Close and Close All (2026-10-15)

Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-10-15-file-close.md`).

> **Rule 101 — File ▸ New OVI (Ctrl+N).** It opens a blank OVI in its own pair of windows, placed as rule 99 says, from either
> window of any OVI. Its name is **Untitled N**, and N never goes back: closing Untitled 1 and pressing Ctrl+N gives Untitled 2,
> and every way of making an OVI shares one counter. Tested in `test/editor/ovi-registry.test.mjs` and
> `test/editor/window-layout.test.mjs`.

> **Rule 102 — File ▸ Close (Ctrl+W).** On the **Front Panel** the whole OVI leaves memory, both windows. An OVI without unsaved
> changes (a new one never touched included) closes at once; one with changes asks first: "Save changes before closing?" (no
> "(Close)" in this title), "<OVI> has unsaved changes. <OVI> is about to leave memory. Its unsaved changes will be lost.",
> **Save** (the default), **Don't Save** and **Cancel**, which closes nothing. On the **Block Diagram** Close only hides that
> window, without a question, and the OVI stays with its Front Panel (Ctrl+E brings the diagram back). **Unverified:** Close on the
> Block Diagram of an OVI with changes; Esc and the dialog's X (taken here as Cancel). Tested in `test/editor/close-flow.test.mjs`.

> **Rule 103 — File ▸ Close All** (no shortcut). One dialog, "Save changes? (Close All)", about the OVI **created last** among
> those with changes (not the one in front), with the texts of rule 102 and a box **"Apply same action to the remaining N affected
> items"**, checked; its buttons are **Save - All** (the default), **Don't Save - All** and **Cancel**. Checked, the answer is
> applied to all; unchecked, each OVI gets its own dialog, the later ones without the box. The OVIs without changes are not asked
> about but close too. Cancel, or a cancelled Save As, closes nothing. N counts every OVI with changes, the one asked about
> included (measured: two read "the remaining 2", three "the remaining 3"), and only the first dialog has the box and the list
> of affected items, written under its text since the dialog is the system's. The "List unsaved changes..." link is not there,
> and its buttons do not turn into Save / Don't Save when the box is unchecked. Close Project asks the same way. Tested in
> `test/editor/close-flow.test.mjs` and `test/editor/save-questions.test.mjs`.

## 20. VISA resource name (2026-10-26, DT-065, DT-066)

Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-10-26-visa-resource-name-look.md` and `2026-10-25-visa-palettes.md` §4).
The look is in [`06-visual.md`](06-visual.md) §17. Tests: `test/editor/visa-resource-name.test.mjs`.

> **Rule 104 — The constant and the control hold a string.** A VISA resource name constant (`visa-resource-constant`) and the field of a
> VISA resource name control (`visa-control`) are typed into as a string constant or control is, on **one line**: Enter confirms, as it
> does in a numeric one, and what is typed is kept as it is, in `config.value` (the constant) or as the current value (the control; the
> default the file saves does not change, DT-053). The constant grows to the right with its text; typing does not move its left edge. The
> indicator shows the string the OVI leaves in it after a Run. Create ▸ Constant, Control and Indicator on a terminal of type
> `visa-resource` make these blocks, wired (`core/model/create-on-terminal.ts`). A Run starts from the current value of the control
> and the VISA functions open a session from that name (DT-066). Tested.

> **Rule 105 — The dropdown arrow lists the VISA resources, and Solder has none to list yet.** The arrow of the constant, and the button
> of the control (not of the indicator, which has none), open the menu `context.visa-dropdown` flush left under the object; a second
> press on the arrow closes it. LabVIEW lists the resources of the machine, a separator and Refresh. Solder's VISA cannot find them yet
> (DT-065), so the menu has **only its Refresh row, greyed**, and clicking it says why. The
> menu is the inventory's, so it has the box of every menu (§16). **Unverified:** that the menu also opens in Run mode in Solder (the press is taken before the Run's own), the empty constant's dropdown in LabVIEW, the menu of a
> real list and what picking a resource does (Solder has no row to pick).

> **Rule 106 — The right-click menus.** The constant (`context.visa-constant`), the panel control (`context.visa-control`) and the two
> terminals (`context.visa-control-terminal`, `context.visa-indicator-terminal`) have the rows and separators measured in LabVIEW,
> in its order. What Solder does for other types it does here: **Data Operations** (Reinitialize to Default Value, Make Current Value
> Default) on the control, the indicator and their terminals, and **View As Icon** on the terminals (38 × 38 or 32 × 16); the rest is
> greyed with its reason (rule 54), as on the numeric ones. The VISA-specific rows are greyed and name their own missing piece: VISA
> Palette ▸ (`paleta-visa-en-menu`), Select VISA Class ▸ with its two submenus, I/O Session (18 classes, Instr ticked) and Event Class (13),
> Property and Method for Instr Class ▸ (`clases-visa`), and Select Item... and the dropdown's Refresh (`listar-recursos-visa`). Ticks:
> Menu Button and Size To Text on the constant, Label on the terminals, Caption and Menu Button (and no Label, which is what was
> measured) on the panel control, the I/O Session class and Instr on all. The terminals' Advanced is greyed, as in LabVIEW. **Unverified
> or not done:** the menu of the panel indicator (it does not open), the submenus VISA Palette, Replace, Synchronous I/O Mode, Select
> Item..., Properties, Customize..., Property Node and Invoke Node, the full list of Property for Instr Class, and the control
> terminal's own Create ▸ list (it is the indicator terminal's).

> **Rule 107 — Controls ▸ Modern ▸ I/O.** The subpalette has 3 columns and 13 elements in the measured order: Waveform, Digital Waveform,
> Digital Data, Traditional DAQ Channel, DAQ Name Controls (DAQmx Name Controls in LabVIEW; a subpalette, rule 130), DataFinder, **VISA resource
> name** (row 3, column 1; done: it puts a `visa-control` on the panel, labelled "VISA resource name", with its terminal), IVI Logical Name,
> FieldPoint IO Point, IMAQ Session, Motion Resource, System Configuration and Shared Variable Control. The other twelve are greyed with
> their reason (`tipo-waveform`, `drivers-de-adquisicion`, `variables-y-feedback`). The VISA resource name indicator is not in the
> palette; it comes from Change to Indicator or Create ▸ Indicator, as in LabVIEW. Tested.

## 21. The VISA functions in the editor (2026-10-26, DT-065, DT-066)

Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-10-25-visa-palettes.md` §1–3, `2026-10-26-visa-nodes.md` and
`2026-10-26-visa-resource-name-look.md` Q5). The look is in [`06-visual.md`](06-visual.md) §18. Tests: `test/editor/visa-nodes.test.mjs`.

> **Rule 108 — Functions ▸ Instrument I/O.** Right under Measurement I/O at the root of the Functions palette. It has four folders in
> the cells measured in LabVIEW (row, column): Instrument Drivers (1, 1), VISA (2, 1), GPIB (2, 2) and Serial (2, 3). Solder unfolds the
> category in the palette, whose grid is four columns wide (LabVIEW's window is three); the cells are LabVIEW's. **Instrument Drivers and
> GPIB were not opened in LabVIEW**, so they are greyed folders with no content (`contenido-no-capturado`). VISA (3 × 2) holds VISA Write,
> VISA Read, the folder VISA Advanced, VISA Clear, VISA Read STB and VISA Assert Trigger. VISA Advanced (3 × 4) holds VISA Open, VISA
> Close, VISA Find Resource, VISA Set Timeout, VISA Property Node, the folder Bus/Interface Specific, VISA Write From File, VISA Read To
> File, the folder Event Handling, VISA Lock Async.vi, VISA Unlock and the folder Register Access. Bus/Interface Specific (5 × 3, with
> the third cell of the first row empty), VISA USB (4 × 1, third cell empty), Event Handling (4 × 2), Register Access (8 × 3) and Low
> Level Register Access (4 × 3) have the names and cells of the report; Serial (4 × 2) is the same palette under Instrument I/O and under
> Bus/Interface Specific. **Done:** VISA Open, VISA Write, VISA Read and VISA Close, wherever they are (VISA Write, Read and Close also
> in both Serial palettes): each puts its block. VISA Bytes at Serial Port puts an Instr Property Node, and VISA Configure Serial
> Port the polymorphic OVI `<ovilib>/Instr/VISA Configure Serial Port.sdp` (DT-073, DT-074). Everything else is greyed with its reason
> (`funciones-visa-restantes`, `nodos-de-propiedades`, `sub-vis`). The thumbtack of each subpalette is greyed (`paletas-fijas`). Tested.

> **Rule 109 — The nodes are 32 × 32 and their terminals sit where LabVIEW has them.** VISA Open, Write, Read and Close are tiles of
> 32 × 32 px. Their terminals are not spread over the edge as those of other functions are: they are 6 × 6 dots on rows 8 px apart (y 1,
> 9, 17 and 25 from the top), the inputs on the left (x −3 to 2) and the outputs on the right (x 29 to 34); the wire attaches at x 0 or
> x 31, at 3.5 px under the top of the dot. Open: resource name, duplicate session, access mode and error in on rows 1 to 4 of the left,
> **VISA Open timeout on the top edge** (x 9 to 14), resource name out on row 1 and error out on row 4 of the right. Write: resource
> name, write buffer, (row 3 empty) and error in on row 4; resource name out, return count, (empty) and error out. Read: resource name,
> byte count, error in on row 4; resource name out, read buffer, return count and error out on rows 1 to 4. Close: resource name and
> error in on row 4; error out on row 4. The dot's colour is its wire's. The tip of each is the name of its context help
> (`visa-open` and the others in `docs/schema/blocks.json`). **Unverified:** the connector-pane pattern; which dot is which was read from
> colour, place and the indices of the context help, not from each tip; where the wire of the top terminal leaves (Solder draws wires
> from a top terminal as from the others; the stub of the hint, when the node is hovered, does point up); where a node hangs from the
> cursor when it is picked from the palette (Solder: by its top-left corner, as most nodes). Tested.

> **Rule 110 — The right-click menus of the VISA functions.** The body has `context.visa-function`: Visible Items ▸, Help, Examples,
> Description and Tip..., a separator, Add Breakpoint, a separator, VISA Palette ▸, Replace ▸, a separator, Synchronous I/O Mode ▸, a
> separator, Remove and Rewire, Create ▸, a separator and Properties (nothing greyed in LabVIEW). The **resource name terminal** has
> `context.visa-function-resource-terminal`: Visible Items ▸, Help, Examples, Description and Tip..., a separator, Add Breakpoint, a
> separator, VISA Palette ▸, Create ▸, a separator, Replace ▸, a separator, Synchronous I/O Mode ▸, a separator, Remove and Rewire, a
> separator and Properties. Its Create ▸ has Constant, Control and Indicator, a separator, Property for Instr Class ▸, Method for Instr
> Class ▸ (greyed in LabVIEW), Channel Writer..., a separator, All Controls and Indicators and All Constants. **Done**, as for any
> function: Visible Items ▸ Terminals, Add Breakpoint (with Remove and Disable Breakpoint once there is one) and Create ▸ Constant,
> Control, Indicator, All Controls and Indicators and All Constants; on the resource terminal they make the VISA resource name constant,
> control and indicator (an indicator, which does not take an input, is made unwired). The rest is greyed with its reason (rule 54):
> Label, Help, Examples, Description and Tip..., VISA Palette (`paleta-visa-en-menu`), Replace, Remove and Rewire, Property and Method
> for Instr Class (`clases-visa`), Channel Writer (`canales`), Properties and **Synchronous I/O Mode (`modo-de-e-s-sincrono`; its
> submenu was not captured)**. The other terminals of the nodes open the body's menu, as the terminals of any function do (their own was
> not measured). **Unverified:** the contents of every submenu but Create's, and the Visible Items of the terminal menu (Solder's are
> the function's). Tested.


## 22. The path in the palettes and menus (2026-10-26, DT-067)

Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-10-26-file-io-palette.md` §1–3 for the palette and
`2026-10-26-path-type.md` §1–2 for the menus). The look is in [`06-visual.md`](06-visual.md) §19. Tests:
`test/editor/file-io-palette.test.mjs` and `test/editor/path-menus.test.mjs`.

> **Rule 111 — Functions ▸ Programming ▸ File I/O.** The folder has 6 rows of 4 cells, in LabVIEW's places (row, column): the
> two delimited-spreadsheet OVIs and the two measurement-file Express OVIs on row 1; Open/Create/Replace File, Close File, Format Into
> File and Scan From File on row 2; Write to and Read from Text File, Write to and Read from Binary File on row 3; Build Path, Strip
> Path, File Constants and Configuration File OVIs on row 4; TDM Streaming, Storage/DataPlugin, Zip and XML on row 5; and, on row 6,
> Waveform File I/O at (6, 1) and Advanced File Functions at (6, 4). Every subpalette one level deep has the names, kinds and cells
> of the report (File Constants 4 × 3; Configuration File OVIs 2 × 6 with gaps at (2, 1), (2, 4) and (2, 6); TDM Streaming 3 × 4 with a gap at
> (3, 3); Advanced TDMS 3 × 5; Storage/DataPlugin 3 × 4 with a gap at (2, 3); Advanced Storage 4 × 3 with gaps at (1, 3) and (4, 3); Zip
> 2 × 3; XML a single cell, the folder LabVIEW Schema 3 × 2; Waveform File I/O 1 × 3; Advanced File Functions 7 × 6 with the path
> functions on row 5; Datalog 3 × 3; Packed Library 1 × 3). **Done:** Build Path and Strip Path; in File Constants, Path Constant,
> Empty Path Constant and Not A Path Constant; in Advanced File Functions, Path To String, String To Path, Path to Array of Strings,
> Array of Strings to Path and Path Type; and, in Functions ▸ String ▸ Path/Array/String Conversion, the same four conversions.
> Also **done** (rule 113): Open/Create/Replace File, Close File, Write to Text File, Read from Text File, Get File Size and Delete;
> and (rule 114) Write Delimited Spreadsheet and Read Delimited Spreadsheet.
> **Everything else is greyed with its reason** (rule 54): Refnum to Path and the Not A Refnum constant with `funciones-de-archivo`
> (DT-067 §10 (b)); File Dialog with `dialogos-de-archivo` (d); binary files, Format Into
> File, Scan From File, the Configuration File OVIs and the folder and file-information functions with `archivos-binarios-y-carpetas`;
> the system directories and the OVI's own path with `rutas-del-sistema`; the Measurement File Express OVIs with `express-vis`; TDMS,
> Storage/DataPlugin, Zip, XML, Datalog, Waveform File I/O and Packed Library with `formatos-de-archivo`, which says **not planned yet**.
> The two Advanced TDMS folders after the first two and the contents of every folder below the first level were not opened in LabVIEW
> (`contenido-no-capturado`). A folder with something done inside is done; the icons of the greyed elements are Solder's own
> placeholders (a tile with a short word), since only their names and places were measured. The nodes of Build Path, Strip
> Path and Path Type are not: they have their own icons and sizes, measured against LabVIEW (06-visual.md §19: Build Path and Strip Path 32 × 32,
> Path Type a triangle of 23 × 22 with its input at rows 9-10 and its output at the tip), with the terminals in the order of the context
> help (Build Path: base path above name or relative path; Strip Path: stripped path above name). Controls ▸ Modern ▸ String & Path has File Path Control and File Path Indicator done (they put a `path-control` and a
> `path-indicator`); the inventory has no File Path Control under Controls ▸ Classic or System, so there is nothing to grey there.
> Tested.

> **Rule 112 — The right-click menus of the path objects.** The panel's File Path Control and Indicator share `context.path-control`:
> Visible Items ▸ (Label, Caption, Scrollbar, Browse Button), Find Terminal, Change to Indicator, Change to Array, a separator, Make
> Type Def., a separator, Description and Tip..., a separator, Create ▸ (Local Variable, Reference, Property Node, Invoke Node, Cluster
> from Selection), Replace ▸, Data Operations ▸ (Reinitialize to Default Value, Make Current Value Default, a separator, Cut Data, Copy
> Data, Paste Data), Advanced ▸ (Key Navigation..., Synchronous Display, Customize..., Run-Time Shortcut Menu, a separator, Hide Control,
> Enabled State, Allow Dropping), Fit Control to Pane, Scale Object with Pane, a separator, Browse Options..., a separator and
> Properties. Ticked: Allow Dropping, and Browse Button on a control (an indicator's is greyed and unticked). An indicator says Change to
> Control. The terminal on the diagram has `context.path-control-terminal`: Visible Items ▸, Find Control, a separator, Make Type Def., a
> separator, Hide Control, Change to Indicator, Change to Array, Change to Constant, Description and Tip..., a separator, File I/O
> Palette ▸, Create ▸, Data Operations ▸, Advanced ▸, a separator, View As Icon (ticked) and, after a separator, Properties. The Path Constant has
> `context.path-constant`: Visible Items ▸, Change to Control, Change to Indicator, Change to Array, a separator, Make Type Def., a
> separator, Description and Tip..., a separator, File I/O Palette ▸, Create ▸, Replace ▸, Data Operations ▸, Advanced ▸, a separator, Size To
> Text and Left Justify Text (both ticked), Right Justify Text, a separator, Browse for Path..., a separator and Properties; the Empty
> Path Constant has `context.empty-path-constant`: the same up to Description and Tip..., then File I/O Palette ▸, Create ▸, Replace ▸,
> Data Operations ▸, Advanced ▸, a separator and Properties. **Done:** Data Operations ▸ Reinitialize to Default Value and Make
> Current Value Default (panel and terminals) and View As Icon (the terminals). The menu of a path wire names its palette row File I/O
> Palette. **Greyed with their reason:** Visible Items (`etiquetas`: only graphs hide their label so far), Find Terminal and Find
> Control (`resaltar-terminal`, `panel-frontal`), the changes of class (`panel-frontal`, `menus-contextuales`), Make Type Def.
> (`definiciones-de-tipo`), Description and Tip... (`descripciones`), the File I/O Palette submenu (`paleta-archivos-en-menu`), Create
> and Replace (`menus-contextuales`), Cut, Copy and Paste Data (`copiar-datos`), Advanced, Fit Control to Pane and Scale Object with Pane,
> **Browse Options... (`opciones-de-ruta`)**, Size To Text and the justifications (`justificar-constantes`), **Browse for Path...
> (`dialogos-de-archivo`)** and Properties (`propiedades`). **Unverified:** the indicator's panel menu below its first rows (it opens the
> control's); the labels of the indicator's terminal menu (Find Indicator, Hide Indicator and Change to Control, taken from the other
> indicators' terminals); the contents of the terminal's Create ▸ and of the constants' Create ▸, Replace ▸ and Data Operations ▸;
> **the Not A Path Constant's menu, which has the Empty Path Constant's rows because only its height and row count were read**; the
> palette row's name on the wire. A path function node has the generic function menu. Tested.

> **Rule 113 — The file functions (DT-067 §10 (b)).** Open/Create/Replace File, Close File, Write to Text File and Read from Text File
> (File I/O, row 2 and row 3) and Get File Size and Delete (Advanced File Functions, (1, 2) and (3, 4)) are placed from the palette; the
> Datalog copies of Open and Close stay greyed. Each is a 32 × 32 node with the terminal rectangles measured in
> `labview-captures/reports/2026-10-28-file-nodes-look.md` §1 (look in [`06-visual.md`](06-visual.md) §19). **Create ▸** on `operation` and `access` of
> Open makes an enum constant, control or indicator with the measured items (`open`, `replace`, `create`, `open or create`, `replace or create`,
> `replace or create with confirmation`; `read/write`, `read-only`, `write-only`). Menus (same report §4; Write's from `2026-10-26-file-io-behavior.md` §2):
> **Open and Close** have `context.file-function`: Visible Items ▸, Help, Examples, Description and Tip..., a separator, Add Breakpoint, a separator,
> File I/O Palette ▸, Replace ▸, a separator, Remove and Rewire, Create ▸, a separator and Properties; **Get File Size and Delete** have
> `context.advanced-file-function`, the same with "Advanced File Functions Palette ▸" (LabVIEW greys Examples there; Solder greys it everywhere
> until it has examples). **Write to Text File** has `context.write-to-text-file`: the first rows and Add Breakpoint, a separator, File I/O Palette ▸,
> String Palette ▸, Create ▸, a separator, Replace ▸, **Convert EOL** (ticked), a separator, Remove and Rewire, a separator and Properties. **Read from
> Text File** has `context.read-from-text-file`: File I/O Palette ▸, Replace ▸, **Read Lines** (unticked), **Convert EOL** (ticked), Representation ▸, a
> separator, Remove and Rewire, Create ▸, a separator and Properties. The two checkable rows toggle `config["convert-eol"]` and `config["read-lines"]`,
> one step of undo each; with Read Lines on and `count` wired the `text` output is a 1D array of strings and a wired string indicator breaks, and Read's
> icon changes. The other rows are greyed with their reason (`paleta-archivos-en-menu`, `menus-contextuales`, `propiedades`...). **Unverified:** Write's
> menu position of Convert EOL beyond its capture, which terminal Representation applies to and its contents, the Create submenus' rows, and the
> drawing of the icons. Tested: `test/editor/file-io-nodes.test.mjs`.

> **Rule 114 — Write and Read Delimited Spreadsheet (DT-067 §10 (c)).** Placed from File I/O, row 1. Measured on 2026-10-28
> (`labview-captures/reports/2026-10-28-delimited-spreadsheet.md`, `2026-10-26-file-io-behavior.md` §5–§7):
> - **The nodes** are 32 × 32 with the cells of their connector pane as terminal rectangles (corners 7 × 7, side rows 7 × 6, the
>   top and bottom columns 6 × 16; `editor/src/block-diagram/spreadsheet-nodes.mjs`). Write shows no selector ring and chooses its
>   instance from the data (reals DBL, integers I64, strings). **Read shows its instance ring** under the icon ("Double ▾"); a
>   click lists Double, Integer, System String and UTF-8 String with the current one ticked, and the one chosen
>   (`config.instance`) is the element of `all rows` and `first row`.
> - **Write:** 1D data when it is wired and not empty, otherwise 2D data, through Array To Spreadsheet String (spec/04 Rule
>   21l), transposed with `transpose?` (a transposed 1D is one column); an unwired format is `%.3f` for reals, `%d` for integers
>   and `%s` for strings. The file is replaced, or with `append to file?` written right after what it had. `new file path` is the
>   path written. A missing folder is error 7 from `Open/Create/Replace File in Write Spreadsheet String.vi->Write Delimited
>   Spreadsheet (DBL).vi->` and the caller, with the file after `<APPEND>`.
> - **Read:** from `start of read offset`, all rows (then `max characters/row` is ignored) or `number of rows` steps, each a whole
>   line or up to `max characters/row` characters: a step stopped by an end of line consumes it and ends the row, one that fills
>   the limit leaves the row open. `first row` is the first row of the result, after `transpose?`. Asking for more than there is
>   gives EOF? and warning 4 from `Read File+ (string): Read File`; a missing file is error 7 from `Open File+.vi:Open File` with
>   `mark after read` -1.
> - **With an error in** nothing is done: the error passes, the file is untouched, `new file path` is Not A Path and Read's mark
>   is -1. **An unwired path** is a dialog, answered cancelled until DT-067 §10 (d): error 43 (Write's chain with no file; Read's
>   `Open File+.vi:File Dialog`).
> - **Unverified:** the unnamed terminals of the pane; Read's Integer, String and UTF-8 instances in LabVIEW (only Double was
>   run); from which edge a wire reaches the `delimiter` of Array To Spreadsheet String and Spreadsheet String To Array, alone in
>   the middle column of their 32 × 32 node (taken as the top); `max characters/row` with an offset inside a line; the ring's exact drawing and width; offsets beyond ASCII. Tested:
>   `test/core/delimited-spreadsheet.test.mjs`, `test/core/spreadsheet.test.mjs`, `test/editor/delimited-spreadsheet-nodes.test.mjs`.



## 23. The Property Node in the editor (2026-10-30, DT-072)

Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-10-30-panel-property-node.md` Q1–Q4 and
`2026-10-26-visa-property-node.md` §1–§5; captures `labview-captures/property-node-panel/` and `visa-property-node/`). The look is in
[`06-visual.md`](06-visual.md) §20. Code: `editor/src/block-diagram/property-nodes.mjs` (geometry, drawing, the menus of properties
and the edits of the rows) and `property-node-menus.mjs` (the menus). Tests: `test/editor/property-nodes.test.mjs`.

> **Rule 115 — Create ▸ Property Node ▸ comes from the catalog.** The Create ▸ of a numeric control's and indicator's terminal and of
> a Boolean control's terminal has Constant, Control, Indicator, a separator, Local Variable, Reference, Property Node ▸, Invoke Node ▸,
> Channel Writer... and Cluster from Selection (`m2`, `ind-c`); the Create ▸ of a numeric control's panel object (`pc2`, whose whole menu
> is now declared) and of a Boolean's has Local Variable, Reference, Property Node ▸, Invoke Node ▸ and Cluster from Selection. Property
> Node ▸ is `CAT.properties.menu(class)`, with the class of the panel block (`classOfPanelBlock`): GObject's groups, Control's, the
> class's own, separated as LabVIEW separates them; Label ▸ and Caption ▸ are a Reference row and the Text class's menu; Position ▸ and
> Bounds ▸ open with All Elements. A property the catalog has done can be picked; any other is greyed and explains itself with the
> catalog's hole (`context.property-not-done`, DT-072 §8). A label's or a caption's Position and Bounds are not done (only their Text is).
> The list is taller than most windows (~1000 px in LabVIEW, which scrolls it): any menu taller than the window shows the window's
> height and scrolls with the wheel (`menuScroll`); LabVIEW's scroll arrow at the bottom is not drawn.
> **Done:** Property Node ▸ on those menus; the rest of Create ▸ is greyed with its reason (`variables-y-feedback`,
> `referencias-de-control`, `canales`, `tipo-cluster`; Invoke Node ▸ is done, rule 184). The string control's and indicator's terminals and the
> numeric indicator's panel object have no captured menu: there, the node is reached by Link to ▸ Pane ▸. Tested.

> **Rule 116 — Placing the node.** Picking a property on a terminal makes an implicit node, `{ class, link: <the control's node name>,
> rows: [{ property, write: false }], ignore-errors: false }`, that hangs from the cursor by its centre and is placed at the next click,
> as a palette node. On a panel object the node is put on the diagram 20 px right of the control's terminal. The link is the node name,
> never the label, so renaming a label keeps it. A node pasted or Ctrl-dragged **with** its control is linked to the copy of the control;
> pasted alone, to the original. **Unverified:** where LabVIEW's node hangs from the cursor and where a node made from the panel lands;
> what a paste into another OVI does. Tested.

> **Rule 117 — The node's menus.** An implicit node has `context.property-node`, an Instr node `context.instr-property-node`. On a row
> (its strip or its terminal) the menu is the row's (`rm`, `m1c`); on the header or its terminals the rows of a row (Help For
> <property>, Select Property ▸, Change To Write, Add Element, Remove Element and the type's palette) are hidden and Application Control
> Palette ▸ starts a group (`hm`). Implicit, on a row: Change All To Write, Find ▸, Visible Items ▸, Help For Property Node, Help For
> <property id>, Examples, Description and Tip..., a separator, Add Breakpoint, a separator, Select Property ▸, a separator, Change To
> Write, Add Element, Remove Element, Application Control Palette ▸, <type> Palette ▸, Create ▸, a separator, Replace ▸, a separator,
> Select Class ▸ (eight families, all greyed), Downcast to Class, Name Format ▸ (No Names, Short Names ticked, Long Names), Disconnect From
> Control, Link to ▸ Pane ▸ (Pane, a separator and the panel's controls sorted by label, the linked one ticked), Ignore Errors inside Node,
> a separator, Use UTF-8 Overrides When Available, a separator, Remove and Rewire, a separator and Properties. Instr, on a row: Change All
> To Write, Visible Items ▸, Help For Property Node, Help For <property id>, Examples, Description and Tip..., a separator, Add
> Breakpoint, a separator, VISA Palette ▸, <type> Palette ▸, Select Property ▸, a separator, Change To Write, Add Element, Remove
> Element, Create ▸, a separator, Replace ▸, a separator, Select Class ▸, Downcast to Class, Name Format ▸, Link to ▸, Ignore Errors inside
> Node, a separator, Remove and Rewire, a separator and Properties. Select Property ▸ is Browse... (greyed: its dialog is not done), a
> separator and the class's menu, with the row's property and the submenus it is in ticked; on an Instr node it is the Instr tree of the
> visa report §3. The row's Create ▸ is Constant, Control, Indicator, a separator, Property and Method for <class> Class ▸, Channel
> Writer..., a separator, All Controls and Indicators and All Constants; the header's starts at Property for <class> Class (`hm-cr`).
> **Done:** Change All To Write (Change All To Read when every row writes), Add Breakpoint, Select Property ▸, Change To Write (Change
> To Read on a writing row; greyed when the property only reads or only writes), Add Element, Remove Element (greyed with one row), Create ▸
> Constant, Control and Indicator (greyed on a row with no property), Name Format ▸ Short Names, Link to ▸ Pane ▸ a control, Ignore
> Errors inside Node, Disconnect From Control (rule 120). Everything else is greyed with its reason (rule 54); **Long Names and No Names
> were not measured**. **Unverified:** the Instr node's header menu (taken as its row menu without the rows
> of a row), the Instr Create ▸ beyond Indicator, Property for <class> Class's class name on a Boolean or string node (Numeric's is
> "Digital (strict)"). Tested.

> **Rule 118 — Editing the rows.** Each command changes the graph once, so each is one step of undo. Select Property ▸ a property
> sets the row's property; one that only reads or only writes turns the row so (Value (Signaling) writes). Change To Write and Change To
> Read move the row's terminal to the other side and drop its wire; Add Element puts a copy of the row (property and direction) under it;
> Remove Element takes the row and its wire; the wires of the rows below follow their rows. Link to ▸ Pane ▸ a control links the node to
> it by its node name and gives the node that control's class; its rows stay. A change of width keeps the node's centre (visa report §3:
> 66 to 72 px, x 567 to 564). **Unverified:** what LabVIEW does with a wire when a row changes direction, and with a row the new class
> has not. Tested.

> **Rule 119 — The Instr node.** Functions ▸ Instrument I/O ▸ VISA ▸ VISA Advanced ▸ VISA Property Node (row 2, column 2) puts an Instr
> node with one read row and no property, which says "Property" and keeps the OVI from running until a property is chosen. Create ▸
> Property for Instr Class ▸ on a VISA resource name's terminal, on its constant and on a VISA function's resource terminal is the Instr
> tree without Browse...; picking a property makes an Instr node with that row, hanging from the cursor. **Unverified:** whether LabVIEW
> wires the new node to the resource name (the report did not confirm it); Solder does not. Tested.

> **Rule 120 — Control references (DT-072 §2, stage d).** Measured in `labview-captures/reports/2026-11-03-control-references.md`;
> tests: `test/editor/control-references.test.mjs`. **Create ▸ Reference** on a numeric or Boolean control's terminal makes a control
> reference constant (`control-reference`, `config: { type: { refnum: <class> }, link: <the control's node name> }`) that hangs from
> the cursor by its centre and drops at the click; from a panel object it is put 20 px right of the terminal (unverified). Its type is
> the refnum of the class, whose wire is teal (`#007F7F`), 1 px and solid. Its menu (`context.control-reference`): Find ▸, Visible
> Items ▸, Help, Examples, Description and Tip..., a separator, Add Breakpoint, a separator, Application Control Palette ▸, a
> separator, Create ▸, a separator, Link to ▸, a separator, Remove and Rewire, a separator and Properties; its Create ▸ is Constant,
> Control, Indicator, a separator, Property for <class> Class ▸, Method for <class> Class ▸, Channel Writer..., a separator, All
> Controls and Indicators and All Constants, with the class named as LabVIEW names it ("Digital (strict)"; "Boolean (strict)" and
> the string's are unverified). **Property for <class> Class ▸** is the class's tree of properties: picking one makes an
> **explicit** Property Node of that class (`link: null`) that hangs from the cursor and is **not wired** (as in LabVIEW); wired to the
> reference, its Value takes the control's type. Its menu is the implicit node's without Find ▸ and Disconnect From Control, and
> without Link to ▸ once a reference is wired in. **Disconnect From Control** on an implicit node turns it into an explicit one of the
> same class, unwired and with no reference made; it keeps its centre and its bottom edge, and the label above goes; Link to ▸ stays,
> with nothing ticked (picking a control makes the node implicit again: unverified). A reference pasted with its control follows the
> copy. **Create ▸ Control and Indicator** on the reference, its wire or a node's reference terminal make a **control refnum**
> (`refnum-control`, `refnum-indicator`) of the reference's strict type (`{ refnum, of }`, DT-072 amendment of 2026-11-03), wired, named
> after the terminal ("reference out"), placed as any created control (`reports/2026-11-03-control-reference-subvi.md` Q1, Q4); in
> LabVIEW 2026 Q3 the two rows on the constant close the program with an internal error (3 times out of 3), and Solder makes what they
> name instead. **Running:** a node fed by a reference runs as the implicit node (DT-072 amendment, 1–4; `test/core/control-reference-run.test.mjs`);
> one whose reference is unwired keeps the OVI from running. **Not done**, greyed with their reason: Create ▸ Constant on the reference,
> Link to ▸ on the reference, Method for ▸, Property for ▸ on a Property Node, the Refnum palette and the menus of the refnum control
> and its terminal (not measured: they open none). The Value row of a node fed through a chain of reference outs is drawn in the
> numeric colour whatever the control's type (its type is right; only the colour is). Tested.

> **Rule 121 — Polymorphic OVI node (DT-074, 2026-11-05).** Select an OVI... also takes a `.sdp`. The node is dropped on
> Automatic, on the first instance, with a 32 × 32 icon (the `.sdp`'s own, drawn as an image from a `data:` URI so nothing in
> it runs; a generic one when the file has none or asks for the instance's) and its selector hidden unless the file says Show
> Selector by Default. Visible Items ▸ Polymorphic OVI Selector shows the ring 1 px under the icon, centred on it, as wide as
> its text (the instance's selector name), with a blue border and dropdown triangle; the node's bounds with it are 190 × 54
> for a ring 188 wide, and the icon does not move. The menu is the subOVI node's without Enable Database Access, with
> Select Type ▸ (Automatic, a separator, each instance's menu name; with Automatic on only Automatic is ticked, whatever it
> picked; picking an instance ticks it and turns Automatic off, and a wire it does not take breaks; Automatic is greyed when
> the `.sdp` does not adapt to the data type) and Open Polymorphic OVI, which is greyed until the Polymorphic OVI window is
> built. Whenever the diagram changes, is loaded or its hierarchy is rebuilt, every node on Automatic is adapted to what is
> wired and the wires to terminals the new instance lacks become loose; the adaptation is part of the edit, not an undo
> step. Double click and Open Front Panel open the instance the node calls, not the `.sdp`. **Unverified:** what a click on
> the ring opens (ours: the list of Select Type), the ring's exact padding around its text and its blue, the name of the
> palette row. Tested in `test/editor/polymorphic-nodes.test.mjs`.

> **Rule 122 — Polymorphic OVI window (DT-074 §5, 2026-11-05).** File ▸ New... ▸ Polymorphic OVI, File ▸ Open of a `.sdp` and
> Open Polymorphic OVI on a node open one window, 482 × 391 with its title bar, titled "Untitled N Polymorphic OVI" (the
> next Untitled number, shared with the OVIs; " *" after an edit; a saved one "Step.sdp Polymorphic OVI") with the menu bar
> File, Edit, View, Project, Operate, Tools, Window, Help and no toolbar. Its controls sit at the measured rectangles
> (`editor/src/polymorphic-window/polymorphic-window-view.mjs`): the empty-list marker, Edit Icon..., the 32 × 32 icon, the
> "Instance OVIs" list (columns OVI Name / Menu Name / Selector Name, a 17 px header and 18 px rows), Move Up / Move Down
> (greyed at the ends), Add..., Remove and Edit Name... (greyed with nothing selected), "Block Diagram Appearance:" with
> Draw Polymorphic OVI Icon (on) and Draw Instance OVI Icon, Show Selector by Default (off), Allow Polymorphic OVI to Adapt to
> Data Type (on) and Help. Add... opens the system dialog "Select the OVI to Open"; the row shows the file name with its
> extension, empty Menu and Selector names (an empty name is the default and stores nothing, and the selector name follows
> the menu name), and is appended and selected. Edit Name... opens "Edit Instance Name" (353 × 237). The window is saved as
> a `.sdp` (Solder's own extension; LabVIEW saves a `.vi`), its instances stored relative to it or as `<ovilib>/…` and
> rebased when it moves; closing a modified one asks Save, Don't Save, Cancel; a saved `.sdp` refreshes the callers that
> have it open as a saved subOVI does. **Not done**, greyed with their reason: the rows of every menu but File (only the
> titles were measured; File's are the OVI windows', unverified here) and Help. **Unverified:** colours and fonts,
> resizing, Remove and the selection after it, adding the same OVI twice, incompatible connectors on Add..., uniqueness of
> names, the row icon. Tested in `test/editor/polymorphic-window.test.mjs`.

> **Rule 123 — Edit Icon... (a Solder deviation).** LabVIEW opens its Icon Editor from Edit Icon...; Solder has none yet, so
> Edit Icon... opens a file dialog for an SVG document (up to 64 KB) whose text becomes the `.sdp`'s `icon`, drawn as an
> image from a `data:` URI so that nothing in it runs. Anything that is not an SVG document is refused with a notice. The
> deviation ends when the icon editor of the OVIs exists; the file format does not change. Tested in
> `test/editor/polymorphic-window.test.mjs`.

> **Rule 124 — File ▸ New... (the New dialog).** A window of its own, modal over the one that asked, with the tree OVI ▸
> Blank OVI, Malleable OVI, Polymorphic OVI, then From Template, Project ▸ Empty Project and Other Files, a Description
> pane, Add to project, OK, Cancel and Help. OK creates a blank OVI or a polymorphic OVI; what is not done does not take
> the selection and explains why. The descriptions are Solder's own; the sizes of the boxes are read off the capture, not
> measured. The same row is in the File menu of the OVI windows, of Getting Started and of the Polymorphic OVI window.
> Tested in `test/editor/new-dialog.test.mjs`.

> **Rule 125 — A palette element of a subOVI.** A palette entry that places `bloque: "subvi"` with its `config.vi` (VISA
> Configure Serial Port, from both Serial palettes) reads the callee's file and what it reaches before the node is carried,
> as Select a VI... does, so the node is drawn with its icon and its terminals at once; a polymorphic one is Automatic, on its
> first instance, with the selector hidden. Tested in `test/editor/polymorphic-nodes.test.mjs`.

## 24. The Call Library Function Node in the editor (2026-11-06, DT-080)

Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-11-06-clfn.md`, `2026-11-06-clfn-run.md` and
`2026-11-06-connectivity-palette.md`; captures `labview-captures/clfn/` and `connectivity-palette/`). The look is in
[`06-visual.md`](06-visual.md) §21. Code: `editor/src/block-diagram/call-library-nodes.mjs` (geometry, drawing, terminals),
`call-library-dialog.mjs` (the dialog) and, for the palettes, `window-view.mjs` and the inventory. Tests:
`test/editor/call-library-nodes.test.mjs`.

> **Rule 126 — Functions ▸ Connectivity.** The category unfolds in four columns, every cell a folder with its label under the icon
> and its whole name as the hover name: Libraries & Executables, Source Control, a gap, Web Services; .NET, Input Device Control,
> ActiveX, Windows Registry Access OVIs (its label clipped: "Windows Registry Acces…"); Python, MATLAB(R), Database, a gap; a gap,
> DataFinder, two gaps (the gaps are Advanced Memory, Internet and DIAdem, which LabVIEW lists without a palette). Libraries &
> Executables opens a subpalette of one row: Call Library Function Node, which is placed, and System Exec.vi, greyed
> (`ejecutar-procesos`). The other folders are greyed: only Libraries & Executables was opened in LabVIEW
> (`contenido-no-capturado`). **Not matched:** the subpalette's width (166 px measured, with its title clipped; here it follows its
> two cells) and the folders' icons, which are drawn anew with a short word. Tested in the first two tests of the file.

> **Rule 127 — The node.** The Call Library Function Node is dropped from the palette unconfigured (no dialog opens; unverified in
> LabVIEW), is 40 px wide and 18 + 8 × (1 + parameters) + 1 px tall (27 empty, 51 for Mean (DBL)'s three parameters), and does not
> grow with the path pins, which are in its header. Its terminals are wired at the measured places: path in and out at y 0 (only
> with Specify path on diagram), error in and out at y 9, then the return value's row at y 18 (an output only) and one row of 8 px
> per parameter, an input on the left and an output on the right; the wire attaches at the outline pixel of the edge. A parameter
> of a kind Solder does not pass yet keeps its row and has no terminals. The node's menu is Visible Items ▸ (Label), Help, Examples,
> Description and Tip..., a separator, Libraries & Executables Palette ▸, Replace ▸, a separator, Name Format ▸ (No Names ticked,
> Names), Configure..., Create C File, a separator, Remove and Rewire, Create ▸ (All Controls and Indicators, All Constants), a
> separator, Properties. Done: Configure..., Name Format's tick and Create ▸ All...; the rest is greyed with its reason. Tested in
> `test/editor/call-library-nodes.test.mjs`.

> **Rule 128 — The configuration dialog.** A double click on the node and Configure... open "Call Library Function" (677 × 458),
> modal, with the tabs Function, Parameters, Callbacks and Error Checking, the read-only "Function prototype" (live, from the
> draft: `void  funcName(void );` for a new node), the link "Consider using a wizard instead..." greyed (`clfn-asistente`) and OK
> (the default button), Cancel and Help (greyed, `ayuda-contextual`). Function: the library name or path with a browse button (the
> system's file dialog; shared libraries, WebAssembly modules and every file), Specify path on diagram, the function name (a box
> with a drop-down greyed, `clfn-lista-de-funciones`), Thread (Run in UI thread, the default, or any thread) and Calling convention
> (stdcall (WINAPI) or C, the default). Parameters: the list starting with `return type` and the buttons + (adds `arg<n>`,
> Numeric, Signed 32-bit Integer, by value), X, up and down (the return row has no X and does not move), and Name, Type, Constant
> and the fields of the type, each ring listing what LabVIEW lists in its order (return Type: Void, Numeric, String; parameter
> Type: the nine kinds; Data type: twelve; Pass; Array format; String format; Minimum size: <None> and the other parameters, kept
> by name; Data format), Dimensions a spin box. A kind that Solder does not pass yet is selectable and the dialog says the node
> cannot run. Callbacks: Reserve, Unreserve and Abort greyed (`clfn-callbacks`) and the prototype `MgErr Proc(InstanceDataPtr
> *instanceState);`. Error Checking: Maximum, Default (selected) and Disabled with their descriptions, written anew. **Unverified,
> decided here:** the Callbacks tab's positions, whether the library box greys with Specify path on diagram, Waveform's fresh
> default (Double, one dimension), the greatest number of dimensions (8), the ActiveX items (a greyed ring, `clfn-activex`) and the
> fields' keyboard behaviour (a typed key goes at the end of the field that was clicked). Tested in
> `test/editor/call-library-nodes.test.mjs`.

> **Rule 129 — OK, Cancel and the wires.** The dialog works on a draft: nothing reaches the OVI until OK, and Cancel, the close box
> and Escape (which first close an open ring) leave the node and its wires as they were. OK writes the whole configuration as
> **one** step of undo named "Change Attribute", as an Express OVI's does, and an OK that changes nothing is no step. The wires
> follow their parameters through additions, moves and deletions (a parameter's wires go with it; the path wires go when Specify
> path on diagram is unticked). Enter accepts. Tested in `test/editor/call-library-nodes.test.mjs`.

## 25. DAQ names on the panel (2026-11-13, DT-076 §5, DT-087 §7)

Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-11-06-daqmx-types.md`, "Panel", "Dropdowns, menus", "Coercion", "Values").
Tests: `test/editor/daq-name-controls.test.mjs`.

> **Rule 130 — Controls ▸ Modern ▸ I/O ▸ DAQ Name Controls.** The folder (DAQmx Name Controls in LabVIEW, DAQ for DAQmx, DT-076 §1)
> opens in three columns with seven controls in the measured order: Task Name and Global Channel; Physical Channel, Terminal and Scale
> Name; Device Name and Switch. Each puts the same block, `daq-name-control`, whose `config.type` is `{ "daq-name": <kind> }`, with the
> label of its kind ("DAQ Task Name", "DAQ Global Channel", "DAQ Physical Channel", "DAQ Terminal", "DAQ Scale Name", "DAQ Device
> Name", "DAQ Switch"; LabVIEW's with DAQ for DAQmx). The indicator, `daq-name-indicator`, is not in the palette: it comes from Change
> to Indicator or Create ▸ Indicator. The picture of each palette entry is drawn anew. Tested.

> **Rule 131 — The panel.** A DAQ name is a VISA resource name's picture (rule 104, `06-visual.md` §17): a bevelled box, a grey cap
> (#b3b3b3) with the black I/O glyph, a white text field and, on a control, a grey arrow button; the indicator has no button. The
> control is 168 × 26 px and the indicator 104 × 26 (measured for a task in, the physical channels and the task out). **Not done:** the
> custom scale name's 132 × 26 (every kind takes 168), and what the arrow button opens, a list of the tasks, channels and the like
> that NI-DAQ knows (`nombres-daq`): it is drawn and opens nothing. The value typed in the field is the control's text on one line,
> as a VISA resource name's. Tested.

> **Rule 132 — What the control gives and the indicator shows.** The control of a kind other than a task is its text, a string (measured:
> it reads as a string). A **task** control gives the task wire `{ name, number, record }` (DT-087 §7): the name typed on the panel,
> `number` 0 and `record` 0, so an empty field is the empty task, which LabVIEW shows as `["", 0]`; a task held in the I/O process
> is made by a DAQ function (Create Task), never by the panel. In a subOVI the control receives the caller's task wire unchanged, and
> an unwired input is the empty task. A task **indicator** shows the task's name, not LabVIEW's `["name", n]`: its field is one line of
> text, and the number is the I/O process's own and says nothing to the user (a Property Node's Value still reads the whole wire).
> A string wired to a task stays "not built" (no saved tasks to look it up). Tested in `daq-name-controls.test.mjs`.

> **Rule 133 — The terminals and the menus.** The terminals are a VISA resource name's (38 × 38 with View As Icon, 32 × 16 without, in
> #7f007f), the picture saying DAQ. Create ▸ Constant, Control and Indicator on any DAQ name terminal, or on the constant's body, make
> the DAQ name constant, control or indicator **of the same kind**, wired when the sides fit (`core/model/create-on-terminal.ts`):
> this is how the constant is reached. Change to Indicator and Change to Control on a terminal flip it, keeping its wires (a wire left
> facing the wrong way is broken). The constant's menu (`context.daq-name-constant`) has the rows measured on a channel and a
> terminal constant; the terminals' (`context.daq-name-control-terminal`, `…-indicator-terminal`) are the VISA resource name's
> terminal menus with DAQ in place of VISA, **unverified** (the DAQ terminal's was not opened). Done: Create ▸ Constant, Control and
> Indicator, Change to Indicator / Control on a terminal, View As Icon and Data Operations ▸ Make Current Value Default and
> Reinitialize. Everything else is greyed with its reason (rule 54), among it Change to Control / Indicator on the constant and the
> panel's own right-click menus. Tested.

> **Rule 134 — The OVI Server Reference constant (DT-090, 2026-11-14).** Measured in
> `labview-captures/reports/2026-11-14-vi-server-reference.md` (the constant, its menu, its type) and
> `2026-11-14-application-control-palette.md` (the palette); tests: `test/editor/ovi-server-reference.test.mjs`. **Functions ▸ Programming ▸
> Application Control** is a 5 × 5 grid (row 1: Open Application Reference, Open OVI Reference, Static OVI Reference, Close
> Reference, Get Command Line Arguments.vi; row 2: Property Node, Invoke Node, Call By Reference, Start Asynchronous Call, Wait On
> Asynchronous Call; row 3: To More Specific Class, To More Generic Class, Class Specifier Constant, OVI Server Reference, Call Chain;
> row 4: Get Drag Drop Data, Stop, Quit LabVIEW, Set Control Values by Index, Get Control Values by Index; row 5: the subpalettes Palette
> Editing, CPU Information, Memory Control, OVI Scripting, Application Builder; LabVIEW's VI is OVI, DT-071). Done are the **OVI Server
> Reference** (row 3, column 4) and the references to OVIs (rule 150); every other cell is greyed with its reason. Placed it is the constant **This OVI**
> (`vi-server-reference`, `config: { type: { refnum: "OVI" } }`), drawn as the control reference constant (rule 120) with a teal
> (`#007F7F`) frame and text, 19 px tall, its width from its text (52 px "This VI", 102 px "This Application" in LabVIEW), its label above it
> showing the same text and its terminal at the middle of the right edge; the wire is the refnums' teal, 1 px. Its menu
> (`context.vi-server-reference`): Visible Items ▸ (Label, ticked), Help, Examples, Description and Tip..., a separator, Add Breakpoint, a
> separator, Application Control Palette ▸, a separator, Create ▸ (Constant, Control, Indicator, a separator, Property for OVI Class ▸,
> Method for OVI Class ▸, Channel Writer..., a separator, All Controls and Indicators, All Constants), a separator, Link to ▸ (This
> Application, This OVI, a separator, Pane), a separator, Remove and Rewire, a separator and Properties. **Link to ▸ This Application / This
> OVI** change the class (one step of undo) and the node grows or shrinks about its centre; the check follows the class. Done: those two
> rows, Add Breakpoint and the menu's layout; everything else is greyed with its reason (Create ▸ Control and Indicator because LabVIEW
> closed with an internal error on Indicator and what they make was not measured). **Unverified:** how the node hangs from the cursor
> while it is placed (centred, as the control reference's), the rows' names on This Application (the menu was measured on This VI), and the
> width of "This OVI", which is a letter wider than the measured "This VI". Tested.

## 26. A user's cluster on the panel (2026-11-16, DT-095, stage a)

Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-11-16-cluster-panel.md` and `2026-11-16-cluster-diagram.md`). Code:
`editor/src/front-panel/cluster-panel.mjs` (geometry and drops), `cluster-view.mjs` (drawing), `cluster-menus.mjs` (the menu). Tests:
`test/editor/cluster-panel.test.mjs`. A cluster made by the user is a `cluster-control` whose `config.elements` is the list of its
elements in cluster order (`core/model/user-cluster.ts`); its type and value follow them. The error clusters keep their style and are
not touched. Stage (a) is the shell, dropping controls into it, its terminal and wire and its menu; stage (b), Change to Indicator and
Reorder Controls In Cluster..., is below; AutoSizing, the Cluster Constant, Bundle and Unbundle are the next stages.

> **Rule 135 — The Cluster control (palette, shell, label).** Controls ▸ Modern ▸ **Array, Matrix & Cluster** ▸ **Cluster** (row 1,
> column 2) is done: it drops a `cluster-control` with `elements: []`, a **100 × 100** shell hanging from the cursor by its centre, with
> the label "Cluster" (then "Cluster 2"…) above it, left-aligned and **2 px** away. The shell is a **4 px bevel** round a **92 × 92**
> interior of `#B3B3B3` (`--cluster-interior`) on the panel's `#E2E2E2`; its bevel, from the outside in, is `#C9C9C9`, `#C2C2C2`,
> `#B7B7B7`, `#B1B1B1` on the left (`#D3D3D3` as the outermost on the top) and `#E0E0E0`, `#EDEDED`, `#F2F2F2`, `#EEEEEE` on the right
> (`#EAEAEA` as the outermost on the bottom), as tokens `--cluster-*` of the Old School theme. Its **AutoSizing is None**: it never grows
> when elements are dropped in. A resize handle on each corner and side (selected only) changes the size; the size is saved in the
> panel placement (`w`, `h`) and the smallest is 9 × 9 (**unverified**; LabVIEW's grew slightly more than the drag, **unverified**).
> Visible Items ▸ Label hides and shows the label (`config.hidden`, saved with the object).

> **Rule 136 — Elements.** A control from the palette **dropped on the interior** (not on the bevel), or a control **dragged** there on
> the panel, becomes an **element** at the drop point and is appended to `elements` (the cluster order is the drop order), through
> `setClusterElements`, so the cluster's type follows. An element is no panel object: it is removed from the panel's top level and from
> the diagram with its wires (it has no terminal), and a press on it is a press on the cluster. The element's box is centred on the drop
> point as the control hangs from the cursor, **pushed inside the inner left edge**, and elements may overlap; each is drawn as the editor
> draws that kind of control (numeric, Boolean, string), with its label above it, **clipped by the interior**. The elements are numeric,
> Boolean and string objects; the other kinds (arrays, graphs, clusters, paths) are not elements yet and stay on the panel. All the
> elements of a cluster are controls (or all indicators): an indicator dropped in becomes a control, a Boolean taking the style of its
> kind. Not built: typing the dropped element's label (it keeps "Numeric", "Boolean"…), dragging an element out of the shell, the menus
> of an element (the shell's opens instead) and operating an element's value.

> **Rule 137 — The shell's menu.** The right-click menu is `context.cluster-control`, in the measured order: Visible Items ▸ (Label,
> Caption), Find Terminal, Change to Indicator, Change to Array, —, Make Type Def., —, Description and Tip..., —, Create ▸ (Local
> Variable, Reference, Property Node, Invoke Node, Cluster from Selection), Replace ▸, Data Operations ▸ (Reinitialize to Default Value,
> Make Current Value Default, —, Cut Data, Copy Data, Paste Data), Advanced ▸ (Key Navigation..., Synchronous Display, Customize...,
> Run-Time Shortcut Menu ▸, —, Hide Control, Enabled State ▸, Show Hidden Element ▸), Fit Control to Pane, Scale Object with Pane, —,
> Reorder Controls In Cluster..., AutoSizing ▸ (None ✓, Size to Fit, Arrange Horizontally, Arrange Vertically), —, Properties: 15 rows
> and 5 separators, the 20 measured. **Done:** Visible Items ▸ Label; the ticks (Caption, as measured; Label while shown; AutoSizing ▸
> None); Change to Indicator (rule 138) and Reorder Controls In Cluster... (rule 139), from stage (b). Every other row is greyed with
> its reason (rule 54); AutoSizing's other modes (`autosizing-de-cluster`) wait for their stage. **Unverified:** which of Label and Caption LabVIEW ticks
> (the report reads "Label, ✓ Caption"; its label's class is unclear). Find Terminal stays greyed, as every control's.

Stage (b), 2026-11-17: measured in `labview-captures/reports/2026-11-17-cluster-reorder.md` and `2026-11-17-cluster-indicator.md`.
Code: `cluster-reorder.mjs` (the mode's state and rules), `cluster-reorder-view.mjs` (frames, badges, toolbar), `flipCluster` in
`cluster-panel.mjs`. Tests: `test/editor/cluster-reorder.test.mjs` and the Change to Indicator test in `cluster-panel.test.mjs`.

> **Rule 138 — Change to Indicator / Change to Control.** On the shell's menu it flips the shell (`cluster-control` ↔
> `cluster-indicator`), **every element** (a Boolean taking its kind's style: a button becomes an LED and back) and the terminal, whose
> wire keeps its node with the port renamed (broken if it now faces the wrong way, and saved and opened so). The row reads **Change to
> Control** on an indicator. It is live on an empty cluster too. LabVIEW does the same from an element's own menu and from the diagram
> terminal's; those menus are not built yet (an element's press opens the shell's menu).

> **Rule 139 — Reorder Controls In Cluster...** Greyed on an empty cluster. Chosen, the panel enters the mode (`reorder` on the panel's
> state: the order on entry, the new order, the field): the canvas turns plain `#5A5A5A` (`--reorder-panel-background`); each element
> is framed **1 px black**, its label included, with a **17 × 16 badge** flush in the frame's bottom-right corner: the **new** number white
> on a black 8 × 16 cell, the **current** one black on a white 8 × 14 cell. The whole toolbar is replaced by **✓** (11 × 10, black), **✗**
> (13 × 12, `#666666` until the order changes, then black), the text "Click to set to" and a **32 × 17 field** with a 1 px black frame and
> no arrows, which reads **0, selected,** on every entry. The Edit menu is greyed. A press on an element (body or label) gives it the
> field's number; the others renumber **keeping their relative order**, and the field advances by one, **stopping at the last number**
> (no wrap). A press anywhere else does nothing; there is no right-click menu. The field takes digits (replacing its text while it is
> selected) and Backspace/Delete; Up and Down do not step it; **Escape and Enter do nothing**. **✗** brings back the order on entry and
> **stays in the mode**, keeping the field. **✓** leaves the mode, applying the new order to `elements` (one undo step), so the type
> follows. **Unverified:** a typed number above the last (taken as the last), an empty field (taken as 0), which digit Backspace takes
> from a longer number, the font of the badges' digits, the frame's offset from the element (taken as 0). **Not built:** the darkened
> shell bevel (`#454545`, `#1E1E1E`; it keeps its colours), the title losing " Front Panel", LabVIEW's hand-with-# cursor (a pointer).

Stage (c), 2026-11-17: the Cluster Constant on the Block Diagram, measured in `labview-captures/reports/2026-11-17-cluster-constant-geometry.md`
and `2026-11-17-cluster-constant-elements.md`. Code: `block-diagram/cluster-constant.mjs` (drops, element operations, resize),
`cluster-constant-geometry.mjs` (box, interior, terminal, handles), `cluster-constant-view.mjs` (drawing). Tests:
`test/editor/cluster-constant.test.mjs`. The first half of the stage (c1) is the constant and its elements; its right-click menus,
Change to Control, Create and Reorder on the diagram are stage (c2), rules 141 and 142.

> **Rule 140 — The Cluster Constant (palette, elements, terminal, resize).** Functions ▸ Programming ▸ **Cluster, Class & Variant** ▸
> **Cluster Constant** is done: it drops a `cluster-constant` with `elements: []`, **100 × 100**, no label shown, hanging from the cursor by
> its centre (**unverified**). **Elements:** a numeric, Boolean or string constant from the palette whose box **centre** lands inside the
> interior (the box less its two frame lines and the white between, 3 px each side) becomes an element: its box is **centred on the drop
> point** (a 13 × 19 numeric dropped at (1000, 500) covers 994..1006 × 491..509), **not pushed inside** (it is clipped by the interior),
> appended to `elements` (cluster order is drop order) through `setClusterElements`, also when dropped over an existing element (its
> cluster position, last, is **unverified**), and it is in text edit right after the drop (a Boolean is not). A drop whose centre is on
> the frame lines or outside stays a free constant. A **free constant dragged** so that its box's centre is inside the interior
> becomes an element with its value; its wires stay, with a **loose end where its terminal was** (the broken wire). The cluster **never
> grows** (AutoSizing None). **Operating an element:** a press selects the element alone (drawn selected as a free constant is, no
> handles; the ids are `<cluster>.elements.<index>`); a double click types its value as a free constant's (a number with decimals
> makes an integer a DBL; a string as typed); a Boolean toggles on a click that does not drag; **Delete** takes the selected element
> out of the cluster; **dragged out** (the box's centre outside the interior on release; **unverified** whether LabVIEW judges the
> centre or the pointer) it becomes a free constant with its value, the cluster's type shrinks and the frame and the other elements
> do not move; dragged inside it moves. Moving the cluster moves its elements. **Terminal:** the output wire attaches at the right
> edge, at `x = right edge + 1` read as the first column outside the box (as the other constants' wires), `y = top + floor(height / 2)`;
> the terminal glyph (a black 6 × 6 diamond centred on the right edge and a 3 × 3 ring of the frame's colour to its right) is
> drawn **only while the pointer hovers the frame itself**, never over the interior and never for being selected; which part of the
> glyph is the terminal is **unverified**. The wire's type and colour follow the derived cluster type (rule 135's wire). **Resize:**
> only while selected, **eight 6 × 6 handles** inside the frame's bounds (corners and middles of the edges), smallest **11 × 11**
> (measured by the corner; the edge handles and each side apart are **unverified**); the size is saved in the diagram placement (`w`,
> `h`); resizing **never moves the elements** (they keep their place on the diagram, so their place relative to the interior changes
> when the top-left moves) and one left outside **stays an element** (whether it comes back when the frame grows again is
> **unverified**); growing over a free constant does not adopt it. A drag that starts on the **interior** of an unselected constant
> is a rubber band; on its **frame** it moves the constant. Right-click on the interior opens the Functions palette; on the frame
> it opens the constant's menu and on an element the element's (rule 141). **Unverified:** whether a selected constant shows its
> handles and its ants together (LabVIEW showed ants only after a click on the frame), the selection of an element being clipped by
> the interior, the constant's behaviour inside a structure, and elements other than the numeric, Boolean and string constants.

> **Rule 141 — The Cluster Constant's menu, Change to, Create ▸.** Right-click on the **frame** (its two lines, or the terminal) opens
> `context.cluster-constant`, **20 rows** in the measured order, none greyed in LabVIEW: Visible Items ▸ (Label), Change to Control,
> Change to Indicator, Change to Array, | Make Type Def., | Description and Tip..., | Cluster, Class, & Variant Palette ▸, Create ▸
> (Constant, Control, Indicator, Channel Writer..., Cluster from Selection), Replace ▸, Data Operations ▸ (Cut Data, Copy Data, Paste
> Data), Advanced ▸ (Customize...), | Reorder Controls In Cluster..., View Cluster As Icon, AutoSizing ▸ (✓ None, Size to Fit, Arrange
> Horizontally, Arrange Vertically), | Properties (reports/2026-11-16-cluster-diagram.md Q2). Built: **Visible Items ▸ Label**, **Change to
> Control**, **Change to Indicator**, **Create ▸ Constant / Control / Indicator** and **Reorder Controls In Cluster...** (rule 142); the
> rest is greyed with its reason (DT-035), AutoSizing None ticked as on the panel's cluster. **Label** shows the constant's label,
> empty and in text edit as a new one, or hides it (a constant has none until shown; the text a shown label starts with is
> **unverified**, the report did not show it; its place is the default of a node with an output, left of it). **Change to Control /
> Change to Indicator** (also from an element's menu: they turn the whole constant, report Q6) replace the constant by the terminal of a
> panel `cluster-control` / `cluster-indicator` whose elements are the constant's elements turned into panel objects in cluster order
> (a numeric constant keeps its representation and value, a Boolean one takes its kind's style, a string its text), **with empty
> labels, so hidden**; the cluster's label is "Cluster" ("Cluster 2"... as the panel numbers its objects), in text edit, **left** of a
> control's terminal and **right** of an indicator's; the constant's wires go to the terminal with the port renamed, so those of an
> indicator face the wrong way and break, as for any panel object flipped. The panel place is the first free slot that Create ▸ Control
> gives any object (the report did not measure LabVIEW's rule: **unverified**); the terminal's right edge is the constant's and its middle
> row the constant's (**unverified**: the report gives the terminal's size, 36 × 38 and 35 × 38, not its corner). **Deviation:** LabVIEW
> cannot undo Change to (Undo greyed); Solder's undo is the graph's own, so one Undo brings the constant back. **Create ▸ Constant** is a
> copy of the whole constant with its elements, values and size, no label, **180 px left** of it (read from a half-scale picture:
> **unverified**), not wired. **Create ▸ Indicator** is a `cluster-indicator` terminal **25 px right of the frame** on the output's row,
> wired to the constant, label "Cluster" in text edit, its panel object with the elements as indicators with empty hidden labels.
> **Create ▸ Control: LabVIEW crashed** (Fatal Internal Error on the placing click, report Q7), so it is what Solder's Create ▸ Control
> does on the output of any other constant: a cluster control made **unwired** above the node's upper left corner, its elements
> controls (unverified for LabVIEW). **Channel Writer...** (`canales`) and **Cluster from Selection** (`tipo-cluster`) are greyed.
> Code: `block-diagram/cluster-constant-menus.mjs` (rows, ticks, commands), `cluster-constant-panel.mjs` (the conversions); hooks:
> `menuDe`, `orden`, `variantes` and `marcados` of the diagram and the window's right-click. Tests:
> `test/editor/cluster-constant-menus.test.mjs`. **Not built:** the other rows of the menu (each with its need in the inventory).

> **Rule 142 — Reorder Controls In Cluster... on the diagram; the element's menu.** The row is **greyed while the constant is empty**
> and otherwise puts the **Block Diagram** in the same mode as the panel's (rule 139: `front-panel/cluster-reorder.mjs`'s state, kept
> as the diagram's `reorder`): the diagram is darkened (**#666666** over the white: a 60 % black layer, token
> `--reorder-diagram-darkening`), the cluster is drawn again over it white and undarkened with its elements in colour, each element has
> the frame and **17 × 16 badge** (new number black, current white) with a **3 px bar** on top in the colour of its type (numeric blue,
> string `#ff00ff`; Boolean green: **unverified**), the toolbar becomes ✓ ✗ "Click to set to" and the field, and the Edit menu is greyed;
> the rules are rule 139's (✗ restores and stays, ✓ applies as one step of undo, Escape and Enter do nothing, right-click does
> nothing). Verified by a run in LabVIEW (reversed Numeric 1, String "a" gives `Cluster = a 1`) and by the test that reorders a
> constant, creates an indicator from it and runs it: `["a", 1]`. **The element's menu** (right-click on an element, which selects it
> alone) is `context.cluster-constant-element`, **19 rows**: Visible Items ▸, Change to Control, Change to Indicator, Change to Array, |
> Make Type Def., | Description and Tip..., | Cluster, Class, & Variant Palette ▸, Create ▸, Replace ▸, Data Operations ▸, Advanced ▸, |
> Representation ▸, Display Format..., | Properties (reports/2026-11-17-cluster-constant-elements.md Q2); no Adapt To Entered Data, which
> a free Numeric Constant has. Built: **Representation ▸** on a numeric element (that element takes the type, its value converted, and the
> cluster's type follows; a DBL constant becomes the general numeric one, as for a free constant), and **Change to Control / Indicator**
> (the whole cluster). Everything else is greyed with its reason. **Unverified:** the last group for a string or Boolean element (shown
> without Representation and Display Format), the children of an element's Visible Items ▸ and Create ▸, and View Cluster As Icon's
> effect. Code: `cluster-constant-menus.mjs`, `cluster-constant-reorder-view.mjs`; hooks: the diagram's `contenido`, the window's
> press, key and right-click handlers (shared with the panel's mode).

Stage (d), 2026-11-17: Bundle and Unbundle on the Block Diagram, measured in `labview-captures/reports/2026-11-16-cluster-diagram.md`
(Q3, Q4) and `2026-11-17-bundle-unbundle.md` (Q1-Q6); the core is DT-098.

> **Rule 143 — Bundle.** Functions ▸ Programming ▸ Cluster, Class & Variant ▸ **Bundle** is a live node (`bundle`), 32 px wide and
> 9 + 8 (rows − 1) px tall, with the cluster input on the top edge, one input per row on the left edge and `output cluster` at the
> middle of the right edge; unwired it shows **two rows** (32 × 17). Wired at the top it follows the wired cluster at once: its
> `config.type` is a copy of the cluster's type (DT-098), the rows are its elements, each may stay unwired and a wire stays on its
> **row index**, not on its element. An unwired-top Bundle is stretched by a 6 × 6 handle at the middle of its bottom edge, which
> changes `config.rows` (never below 1; the wires of rows that go away go too, unverified); a Bundle wired at the top shows the handle
> and a drag changes nothing (Q1). Its output with every row wired is a cluster of the rows' types, unnamed; with a row unwired the
> output has no type and the Error list reads "Bundle: Contains unwired or bad terminal" (Q2, the generic unwired-input row, whose
> Details are Solder's own words). Menus (`context.bundle` for the node and its output, `context.bundle-row` for an input): Visible
> Items ▸, Help, Examples, Description and Tip..., |, Add Breakpoint, |, Cluster, Class, & Variant Palette ▸, **[Numeric Palette ▸ on a
> typed numeric row, Add Input, Remove Input on a row]**, Create ▸ (Constant, Control, Indicator, Channel Writer..., |, All Controls and
> Indicators, All Constants), |, Replace ▸, |, Remove and Rewire, |, Properties; built: Visible Items (the row only), Add Breakpoint,
> Create ▸ and **Add Input / Remove Input on an unwired-top Bundle** (insert a row after, or remove, the clicked row, the wires of
> the rows below moving with them); the rest greyed with its need. Create ▸ Constant, Control and Indicator are **greyed while the
> terminal's type is undefined**: LabVIEW crashed on Create ▸ Indicator on an undefined output, so Solder never offers it. On a typed
> output, Create ▸ Indicator (or Control) makes a **cluster panel object** named "output cluster" whose elements are panel objects of
> the types, in order, with empty labels, stacked with 1 px between them (108 × 58 for a DBL and a String, Q3). Unverified: the order
> of Numeric Palette, Add Input and Remove Input among the rows, where Add Input puts its new row, **Add Input and Remove Input on a
> Bundle wired at the top (Add Input did nothing, Remove Input untried: here both do nothing)**, Remove Input on the last row (greyed),
> Create on an untyped input row (greyed), the unwired Bundle's Create ▸ Constant. Verified by `test/editor/bundle-unbundle.test.mjs`
> (sizes, terminals, stretching, rows, menus, Create and the run of a Cluster Constant (3, TRUE, "hi") with "yo" on row 2: `[3, true,
> "yo"]`). Code: `bundle-nodes.mjs`, `bundle-menus.mjs`, `cluster-from-type.mjs`; hooks in `diagram-view.mjs` (box, terminals, body,
> handle, menu root), `diagram-editing.mjs` (stretch, menu rows and commands, grab point) and `editor-window.mjs` (`settleEdit`).

> **Rule 144 — Unbundle, and keeping both in step with the wired cluster.** **Unbundle** is a live node (`unbundle`), 32 px wide, one
> output per element of the wired cluster on the right edge in cluster order, with a type mark at each (the mirror of Bundle's
> drawing); unwired it is 32 × 17 with two empty cells and **no output** (LabVIEW shows one output: unverified how it is drawn); it has
> no handle and cannot be resized (Q4). Its menu `context.unbundle` is the same for the body and an output row: Visible Items ▸, Help,
> Examples, Description and Tip..., |, Add Breakpoint, |, Cluster, Class, & Variant Palette ▸, [Numeric Palette ▸ on a numeric row],
> Create ▸, |, Replace ▸, |, Remove and Rewire, |, Properties; on the body Create ▸ Constant, Control and Indicator are greyed (no
> terminal under the pointer; unverified), on an output row they work as on any output and name the indicator after the element's label.
> **Both nodes follow the cluster wired to them after every change of the graph**: `settleEdit` of the editor window, through which
> `cambiarDiagrama` and `cambiarPanel` pass every edit (a wire, a deleted node or control, an element dropped into or deleted from a
> Cluster Constant, a reorder, Change to, a paste), calls `followWiredClusters` (core). Undo and redo restore graphs that were already
> settled and the settling is part of the edit, so a gesture stays one step. Verified by the editor-state tests of the same file
> (dropping an element into the constant adds a last row to both; deleting the first leaves each wire on its index, broken against the
> Boolean) and by a check that `settleEdit` calls it. Unverified: what LabVIEW does with the wires of rows that vanish.

## The Formula Node

> **Rule 145 — The Formula Node (DT-152).** Placed as a structure is, by its rectangle or by a click, 48 × 48 at least. **The text:** one click inside puts the caret there; Enter starts a line, Tab writes
> nothing, Escape neither ends nor undoes, Numpad Enter or a press outside ends, and the whole edit is one step of undo. **The terminals:** Add Input and Add Output put one where the border was clicked, its
> name being typed; a double click types it again; a drag slides it along the border and to any side, still wired; Change to Output or Input leaves it in place and breaks its wire. A wire starts just outside
> the box and ends anywhere on it. Create ▸ Control and Indicator label theirs "input variable" and "output variable". A fault of the text breaks the Run arrow, and the Error List gives its line with
> a # where it is.

## Array nodes that grow

> **Rule 146 — Growing by rows (DT-154).** Reshape Array grows by sizes, Interleave 1D Arrays by inputs and Decimate 1D Array by outputs, 8 px each: by their handles, or with Add and Remove on a row's menu, which act under
> the row clicked and on it. The wires go with their rows. Remove is greyed on the only row; Add Dimension on a second one says that Solder has two dimensions at most. Array To Cluster has Cluster Size...

> **Rule 147 — The middle of a node is for moving it.** The terminals of a side take at most 36 % of the node's width, wherever LabVIEW has them measured, and one at the top or the bottom 8 px; the rest is what is grabbed. Match Regular
> Expression grows by submatches, 8 px each, by its handles (DT-156).

> **Rule 149 — The Error Ring (DT-159).** A box with its code and text, at most 255 px wide, 22 high and 8 more for each input. Its arrow or a double click open Select Error.

> **Rule 148 — Time stamps on the panel (DT-158).** Two lines, the time with milliseconds and the date, in the order of the system; 0 shows `00:00:00,000` and `DD/MM/YY`. Typing a time, a date or both changes what is
> typed and leaves the rest, and a text that is neither changes nothing. A control has its arrows and, to its right, the button of its calendar.

## The references to OVIs

> **Rule 150 — Static OVI Reference, Open OVI Reference, Close Reference and Call By Reference (DT-181).** Measured in `labview-captures/reports/2026-12-31-ovi-references.md`, part 1; tests: `test/editor/ovi-reference-nodes.test.mjs`.
> **Linking:** Browse for Path... on a static reference opens the file dialog and links it to the OVI chosen; a type definition, a polymorphic OVI and a global are refused. Strictly Typed OVI Reference, a check mark, puts the OVI's connector in the
> type and an orange star on the node. Both are one step of undo. Linked to nothing it shows a "?", breaks the OVI, and its Strictly Typed and Open Front Panel are greyed. **Adapting:** a Call By Reference takes the connector of the strict reference
> wired to it as the edit is settled (rule 144), and keeps it when the wire goes or brings one that is not strict, whose wire is broken. When the connector changes, a wire stays on its cell of the pane, if there is a terminal of the same direction
> there; if not, it is left broken with a loose end (**unverified**: LabVIEW's was not measured). **On the panel**, the refnum of an OVI is a page with the connector pane of a strict one, or with an icon.
> **Start and Wait On Asynchronous Call (DT-182)**, measured in `2026-12-31-asynchronous-calls.md`, part 1, adapt in the same way: Start has the connector's inputs and Wait its outputs. Timeout..., only in Wait's menu, asks for the milliseconds it
> waits; −1, the first one, is for ever, and a lower one becomes −1. Neither the node nor its help shows it. Tests: `test/editor/asynchronous-call-nodes.test.mjs`.
> **Unverified:** the menu of Close Reference (Open OVI Reference's), how the nodes hang from the cursor, what Create ▸ Constant makes (a refnum constant of the same type), and the wire's end at a cell of the middle columns.

> **Rule 184 — Invoke Node (DT-184).** Measured in `labview-captures/reports/2026-12-31-invoke-node-look.md`; tests: `test/editor/invoke-node.test.mjs`.
> **Making one:** from the palette it is of the class App with no method; Create ▸ Invoke Node ▸ a method, on a panel object or its terminal, makes one linked to it; Create ▸ Method for OVI Class ▸, on a Static OVI Reference, This OVI or another node, one
> with an unwired reference. **Its class** is that of the reference wired to it, taken as the edit is settled (rule 144), and stays when the wire goes; with nothing wired, Select Class ▸ VI Server ▸ (Application and OVI) and Link to ▸ Pane ▸ change it.
> **Select Method ▸** has LabVIEW's list for an OVI, and for a control what every one has and what a string, an array and a Listbox add. The method in use is ticked. One that does not run is greyed and says why; Reinitialize To Default runs linked to
> the control, not by a reference to it. **Menus:** the header and the method's row have the node's; a parameter's terminal is the half of its row at its side, and only there are the palette of its type and Constant, Control and Indicator.
> Create SubOVI is refused with a linked node whose control stays outside.
> **Ours, not measured:** with another method, a wire stays on the terminal of the same name, and the others are left broken with a loose end; a method that the new class has not is let go; a node linked by Link to ▸ gets Reinitialize To Default at once; the
> node hangs from the cursor by its middle, and from the panel's menu it lands beside the terminal. **Unverified:** the methods of the application (none listed), of the graphs, a Multicolumn Listbox and a Table (only what every control has).

## The lists and the table

> **Rule 186 — Listbox, Multicolumn Listbox and Table (DT-186).** Measured in `labview-captures/reports/2026-12-31-panel-lists.md`; tests: `test/editor/list-panel.test.mjs`.
> **While editing**, a press on an item, a header or a cell of a control not yet selected types in it, a double click takes all its text, and Escape leaves it as it was. Return takes the text and goes on in the cell below, or from a column header in the next one;
> Shift+Return, in a listbox, puts an empty item in there first; the numeric keypad's Enter takes the text and selects the object. Text past the last row or column makes it, with empty ones between. The arrows of a bar go one row or column. A divider widens its column,
> to the pixel. **While it runs**, a press selects in a listbox at once: in the modes of one item that row, with Ctrl none in "0 or 1 Item"; in those of several that row alone, with Ctrl one more or one less, with Shift the rows from the last press without it. Rows come in
> their order. A disabled item is not selected, and a press past the last item clears the selection where the mode lets it. Then the arrows, Home, End and the pages move the selection, with Shift a range; Ctrl moves alone, and the space bar adds the row; letters find the item that begins so; Escape and Tab
> leave the list. In a Table a press types in the cell, never in a header, and the value changes when the text is taken; Tab and Shift+Tab go beside. The wheel goes three rows a notch.

> **Rule 187 — Tree (DT-187).** Measured in `labview-captures/reports/2026-12-31-tree-look.md` and `-tree-operation.md`; tests: `test/editor/tree-panel.test.mjs`. What rule 186 says of the lists holds but for this.
> **While editing**, a press on the symbol opens or closes its item, one left of the text makes the item the value, and any other types. The text typed becomes the item's tag, with "_1" when another has it. Shift+Return puts a new item after the one typed, always at the
> root. The menu's Delete Item takes the children too; Outdent Item takes the siblings that follow as children, and is greyed for a Child-Only item that has them; Close All Items closes the ones with nothing inside too.
> **While it runs**, a disabled item takes the keys and clears the selection, but in the modes that need one. The items selected come in the order they were selected in, and with Limit Multiselect to Siblings, a new one's, only those inside the same item go together: a
> press with Ctrl on another moves the keys, and where the next range starts. Without Allow Selection of Parent Items only Child-Only items are selected. A double click opens or closes an item with children. Right opens it, or goes to its first child; Left closes it, or
> goes to its parent; + and - open and close. A page goes to the edge of the view and then a page on, past what cannot be selected. The space bar adds the item where several can be. Escape does nothing; Tab leaves. An item hidden stays selected.
> **Ours:** all is done as the button is pressed, where LabVIEW waits for the release to take an item away with Ctrl or to leave one of several.

## The Tab Control

> **Rule 188 — The Tab Control (DT-188).** Measured in `labview-captures/reports/2026-12-31-tab-control.md`; tests: `test/editor/tab-control.test.mjs`.
> An object let go with the mouse over a page is on that page, and let go outside it is on the panel; its terminal and its wires do not change. Only what is on the page shown is drawn, selected or pressed. A press on a tab shows its page and selects nothing; a
> double click types its name, which no other page may have. The page's inside answers as the free panel, and its edge as the object. The rows of the menu that add, copy or take away a page are for the page shown. Moving, copying or deleting the Tab Control
> takes what is on all its pages; resizing it moves none of it. While the OVI runs, a press on a tab of a control changes the page, and one on an indicator does nothing.
