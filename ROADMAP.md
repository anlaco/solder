# Roadmap

Where Solder is going, in what order, and how you can help. The detailed working plan, with every step and what was
measured, is [`docs/design/labview-plan.md`](docs/design/labview-plan.md); the reasons behind each choice are in
[`docs/design/05-decisions.md`](docs/design/05-decisions.md) (cited here as DT-nnn). This page carries no dates: the
order is the promise, not the calendar.

## Where Solder is going

Solder is free and inspired by **LabVIEW 2026 Q3**: its behaviour is measured in LabVIEW, never written from memory.
A diagram compiles to WebAssembly and runs by dataflow. The goal is 100 % of LabVIEW; the order below says what comes
first: what every program needs, then what fewer users touch.

## Where it is today

Version **0.27.1-beta**. The editor, the types and structures of the core of the language, subOVIs, references and
asynchronous calls, queues, notifiers, events, graphs, lists, tables, trees and tabs, debugging, projects, VISA, a DAQ
add-on and the first Application Builder work. What is built function by function is in [`docs/design/coverage.md`](docs/design/coverage.md).

## What 1.0 means

**Solder 1.0 comes when it can open your VIs**: when vi2ovi, the LabVIEW-to-Solder converter developed alongside,
converts real VIs without losing information, and the final `.ovi` format is settled with it. By then a LabVIEW
developer must be able to do in Solder everything NI's Core 1 and Core 2 courses teach, with LabVIEW's results, without
losing work, on Windows and Linux; and at least five people outside the project must have used a release candidate for
four months without a serious fault (DT-077).

Not in 1.0: macOS, Core 3, classes, the Actor Framework, Mathematics and Signal Processing, palettes other than Modern,
and pixel-level differences from LabVIEW that do not change what a user can do. They come in 1.x.

## The file format

The `.ovi` format is **not final**. It may still change before 1.0, and every change comes with an automatic migration:
a file saved by any beta keeps opening in later betas and in 1.0. The final format will be settled before 1.0, checked
against vi2ovi's work on LabVIEW's own `.vi` files. From 1.0 on, every 1.x opens every file saved by 1.0 or later.

## The order of work

A fault reported in an issue is fixed before the next step. Each phase goes out in several beta releases.

| | Phase | Status |
|---|---|---|
| 0 | **Close what is half done**: type definitions, editing a cluster's elements, new controls | Done (0.15.0) |
| 0b | **One engine in Rust** (DT-113): every OVI runs in wasmtime; JavaScript host functions are ported to Rust until none is left | In progress: few are left |
| 1 | **The core of the language**: the remaining structures (Feedback Node ✓, local variables ✓, global variables, conditional terminals and tunnels, Diagram Disable, Formula Node), elementary maths, the rest of Array, String and Comparison, the time stamp, error handling | Done (0.26.0) |
| 1b | **Application Builder, the basics** (DT-112): an OVI built into a desktop application that runs without the editor, on Windows and Linux | First version done (0.18.0) |
| 2 | **Concurrency and events**: queues, notifiers, the Event Structure, variants, maps and sets, dialogs, references, listboxes, tables, trees and tabs | In progress: dynamic events and Abort OVI are left |
| 3 | **Measurement data and files**: waveforms, DAQ on waveforms, file I/O, configuration files, TDMS | Planned |
| 4 | **Organising large code**: libraries, classes, malleable OVIs | Planned |
| 5 | **Communication**: TCP, UDP, HTTP, network streams, the rest of VISA, Serial and GPIB | Planned |
| 6 | **Mathematics and Signal Processing**, written in Solder | Planned |
| 7 | **The rest**: Report Generation, Graphics & Sound, Express VIs, Connectivity, VI Scripting, the rest of the Application Builder | Planned |

Phases 1 and 2 are what 1.0 needs. Phases 3 to 7 can continue in 1.x.

## How decisions are made

The architecture, the order of work and what goes into Solder are decided by the maintainer. A decision is written down
as a DT entry before it is built. If you want something that is not on this page, or sooner than its phase, open an
issue and ask: it may be accepted, placed in a later phase or declined.

## How you can help

- **Try the betas and report what fails.** Open an issue with the `.ovi` that shows the fault and what LabVIEW does
  instead, if you know. A reported fault goes before new work.
- **Use Solder for real exercises.** 1.0 needs people outside the project working through Core 1 and Core 2 exercises
  with it; tell us what you could not do.
- **Fix a reported fault.** Comment on the issue before you start, so that two people do not do the same work. A fix
  comes with a test that fails without it.

Please do not send a pull request that adds a feature, changes the architecture or changes the file format without
an issue agreed first: it will not be merged as it is. How to send code, and the Contributor License Agreement, are in
[`CONTRIBUTING.md`](CONTRIBUTING.md).
