# How much of LabVIEW Solder covers

> Living record of which parts of LabVIEW 2026 Q3 already exist in Solder, kept up to date as each step is
> finished. It measures **coverage of functionality**, not quality: something counts as covered when it exists
> in Solder and does its main job, even if it is incomplete or its look still differs from LabVIEW. What is
> missing inside a covered item is said in a few words after it.

## How it is kept

- **Features** (below) are checklists written by hand: tick an item (`- [x]`) when it exists in Solder, add an
  item when LabVIEW shows something the list lacks. Items are LabVIEW's features, never Solder's own extras.
- **Palettes, windows, dialogs and menus** are counted from the inventory,
  [`../schema/inventario-labview.json`](../schema/inventario-labview.json), which the editor already uses to grey
  out what is not done: an entry is covered when its state is `built`; `never` (Solder will not do it) and
  `elsewhere` (Solder solves it by other means, such as Git for source control) are left out of the count. Only the leaves are counted (a function, a menu item, a button), never the folder that holds them.
- After any change, run `node scripts/coverage.mjs`: it rewrites every table between the `coverage:` markers.
  `npm test` fails when a table is out of date.
- A percentage is a count of items, all weighing the same. A part of LabVIEW not captured yet has no
  percentage: it says so, and is not counted.

## Summary

<!-- coverage:summary -->
| Area | Covered | |
|------|---------|---|
| Language and types | 16 / 25 (64 %) | `██████░░░░` |
| Structures | 18 / 22 (82 %) | `████████░░` |
| Execution | 11 / 15 (73 %) | `███████░░░` |
| Diagram editing | 14 / 30 (47 %) | `█████░░░░░` |
| Front panel editing | 11 / 23 (48 %) | `█████░░░░░` |
| SubOVIs, libraries and projects | 9 / 23 (39 %) | `████░░░░░░` |
| Debugging | 9 / 16 (56 %) | `██████░░░░` |
| Files | 5 / 15 (33 %) | `███░░░░░░░` |
| Instruments and communication | 22 / 39 (56 %) | `██████░░░░` |
| Functions palette | 435 / 739 (59 %) | `██████░░░░` |
| Controls palette | 46 / 117 (39 %) | `████░░░░░░` |
| Windows and dialogs | 288 / 816 (35 %) | `████░░░░░░` |
| Right-click menus | 1199 / 3781 (32 %) | `███░░░░░░░` |
<!-- /coverage:summary -->

## Features

### Language and types

- [x] Dataflow: a node runs when all its inputs have arrived; independent branches run at the same time
- [x] Numeric types DBL, SGL, I8 to I64 and U8 to U64, with LabVIEW's coercion dots and Representation menu
- [ ] EXT (extended precision)
- [ ] Complex numbers
- [ ] Fixed-point
- [x] Boolean
- [x] String
- [x] Enum, with Edit Items… and Select Item
- [x] Ring constant, Text Ring and Menu Ring, with Edit Items… (Sequential values, free values) and Allow Undefined Values
- [x] Arrays of one and two dimensions
- [ ] Arrays of three or more dimensions
- [x] The error cluster
- [x] Clusters made by the user (cluster control, indicator and constant done, 2026-11-17; Bundle and Unbundle following the wired cluster done, 2026-11-17; Unbundle By Name and Bundle By Name exist)
- [x] Path
- [x] File refnum
- [x] VISA resource name
- [x] Control references (strict refnums to a panel control)
- [ ] Waveform
- [x] Time stamp (DT-158, 2026-12-25)
- [ ] Variant
- [ ] Classes (LVOOP)
- [ ] Type definitions (`.ctl`) (made, linked, followed and opened in the control editor, 2026-11-23; created from New and Customize Control..., placed with Select a Control... and from the project, 2026-11-25; missing: the Review and Update window)
- [x] Sets and maps (DT-179, 2026-12-31: what is native; what of `vi.lib` works on them waits, and a cluster on the panel takes none yet)
- [ ] Physical units on numbers
- [x] Broken wires and the broken Run arrow, with the Error List

### Structures

- [x] While Loop, with Stop if True and Continue if True
- [x] For Loop, with its count terminal
- [x] For Loop with a conditional terminal
- [ ] Parallel For Loop iterations
- [x] Shift registers
- [x] Stacked shift registers (several elements)
- [x] Tunnels, Last Value
- [x] Auto-indexing tunnels
- [x] Concatenating tunnels and conditional tunnels
- [x] Case Structure with Boolean, numeric, string, enum and error cluster selectors (Add Case, Delete, Default; no Duplicate Case, Rearrange)
- [x] Flat Sequence
- [x] Stacked Sequence, with sequence locals
- [x] Expression Node
- [x] Formula Node
- [x] Event Structure: Timeout, Value Change, the mouse and the keyboard, Panel Close?, the panel's lock and the limit of instances; not yet the other events. Dynamic registration and user events are done (DT-185, 2027-01-02), of a control by its reference only Value Change
- [ ] Timed Loop and Timed Sequence
- [x] Diagram Disable and Conditional Disable
- [ ] In Place Element Structure
- [x] Feedback Node
- [x] Local variables
- [x] Global variables
- [ ] Structure auto-grow

### Execution

- [x] Compiled to WebAssembly with Solder's own encoder (no interpreter)
- [x] Indicators updated live while the OVI runs
- [x] Several threads: one per logical processor, with work stealing
- [x] Abort Execution (button and Ctrl+.)
- [x] Run mode on both windows
- [x] Run Continuously (DT-160, 2026-12-25)
- [x] Non-reentrant subOVIs, with their state kept between calls
- [x] Preallocated clone reentrant subOVIs
- [x] Shared clone reentrant subOVIs
- [x] Recursion
- [ ] Execution systems and priorities
- [ ] Inline subOVI into calling OVIs
- [ ] Automatic error handling
- [ ] Synchronous Display
- [x] Running an OVI from the command line, as LabVIEWCLI does (`solder run`)

### Diagram editing

- [x] Placing from the palettes
- [x] Wiring, branches from a wire, bends
- [x] Selecting, moving and deleting
- [x] Undo and Redo
- [x] Cut, Copy and Paste, also between OVIs, and Ctrl+drag
- [x] Create ▸ Constant, Control and Indicator on terminals and wires (no Scalar ▸, no Channel Writer)
- [x] Constants edited in place
- [x] Owned labels
- [x] Free labels (comments on the panel and the diagram)
- [x] View As Icon
- [x] Remove Broken Wires (Ctrl+B)
- [x] Replace ▸ between Flat and Stacked Sequence
- [ ] Replace ▸ on any node
- [ ] Insert ▸ on a wire
- [ ] Remove and Rewire
- [ ] Clean Up Diagram
- [ ] Align, Distribute and Reorder
- [x] Create SubOVI from the selection (DT-164, 2026-12-25)
- [ ] Tools palette (wiring, scroll, color… tools)
- [ ] Automatic tool selection as in LabVIEW, with every cursor
- [ ] Quick Drop
- [ ] Palette search
- [ ] Favorites and pinned palettes
- [ ] Zoom
- [ ] Find and Replace
- [ ] Grid alignment
- [ ] Text Settings (fonts, sizes, styles)
- [ ] Decorations
- [ ] OVI snippets (Create OVI Snippet from Selection)
- [x] Hover tips on terminals and wires

### Front panel editing

- [x] Placing controls and indicators, synchronised with their diagram terminals
- [x] Typing values and using the incrementers
- [x] Current and default values (Make Current Values Default, Reinitialize to Default)
- [x] Mechanical action of Booleans
- [x] Change to Control / Change to Indicator
- [x] Waveform Chart history and autoscale
- [ ] Graph cursors, plot styles, Scope and Sweep modes
- [x] Property Node, implicit and explicit (part of the properties)
- [ ] Invoke Node
- [ ] Properties dialog of a control (Appearance, Display Format, Data Entry…)
- [ ] Display format and precision
- [x] String display styles (Normal and '\' Codes Display on string constants, controls and indicators, 2026-11-27; Password and Hex Display not yet)
- [ ] Data Entry limits
- [x] Resizing every control by its handles
- [ ] Customize Control (control editor)
- [ ] Tabbing order and key navigation
- [ ] Panes and splitters, Scale Object with Pane
- [ ] Run-Time Menu
- [ ] Coloring with the color tool
- [ ] Import Picture to Clipboard
- [ ] Description and Tip
- [x] Panel opened in Run mode by the toolbar, operating only controls
- [x] Error In and Error Out controls

### SubOVIs, libraries and projects

- [x] SubOVIs with a connector pane, wired and called
- [x] LabVIEW's 36 connector patterns known in the file
- [x] Choosing a connector pattern in the editor (Patterns ▸)
- [ ] Add/Remove Terminal, Rotate and Flip on the connector pane
- [ ] Icon Editor (Edit Icon… takes an SVG file)
- [x] OVI Properties, Execution page (the other pages are missing)
- [x] Polymorphic OVIs, with their window and Select Type ▸ (":" submenus, two-line selector names, 2026-11-15)
- [x] Express OVIs with a configuration dialog (Time Delay, File Dialog)
- [x] `ovi.lib`, the library shipped with Solder (LabVIEW's `vi.lib`)
- [x] New dialog (Blank OVI, Polymorphic OVI)
- [ ] OVI templates (New ▸ From Template)
- [ ] `instr.lib` and the Instrument Drivers palette
- [ ] `user.lib` and the User Libraries palette
- [ ] Malleable OVIs (`.vim`)
- [ ] Projects and the Project Explorer
- [ ] Libraries (`.lvlib`)
- [ ] Packed libraries
- [ ] OVI Hierarchy window
- [ ] Save All, Revert and Save for Previous Version
- [x] Building an application, with its build specification in the project (Application (EXE), DT-145)
- [ ] Building installers, packages, libraries and source distributions
- [ ] Find OVIs on disk and the dependencies of an OVI
- [ ] Password protection of an OVI

### Debugging

- [x] Highlight Execution, with its speeds
- [x] Retain Wire Values
- [x] Probes, and the Debug Window that lists them
- [x] Breakpoints on nodes and wires
- [x] Pause, Step Into, Step Over and Step Out
- [x] Error List, with Show Warnings and the warning triangle
- [x] Probes and highlighting on the borders of structures (tunnels, shift registers, "i")
- [x] Allow debugging in OVI Properties
- [ ] Breakpoints on structures
- [ ] Stepping into a subOVI's diagram
- [ ] Custom probes
- [x] Context Help window (DT-162, 2026-12-25)
- [ ] Explain Error
- [ ] Profile Performance and Memory
- [ ] Desktop Execution Trace
- [ ] Suspend when called

### Files

- [x] Path functions (Build Path, Strip Path, conversions, constants)
- [x] Text files (Open/Create/Replace, Read, Write, Close, Get File Size, Delete)
- [x] Delimited spreadsheet files (Read and Write)
- [x] File dialogs (from the functions and the File Dialog Express OVI)
- [x] File path control with its browse button
- [ ] Binary files
- [ ] Datalog files
- [ ] Configuration (INI) files
- [ ] Measurement files (`.lvm`, Write To Measurement File)
- [ ] TDMS files
- [ ] XML files
- [ ] JSON flattening
- [ ] Folders: list, create, copy, move
- [ ] Zip files
- [ ] File position and permissions

### Instruments and communication

- [x] VISA over TCP sockets (Open, Read, Write, Close)
- [x] VISA over LAN instruments, VXI-11 (`TCPIP::host::INSTR`)
- [ ] VISA over HiSLIP
- [x] VISA over serial ports (Configure Serial Port, Bytes at Serial Port)
- [x] VISA Property Node (class Instr)
- [ ] VISA over USB and GPIB
- [ ] VISA events, locks and Find Resource
- [ ] The VISA resource name's dropdown of resources
- [ ] DAQmx (Solder's DAQ layer, DT-076)
- [x] DAQ name controls and indicators on the panel (the seven kinds)
- [x] The DAQ name controls' panel menus, by kind, and the list of their arrow button (2026-11-15)
- [x] DAQ palette (Measurement I/O ▸ DAQ - Data Acquisition) with the polymorphic Create Virtual Channel, Read and Timing (DT-086, 2026-11-14)
- [x] DAQ plugin OVIs, analog input setup: Create Task, Create Virtual Channel (AI Voltage), Timing (Sample Clock), Start, the four DBL reads, Wait Until Done, Stop, Clear Task (DT-087, 2026-11-14)
- [x] DAQ plugin OVIs, analog output: Create Virtual Channel (AO Voltage) and the three DBL writes in a polymorphic DAQ Write, on the palette (DT-087, 2026-11-15)
- [x] DAQ plugin OVIs, digital lines: Create Virtual Channel (Digital Input, Digital Output), Read (Digital Bool 1Line 1Point, Digital U32 1Chan 1Samp), Write (Digital Bool 1Line 1Point) (DT-087, 2026-11-15)
- [x] DAQ plugin OVIs, start triggers: Start Trigger (None, Digital Edge) in a polymorphic DAQ Trigger, on the palette (DT-087, 2026-11-15)
- [ ] TCP functions (in the catalog; not compiled yet)
- [ ] UDP
- [x] Queue Operations, the nine functions (DT-130, brought forward on 2026-12-10, DT-129)
- [x] Notifier Operations, the nine functions, and Occurrences, the three (DT-170, 2026-12-27)
- [ ] Semaphores and rendezvous
- [ ] Channel wires
- [ ] Network streams and shared variables
- [ ] HTTP client and web services
- [x] Call Library Function Node (shared libraries), DT-080 (2026-11-06; `.wasm` modules later)
- [x] The Call Library Function Node's parameter terminal menu, with Create greyed on an unwired Adapt to Type parameter (2026-11-15)
- [ ] .NET and ActiveX
- [x] Call By Reference, Open and Close OVI Reference, Static OVI Reference, and the OVI Refnum on the panel (DT-181, 2026-12-31)
- [x] Start and Wait On Asynchronous Call, with the Timeout... dialog (DT-182, 2026-12-31)
- [x] Invoke Node: Run OVI, Control Value:Set and Get and the two Reinitialize, in the core and in the editor (DT-184, 2026-12-31)
- [x] Invoke Node: a Tree's methods, to fill it and go through it (DT-187, 2026-12-31)
- [x] Invoke Node: Abort OVI (DT-189)
- [ ] Invoke Node: the other methods, greyed in its menu (DT-184)
- [ ] OVI Server (Open OVI Reference, the OVI and Application classes)
- [x] OVI Server Reference constant (This OVI, This Application) and the Application Control palette's layout, DT-090 (2026-11-14)
- [x] One and Two Button Dialog (DT-176, 2026-12-30)
- [ ] The other dialogs for the user (Three Button Dialog, Prompt User for Input, Display Message to User)
- [ ] Report Generation
- [ ] Date and time functions

## Palettes, windows and menus

Counted from the inventory by `node scripts/coverage.mjs`; do not edit these tables by hand.

<!-- coverage:inventory -->
### Functions palette

| Subpalette | Covered | |
|------------|---------|---|
| Programming ▸ Structures | 11 / 16 (69 %) | `███████░░░` |
| Programming ▸ Array | 33 / 45 (73 %) | `███████░░░` |
| Programming ▸ Cluster, Class, & Variant | 13 / 27 (48 %) | `█████░░░░░` |
| Programming ▸ Numeric | 76 / 92 (83 %) | `████████░░` |
| Programming ▸ Boolean | 16 / 16 (100 %) | `██████████` |
| Programming ▸ String | 64 / 66 (97 %) | `██████████` |
| Programming ▸ Comparison | 26 / 29 (90 %) | `█████████░` |
| Programming ▸ Waveform | not captured yet | |
| Programming ▸ Collection | 16 / 25 (64 %) | `██████░░░░` |
| Programming ▸ File I/O | 19 / 135 (14 %) | `█░░░░░░░░░` |
| Programming ▸ Timing | 14 / 15 (93 %) | `█████████░` |
| Programming ▸ Dialog & User Interface | 17 / 29 (59 %) | `██████░░░░` |
| Programming ▸ Synchronization | 21 / 25 (84 %) | `████████░░` |
| Programming ▸ Graphics & Sound | not captured yet | |
| Programming ▸ Application Control | 8 / 25 (32 %) | `███░░░░░░░` |
| Programming ▸ Report Generation | not captured yet | |
| Measurement I/O | not captured yet | |
| Instrument I/O ▸ Instrument Drivers | not captured yet | |
| Instrument I/O ▸ VISA | 10 / 73 (14 %) | `█░░░░░░░░░` |
| Instrument I/O ▸ GPIB | not captured yet | |
| Instrument I/O ▸ Serial | 5 / 8 (63 %) | `██████░░░░` |
| Mathematics | 85 / 101 (84 %) | `████████░░` |
| Signal Processing | not captured yet | |
| Data Communication | not captured yet | |
| Connectivity | 1 / 12 (8 %) | `█░░░░░░░░░` |
| Express | not captured yet | |
| Addons | not captured yet | |
| Favorites | not captured yet | |
| User Libraries | not captured yet | |

### Controls palette

| Subpalette | Covered | |
|------------|---------|---|
| Modern ▸ Numeric | 4 / 21 (19 %) | `██░░░░░░░░` |
| Modern ▸ Boolean | 10 / 13 (77 %) | `████████░░` |
| Modern ▸ String & Path | 4 / 5 (80 %) | `████████░░` |
| Modern ▸ Data Containers | 6 / 8 (75 %) | `████████░░` |
| Modern ▸ List, Table & Tree | 4 / 5 (80 %) | `████████░░` |
| Modern ▸ Graph | 3 / 21 (14 %) | `█░░░░░░░░░` |
| Modern ▸ Ring & Enum | 3 / 5 (60 %) | `██████░░░░` |
| Modern ▸ Layout | 1 / 5 (20 %) | `██░░░░░░░░` |
| Modern ▸ I/O | 8 / 19 (42 %) | `████░░░░░░` |
| Modern ▸ Variant & Class | 1 / 2 (50 %) | `█████░░░░░` |
| Modern ▸ Decorations | not captured yet | |
| Modern ▸ Refnum | 2 / 13 (15 %) | `██░░░░░░░░` |
| Fuse Design System | not captured yet | |
| Silver | not captured yet | |
| System | not captured yet | |
| Classic | not captured yet | |
| Express | not captured yet | |
| .NET & ActiveX | not captured yet | |
| Signal Processing | not captured yet | |
| Addons | not captured yet | |
| User Controls | not captured yet | |
| Actor Framework | not captured yet | |

### Windows and dialogs

| Window | Covered | |
|--------|---------|---|
| Project Explorer | 24 / 140 (17 %) | `██░░░░░░░░` |
| Front Panel | 46 / 133 (35 %) | `███░░░░░░░` |
| Block Diagram | 57 / 162 (35 %) | `████░░░░░░` |
| Debug Window | 10 / 18 (56 %) | `██████░░░░` |
| Error list | 7 / 8 (88 %) | `█████████░` |
| Timeout for Wait On Asynchronous Call | 3 / 3 (100 %) | `██████████` |
| Configure Condition | 3 / 4 (75 %) | `████████░░` |
| Cluster Size | 1 / 2 (50 %) | `█████░░░░░` |
| OVI Properties | 8 / 26 (31 %) | `███░░░░░░░` |
| Chart History Length | 2 / 3 (67 %) | `███████░░░` |
| Configure Express OVI | 10 / 12 (83 %) | `████████░░` |
| Set Time and Date | 3 / 4 (75 %) | `████████░░` |
| Select Error | 7 / 8 (88 %) | `█████████░` |
| Explain Error | 4 / 5 (80 %) | `████████░░` |
| Enum Constant Properties | 10 / 15 (67 %) | `███████░░░` |
| Edit Events | 15 / 42 (36 %) | `████░░░░░░` |
| Getting Started | 9 / 51 (18 %) | `██░░░░░░░░` |
| Polymorphic OVI | 22 / 42 (52 %) | `█████░░░░░` |
| Edit Instance Name | 2 / 3 (67 %) | `███████░░░` |
| New | 10 / 21 (48 %) | `█████░░░░░` |
| Create Project | 5 / 26 (19 %) | `██░░░░░░░░` |
| Open Items | 2 / 4 (50 %) | `█████░░░░░` |
| Object Properties | 2 / 4 (50 %) | `█████░░░░░` |
| Call Library Function | 2 / 9 (22 %) | `██░░░░░░░░` |
| Control Editor | 24 / 71 (34 %) | `███░░░░░░░` |

### Right-click menus

| Menus | Covered | |
|-------|---------|---|
| Every right-click menu captured | 1199 / 3781 (32 %) | `███░░░░░░░` |
<!-- /coverage:inventory -->
