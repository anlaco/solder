# A textual language for OVIs (`.tovi`)

> Status: **idea**, written down on 2026-12-21. Nothing here is decided: the extension is ([DT-140](../design/05-decisions.md#dt-140)),
> the language is not. When it is designed, its decisions become DTs.

## When

Only when it is needed. [`ai-friendly-solder.md`](ai-friendly-solder.md) asks for it only if the battery of AI tasks
shows the `.ovi` JSON is the bottleneck; the guess there is that, with a good reference and good errors, it is not.

## What it must be

A **second view of the same model** as `.ovi`, not a second language beside it: every diagram can be written as
`.tovi` and every `.tovi` opens as a diagram, and text → diagram → text gives back the same text. So the order is:

1. **Semantics first**, taken from what the core already compiles: values, never places, on every wire; nodes that run
   when their inputs arrive, independent ones in parallel; loops with explicit state carried from one iteration to the
   next (shift registers, feedback nodes); tunnels and auto-indexing; error clusters, not exceptions; LabVIEW's numeric
   representations (I8…U64, SGL, DBL, EXT, complex, fixed point), with their wrap-around.
2. **Syntax last**, as the cheapest decision, chosen against that semantics.

## Candidates compared (2026-12-21)

| | Fits the semantics | Known by LabVIEW users | AIs write it well |
|---|---|---|---|
| Python | ✗ sequential, values by reference | ✓✓ | ✓✓ |
| A typed subset of Python | ~ only by breaking Python | ✓ | ✓, but idiomatic Python will not compile |
| Verilog / SystemVerilog | ~ structure yes, execution no | ✗ | ~ |
| Lustre / SCADE (synchronous dataflow) | ✓✓ | ✗ | ✗ |

- **Python.** Rejected as such. Its dynamic semantics cannot be compiled to pure WebAssembly without an interpreter
  (DT-039, rule 4); `y = x; y.append(3)` changes `x`, which a wire never does; and what people want from Python is its
  ecosystem (`import numpy`), which would not come. It would promise the world's most used language and deliver another.
- **A typed subset of Python.** Technically feasible (precedents: RPython, Codon, Mojo, mypyc, Numba, SPy, and
  Starlark, Bazel's deterministic dialect). But the comparison with TypeScript misleads: TypeScript is a superset of
  JavaScript whose types are erased, while a subset is a different language that looks like Python, and most Python
  a user writes would not compile. Worse, Python's text order is its execution order; in a dataflow language it is
  not (`a = sensor_1()` and `b = sensor_2()` run in parallel). Data-flow constructs (state carried by loops, tunnels)
  would have no Python form.
- **An HDL (Verilog, SystemVerilog, VHDL).** Concurrent, and structural Verilog is a netlist: modules with ports are
  subOVIs with their connector pane, `wire`s are wires. But an HDL signal is re-evaluated forever whenever an input
  changes (hardware), while a node runs once when its data arrives; a shift register needs a clock the diagram does
  not have (only LabVIEW FPGA's single-cycle timed loop maps one to one). The synthesizable subset has no strings,
  dynamic arrays, files, events or UI; SystemVerilog's verification part has them, but imperative and with classes.
  Few LabVIEW users know it.
- **Lustre / SCADE.** The closest semantics: a program is equations with no order, a `node` is a subOVI, `pre(x)` is a
  shift register and `->` its initial value. SCADE is used in avionics and defence (part of Solder's users). Little
  known, and AIs write it poorly. *General knowledge, unverified against the languages' references.*

```
node accumulate(x: real) returns (total: real)
let
  total = x -> pre(total) + x;
tel
```

(A While Loop with one shift register, with no invented clock.)

## The direction proposed (not decided)

Semantics from synchronous dataflow (Lustre), since that is what the core implements; a syntax that may be a hybrid,
with HDL-like modules, ports and wires and Python-like expressions. Never sold as "Solder is Python": at most "Solder
with a syntax familiar to whoever knows Python".

## Where Python helps now, with no conflict

- **A `solder` Python package** that runs an OVI with inputs and returns its outputs, so OVIs are tested from
  `pytest` (point 2 of `ai-friendly-solder.md`).
- **A Python Node as LabVIEW's** (Connectivity palette, LabVIEW 2018 and later from memory; **unverified** in 2026 Q3,
  measured first). It needs a DT of its own: calling CPython leaves the module towards "the computer", the line
  DT-120 draws.
