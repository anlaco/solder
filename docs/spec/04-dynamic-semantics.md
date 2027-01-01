# 04 — Dynamic semantics

> Status: **DRAFT** — pending review
> Normative. Defines what an OVI **does** when it runs.
> Requires [`03-static-semantics.md`](03-static-semantics.md).

## 1. Execution model

Solder runs by **dataflow**:

> **Rule 11.** A node runs when **all** its input ports have a value, and not
> before. When it finishes, its output ports have a value.

An input port has a value if it has a *wire* whose source has already run, or
if the catalog declares a default value for it and it has no wire.

Everything else follows from this: there is no statement order, only dependencies.

Verified in LabVIEW 2026 Q3 (`labview-captures/run/`, DT-040):

> **Rule 11b.** An indicator is written **when its terminal runs**, and the
> panel shows it at that moment, with the OVI still running; not at the end.

> **Rule 11c.** A control is read **when its terminal runs**. One with
> nothing before it —outside a loop— is read when the OVI starts: changing it
> afterwards does not count. Inside a loop, it is read on every iteration.

> **Rule 11d.** A Run does not clear the indicators: they keep the value from the
> previous Run until another one is written to them.

## 2. The block catalog

The authority is [`../schema/blocks.json`](../schema/blocks.json): 42 specified
blocks, 2 declared but not implemented and 1 retired.

It was extracted by **running** the registry of the Red implementation, not by
transcribing it. Each block declares its category, input and output ports with
their types and order, default values, and the `side-effect`,
`blocking`, `dynamic-ports` and `capability` marks.

## 3. Differences from the Red registry

*(informative, but every line is a deliberate change)*

### 3.1 Normalized port names

Four ports had names that followed no convention:

| Block | Before | Now | Reason |
|-------|--------|-----|--------|
| `cluster-control` | `out` | `result` | All simple outputs are called `result` |
| `cluster-indicator` | `in` | `value` | All indicators receive through `value` |
| `unbundle` | `cluster-in` | `value` | Same |
| `waveform-graph` | `array` | `value` | Same |

Changing them now is free —the corpus is being rewritten anyway— and saves
having to remember each one separately.

### 3.2 `iter` disappears

It was a pseudo-block whose only output was the iteration counter. It is replaced
by the terminal `estructura.i`, which does not need to exist as a node. It also
removes the negative pseudo-identifiers that referenced it.

### 3.3 Blocks that gain type variables

`build-array`, `index-array`, `array-size`, `array-subset`, `arr-indicator`,
`arr-const` and `arr-control` are now declared with type variables, according to
[`03-static-semantics.md`](03-static-semantics.md) §3.6.

### 3.4 Blocks declared but not implemented

`waveform-chart` and `waveform-graph` appear in a separate section. **Their
semantics are not specified**, because they have none: they declare no emission
and the compiler generates an empty canvas for them that is never updated, even
though they are marked as completed. See [`../whitelist.md`](../reference/history/whitelist.md) §9.

## 4. Execution order

### 4.1 It is deliberately unspecified

> **Rule 12.** The relative order of two nodes **with no data dependency between
> them** is unspecified. An implementation **MAY** run them in any order, and
> **MAY** change it between runs or between versions.

This is what LabVIEW does, and it is what allows optimization and parallelization.

> **Rule 12b.** Two nodes with no data dependency between them **run at the same
> time** when either takes a while: a 1000 ms Wait and a 2000 ms one on different
> branches finish at 1 s and 2 s, and the OVI at 2 s; a loop keeps spinning
> meanwhile. What does not depend on anything slow runs at the start.

> **Verifiable consequence.** Since the order does not depend on position on the
> canvas, **moving a node cannot change the result**. Together with the
> presentation invariant of [`02-syntax.md`](02-syntax.md) §2, this is checked by
> compiling the same OVI with different `layout`s and comparing the modules.

### 4.2 When order does matter: side effects

Rule 12 is harmless for pure blocks. It is **not** for those carrying the
`side-effect` mark: two `display`s, or two writes to an instrument, produce
different results depending on the order.

> **Rule 13.** To force an order between nodes with side effects, an explicit
> data dependency **MUST** be used or, as in LabVIEW, a sequence structure
> (Flat or Stacked Sequence, M4). *(Amended on 2026-10-01: it said that Solder
> would have no sequences; LabVIEW has them and they are cloned.)*

The hardware blocks are already designed for that: `tcp-write` receives
`connection-in` and returns `connection-out` precisely so that they can be chained.

```
tcp-open → tcp-write → tcp-write → tcp-read → tcp-close
           (the chained refnum imposes the order)
```

> ⚠️ **`display` has no way to be chained.** Two `display`s in the same
> diagram have an indeterminate order and there is no way to fix it. It is a real
> inherited limitation; it is noted in §9.

### 4.3 The refnum must be a true value

> **Rule 14.** A *refnum* **MUST** identify the specific resource that the
> operation that produced it opened. Two `tcp-open`s in the same diagram **MUST**
> give two independent connections.

*(In the Red implementation this was false: `tcp` was a global singleton,
`_tcp-read-helper` received the connection and **ignored it**, and two `tcp-open`s
silently shared a socket. The refnum chaining of Issue #19 was decorative. See
[`../whitelist.md`](../reference/history/whitelist.md) §6.1. The host's resource
table fixes it at the root.)*

## 5. Structures

### 5.1 While Loop

1. The input tunnels are evaluated **once**, before the first iteration.
2. The shift registers take their `init` value.
3. Each iteration: the body runs; `estructura.i` is 0 on the first one.
4. At the end of the iteration `condition` is evaluated. If it is **true**, the
   loop **ends**.
5. The output tunnels and `estructura.sr` deliver the value from the last
   iteration.

> **Rule 15.** The body runs **at least once**: the condition is checked at the
> end. It is a `do…until`, not a `while`.

*(It matches LabVIEW and the Red implementation, which emits `until [...]`.)*

### 5.2 For Loop

Same, except that `count` is evaluated **once before starting** and determines the
number of iterations.

> **Rule 16.** If `count` is zero or negative, the body **MUST NOT** run
> at all. The output tunnels then deliver the default value of their
> type and the shift registers, the initial one. *(Verified in LabVIEW 2026 Q3 on
> 2026-10-01: N = 0 and N = -1 with a scalar output tunnel give 0; the
> shift registers, unverified.)*

> **Rule 16b.** A loop **yields** while it spins: every few milliseconds it lets
> the other branches, the panel and Abort run, even if its body waits for nothing
> (DT-041). The indicators inside are painted live; a control inside is
> read on every iteration. The iteration terminal is an I32 that does not go past 2³¹ − 1.

### 5.3 Case Structure

1. `selector` is evaluated.
2. **Exactly one** frame runs: the first whose `match` contains the value,
   or the `default` frame if none contains it.
3. The frames not chosen **MUST NOT** run, not even their side
   effects.

> **Rule 17.** Every output tunnel of a case structure **MUST** receive a
> value in **all** frames, unless it has **Use Default If Unwired**: a
> frame that does not wire it then gives the default value of its type. Without
> that option, a frame that does not assign it is a compile error. *(Amended on
> 2026-10-01: LabVIEW has that option.)*

> **Rule 17b.** The selector is a boolean, an integer, an enum or a string (Rule 17d); a decimal is rounded
> to the nearest integer, to even on a tie (2.5 → 2). A numeric selector
> needs a Default frame; a boolean one, its True and False frames. A value cannot
> be in two frames, a range counting for every value it holds; a fraction is not a value
> of a frame. *(Verified in LabVIEW 2026 Q3 on 2026-10-01: a DBL at the selector is
> coerced to an integer with 2.5 → frame 2, 1.5 → 2 and 0.5 → 0. The rest measured on 2026-12-24,
> `labview-captures/reports/2026-12-24-case-wide-selectors.md`; tests in `test/core/hand-written-files.test.mjs`.)*
>
> An integer selector is compared in its own type, with all its bits and its sign: 4294967301 in an I64 is not `5`,
> and `0..` takes every U32. A value or a bound that the type does not hold (`-1` for a U32) breaks the OVI: "Selector
> values have wrong type". *(Same report and tests. Unverified: selectors of 8 and 16 bits, and a range that fits only in part.)*

*(Without this rule, the output value would depend on which frame ran, and might
not exist. LabVIEW requires the same.)*

> **Rule 17d — String selector.** A frame matches a string that is equal to one of
> its values byte for byte: case and spaces count (`"abc"` does not take `"ABC"` or
> `"abc "`). With **Case Insensitive Match** on, ASCII case is ignored and nothing
> else (`"aBc"` matches `"abc"`, `"abc "` still does not). The empty string is a
> value of its own, written `""`. A range `"a".."c"` takes the strings from `"a"`
> **included** to `"c"` **excluded**, in byte order (`"bzz"` yes; `"c"`, `"ca"` and
> `"B"` no), unlike an integer range, which includes both ends. A string selector
> needs a Default frame; a frame with no value, or a value in two frames, breaks
> the OVI. Frames keep the order they were given. *(Measured in LabVIEW 2026 Q3 on
> 2026-10-10, `labview-captures/reports/2026-10-10-string-case.md`; tests "a string
> case …" in `test/core/structures.test.mjs`. Unverified: case folding of non-ASCII
> letters, a range under Case Insensitive Match, open string ranges.)*

> **Rule 17e — Enum selector.** Frames are named by the enum's items, quoted
> (`"Init"`), and stored by item **name** (DT-049: a number typed in the selector
> resolves to that item's name). A frame for every item makes the Default frame
> unnecessary; an item with no frame and no Default breaks the OVI ("no case for
> some selector values"). A range of items includes both ends (`"Heat".."Done"` takes
> Heat and Done), as an integer range does. There is no Case Insensitive Match. A frame
> whose name no longer names an item — the stale name left by deleting the item in Edit
> Items — breaks the Case, not the wire, with "Case Structure: Selector values have wrong
> type"; renaming an item in Edit Items renames it in the frames of the Cases the enum
> feeds, through tunnels, shift registers and Case output tunnels.
> *(Measured in LabVIEW 2026 Q3 on 2026-10-10,
> `labview-captures/reports/2026-10-10-enum-case.md`, and on 2026-10-14,
> `labview-captures/reports/2026-10-14-enum-edit-items.md` (question 7); tests "an enum
> case …" in `test/core/structures.test.mjs` and the enum ones in
> `test/core/enum-items.test.mjs`. Unverified: an enum with "Allow undefined values";
> whether a rename travels through a function that computes (here it does not).)*

### 5.3b Flat and Stacked Sequence

> **Rule 17f — Event structure.** An event structure waits for the next event that one of its cases handles, or for
> its timeout, and runs that case; every case but that one does nothing ([DT-146](../design/05-decisions.md#dt-146)).
> Its events come out in the order they happened, whatever control they come from; none is merged with another or lost,
> and each carries the value the control had just before (OldVal), its new value and the time it happened. Every
> structure that handles an event gets it, in a queue of its own that counts from the start of the Run; no event
> reaches the next Run. An event's `limit` keeps, of those that wait, only that many, the newest.
>
> **Rule 17g — What is a Value Change.** What the operator does to a control, and a Property Node's Value (Signaling),
> even when the value stays the same. A local variable, Value, and a latch going back to FALSE when it is read change
> the value with no event. Value (Signaling) on a Boolean with a latch is error 1193.
>
> **Rule 17h — Timeout.** Its milliseconds count from zero each time the structure is reached: 0 runs the Timeout case
> at once when no event waits, and a negative number (the default is −1) waits for ever. An event that arrives as the
> time runs out is not lost: it waits for the next time.
>
> **Rule 17i — Locking the panel.** From an event with `lock` until its case ends in every structure that handles it,
> nothing the operator does is applied. It is applied afterwards, in order and one at a time, and its time is that
> moment. Abort never waits.
>
> **Rule 17j — A broken event structure.** A case with no event or whose control is gone, an event in two cases, a filter
> event beside one that is not, or a timeout wired that no case handles **MUST** break the VI. An output tunnel gives its
> type's default from a case that does not wire it, unless it is told not to (Rule 17).
>
> **Rule 17k — The mouse and the keyboard.** Their events come in one order with the changes of the controls, each before
> what the same press or key does to a value. The pane gets the presses, releases and moves over a control too, before the
> control; the wheel, after it. A release goes to what is under the pointer then. The OVI gets every key, and then the
> control being typed into, if any. Coords are the panel's, wherever it is scrolled to. A Mouse Move that locks the panel
> gives, of the moves made meanwhile, only the newest.
>
> **Rule 17l — Closing the window.** When the operator closes the window of an OVI that runs and some case handles Panel
> Close?, the window waits. The structures that handle it are asked one after another; a case that gives TRUE to Discard?
> keeps the window and ends the question, and when the last one ends without it (FALSE or unwired) the window closes and the
> OVI is aborted. Panel Close? always locks the panel. While any event locks the panel the window waits as well, handled or
> not. If no structure can answer any more, the window stays while the OVI runs. Abort raises no event.
>
> Rules 17f to 17l were measured in LabVIEW 2026 Q3 for Linux on 2026-12-22 and are checked by
> `test/core/event-structure.test.mjs`, `test/editor/operator-events.test.mjs` and `test/editor/close-question.test.mjs`.
>
> **Rule 17c.** The frames of a sequence run in order, each one when the previous
> one finishes, and a frame only passes data to the ones after it. In a **Flat
> Sequence**, what leaves a frame leaves **when that frame finishes** (verified in
> LabVIEW 2026 Q3); in a **Stacked Sequence**, when the last one finishes (NI
> help).

### 5.3c Diagram Disable and Conditional Disable

> **Rule 19b bis — Disable structures (DT-150).** Only one frame is compiled: the enabled one of a Diagram Disable; in a Conditional Disable, the first whose conditions
> hold, or its Default, which it **MUST** have. The others neither run nor break the OVI, whatever they hold. The structure is a node: its frame starts when all its
> inputs are there, and its outputs are given when the frame ends. An output tunnel that the active frame does not wire gives the default of its type while Use Default If
> Unwired is ticked, as it is when made. A control or an indicator in another frame keeps its value on the panel. With no enabled frame, or a frame with no condition, the OVI is
> broken. Measured in LabVIEW 2026 Q3 for Linux (`labview-captures/reports/2026-12-24-disable-structures.md`); tested in `test/core/disable-structures.test.mjs`.

### 5.3d Formula Node

> **Rule 19b ter — The Formula Node's language (DT-152).** C's statements (`if`, `for`, `while`, `do`, `switch`, `break`, `continue`, blocks) and operators, plus `**`, with these differences,
> all measured (`test/fixtures/formula-node/labview-language.json` holds the 670 formulas and their results):
>
> - Every expression is computed in DBL; `/` is never an integer division. Stored in an integer variable, an expression made of integers alone wraps and any other is rounded to
>   even and stops at the ends; a declaration's initial value always stops.
> - `&&` and `||` compute both sides. `^` is the exclusive or. Shifts are of 32 bits. `%` has the sign of the dividend.
> - Indices, shifts and bit operators take integer expressions only. Out of its range an element reads 0 and is not written.
> - Types: `float`, `float32`, `float64`, `int`, `int8`, `int16`, `int32`, `uInt8`, `uInt16`, `uInt32`. Sizes of arrays and `case` labels are literal. There are no initial values for arrays, no
>   declaration in a `for`, no empty block, and the last statement needs its semicolon.
> - An input is a variable with the type wired to it; an output has its variable's declared type, or DBL, and is 0 if nothing is assigned. Scalars and output arrays start again at
>   each execution; the other arrays keep their elements while the OVI is loaded.

### 5.4 Shift registers and tunnels

| Element | When it is read | When it is written |
|---------|-----------------|--------------------|
| `in` tunnel | Once, before the first iteration | — |
| `out` tunnel | — | At the end of each iteration; the last one's value stays |
| `sr.left` | At the start of each iteration | — |
| `sr.right` | — | At the end of each iteration |
| `estructura.sr` | After the loop ends | — |

> **Rule 19c — Uninitialized shift register.** A shift register whose initial value is not wired starts
> each execution of its loop with the value it held when the loop last ended (the type's default the first
> time), and keeps it while the OVI stays loaded: this is LabVIEW's functional global variable (NI, *Reentrancy*;
> measured with a subOVI in `labview-captures/subvi/functional-global-*`). Tested in `test/core/subovis.test.mjs`.

> **Rule 19c bis — Stacked shift register (DT-149).** The left terminal may have several elements: the top one gives the
> value of one turn ago, the next of two, and so on. Each has its own initial value; after a loop that ran no turn the
> register gives the top one's. **All of them or none** are initialized: a mix breaks the OVI. With none, every element
> keeps its value between executions of the loop. Measured in LabVIEW 2026 Q3
> (`labview-captures/reports/2026-12-24-stacked-shift-registers.md`), tested in `test/core/stacked-shift-registers.test.mjs`.

### 5.5 SubOVIs (DT-045, 2026-10-03)

A `subvi` node calls another OVI; its ports are the connector of that OVI (spec/03 Rule 4). Measured in LabVIEW
2026 Q3 (`labview-captures/subvi/`) and tested in `test/core/subovis.test.mjs`:

> **Rule 19d — SubOVI calls.**
>
> - The node runs when all its wired inputs have arrived and gives all its outputs when the subOVI has finished.
> - An unwired input takes the default value of the subOVI's control (`x` with default 5 and `y` = 3 gives 8).
> - An unwired **Required** input breaks the caller; outputs cannot be Required. A new terminal is Recommended.
> - An OVI is **non-reentrant** by default: all its callers share one data space, its state survives between
>   calls and between Runs while the hierarchy stays loaded (two calls to a counter give 1 and 2, and the next
>   Run 3 and 4), and simultaneous calls wait for each other. With **preallocated clones**, each call site has
>   its own data space (1 and 1, then 2 and 2). With **shared clones**, each call takes a clone that nobody is in, the
>   last one released, with the state it was left in, or a new one (two calls in a row to a counter give 1 and 2,
>   and the next Run 3 and 4, but two at once may give 1 and 1): DT-180, `test/core/shared-clones.test.mjs`.
> - **Recursion**, direct or mutual, runs when no OVI of the cycle of calls is non-reentrant and at least one has
>   shared clones; the others may be preallocated clones. Any other cycle is an error.
> - Unverified: the timing of two parallel calls to a non-reentrant subOVI that waits (the capture compared their
>   timer values, 1000 ms apart, not the total time); here they take turns, as NI documents.

> **Rule 19e — References to OVIs** (DT-181, `test/core/ovi-references.test.mjs`).
>
> - Call By Reference runs as a subOVI's call does. With an error in, or when its reference names nothing (1026), it makes no call and its outputs are their types' defaults.
> - References to a non-reentrant OVI share its data space with every other call to it. Each reference to a reentrant one has its own, new in each Run.
> - A reference closed names nothing. A static one cannot be closed, and closing it is no error.
> - Only an OVI of the program can be opened: one that it calls, that a Static OVI Reference is linked to, or that a Path Constant wired to Open OVI Reference names. Any other path is error 7, and any other name 1004.
> - Two calls at once by one reference take turns (measured). One that would wait for itself is error 1000 here; LabVIEW stops the program with a dialog, error 1042.

> **Rule 19f — Asynchronous calls** (DT-182, `test/core/asynchronous-calls.test.mjs`).
>
> - Start Asynchronous Call starts the OVI of a reference opened with option 0x80 (call and forget) or 0x100 (call and collect) and goes on at once. The calls of one reference take turns, unless it was opened with 0x40 too: then each runs at once, in a clone of its own.
> - Wait On Asynchronous Call gives the outputs of a call that has ended, the first to end first, or waits for one; with a timeout, error 123 when none ends in time.
> - The Run ends when the top-level OVI and every forgotten call have ended. A call to be collected stops with the Run.
> - Closing the reference lets go of its waits, error 1039. A call to be collected that has not begun is not made; a forgotten one is.

> **Rule 19g — The Invoke Node** (DT-184, `test/core/invoke-node.test.mjs`).
> Run OVI runs an OVI with what its controls hold, and waits for it unless Wait Until Done is false; it is error 1000 when it runs already or a diagram of the program calls it. Control Value:Set and Get find a control
> or an indicator by its label (error 1) and convert the value as Variant To Data (error 91). With Auto Dispose Ref the reference is closed when the run ends. An error in does nothing and passes.
> A Tree's methods (DT-187, `test/core/tree-control.test.mjs`) act on the Tree the node is linked to or on the one of its reference; one that fails changes nothing and gives nothing. A parameter with nothing wired is 0, FALSE or nothing.

> **Rule 19h — User events and registrations** (DT-185, `test/core/dynamic-events.test.mjs`).
> Register For Events gives a registration, which keeps every event of its sources from then on, also while no structure waits. An Event Structure with a registration wired takes the oldest of its own events and the registration's,
> and before them those of high priority. An event that no case handles is lost and does not touch the timeout. Each event of one registration goes to one structure, the one that has waited longest.
> Registered again, a source that stays keeps what it had brought, one that changes loses it, and a row with nothing wired is as it was. Nothing of a Run reaches the next.
> - Generate User Event on an event that does not exist is error 1, and with nobody registered is none. Destroy is never an error, and what was already sent arrives.
> - Unregister For Events loses what was waiting; a second time it is error 1, and on Not A Refnum 1055. Flush Event Queue on a registration that is not there is 1055, and asked for a structure's events outside of a case, 1088.
> - With an error in, Create, Generate and Register do nothing; Destroy, Unregister and Flush act and pass it on.

> **Rule 19i — Abort OVI** (DT-189, `test/core/abort-ovi.test.mjs`).
> It stops what Run OVI runs, by any reference to it, with all it calls and what it runs and waits for; or the program, when that is what the reference names. The rest goes on. The run has ended when the node gives its outputs, its indicators keep what they had, and it can be run again.
> - Who waited in Run OVI has error 1039. An OVI that is idle, or only called by another, is error 1000. With an error in, nothing is stopped.
> - A clump of the run goes no further than the step it is in; a node that waits is not let end, but for one that waits for something outside (a dialog, a file, an instrument).

## 6. Observable behavior in the edge cases

This section exists because **the golden corpus compares displayed values**, and
these differences change those values.

### 6.1 Number format

> **Rule 18.** The conversion of a number to a string when displaying an
> indicator **MUST** produce the same text on every platform and with any
> regional setting. The decimal separator **MUST** be the point.

*(Two concrete reasons. One: Red produces `"1.0"` for the number 1.0 while
Rust's default formatting produces `"1"` — if it is not fixed, half the golden
corpus fails over a formatting difference. Two: GTK-004 documents that the current
floating-point arithmetic **depends on the regional setting** without
`LC_ALL=C`, so the inherited oracle has an undeclared environment dependency.)*

**Pending:** fix the exact format —how many decimals, scientific notation from
what magnitude— as part of `07-parity.md`.

### 6.2 Arithmetic

> **Rule 19.** Numeric arithmetic is IEEE 754 double precision. Division by
> zero **MUST** produce infinity or NaN per IEEE, and **MUST NOT**
> abort the run.

### 6.3 Index out of range

`index-array` with a negative index or one greater than or equal to the size.

> **PENDING DECISION.** Three options, with different consequences:
>
> 1. **Stop the OVI** with an error pointing at the node. It is what WebAssembly
>    does naturally: `array.get` out of range produces a *trap*.
> 2. **Return the default value of the type** (0, `""`, `false`). It is what
>    LabVIEW does.
> 3. **Make it undefined behavior.** Discarded: a language is not specified
>    with deliberate holes.
>
> The Red implementation did `pick`, which returns `none` out of range, and the
> next operation failed with a Red error — that is, something like (1)
> but by accident and with a useless message.
>
> **Recommendation: (1)**, with a message that names the node and the index. An
> index out of range is almost always a program error, and (2) hides it.

### 6.3b One-dimensional array functions (M6, 2026-10-02)

A one-dimensional array is a `[n][padding][elements]` block in its node's cell (DT-042 d). These functions
only work with fixed-size elements (numbers and booleans); with strings or clusters, a compile error.

> **Rule 21h — Edge cases of the array functions.** Measured in LabVIEW 2026 Q3 with `[0, 1, 2]`
> (`labview-captures/array/res-*.png` and `res2-*.png`):
>
> - **Index Array:** a negative index or one ≥ n gives the element's default value (`-1` and `3` give 0).
> - **Array Subset:** a negative `index` counts as 0 (`(-1, 2)` gives `[0, 1]`); with `index` ≥ n, empty; `length` is clamped
>   to what remains, and negative gives empty; with `length` unwired, the rest (`index 1` gives `[1, 2]`).
> - **Replace Array Subset:** with a negative `index` or ≥ n, the array comes out the same; a piece that goes past the end is trimmed,
>   the array does not grow (`[7, 8, 9]` at 2 gives `[0, 1, 7]`).
> - **Insert Into Array:** `index` in [0, n]: at n it is appended at the end; negative or > n, the array comes out the same. With
>   `index` unwired, it is appended at the end.
> - **Delete From Array:** with a negative `index` or ≥ n, the array comes out the same and `deleted portion` is empty; `length` is clamped
>   to what remains (`(1, 7)` gives `[0]` and `[1, 2]`) and negative removes nothing. With `index` unwired, it removes the last
>   `length`.
> - **Array Max & Min:** the first one on a tie; NaNs do not count (`[NaN, 1, 3]` gives 3 at 2 and 1 at 1); an empty
>   array gives 0 and the indices at −1, also for DBL. Unverified: an array of only NaNs (here, 0 and −1).
> - **Search 1D Array:** a negative `start index` counts as 0; ≥ n, −1.
> - **Rotate 1D Array:** with positive `n` moves the last `n` to the front; negative, the opposite (`-1` gives `[1, 2, 0]`);
>   `n` is taken modulo the size (`4` is like `1`).
> - **Split 1D Array:** `index` is clamped to [0, n] (`-1` gives `[]` and everything; `7`, everything and `[]`).
> - **Sort 1D Array** sorts from lowest to highest; **Increment** and **Decrement Array Element** change the element at
>   `index` with the type's own wraparound. Unverified: the order of booleans (here, FALSE < TRUE) and an `index`
>   out of range in Increment/Decrement (here, nothing).
> - **Tunnels:** in a While, neither the input nor the output one is born indexed (Last Value); in a For, both are.

> **Rule 21h bis — The rest of the array functions (DT-154).** Measured in LabVIEW 2026 Q3 for Linux. Their elements are of any type; an array is compared element by element, a cluster field by field, a string by its bytes.
>
> - **Reshape Array:** the elements in their order, rows first; the default value after the last; a size of 0 or less makes every size 0.
> - **Sort 2D Array:** stable; an index out of range gives the array as it was and TRUE. **Shuffle 2D Array** moves every element, not whole rows.
> - **Interpolate 1D Array:** before the first (and with NaN) the first value, after the last the last, NaN of an empty array. **Threshold 1D Array:** from `start index`, negative as 0; a first value not under the threshold is
>   the answer; none that reaches it gives the last index; a start past the end, NaN.
> - **Interleave 1D Arrays** goes up to the shortest; **Decimate 1D Array** leaves out a last turn that is not whole.
> - **Array To Cluster:** `cluster-size` elements, 9 unless chosen, 1 to 256; default values for those missing. **Cluster To Array:** elements all of one type, or its wire breaks: an I32 and a DBL do not go together.
> - **Remove Duplicates From 1D Array** keeps the first of each, and **Search Unsorted 1D Array** finds a NaN: here NaN is NaN and −0 is 0.
> - **Search Sorted 1D Array** halves by Less?; of several alike it gives the first, but the last of all when they end the array.

**Measured in LabVIEW 2026 Q3:** the indexed tunnel is drawn with a bracket.
A one-dimensional array is a 2 px wire in the color of the element's type.

### 6.3c Two-dimensional arrays (DT-044, 2026-10-03)

A 2D array is a `[rows][columns][elements in row order]` block in its node's cell. On the panel and in a
constant its value is a list of rows; a ragged value is padded with the element's default value.

> **Rule 21i — 2D arrays.** Measured in LabVIEW 2026 Q3 with `[[1,2,3],[4,5,6]]`
> (`labview-captures/array-2d/`), tested in `test/core/arrays.test.mjs`:
>
> - **Array Size** gives a 1D array of I32, rows first: `[2, 3]`. An empty 2D constant gives `[0, 0]`; a 2D array
>   can have 0 rows and 3 columns (Initialize Array with 0 and 3 gives `[0, 3]`).
> - **Index Array** grows to one index per dimension when a 2D array is wired. With row and column it gives the element
>   (`1, 2` gives 6) and, out of range, the default value. With only the row it gives that row (`1` gives `[4, 5, 6]`);
>   with only the column, that column (`1` gives `[2, 5]`); out of range, an empty array. Unverified: with no index wired,
>   the whole array (LabVIEW shows a 2D output glyph; the value was not run).
> - **Build Array** without Concatenate Inputs: inputs of the same dimensions are stacked into one more
>   (`[1,2,3]` and `[4,5]` give `[[1,2,3],[4,5,0]]`, padded with the default value; two 2D give a 3D); a 2D and a 1D give
>   the 2D with the 1D appended as a row, the same with Concatenate Inputs. With Concatenate Inputs, two 2D arrays
>   join their rows. An input with two dimensions less breaks its wire.
> - **Initialize Array** stretched to two sizes gives rows × columns copies of the element.
> - **For Loop:** a 2D array through an indexed input tunnel gives one row per iteration, and N is its number of rows;
>   1D arrays through an indexed output tunnel make a 2D array (two nested Fors with N = 2 and 3 wiring `i + j` give
>   `[[0,1,2],[1,2,3]]`). Unverified: rows of different lengths through an output tunnel (here, padded as in Build Array).
> - **Arrays of arrays** do not exist: dropping an array into an array shell does not nest it.
> - **Number of dimensions:** LabVIEW kept Add Dimension enabled up to 34 dimensions, when the
>   capture stopped; NI documents no limit. The compiler handles up to two for now.

**Measured in LabVIEW 2026 Q3:** a 2D wire is 3 px —the type's color, white, the type's color—; a 1D one, 2 px; a scalar, 1 px.

### 6.3d Clusters by name (DT-050, 2026-10-15)

> **Rule 21l — Unbundle By Name.** Measured in LabVIEW 2026 Q3 with an Error Cluster Constant
> (`labview-captures/reports/2026-10-15-unbundle-by-name.md`), tested in `test/core/unbundle-by-name.test.mjs`:
>
> - A fresh node has one row with no name and no output. Wiring a cluster names it after the first
>   element (`status` for the error cluster); each output takes the type of the element its row names.
> - Growing the node names each new row after the one above it; past the last element, the last is
>   repeated (`status, code, source, source, source`). A row's output gives that element's value: with
>   TRUE, 42 and `abc` the rows give exactly those.
> - Select Item changes the element a row shows; its wire stays and takes the new type. Remove Element
>   takes the row and its wire (measured on the last row; on another row, the rows below move up with
>   their wires: unverified).
> - With the cluster unwired the rows keep their names, the outputs have no type and the OVI cannot run.
>   Only a cluster can be wired in: anything else is a broken wire (the reason LabVIEW gives: unverified).
> - Unverified: growing beyond five rows, shrinking by dragging, Add Element, and what LabVIEW does
>   when the source cluster changes and a row's name no longer exists (here, that output has no type
>   and its wire breaks).

### 6.4 String functions

Measured in LabVIEW 2026 Q3 by building each function with one control per input and one
indicator per output (`labview-captures/string/prueba-*.png`). The texts are bytes:
**String Length** counts bytes (`"año"` is 4) and **To Upper/Lower Case** only changes
ASCII letters.

> **Rule 21b — String Subset.** With `"abcdef"`: (offset 2, length 100) gives
> `"cdef"`; a negative offset counts as 0 (`(-1, 2)` gives `"ab"`); a negative length gives `""`
> (`(2, -1)`); with offset ≥ length, `""`; length 0, `""`. With length unwired, the
> rest.

> **Rule 21c — Replace Substring.** Replaces with `substring` the `length` bytes from
> `offset`, and `replaced substring` is what was removed. With `"abcdef"` and `"XY"`:
> (2, 2) gives `abXYef` and `cd`; (2, 0) inserts (`abXYcdef`); with an empty substring (2, 2)
> deletes (`abef`); a `length` greater than what remains replaces what remains (`(4, 100)`
> gives `abcdXY`); with a negative `offset` (`(-1, 1)`) or greater than the length the string
> stays the same and `replaced substring` is `""`. Unverified: offset equal to the
> length (here, it is appended) and negative length (here, 0).

> **Rule 21d — Search and Replace String.** Searches for `search string` from `offset`
> and replaces it with `replace string`: the first one, or all of them with `replace all?`; with
> `ignore case?` it does not distinguish case. It outputs `result string` (what comes before
> `offset` is kept), `number of replacements` and `offset past replacement`, which is
> the position **in `result string`** after the last replacement (−1 if there was none).
> With `"abcABCabc"`, `abc`→`X`: the first gives `XABCabc` (1, 1); all, `XABCX` (2, 5);
> all ignoring case, `XXX` (3, 3); `zz` changes nothing (0, −1); with
> offset 3 and ignoring case, `abcXX` (2, 5). An empty `search string` matches at
> every position, including the one at the end: with `replace all?`, 10 replacements and
> `XaXbXcXAXBXCXaXbXcX`. Not done: Regular Expression mode and `multiline?`, which
> only applies with it.

> **Rule 21e — Number To … String.** All give at least `width` characters: with
> positive `width`, padding on the left (with spaces, and with **zeros** in
> hexadecimal and octal) and, with negative, on the right. A floating-point number is
> rounded to an integer **to even on a tie** (2.5 → 2; 3.5 → 4) and saturates at I64 (and
> at the range of its type, if the control limits it); a negative hexadecimal is its
> two's complement at the width of its type (I32 −1 → `FFFFFFFF`), with A–F in uppercase.
>
> - **Fractional** (`precision` 6 if unwired): `%.{p}f` on the **exact value** of the
>   number, rounded to even on an exact tie (2.5 with precision 0 gives `2`;
>   0.0001234 with 2 gives `0.00`; 1e20 with 1 gives `100000000000000000000.0`;
>   −0.5 with 3, `-0.500`; with precision 0 there is no point).
> - **Exponential:** `d.dddE+n`, with a signed exponent and **no padding
>   zeros** (`3.141590E+0`, `1.20E-4`, `0.000E+0`, `-5E+0`, `1.00E+100`; 9.99999 with
>   2 gives `1.00E+1`).
> - **Engineering:** exponent a multiple of 3 and 1 to 3 integer digits; `precision` is
>   the decimals of the mantissa (`12.346E+3`, `120.00E-6`, `500E-3`, `10.0E+99`,
>   `100.000E+3`; 999999 with 2 gives `1.00E+6`).
> - With `use system decimal point` TRUE the separator is the system's (LabVIEW on
>   Windows in Spanish gives `3,14`); with FALSE, the point. Solder takes it from the language
>   of the window (`opciones.separador` of the runner). Outside Rule 18, which
>   fixes the point for *displaying* an indicator.

> **Rule 21f — … String To Number.** They read from `offset`: they skip leading
> blanks and stop at the first thing that is not valid; `offset past number` is where. If there is
> no number, `default` comes out and `offset past number` is the offset.
>
> - **Decimal** (`default` I32): `12abc` → 12 (2); `abc` → default (0); `  42` → 42
>   (4); `-5x` → −5; `+7` → 7; `3.9` → 3 (1); `abc12` with offset 3 → 12 (5);
>   `99999999999` → 2147483647 (saturates at the type of `default`); `1e3` → 1.
> - **Fract/Exp** (`default` DBL): `3.14abc` → 3.14 (4); `1e3` → 1000 (3); `.5` → 0.5;
>   `5.` → 5 (2); `1.5E-2` → 0.015 (6); `1.9e+2x` → 190 (6); `inf` → +Inf (3);
>   `1,5` → 1 (1): when reading, the decimal is always the point, also with `use system
>   decimal point` TRUE and the comma as the system separator.
> - Hexadecimal and Octal String To Number (`default` U32) read 0–9, A–F, a–f and 0–7: unverified
>   in LabVIEW whether they accept a prefix.

> **Rule 21g — Unverified in LabVIEW.** Trim Whitespace.vi: the order of the
> `location` values (here 0 both ends, 1 start, 2 end) and what counts
> as blank (here space, tab, CR and LF, as its help says). The
> End Of Line constant is CR LF on Windows and LF elsewhere; here, LF. Trim,
> Rotate and Reverse follow their help (`abcd` → `bcda` and `dcba`). Number To
> Decimal/Hexadecimal/Octal String receive the number as f64: an I64 or U64 of
> more than 53 bits loses precision.

### 6.5 Format Into String and Scan From String (2026-10-08)

Measured in LabVIEW 2026 Q3 by running each case (`labview-captures/format-scan/`); the engine is
`core/runtime/format-string.mjs` and every case below is a test in `test/core/format-string.test.mjs`.

> **Rule 21j — Format and scan strings.**
>
> - **Specifiers:** `%[n$][flags][width][.precision]conversion` with `d u x X o b f F e E g G p s S`, `[set]` and
>   `[^set]` (scan only), `%%`, and `%.;` / `%,;` to set the decimal separator for what follows. Without it, `%f`,
>   `%e`, `%g`, `%p` and an empty format use the **system** separator, both to format and to scan.
> - **Integers** from a real round to nearest, ties to even (`%d` of 2.5 is `2`, of −3.5 is `−4`) and saturate to
>   I64 (NaN and +Inf give the maximum). `%x %o %b` print the two's complement in the width of the input type (a
>   real goes through I64); hexadecimal is always uppercase; `#` is ignored.
> - **Reals:** `%f` 6 decimals by default with exact half-to-even rounding of the double (`%.1f` of 0.25 is
>   `0.2`); `%e` is `3.141590E+0` (exponent without padding); `%g` is fixed from 1e−4 up to 1e7 and scientific
>   outside; `%p` uses SI prefixes (`12.345600k`); NaN and infinities print `NaN`, `Inf`, `-Inf`. An integer in
>   `%f` is exact (U64 max gives `18446744073709551615.000000`).
> - **Strings and Booleans:** `%s` pads to the width and truncates to the precision; a Boolean prints `TRUE`/`FALSE`
>   with `%s` and 0/1 with numeric specifiers. An empty format prints each input in its default format (`%f`,
>   `%d`, `%s`) joined by one space. `initial string` goes first.
> - **Errors** (the output string is then empty, `initial string` included): 81 a type mismatch, 82 an unknown
>   specifier (`%c`), 83 fewer specifiers than rows, 84 more; rows count wired or not. The source is the function's
>   name with `(arg N)` when it is about an argument, then where it ran (Rule 21k).
> - **Scan:** numbers and `%s` skip leading whitespace; whitespace in the format matches any run of it; a width
>   limits the characters read; `0x` is not a hexadecimal prefix. Each output has the type of its default; an
>   integer output rounds to even and saturates (NaN gives the maximum). A failed conversion is error 85: the
>   outputs before it keep what was read and the rest their defaults; `remaining string` starts where it failed.
>   A count or type error is found before scanning. `offset past scan` counts from the beginning of the input,
>   whatever the `initial scan location`.
> - **With an error in:** nothing is done, the error passes, the result is empty and the outputs give their
>   defaults (the common rule of `error in`).
> - Not done: the time specifiers `%t` and `%T` (a run-time error says so), the Edit Format String dialog,
>   and Format Value and Scan Value as nodes (their rules are in the engine).

> **Rule 21l — Spreadsheet strings.** Array To Spreadsheet String and Spreadsheet String To Array (measured
> 2026-10-28, `labview-captures/reports/2026-10-28-spreadsheet-strings.md`; tested in `test/core/spreadsheet.test.mjs` and
> `test/core/spreadsheet-functions.test.mjs`):
> - **The array** is one or two dimensions of numbers or strings; a Boolean array breaks the wire. `format string` is
>   required on both; `delimiter` unwired or empty is a tab and is matched literally, of any length.
> - **Writing:** each element through the format, literals included (`[%.1f]` gives `[1.5]`), as Format Into String
>   formats one argument; an empty format, `%s` and a conversion LabVIEW does not know (the `,` of `%,3f`) are `%f`
>   for a number; a string is written as it is (no quoting; `%s` pads and truncates). Elements are joined by the
>   delimiter and **every row ends with the system's end of line, the last too** (CRLF on Windows; LF elsewhere is
>   **unverified**). A one-dimensional array is one row; an empty array, an empty string.
> - **Reading:** rows end at CR, LF or CRLF (one trailing end of line is dropped), fields at the delimiter, and rows
>   are padded to the widest with 0 or "". A one-dimensional type splits only at the delimiter. A number is read by the
>   first conversion: `%d` an integer prefix (`2.5` is 2), `%x` hexadecimal, any other a real after leading blanks
>   (`inf`, `nan`; `-nan` and what is not a number are 0); a decimal separator code makes every field 0. Into an integer
>   type a real rounds half to even and both saturate. A string is read as it is, whatever the format.
> - **The decimal is always the point:** LabVIEW's default (`useLocaleDecimalPt=False`) was measured; the option on is
>   **unverified**. Not done: 3D arrays (LabVIEW writes a `[p, 0, 0]` header per page).

> **Rule 21k — Where an error was raised.** The source of an error that a function raises ends with
> ` in ` and the OVIs it ran in, the OVI of the function first and each caller after it, joined by `->`:
> `Scan From String (arg 1) in Parse Reply.vi->Instrument Protocol.vi` in LabVIEW. The chain is the one
> of that call: a non-reentrant subOVI called from two places names the caller of each call. Solder names
> an OVI by its file name, so the same error reads `… in Parse Reply.ovi->Instrument Protocol.ovi`; an OVI
> never saved is `Untitled N`. *(Measured in LabVIEW 2026 Q3 on 2026-10-10, Instrument Protocol with the
> command `FOO`, `examples/README.md`; tests "the source of an error raised …" in
> `test/core/subovis.test.mjs`. Done for Format Into String and Scan From String. Unverified: the form for an
> error raised in the top-level OVI, which Solder writes `… in Top.ovi`, and the other functions that raise
> errors.)*

### 6.6 Call Library Function Node (DT-080, 2026-11-06)

> **Rule 21n — Functions of one value over arrays and clusters (DT-155).** An array gives an array, its size, dimension by dimension, that of the smallest input; a cluster gives a cluster, field by field, with the labels of the
> first; an input that is neither is the same for all. In Compare Aggregates two arrays or two clusters are compared whole: the first different pair decides and then the sizes, and with a NaN there only Not Equal? is TRUE.

> **Rule 21p — Text functions (DT-156).** Measured in LabVIEW 2026 Q3 for Linux, on bytes.
>
> - **Match Pattern:** `^` is an anchor only first and then at the offset, `$` only last; `. * + ? [ ]`, one quantifier an atom, greedy, giving back; `~` first in a class takes every other byte and `^` those that are not
>   control characters; a range goes between two digits, two small letters or two capitals; `\` and one or two capital hexadecimal digits are that byte. No match gives the whole string before it and −1, and with no anchor
>   none starts at the end. **Search and Replace Pattern** repeats it; an empty match replaces nothing and the text put is taken as it is.
> - **Match Regular Expression:** PCRE2, in UTF-8 when both strings are; an empty expression gives nothing at all; an offset outside is error −4600, a wrong expression −4600 less PCRE2's number, too many steps −4701.
> - **Scan String For Tokens:** the longest operator or delimiter; −1 is a text and −2 none left; offset past token is −1 at the end; a delimiter goes with the token before it.
> - **Delimited strings:** an empty delimiter is a Tab; one end of line at the end is dropped unless it is the delimiter.
> - **Lexical Class** and **Printable?** look at the first byte; an empty string is a control character.

> **Rule 21q — Flattened data (DT-157).** Bytes: most significant first unless `byte order` says otherwise, a size as an I32 before each string and dimension, only the outermost of which can be left out; error 74 for data
> too short and 116 for a size that cannot be. JSON: a cluster is an object by its labels; an item missing is −375006, one of another type −375005, one that does not fit −375012, a text that is not JSON −375003, and what was
> read before the fault stays. XML: LabVIEW's schema; errors 1102 to 1108 give the type's default.

> **Rule 21r — Time stamps (DT-158).** A moment in whole seconds since 1904-01-01 00:00:00 UTC and a fraction in units of 2^-64 s, split by floor. Its sums and differences carry exactly between the two; Round To Nearest takes
> a half up. A date's fields out of range roll over (31 June is 1 July), and a month, a day or a year that is none gives 0. Local time is the zone of the computer at that moment, summer time included. A clock read twice
> may go back, since somebody may set it: High Resolution Relative Seconds does not. Elapsed Time counts from the first call of each Run, or from `Set Start Time (s)`; `Reset` starts it again at that call, and the automatic
> reset, after the call that says the target was reached.

> **Rule 21s — Error handlers (DT-159).** An error at `error in` counts; else `error code`, when it is not 0, makes one with `error source`; else what came in goes on. The exception action cancels, or makes an error of, what has
> that code and, unless it is empty, that source. The dialog types show nothing (0), errors (1), errors with Stop (2), and the same with warnings (3, 4); with 1 and 2 a warning's `message` is `No Error`. Stop ends the Run.

> **Rule 21t — Run Continuously (DT-160).** A Run after another, each a new one: what a node remembers from call to call starts again, and what an OVI keeps between Runs goes on. Controls and indicators are not touched between two.

> **Rule 21m — Calling a library.** Measured in LabVIEW 2026 Q3 (`labview-captures/reports/2026-11-06-clfn-run.md`).
> The node calls its function with each parameter as C takes it: a Numeric by value, or by its address with Pointer
> to Value; an Array by its data's address; a String as a C string with its ending zero, in a buffer of at least the
> size its Minimum size parameter gives. After the call each parameter's output carries what the function left: a
> pointer's number, the array's elements, the string up to its first zero; a number by value comes out as it went
> in. An unwired Numeric goes as 0; an unwired String breaks the OVI ("Contains unwired or bad terminal"). With a path
> wired on the diagram, a library that is not found is error **7**, a file that is not a library **12** and a library
> without the function **15**, each with the source `Call Library Function Node in <OVI>` and a return value of 0;
> an empty path calls nothing and gives no error. A fault inside the library's code is error **1097** and the OVI goes
> on: in LabVIEW with Error Checking at Default or Maximum (Disabled crashes LabVIEW); in a built
> application always, because the library runs in a process of its own (DT-145 §3; `test/application/run-application.test.mjs`);
> in the editor the fault still ends the process of its Runs, and every Run with it, until they use that process too. With an error in (status TRUE) nothing is called, the return
> is 0, every output is its input and the error passes unchanged; a warning in calls the function and passes too
> (measured, `labview-captures/reports/2026-11-14-clfn-error-in.md`; `test/core/call-library-run.test.mjs`).
> An unwired number goes as 0 and an unwired array as an empty one (seen: NI's DAQmx Read (Analog 1D DBL …) leaves its
> array unwired and runs); an unwired string or Adapt to Type breaks the OVI (measured).
> **Unverified:** a library named in the dialog that cannot load, which breaks the OVI in
> LabVIEW and is a run-time error 7 in Solder until the editor checks it.

## 7. Blocking operations

The blocks marked `blocking` —today only `tcp-read`— can take seconds.

> **Rule 20.** A blocking operation **MUST NOT** freeze the interface. The
> user **MUST** be able to stop the run while a blocking operation
> is in progress.

> **Rule 20b.** Every block marked `blocking` **MUST** be implemented in a
> **cancelable** way: in bounded slices that periodically check whether a stop
> has been requested, instead of an indivisible wait. With a real socket, that is
> a short timeout and retry, not a 60 s timeout.

> **Rule 20c.** The execution of an OVI **MUST NOT** happen on the interface
> thread.

### 7.1 Verified — probe T8

The three rules above are not wishes: they were checked by measuring. The spike,
`spikes/t8-blocking-io/` (removed on 2026-12-26, since its old wasmtime had known faults; it is in the history, at `e8bcce5b`), simulates a 3 s `tcp_read` against an instrument
that does not respond and measures the duration of the worst frame of a 60 fps loop.

| Case | Worst frame | Stop takes | Result |
|------|-------------|------------|--------|
| **a** — OVI on the interface thread, Stop by *epoch* | — | **never** | The read runs the full 3000 ms. **Epoch does NOT interrupt a host call** |
| **b** — OVI on a worker thread, non-cancelable import | **16 ms** | never | The interface stays alive, but the operation cannot be aborted |
| **c** — OVI on a worker thread, **cancelable import** | **16 ms** | **301 ms** of 3000 | Interface alive **and** Stop effective |
| **d** — infinite loop in the compiled module, Stop by *epoch* | — | 200 ms | Aborted. **Epoch is still needed** |

**Conclusions, and there are three:**

1. **The model proposed by the previous plan was incorrect.** It said that "the
   host calls `tick()` from the frame loop": that is exactly
   case (a), and it freezes the interface for the whole wait.
2. **Two different mechanisms are needed, not one.** *Epoch* for the loops of the
   compiled module (case d), and cooperative cancellation for the calls to the
   host (case c). Neither covers the other's ground.
3. **`async_support` or wasmtime fibers are not needed.** A worker thread
   with cancelable imports is enough, and it is much simpler. It was the solution that
   was feared and it is not needed.

*(The problem was already identified in the project: `roadmap-9-10.md` (from the Red era, outside this repository)
§4.2, "Timeout and non-blocking I/O operations", **HIGH PRIORITY**, never
carried out, and its proposed solution relied on DT-027, which turned out to be
fiction.)*

> **Resolved by DT-040.** If an OVI has two branches and one is left waiting,
> the other continues: the wait is an import that **parks** its clump —the clump
> saves its state and returns (DT-063 §8)— and control goes back to the scheduler,
> which runs the others. It is what Rule
> 12b asks for and what LabVIEW does.

> **Rule 20d.** Abort **MUST** stop the OVI immediately, also in the middle of
> a wait. What was already written to the indicators stays; what was missing is not
> written. Verified in LabVIEW 2026 Q3 (`labview-captures/run/r3.png`).

> **Rule 20e.** A control with **Latch** mechanical action returns by itself to its
> default value when the diagram reads it as TRUE. Stop, OK and Cancel are born with Latch
> When Released (`labview-captures/run/r2.png`).

## 8. Errors

Errors travel along **error wires**, as in LabVIEW (DT-043; what was measured is
in `reference/labview-errors.md`). An error is the cluster `{ status, code,
source }`.

> **Rule 21.** A function with `error in`/`error out` and `status` TRUE at the
> input **MUST NOT** do its work: its outputs give the default value of
> their type and `error out` is the same cluster. With a warning (FALSE, `code` ≠ 0) it does
> do it, and the warning continues.

> **Rule 21a.** If a node's `error out` is left **unwired** and carries
> `status` TRUE, the OVI stops there and the editor shows the automatic error
> handling dialog (Continue / Stop), unless it is disabled in the OVI. Without an editor
> (the command line), the OVI stops with the error.

> **Rule 21g.** Merge Errors gives the first error from top to bottom; if there is none,
> the first warning; if not that either, the first input. Clear Errors gives (FALSE, 0, "").

The texts of the errors are Solder's own; the codes are LabVIEW's
(DT-043 §5).

## 9. Verification

| Rule | Mechanism | Status |
|------|-----------|--------|
| 11 dataflow | The whole golden corpus | Pending |
| 12 indeterminate order | Compile the same OVI with different `layout`s and compare modules | Pending |
| 13 order by dependency | Test: two chained `tcp-write`s write in order | Pending |
| 14 independent refnums | Test: two `tcp-open`s give different connections | Pending |
| 15 the body runs once | Test: a while with a condition true from the start iterates 1 time | Pending |
| 16 `count` ≤ 0 does not iterate | Test | Pending |
| 17 all frames assign | Negative `check` case | Pending |
| 18 number format | Golden corpus + test with different regional settings | Pending |
| 19 IEEE 754 | Test: division by zero gives infinity and does not abort | Pending |
| 20, 20b, 20c do not freeze the interface | **Probe T8** (§7.1, run once; its code is in the history) | ✅ **Verified** |
| 21 the error names the node | Test | Pending |

## 10. Pending items

| # | Issue | Blocks |
|---|-------|--------|
| 1 | **Index out of range** (§6.3) | The compiler. Recommendation: stop the OVI |
| 2 | Blocking I/O (§7) | ✅ **Resolved** by probe T8: worker thread + cancelable imports + epoch |
| 3 | Exact number format (§6.1) | `07-parity.md` |
| 4 | `display` cannot be ordered (§4.2) | Nothing urgent; inherited and noted limitation |
| 5 | `waveform` semantics (§3.4) | Only if it is decided to implement it |
