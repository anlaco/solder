# Idea — Developer tools

> Status: **PROPOSED, to be decided later** · Date: 2026-12-21
>
> This is an idea, not a commitment. It does not go into `spec/` or `design/` until a DT takes a piece of it. It
> grew from a question of the developer's (2026-12-20): could Solder show its memory while debugging, as MPLAB's
> windows did for a PIC, or the `.wat` while editing? Talked through with the main session on 2026-12-21; the
> developer asked for it to be written down and seen later ("Apunta todo. Ya lo veremos más adelante").

## Why

Solder's code is written by models, and nobody reads it as a reader would (CLAUDE.md, "Hunting wrong results"). The
wrong results found so far were in what the compiler decides alone, invisible from the diagram and from the tests that
passed. A tool earns its place only if it makes something the compiler or the Run decides **visible**, or **checks it
against a second opinion**, and only if a case that really happened asks for it.

Two audiences, kept apart:

- **The user**, a LabVIEW programmer, gets what LabVIEW has (DT-035): probes, Highlight Execution, Profile
  Performance and Memory. Nothing here adds to their menus unless LabVIEW has it.
- **Us** and the AI workers. Our tools live apart, behind a developer switch, never in the menus that copy LabVIEW's.
  Where that switch lives, and that it exists at all, is a decision for a DT.

## The five that pay, each with the case that asks for it

| # | Tool | The case that asks for it |
|---|------|---------------------------|
| 1 | **Golden `.wat` corpus** | DT-135 steps 4.2 and 4.3 were proved by a throwaway script that wrote the `.wat` of the 102 runs (51 OVIs, one thread and four) and compared them by hand. In the repository, `npm test` does it on every change and names the instruction that moved. Protects the next work: the bridges removed, step 4.4. |
| 2 | **Solder MCP server** (below) | Every delegated task that touches the editor goes through Xvfb, clicks and screenshots: slow and fragile (DT-137's trial needed three workers). |
| 3 | **LabVIEW differential bench** (below) | Rule 2: every behaviour is measured in LabVIEW, today one task by hand at a time. |
| 4 | **Race detector** | Bug #30: two calls to a subOVI from two threads overwrote each other's inputs; found because someone drew the right diagram. A build of the module with a shadow of the data space (which clump last wrote each cell) reports a read with no path of dependencies to its write, on any diagram. |
| 5 | **Scheduler and memory inspectors** | 0.17.0's Run that looked hung was a dialog hidden behind the Block Diagram (DT-137). An inspector that says "clump 3 is parked waiting for a dialog" finds it in a minute. The memory view, the PIC-style window, helps once a wrong result is in front of us: what a cell holds, a handle followed to its block. |

Order: 1 now (small); 2 soon, after its DT; 3 on top of 2; 4 and 5 after.

### The keystone of 4 and 5: a debug map from the compiler

The compiler decides what each place stands for; it only has to write it down, like the symbol table MPLAB read, or
DWARF for C. A **code map** (the instructions each node emitted, which clump each function is) and a **data map** (the
wire, terminal, constant, shift register, panel object or subOVI slot each cell holds, its type, scalar or handle),
plus the scheduler's and the panel's records named (`scheduler-layout.ts`, `panel-memory.ts`). Emitted beside the
module only when asked for, never inside the `.ovi` (rule 4), so a Run without it pays nothing. The inspectors read a
snapshot asked from the run service at a breakpoint or a pause: the window never touches the memory itself (DT-127),
and reading it while running gives values half written.

## The Solder MCP server: driving the core, not the windows nor the file

The question (the developer's, an old one): an MCP that uses Solder, or one that edits the `.ovi`? Neither as such.

- **Driving the application** (clicks, windows) is what the `labview` skill does with Xvfb: slow, fragile, and the
  agent spends itself finding buttons. Kept only for what is about looks: whether a window looks like LabVIEW's.
- **Editing the `.ovi` as text** is fast but skips every rule: a wire between types that do not match, a port that
  does not exist, a tunnel in the wrong place, all unseen until the editor opens it broken. And every agent would be
  tied to the file's format.
- **Proposed:** the MCP calls the same operations the editor edits with (place a node, wire an output to an input,
  create a constant on a terminal), which already work out the types and mark broken wires, then compiles and runs
  with the compiler and the runtime, which already work with no window (`solder run`). The result is saved as an
  `.ovi`, opened in the editor to be seen.

**The decision underneath** is where the editing operations live. In `editor/`, mixed with the windows' code, the MCP
would have to copy them, and two copies end up saying different things. In `core/model`, used alike by the editor and
the MCP, there is one truth. How much of it is in `core/model` today and how much in the editor is **not measured**:
it is the first thing to look at, and probably most of the work. It needs its own DT.

## The LabVIEW differential bench

1. **A case** is a node and its inputs, e.g. Round to Nearest on 5,000 awkward inputs (NaN, ±Inf, −0, x.5, large
   integers).
2. **LabVIEW's side**, through labview-mcp in the Linux box (DT-138): one harness VI per function, built once, with a
   loop that takes an array of inputs and gives an array of outputs; run once with all the inputs: thousands of
   measures in one pass, not one task per measure.
3. **LabVIEW's answers are kept** as a fixture in the repository: values only, never NI's texts such as error
   messages (rule 3).
4. **Solder's side**, in `npm test`: the same case built with the core (or the MCP), run, and compared with what was
   kept. `npm test` never needs LabVIEW; LabVIEW is needed only to add cases or on a new version of it.

Single functions first (numeric, strings, arrays, conversions), where edge cases hide and rule 2 binds hardest;
whole diagrams later. Each new node comes with its harness and stays compared for ever. Order: the editing operations
in the core, then the MCP on them, then the bench, which uses both. One DT for the architecture.

## Maybe some day

No case asks for these yet; written down so they are not proposed again as new:

- A `.wat` view in the editor, synchronised with the node selected (the command line's `solder wat` covers us; a
  novelty for curious users, a release's perhaps).
- An engine differential (V8, wasmtime, WAMR on the same diagrams; DT-126), worth it when the bridges are removed.
- A Run trace as a timeline (Chrome's trace format, read by Perfetto), and on it LabVIEW's Profile Performance and
  Memory, which users will need some day (unchecked in `coverage.md`; measured in LabVIEW first).
- Replay of a Run on the virtual host (DT-124) from its recorded inputs.
- An I/O monitor of what leaves the module (VISA, files, libraries).
- A size report of the emitted code by node kind.
- A clump overlay on the Block Diagram (DT-040).
- Mutation testing of the compiler.
- Fuzzers for `.ovi` files, the panel's inbox and queues' flat values.
- A LabVIEW capture laid over the Solder window, a message monitor (DT-113, DT-134), an editor model inspector.
- A visual diff of two `.ovi` files.
- A diagnostics bundle exported by the Solder Runtime (DT-103), for installations offline.
