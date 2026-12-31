# Solder

A free visual programming language inspired by **LabVIEW 2026 Q3**: someone who
knows LabVIEW finds their way around it. You place blocks on a canvas, wire them
together, and Run compiles the diagram to **WebAssembly** and executes it by
dataflow, like LabVIEW.

> LabVIEW is a trademark of National Instruments. Solder is an independent
> project, not affiliated with or endorsed by National Instruments.

Solder is part of anlaco's family of test tools: with **Solder** you write the
program that talks to the instruments, **Anvil** sequences and tests it, and
**Crucible** simulates the bench so you can test without hardware.

> **Beta.** Solder does not do all of LabVIEW yet, but what it does is meant to
> be reliable, and the files it saves keep opening in later versions: the `.ovi`
> format may still change before 1.0, and every change comes with an automatic
> migration. Version **0.27.0-beta** — see [`CHANGELOG.md`](CHANGELOG.md).

## What works today

- The editor: Front Panel and Block Diagram, the Functions and Controls
  palettes laid out as in LabVIEW (what is missing shows greyed out and says why),
  wiring, undo, Create ▸ Constant/Control/Indicator, copy and paste, several
  OVIs open at once, saving and opening `.ovi` files.
- Types: 8- to 64-bit integers and floating point, booleans, strings, enums,
  paths, time stamps, arrays of one and two dimensions, clusters, variants,
  maps and sets, refnums, and type definitions.
- Functions: Numeric, Boolean, Comparison, String (with regular expressions),
  Array, Timing, error handling, text files, elementary and special
  mathematics, and dialogs.
- Structures: While Loop, For Loop, Case Structure, Flat/Stacked Sequence,
  Event Structure, Formula Node, the Disable structures and the Feedback Node;
  local and global variables.
- Concurrency: queues, notifiers and occurrences.
- SubOVIs, with their connector pane, reentrancy, shared clones and recursion;
  calls by reference and asynchronous calls; Property Node and Invoke Node.
- Front Panel: graphs (Waveform Chart, Waveform Graph and XY Graph), listboxes,
  tables, trees and tabs.
- Instruments: VISA, and a DAQ add-on.
- Building an OVI into an application that runs without the editor.
- Execution: parallel branches, live indicators, Abort; debugging with
  Highlight Execution, probes, breakpoints and the Error List.

What comes next, and how to help, is in [`ROADMAP.md`](ROADMAP.md).

## Install

Download the installer for your system from the
[latest release](https://github.com/anlaco/solder/releases):

- **Windows:** `Solder-<version>-win-x64.exe`. It is not signed yet, so Windows
  SmartScreen may warn: choose *More info ▸ Run anyway*.
- **Linux (Debian, Ubuntu…):** `sudo apt install ./Solder-<version>-linux-amd64.deb`
- **Linux (any):** the `.AppImage`: `chmod +x` it and run it.

macOS builds are not available yet. To build the installers yourself:
`npm run dist` (they go to `dist/`).

## Usage

Requires Node 24.

```bash
npm install
npm run app     # opens the editor in Electron
npm test        # all tests
```

Without the user interface, from the repository root:

```bash
node cli/solder.mjs run docs/schema/examples/suma-basica.qvi.json
```

`run` executes an OVI and prints its indicators, `wat` prints the WebAssembly
module as text and `check` says whether it can run. It needs no Node flag: an OVI
that waits parks its clumps without a stack (DT-063 §8).

## Layout

| Folder | What it is |
|--------|------------|
| `core/model/` | The program model: graph, data types, constants and the `.ovi` file format |
| `core/compiler/` | Diagram to WebAssembly: compiler, wasm encoder, linear memory, expression parser |
| `core/runtime/` | Running a compiled OVI by dataflow, and the error codes |
| `cli/` | The command-line entry point (`run`, `wat`, `check`) |
| `editor/` | The Electron application: `electron/` (main process) and `src/` (the page: `window/`, `block-diagram/`, `front-panel/`, `common/`) |
| `test/` | All tests: `core/`, `editor/`, `end-to-end/` and `schema/` |
| `scripts/` | Developer scripts (launching the editor) |
| `docs/` | Specification, schemas, decisions and plan ([index](docs/README.md)) |
| `tools/` | Development helpers (driving LabVIEW in a virtual machine to measure it) |

The existing code is written in Spanish (identifiers and comments); new code is
written in English.

## License

Copyright (C) 2026 Angel Laforga Olabarria (ANLACO). See [NOTICE](NOTICE) for what is under which licence.

Solder is free software under the [GNU Affero General Public License v3.0](LICENSE)
(`AGPL-3.0-only`). If you run a modified version for others over a network,
you must offer them its source code. The specification of the `.ovi` format is open
([CC-BY-4.0 and Apache-2.0](docs/spec/LICENSE.md)): anyone may implement it without asking or paying.

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Contributors sign the
[Contributor License Agreement](CLA.md) once: they keep their copyright, and the public Solder stays under the AGPL for
ever, or their rights come back to them. "Solder" and "ANLACO" are trademarks: see [TRADEMARKS.md](TRADEMARKS.md).
The licensing texts are pending review by an intellectual property lawyer.
