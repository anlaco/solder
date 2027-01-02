# Changelog

Solder follows [semantic versioning](https://semver.org) while in development:
`0.MINOR.PATCH-alpha`, and from 0.4.0 on `0.MINOR.PATCH-beta`. A release that adds
features raises MINOR, one that only fixes things raises PATCH. The `-alpha` label
said the file format was not stable yet; `-beta` marks the maintainable version,
whose files keep opening, and stays a `0.x` (DT-048, DT-055). Until 1.0 every
release is tagged on `main` (DT-062); 0.4.1 to 0.4.3 came from `release/0.4`.

## Unreleased

## 0.27.1-beta — 2027-01-02

- **Fixed: a subOVI just placed on a diagram did not follow its OVI.** Controls, indicators and terminals given to the subOVI afterwards did not reach its node until the caller was closed and opened again. They appear at once now.
- **User events and dynamic registration, in the core** (DT-185): Create, Generate and Destroy User Event, Register and Unregister For Events and Flush Event Queue run, and an Event Structure handles what it is registered for. They are in Dialog & User Interface ▸ Events, their refnums go on the panel, and Edit Events lists under Dynamic what is registered for.
- **Abort OVI** (DT-189): a method of the Invoke Node that stops what Run OVI runs, and leaves the rest of the program going. Who waited for it has error 1039. A dialog it was showing closes.
- **Property Node: Value of a Table, or of a listbox of several rows, beside another property or through a reference.** It gave "cannot run yet".
- **A queue, a notifier or a user event goes when the run that obtained it ends** (DT-190), as in LabVIEW: an OVI that Run OVI or an asynchronous call runs no longer leaves them behind until the program ends.
- **Visible Items ▸ Label of a constant**: it gives its name to a user event and to a Bundle's element, shown or hidden. A Boolean Constant has its right-click menu.
- The packed Solder no longer opens Chromium's debugging port (`--remote-debugging-port`).
- The `.ovi` and `.octl` go to version 24: older files open as they were, and an older Solder does not open one saved by this version.

## 0.27.0-beta — 2026-12-31

- **Tree** (DT-187): Controls ▸ Modern ▸ List, Table & Tree has it. Its items, some inside others, are typed on the panel; the menu puts them in, takes them away, moves them in and out, disables them, and opens and closes them. Its value is the tag of the item
  selected, or an array of tags. A program fills it and goes through it with the Invoke Node (Add Item, Add Multiple Items to End, Delete Item, Move Item, Open/Close, Get Parent, Get Child...), linked to the Tree or by a reference to it, and a Property Node reads and writes the rest.
- **Tab Control** (DT-188): Controls ▸ Modern ▸ Layout has it. Controls, indicators and labels dropped or dragged over a page are on it, and only the page shown is seen, in the editor and in a built application. Its value is the page, an enum with
  the names of the pages, so a program reads it, changes it and has an event when it changes. Its menu adds, copies and takes away pages, and a double click on a tab types its name.
- **Listbox, Multicolumn Listbox and Table** (DT-186): Controls ▸ Modern ▸ List, Table & Tree has the three. Their items, headers and cells are typed on the panel, their columns widen by dragging, and the menu puts rows in, takes them away or disables them, shows headers, lines and bars, and says
  how many rows can be selected. A Property Node reads and writes the items, the headers, the first row shown and the rest.
- **References to OVIs** (DT-181): Application Control has Static OVI Reference, Open OVI Reference, Close Reference and Call By Reference. A static reference is linked to an OVI from its menu; strictly typed, it can be wired to a Call By Reference, which takes the
  OVI's terminals. Each reference to a reentrant OVI has a clone of its own, as in LabVIEW. Open OVI Reference opens the OVIs that are part of the program. The OVI Refnum is in the Controls palette.
- **Asynchronous calls** (DT-182): Application Control has Start Asynchronous Call, which starts the OVI of a reference and goes on, and Wait On Asynchronous Call, which gives its outputs when it ends; Timeout... in its menu says how long it waits.
  Open OVI Reference takes the options 0x80 (call and forget), 0x100 (call and collect) and 0x40 (many calls at once), as in LabVIEW.
- **Invoke Node** (DT-184): a node of Application Control that calls a method. By a reference to an OVI it runs it (Run OVI), sets or gets the value of one of its controls by its label, and gives them all their defaults; Create ▸ Invoke Node on a control or an
  indicator makes one that gives it its default. The node takes the class of the reference wired to it, and Select Method lists LabVIEW's methods, those that do not run yet greyed.
- **Shared clones and recursion** (DT-180): OVI Properties ▸ Execution ▸ Shared clone reentrant execution works, and an OVI that has it can call itself, directly or through others, as in LabVIEW. Such an OVI is not debugged yet: no
  probes nor breakpoints inside it.
- **Fixed: a program with several loops could stop with "The OVI can no longer go on"** when nothing was wrong, very rarely, in any OVI whose loops call subOVIs or wait on queues. In every beta since 0.10.0.
- **Fixed: the same false stop in two more cases** (DT-183), just as rare: a wait that ended, or an event that arrived, at the very moment the last thread had nothing left to do. The first, in every beta since 0.10.0.
- **Fixed: a loop could be left without running** beside as many loops without a wait as the computer has processors, and so could the answer of a dialog or a file (DT-183). Every loop has its turn now, as in LabVIEW. In every beta since 0.10.0.
- **Fixed:** a shift register whose initial value and next value were numbers of different types, such as a DBL and an I32, stopped the OVI from running. It now takes the wider type, as in LabVIEW.
- **Maps and sets** (DT-179): Programming ▸ Collection has LabVIEW's Map and Set, with their native functions, the constants, the wire and Build Map and Build Set that grow. A constant dropped into a map or a set gives it its type. A For Loop indexes one. On the panel, Data Containers has the Set and the Map: they show how many elements they have and
  go through them with their bar, a handle shows more, and a control dropped on a place gives it its type; as in LabVIEW, nothing is typed into them. What is of `vi.lib` is greyed.
- **Fixed: the default of a path, a variant, a VISA resource name or a DAQ task control** inside a subOVI, on a terminal the caller leaves unwired and in a global: a path came out as garbage and the others empty.
- Licensing (DT-177, DT-178, pending review by an intellectual property lawyer): the copyright holder is Angel Laforga
  Olabarria (ANLACO); the Contributor License Agreement 1.1 keeps Solder under the AGPL for ever and gives contributors
  their rights back if that promise is broken; the `.ovi` format's specification is under CC-BY-4.0 and its schemas
  under Apache-2.0, free for anyone to implement; `TRADEMARKS.md`, `NOTICE`, `REUSE.toml`, and a licence check of
  every file and dependency in CI.
- **Create SubOVI** (DT-164), as in LabVIEW: Edit ▸ Create SubOVI makes an OVI of what is selected on the block diagram and puts a call to it in its place, with its controls, its indicators and its connector; and Create ▸ Create SubOVI from
  Selected Wires, one that wires pass through. It warns of a loop with its Stop button and of an Event Structure, and offers an OVI apart when the call would wait for itself.
- **Undo and Redo as in LabVIEW** (DT-165): one history for the Front Panel and the Block Diagram, so that what is done in one is undone or done again from the other; a Run is no longer a step, and leaves what could be done again; the Edit menu
  names each step, and what is undone is selected.
- **The elements of a Bundle have names** (DT-161), as in LabVIEW: the labels of what is wired to it, through tunnels, shift registers, Case Structures and Select. So Flatten To JSON takes what a Bundle makes, and Unbundle By Name
  can name its elements.
- **Context Help** (DT-162): Help ▸ Show Context Help, Ctrl+H or the yellow question mark of the toolbar open a window that says what is under the pointer: a function with its terminals and what it does, the type a wire carries, why a
  wire is broken, a structure, a control. Ctrl+Shift+L locks it.
- **Explain Error is a window that stays open** (DT-163) while you work, and the menu of an error cluster of the front panel opens it on its error, or on its warning.
- **Fixed:** an indicator of a cluster you made with the names and types of an error (status, code and source) did not show what the program gave it once the run ended.
- **Fixed:** opening or saving another OVI could leave an empty step in Undo and take away what could be done again.
- **Fixed:** a subOVI copied from a saved OVI and pasted into one with no file was not found.
- **Fixed:** Build Array drew the word "undefined" on the block diagram.
- Clusters whose elements have the same types and other names are wired to each other, as in LabVIEW; before, the wire was broken.
- **Context Regions** (DT-164, Experimental): Edit ▸ Create Context Region puts one round what is selected, and what was in between goes out of it; Convert to SubOVI, in the menu of a region, makes an OVI of what it holds, whose outputs take the
  names of the indicators they go to. In the file what belongs to a region is under it, so moving the region changes one line of places.
- **A black shadow**, as LabVIEW's, under what is over a structure or a region and does not belong to it.
- An object dropped goes in the structure or region under the pointer, and a new structure takes everything its rectangle touches, grows to hold it and moves away what would be left under it, as in LabVIEW.
- **Auto Grow** (DT-166), as in LabVIEW: a structure grows by itself to hold what is put, moved or made larger in it, with its label, and pushes what is beside it. Its menu turns it off.
- **One Undo takes back a whole run of arrow presses** (DT-165), with the drag before it, as in LabVIEW; before, each press was a step.
- **A constant widens to the right as you type in it**, and one made by Create ▸ Constant to the left, away from its node, as in LabVIEW; before, all of them went to the left.
- **Run Continuously is some thirty times faster** (DT-160): the OVI is prepared once, not at every round, and small ones now go round more often than in LabVIEW.
- **Fixed:** moving a structure left behind the bends of the wires inside it.
- **Fixed:** a structure drawn inside a Context Region was not of the region.
- **Fixed (security):** in a project made by somebody else, Explore could open a file with its program and Run could start any program of the computer; and Build could delete and write files outside its folder, through a link left in it.
- **Updates are signed** (DT-167): Solder offers one only if its developer signed it, and says so when a release is not. This version still arrives without that check.
- **Security:** the installed Solder cannot be used as Node and takes none of its debugging options, loads its code only from its own archive, and refuses every permission a page could ask for (DT-169). `SECURITY.md` says how to report a fault.
- The specification no longer says that `capabilities` limits what an OVI can do: nothing enforced it. Run only OVIs from someone you trust (DT-168).
- **Fixed:** a Dequeue Element or an Enqueue Element that waited by one refnum of a named queue went on waiting when that refnum was released and another kept the queue. It now ends with error 1122, as in LabVIEW.
- **Fixed:** an OVI on a network share (`\\server\share`) did not find the subOVIs beside it.
- **Notifiers and occurrences** (DT-170): Functions ▸ Programming ▸ Synchronization has Notifier Operations, nine functions, and Occurrences, three, which wait, time out and remember as LabVIEW's do.
- **The refnum of a queue, a notifier or an occurrence can be a control, an indicator or a constant**, with Create ▸ on its terminal, so a subOVI can take it and give it back. Its wire shows the type of what it carries.
- **Fixed:** the terminals of the queue functions are where LabVIEW has them; Get Queue Status and Obtain Queue had some on the wrong side.
- **Fixed:** the refnum of a queue that an uninitialized shift register kept from one run to the next could name another queue of the new run. It is now error 1, as any refnum that is no longer valid.
- **One Button Dialog and Two Button Dialog** (DT-176), in Functions ▸ Programming ▸ Dialog & User Interface: a message with your own buttons, in a window of its own. The rest of the OVI goes on while it is open, and those of parallel
  branches are open at once, as in LabVIEW. A message taller than the screen has a scroll bar, where LabVIEW cuts it. In the command line, with nobody to ask, they answer as if closed.
- **Fixed:** an Expression Node with a very long formula, of thousands of terms, did not compile ("Maximum call stack size exceeded"). One with more than 256 parentheses, signs or powers one inside another now says it is nested too deep.
- **Large block diagrams compile faster and with less memory**: 100 loops one inside another take 0.8 s, from 2.9 s, and give the same program.
- The `.ovi` and `.octl` go to version 23: older files open as they were, and an older Solder does not open one saved by this version.
- **Fixed:** wrong results at the edges of some numeric functions, found by running 21,000 cases in LabVIEW and in Solder. Scale By Power Of 2 gave infinity when only 2^n was too large; Logical Shift moved to the right by a very large
  unsigned count; Mantissa & Exponent gave 0 for the smallest numbers and an exponent for infinity and NaN; Sign of NaN was 0; Rotate of a negative float, Swap Bytes and Swap Words of a float, Split Number of a negative I8 and a
  negative number to an infinity were not LabVIEW's.
- The wires of 38 functions end where LabVIEW's do, and nearly every function is drawn at its size.
- **`node cli/solder.mjs save-as file`** opens a file and saves it as an `.ovi`, such as an old `.sdg`. In a copy of the repository, Solder can also be given readers of other formats, a package of its own; it brings none, and never writes
  over a file that is not an `.ovi`.

## 0.26.2-beta — 2026-12-29

- **Fixed:** once in a great many Runs, an OVI with loops in parallel could end with "memory access out of bounds" when one loop used what another had just made and the memory had grown for it.

## 0.26.1-beta — 2026-12-26

- **Fixed (security):** a VISA resource name with an accented letter in the wrong place could close Solder with every program running in it.
- **Fixed (security):** a LAN instrument (`TCPIP::host::INSTR`) that broke the protocol, by fault or on purpose, could hold a VISA Read or Write for ever or take gigabytes of memory. They now end by their timeout.
- **Fixed:** after a VISA Read of a LAN instrument timed out in the middle of an answer, the next ones read it out of step.

## 0.26.0-beta — 2026-12-25

- **Errors** (DT-159), measured in LabVIEW: General Error Handler, with your own codes and descriptions, exceptions and its five types of dialog, now in the Simple Error Handler too; Find First Error; and the Error Ring,
  with its dialog Select Error, the call chain and descriptions with inputs. A dialog with Stop ends the program.
- **Run Continuously** (DT-160), in the toolbar: the OVI runs again and again until the button is pressed, Abort or an error.
- **Help ▸ Explain Error...** says what a code means, and OVI Properties ▸ Execution ▸ Enable automatic error handling can be turned off.
- Merge Errors takes arrays of errors. Clear Errors and Error Cluster From Error Code give what LabVIEW gives: the source says where the node is, with its message and, if asked for, the call chain.
- **Fixed:** the Allow debugging box of OVI Properties did nothing when it was pressed.
- The `.ovi` and `.octl` go to version 21: older files open as they were, and an older Solder does not open one saved by this version.

## 0.25.0-beta — 2026-12-25

- **Dates and times** (DT-158): the time stamp, a moment kept to the last bit, with its control, its indicator, its constant, a calendar to choose the day and exact arithmetic. With it, the rest of the Timing
  palette, measured in LabVIEW: Get Date/Time In Seconds, Get Date/Time String, Format Date/Time String with its codes, Seconds To Date/Time, Date/Time To Seconds, To Time Stamp, Elapsed Time with its dialog, High
  Resolution Relative Seconds and High Resolution Polling Wait. Dates are written in the language of the system and by the clock of its zone.
- **Fixed:** an object placed on the front panel where the diagram had a loop left its terminal drawn over the loop but outside it, so it was not read at each turn. It goes under the loop now.
- The `.ovi` and `.octl` go to version 20: older files open as they were, and an older Solder does not open one saved by this version.

## 0.24.0-beta — 2026-12-25

- **The rest of the String palette** (DT-156, DT-157), measured in LabVIEW with some 50,000 cases: Match Pattern, Match Regular Expression with its submatches (PCRE2), Normalize End Of Line, Format Value, Scan Value, the
  Additional String Functions, the conversions to bytes and UTF-8, and the folder Flatten/Unflatten String: bytes, JSON, XML and variants, with LabVIEW's texts and error codes.
- **Comparison:** Printable?, Lexical Class, Empty Array?, Is Value Changed and Is Path and Not Empty?.
- **Whole arrays and clusters** in 121 numeric, Boolean, comparison, conversion, character and number-to-string functions (DT-155): an array wired into Add, Sine or Greater? gives an array, element by element, and a cluster a
  cluster, field by field. Comparison Mode ▸ Compare Aggregates compares two arrays or two clusters whole. Select takes arrays, and Max & Min and In Range and Coerce strings.
- **Fixed:** a path inside a cluster of the front panel reached the program empty, and an indicator showed it empty (only in files made outside the editor, which does not put a path in a cluster yet).
- **Fixed:** the menus of the array functions that grow offered Numeric Palette instead of Array Palette; the greyed functions of Matrix had no icon; the label of Cluster Size... broke in two lines; an unwired input of
  Interleave 1D Arrays had no type, so Create ▸ Constant could not be used.
- The `.ovi` and `.octl` go to version 19: older files open as they were, and an older Solder does not open one saved by this version.

## 0.23.0-beta — 2026-12-25

- **The rest of the Array palette** (DT-154): Reshape, Transpose 2D, Sort 2D, Shuffle 1D and 2D, Interpolate, Threshold, Interleave, Decimate, Array To Cluster, Cluster To Array, Remove Duplicates, and
  the folders Unsorted and Sorted Array with Search Unsorted, Search Sorted and Insert Into Sorted Array. They were measured in LabVIEW, with empty arrays, NaN and indices out of range.
- **Arrays of strings and of clusters** in Replace Array Subset, Insert Into Array, Delete From Array, Sort 1D Array, Rotate 1D Array and Split 1D Array, which gave an error, and of clusters in Search 1D Array.
- **Fixed:** the engine ran out of memory after running about five different OVIs in one session. Each open OVI took over 1.2 GB on a computer with 28 processors and now takes 24 MB, and its first run
  starts in a quarter of a second instead of over two.
- **Fixed:** a function that the runtime library computes (paths, files, arrays, variants, special functions...) could give a wrong result with no error: its stack did not start at a multiple of 16, as
  compiled code counts on. No case of it is known in the functions of earlier versions; one of the next release showed it.
- **Fixed:** the wire of a constant made with Create on an input close to it was drawn as a loop.
- The `.ovi` and `.octl` go to version 18: older files open as they were, and an older Solder does not open one saved by this version.

## 0.22.1-beta — 2026-12-25

- **Fixed:** the extra input of (Incomplete) Gamma, (Incomplete) Beta and the two Elliptic Integrals can be wired as they are placed: the wire changes the function to the incomplete one, and deleting it goes
  back, as in LabVIEW. The same for any polymorphic OVI whose instances have different inputs.
- **Fixed:** the block diagram of the OVIs those four call did not draw its node.
- **Fixed:** those four had a generic icon in the palette, and the five greyed functions none.
- **Fixed:** What is new in Getting Started told of an old release, and Don't Add did not fit its button in Create Project.

## 0.22.0-beta — 2026-12-24

- **The special functions** (DT-153), in Functions ▸ Mathematics ▸ Elementary & Special Functions: 46 functions of LabVIEW's nine palettes, from Bessel, gamma, beta and the error functions to the
  elliptic integrals, primes and combinations. Compared with LabVIEW on 13,000 values: each gives LabVIEW's value, or the exact one where LabVIEW loses digits. The five whose value is a
  complex number (Zeta, Hankel and Kelvin) are greyed.

## 0.21.0-beta — 2026-12-24

- **The Formula Node** (DT-152), in Functions ▸ Programming ▸ Structures: formulas and small programs written as text, in LabVIEW's language: `if`, `for`, `while`, `do`, `switch`, arrays,
  `int32` to `float64` and its 39 functions. Its results were compared with LabVIEW's in 670 formulas. It is compiled to WebAssembly like the rest of the diagram, and Abort
  stops a loop with no end. The Error List says the line of a fault and marks where it is.
- The `.ovi` and `.octl` go to version 17, for the Formula Node: older files open as they were, and an older Solder does not open one saved by this version.

## 0.20.0-beta — 2026-12-24

The first step of the language's core after the App Builder: stacked shift registers, the Disable structures and the elementary functions of mathematics.

- **Stacked shift registers** (DT-149): the left terminal of a shift register takes several elements, for the values of two, three or more turns ago. Drag
  either edge of it, or use Add Element and Remove Element in its menu. All its elements have an initial value or none has: a mix breaks the OVI and the
  Error List says so.
- **Diagram Disable and Conditional Disable** (DT-150), in Functions ▸ Programming ▸ Structures. The first keeps code on the diagram without running it: only its enabled
  subdiagram is compiled, and an unfinished one in the others breaks nothing. The second chooses by what the OVI is compiled for (`OS==Linux`, `RUN_TIME_ENGINE==True` in a built
  application…), with the Configure Condition dialog.
- **Mathematics ▸ Elementary & Special Functions** (DT-151): the 38 functions of Trigonometric, Exponential and Hyperbolic, from Sine to Inverse Hyperbolic Cotangent, with Sine & Cosine,
  Sinc, the two-input arctangent, Power Of X, Y-th Root of X and Logarithm Base X. Each gives the value LabVIEW gives, or the exact one where LabVIEW loses digits.
- **Fixed:** what is wrong with the cases of a Case Structure (a value in two of them, one with no value, no Default) breaks the Run arrow while editing, not only at Run, and the
  Error List no longer calls the structure by its name in the file.
- **Fixed:** the examples Burst Bench and Settings Bench were marked modified by a Run with no edit, and saving them then changed them.
- **Fixed:** a menu taller than its window looked cut, as File in the Project Explorer: an arrow now says that it goes on. The wheel scrolls it, as before.
- **Fixed:** a cycle was reported with the nodes that come after it, and their wires were broken too. Only the cycle is marked now (issue #17).
- **Fixed:** the bends of the wires that go from different frames into one tunnel of a Case or an Event Structure overwrote each other in the file (issue #18).
- The `.ovi` and `.octl` go to version 16: older files open as they were, and an older Solder does not open one saved by this version.

## 0.19.1-beta — 2026-12-24

Fixes of wrong results in huge arrays and in the Case Structure, and of faults that a file written by hand could hide.

- **Fixed:** Initialize Array with sizes whose product does not fit in 32 bits (65536 × 65536) gave an array that read the memory after it. It
  now ends the Run saying that it ran out of memory, as do a 2D array and a Build Array of more than 2,147,483,647 elements (issue #2).
- **Fixed:** a file whose integer control or constant holds a value outside its type (1000 in an I8, -1 in a U8) ran with it, and a U8 could be
  4294967295. It is read rounded and at the end of the range, as LabVIEW does with one typed in a control (issue #8).
- **Fixed:** three faults that a hand-written file can hold ran instead of breaking the OVI: two wires into one input, where the last one won
  (issue #4); a wire that crosses a structure's border without a tunnel, or goes from one frame of a Case to another (issue #13); and a Case with a value
  also inside another frame's range, or with a fraction as a value (issue #6). The file opens with the fault marked.
- **Fixed:** a Case Structure compared its selector in 32 bits with a sign: 4294967301 in an I64 ran the frame `5`, and 4294967295 in a U32 the
  frame `-1`. It is compared in its own type, as LabVIEW does, its labels keep every digit of a 64-bit value, and a value that the type does not hold
  (-1 for a U32) breaks the Case.
- **Fixed:** the editor hung on Add Case After a frame with an open range (`0..`). The new frame has no value then.
- **Fixed:** a frame of a numeric or enum Case with no value, and not the Default, was never run and nothing said so. It breaks the OVI, as in a string Case.
- `solder run` says why a Run failed in one line, not with a JavaScript stack (issue #3), and a file that holds no object is refused with words (issue #14).

## 0.19.0-beta — 2026-12-24

- **The Event Structure** (DT-146), in Functions ▸ Programming ▸ Structures: the diagram sleeps until an operator changes a control, and
  each case handles its events in the order they happened, with none lost. It has Timeout, Value Change and the mouse's and the keyboard's
  events of a control, the pane and the OVI (down, up, move, enter, leave, wheel; key down, repeat, up), the event data node (OldVal, NewVal,
  Coords, Button, VKey…), the Edit Events dialog, the panel's lock and the limit of instances, in the editor and in a built application.
  With **Panel Close?** the program decides whether its window closes: a case that gives TRUE to Discard? keeps it open.
  The other events (menus, dragging, resizing) are greyed. Value (Signaling) now raises its event.
- A new example, `examples/burst-bench`: a producer/consumer with events, a queue and Panel Close?, the same in Solder and in LabVIEW.
- Another, `examples/settings-bench`: the same shape with variants, one event case for three controls of different types and settings that
  travel as attributes.
- **Variants** (DT-147): a wire that carries a value of any type, with its attributes. To Variant, Variant To Data and Set, Get and Delete
  Variant Attribute, the constant, and the control and the indicator, which show the data, the attributes and, with Show Type, the type.
  Select, Equal? and Not Equal? take them, and a case that handles controls of different types gives OldVal and NewVal as variants.
- While an OVI runs, typing in a control the value it already had counts as a change, and clicking a latched Boolean that the diagram has
  not read yet takes it back to FALSE, both as in LabVIEW.
- The `.ovi` and `.octl` go to version 15, for the Event Structure: older files open as they were, and an older Solder does not
  open one saved by this version.
- **Fixed:** an OVI that Solder had saved could not be opened again ("must match the pattern", "must be array", "must have a match"),
  since 0.17.0, when it held a cluster type with an element whose label has spaces, signs or accents, or no label (an Unbundle wired to
  it, an indicator made from it), a Bundle with nothing wired to its top, a case with its selector still empty, or a wire to the
  data of Write Delimited Spreadsheet. The files were whole: this version opens them.
- What a built application needs of its programs changed (host contract 8): today's programs run the applications built before too.

## 0.18.1-beta — 2026-12-24

Applications built with 0.18.0 carry the first two of these faults inside: build them again with this version.

- Fixed: an OVI lost memory each time an array of strings, of clusters with strings or of rows was filled again: a For Loop that builds one inside
  another loop took more on every turn, until a program that runs for days had none left.
- Fixed: an OVI that stays open lost 64 kB for each thread at every Run.
- Fixed: on wasmtime, Solder kept the memory of every Run after it was over, and so grew each time an OVI ran. Built applications did not.
- Fixed: a Run that needs more memory than there is ends saying so, not with "memory access out of bounds".
- Loops that run at once no longer wait for each other to take memory (DT-148): eight that turn numbers into text go some 40 times faster than before.

## 0.18.0-beta — 2026-12-22

- **An OVI can be built into an application** (DT-145), on Linux and Windows: a folder with its program, its panel and its
  libraries, which needs no Solder, Node or Electron. In a project, Build Specifications ▸ New ▸ **Application (EXE)** opens its
  Properties (Information, Source Files and Version Information; the other pages are greyed and say why), and its menu has Build, Run and
  Explore. Each build raises the version unless told not to. Solder's installers carry what the applications need, so nothing
  is downloaded. From the command line, inside the repository: `node cli/solder.mjs build file.ovi`.
  It is new and on trial: an application has not been left running for days yet, and on Windows it was tried in a virtual machine only.
- The `.sdproj` goes to version 3, for the build specifications: older projects open as they were, and an older Solder does
  not open one saved by this version.
- The libraries a built application calls run in a process of their own (DT-145): one that crashes gives error 1097 at its
  node and the application goes on. The editor still calls them inside its Run's process.
- On Windows, a library called in the UI thread that makes windows or timers is now attended to between calls.
- **Fixed:** running an OVI again without closing it drew the points of its earlier Runs once more in its Waveform Charts, and an
  indicator the new Run did not write went back to the last Run's value.
- **Fixed:** while an OVI runs, a click within 4 pixels of the edge of a control's box selected the control, as while
  editing, instead of letting the user type.
- **Fixed:** a control that a Property Node had left disabled when a Run ended ignored the value it was given before the
  next Run, which started with the old one.
- **Fixed:** on wasmtime, a large diagram took very long to start running, more so the more wires it had alive at once
  (2000 additions in 40 branches: over 20 s, now about 1 s). The code that lets the debugger stop at each node was the
  cause; how fast an OVI runs has not changed.
- **Fixed:** a Property Node that read an indicator's Value before anything wrote it in that Run got 0, or what the last
  Run had left, instead of the value the panel was showing.
- Inside the repository, the core's compiler is now TypeScript too (DT-135 step 4.3), checked strict by `npm test`;
  the code it emits is the same, so nothing a user sees changes.
- Inside the repository, the error dialogs (automatic error handling and the Simple Error Handler) now decide their
  error and compose their message inside the compiled OVI, and only ask the host to show the window (DT-141); the
  error texts have one source. The messages and dialogs are the same as before, on both engines.
- Inside the repository, on wasmtime the file functions now read and write the disk in Rust, without going through
  JavaScript, and a Run's files left open are closed by the engine, Abort included (DT-142). What a user sees is the
  same on both engines.
- Inside the repository, the Property Node (DT-143) and the Call Library Function Node (DT-144) are now computed inside the
  compiled OVI. A library call takes about 20 µs on wasmtime where it took about 200. When a diagram writes a property
  of a control several times between two frames, the window now gets only the newest value.

## 0.17.1-beta — 2026-12-20

- Solder now describes itself as **inspired by LabVIEW**: the README, the roadmap and the package's description say
  so, and the README states that LabVIEW is a trademark of National Instruments and that Solder is not affiliated with
  NI (DT-139).
- **Fixed:** a Run pressed on the Block Diagram that stopped on an error showed its error dialog inside the Front Panel,
  hidden behind the diagram, so the Run looked hung. The error dialogs (automatic error handling and Simple Error
  Handler) are now windows of their own, as in LabVIEW (DT-137): centred on the screen, modal over the OVI's windows;
  the automatic one brings the Block Diagram forward. Closing one with its ×, Esc or Alt+F4 answers Stop for the
  automatic dialog and Continue for Simple Error Handler's, as LabVIEW does.

## 0.17.0-beta — 2026-12-19

- A release that nobody has chosen a panel style for opens in **Solder** again: Gummy's run as the default, the joke of
  0.16, ends (DT-058 §6). Gummy stays in Tools ▸ Options, and a style chosen there is always kept.
- An enum wired to Split Number or Join Numbers no longer throws an error each time the diagram works out its types: the
  enum counts as its U16, as in every conversion, and the outputs are U8 (Split) or U32 (Join).
- Inside the repository, Solder's code can be written in TypeScript (DT-135): only syntax that can be deleted, run
  with no build step (Node strips the types; the editor's scheme strips them for its windows), and checked strict by
  `npm test`. Files move from JavaScript one at a time, starting with the core's model; nothing a user sees changes.
- **Security:** the engine's wasmtime goes from 48.0.0 to 48.0.12, the latest patch of the same long-term-support
  release; 48.0.0 lacked twelve patch releases with fixes for a critical fault in Cranelift (jump offsets that could
  overflow at the extremes of their range, fixed in 48.0.11) and high ones (Cranelift's loop-invariant code motion,
  Winch's table instructions). The editor runs on **Electron 45.8.2 (Chromium 156.0.8078.159, Node 24.24.0)**, the
  latest patch of its major (DT-133 §1). The `semver` that the update check carries (DT-082) goes to 7.8.6, which
  fixes a regular-expression denial of service. The Rust crates (napi, libffi, libloading and others) take their latest
  compatible patches, and Solder's native code is built with **Rust 1.100.1** instead of 1.97.1 (DT-114 §1).
- Every Run now executes in the run process, on V8 as on wasmtime, and both windows of an OVI are viewers of it
  (DT-134 stage c1): Run, Abort, controls, the debugger and the Run's dialogs work the same from either window, a Run
  no longer dies or is orphaned with the page that pressed Run, and an OVI's state between Runs survives its first
  Save. If that process ends, its Runs end with a message and the next Run starts a new one.
- While an OVI runs, its Front Panel's title drops "Front Panel" and the asterisk, in the window and in the Window
  menu, as in LabVIEW (DT-134 stage c2). Closing the Front Panel of a modified running OVI asks to save while the Run
  goes on; Don't Save aborts it.
- File ▸ Exit with OVIs running first asks "Abort Running OVIs" with the list of the running top-level OVIs (Quit /
  Cancel), then the save questions, as in LabVIEW (DT-134 stage c3); a Cancel at any of them leaves every Run going on,
  and nothing is aborted until every question is answered. Exit now asks about every modified OVI, subOVI kept in
  memory and project in one "Save changes? (Exit)" dialog that can answer for the rest (Save - All / Don't Save - All).
- The "Apply same action to the remaining N affected items" box of Close All, Close Project and Exit counts every
  modified item, as LabVIEW does (it said one fewer), lists the affected items, and is shown only on the first question.
- Inside the editor, a run service in the engine process holds the OVIs in memory and their Runs, on V8 or
  wasmtime, apart from any window (DT-134, not yet wired to the windows): an OVI lives while a window or a reference holds it, the last one to let go of a running OVI
  aborts it and takes it out of memory as LabVIEW does, and every window sees the same Run, one opened in mid-Run
  included.
- Inside the editor, a Run now goes through one engine interface over V8 and wasmtime (DT-126 §8): an Abort pressed
  while a Run still waits for its instrument port now stops it, and a Run after the engine process restarted while
  idle starts a new session instead of leaving the windows stuck in Run mode. A contract test runs one OVI on both
  engines and expects the same events.
- The editor runs on **Electron 45.7.0 (Chromium 156, Node 24.23)** instead of Electron 40.10.6 (Chromium 144),
  which Electron stopped patching on 2026-07-01; 40 carried high-severity faults in sandboxing, popups and protocol
  handlers. From now on every release takes the latest patch of its Electron major, and the major is jumped before it
  falls out of support (DT-133). The development tools behind `npm run dist` were brought up to their patched
  versions too (electron-builder 26.18).
- **No window of the editor leaves Solder's own pages** (DT-133 §4). Before, a page could send its window to any web
  address, where that page found the editor's bridge to files, Runs and instruments, or open windows of its own; now
  any navigation outside `solder://editor/` is cancelled and every window a page asks for is refused.
- `npm test` runs as many test files at once as the cores **and the free memory** allow, about half a gibibyte each,
  instead of one per core. On a machine with many cores and little memory (28 and 14 GB) the suite rose to 12.8 GB and
  Ubuntu's `systemd-oomd` killed it with the session that ran it; with the limit it also runs faster. Set it by hand
  with `SOLDER_TEST_CONCURRENCY=N` or `npm test -- --test-concurrency=N`.
- Every file the core reads (`.ovi`, `.octl`, `.sdp`, `.sdproj`) is validated against its JSON schema when it is
  read, after its version is migrated, by a validator generated from the schema ahead of time (`npm run schemas`,
  kept in `core/model/schema/`; DT-132, issue #14). A file that does not validate is refused with a message that
  names the object — the item, node, structure, frame or wire that holds the failing rule — and the connector's
  own rules are checked beside the schema: a terminal that names no panel element, an element named twice, two
  terminals in one cell, and an output that is `required` (spec/02 §4.5). Before, names like `a b` or `1x`, a Case
  frame with neither `match` nor `default`, two Default frames, an empty cluster and an unknown capability
  section all read without a word.
- The negative corpus `docs/schema/examples/casos-no-validos.json` now runs in `npm test`, case by case
  (DT-132 §6).
- An `.ovi` with a **repeated name** is refused when opened, with a message that names it: the namespace is flat,
  every name unique across the whole OVI — nodes, structures, tunnels, shift registers and panel items alike
  (spec/02 §3.1, spec/03 Rule 6; issue #5). Before, `check` accepted two nodes named `k` and `run` used the last one,
  and a shift register repeated in two loops failed with a nameless "The type of one of the ends cannot be
  determined."
- Every error `cli/solder.mjs check` reports now says what it is about: `the wire b.result → r.value: …` or
  `the node "Add": …`, instead of the reason alone (issue #5).
- A hand-written `.ovi` that gets past the reader no longer crashes with a JavaScript stack: it is refused with a
  message that names the object (issue #12, spec/03 §1). A node whose type is a name of `Object.prototype`
  (`toString`, `constructor`) is refused by the reader as a block that is not in the catalog; a Case frame that
  matches a value of another kind on an integer selector, a panel or constant type that is an array of arrays
  (spec/03 §3.3) and a tunnel wired on the wrong side of its structure (spec/03 Rule 5c) are refused too. Before,
  the first two died in the compiler with a `TypeError`, the third in the encoder with a `RangeError`, and the last
  two gave wrong results or a nameless "Stackless: a sequence ends with values left on the stack."

## 0.16.1-beta — 2026-12-11

- In Gummy, a Waveform Chart's plot no longer runs across the whole panel: the gummy worms' shadow had undone the
  clip of the plot area, so the chart's history showed outside the graph.

## 0.16.0-beta — 2026-12-11

- A new sample panel style, **Gummy**: every control becomes a jelly sweet in five flavours, buttons squash when pressed
  and spring back, switches slide a marshmallow, LEDs swell as they light, and a graph is a slab of grape jelly with gummy
  worms for plots and sprinkles for its grid. All of it is one CSS sheet over the same panel, to show how far a style
  goes. It brings its own rounded fonts, Fredoka and Nunito (SIL Open Font License).
- **Gummy is the featured style of this release**: whoever has not chosen a style sees their panels as sweets. It is a
  joke for a release or a few; then the default goes back to Solder. A style chosen in Options is always kept.
- **Tools ▸ Options** opens LabVIEW's Options dialog. Its Front Panel page has Solder's **Panel Style** group: choose
  Old School, Plain, Solder, Solder Night or Gummy and every open panel changes at once; the choice is kept for the next
  start. The other pages are shown greyed, as they are not done yet.

- **Queue Operations** (Programming ▸ Synchronization): Obtain Queue, Enqueue Element, Enqueue Element At Opposite End,
  Lossy Enqueue Element, Dequeue Element, Preview Queue Element, Flush Queue, Get Queue Status and Release Queue, with
  LabVIEW's timeouts, errors and named queues, for the producer/consumer pattern. Queues of any element type; a wait never
  blocks a thread (DT-130, measured).

- A wire keeps its bends when a node it is wired to moves, as in LabVIEW, while they still lead the right way; a bend left
  behind its source is redone 7 px after the source, and a wire whose input is now behind its output goes round the
  input's node 5 px outside it instead of looping back across the diagram (measured, labview-captures/reports/
  2026-12-10-wire-move.md). Moving the Add of x + y no longer leaves its wires in long detours over each other.
- A click selects a tunnel or a shift register, as in LabVIEW, instead of always starting a wire: the box (9 x 9 for a tunnel,
  16 x 12 for a shift register terminal) is the arrow, a click on either terminal of a shift register selects both, and the wire
  starts from a 6 px zone just outside the box on a side with no wire. "i", the conditional terminal and the Case selector wire
  only by the zone measured on their data side.
- Wires are drawn like LabVIEW's, on whole pixels: a scalar wire is exactly 1 px and a 1D array's 2 px in every stretch, with no
  halo and no change near a terminal, a bend or a tunnel (before, each stretch anti-aliased differently). Junction dots and the
  selection sit on the wire.
- Experimental: the docked view has splitters (DT-101 §5). Drag the strip between the Project Explorer and the middle, and,
  with the middle split (Ctrl+T), the one between the Front Panel and the Block Diagram; a double click puts a division
  back to its first size. The sizes are kept in the application's preferences, and no part can be dragged below its minimum.
- Experimental: **Context Regions**, Solder's own and not LabVIEW's (DT-131). With the Experimental switch on (the
  docked view's), Functions ▸ Programming ▸ Structures offers a Context Region: a named frame that groups part of a
  block diagram into a chapter. What it encloses belongs to it and moves and is deleted with it; wires cross it freely
  and the compiled OVI does not change. It is Free (it grows to hold what is dropped in it) or Fixed (it refuses what
  does not fit), and Fit to Visible Area sizes it to what the diagram shows, so a big diagram can be read one screen at
  a time. View ▸ Context Region Index opens a panel beside the diagram that lists the regions as a tree and brings the
  one clicked to the centre. A file that holds regions opens and runs the same with the switch off. The `.ovi` format goes to version 14; older files open as before.
- The editor runs OVIs on the wasmtime engine by default, the engine built applications will run on, so that faults of
  the engine are found while programming (DT-114). `--engine=v8` (or `SOLDER_ENGINE=v8`) runs them on V8 as before.
  Trying it found that on wasmtime every Run after the first of an OVI failed with "this host gives no external
  buffers"; fixed before the switch, and the editor's way of reaching the engine's memory is now tested under
  Electron's own V8 in `npm test`.
- A Property Node that only reads or writes Value of a control or indicator runs inside the compiled OVI: 10 000
  writes take about 1 ms instead of 0.6 s on the wasmtime engine, and still wait for the drawing while a window shows
  the panel, as LabVIEW does (DT-126).
- A Property Node writing Value with the OVI's window open waited a whole frame of the display for each write, so
  10 000 writes took more than two minutes in the editor; the window now confirms a write as soon as it has the value
  and draws it at the display's pace, as LabVIEW's user interface thread does (DT-072).
- A Property Node writing Value no longer waits for the window at all: the running OVI keeps the panel and the window
  shows what changed at its own pace (DT-127). In LabVIEW only the time of a write depends on that wait (measured).
- Visible, Disabled, Key Focus, Label.Text and Position of a Property Node are answered by the running OVI itself,
  without a round trip to the window for each row (DT-127).
- While an OVI runs, the Front Panel redraws only the indicators whose value changed instead of the whole window, so
  a busy panel leaves the editor more time (DT-127). What a running OVI changes reaches the window as its newest state,
  painted once a frame, so a loop writing Visible or a control's Value every turn cannot freeze the window.
- What changed on a running OVI's front panel is gathered by the compiled OVI itself and handed to the window in one
  piece (DT-126): charts update faster on the wasmtime engine.
- What you type or click on a running OVI's controls reaches the compiled OVI through one checked door (DT-127): the
  OVI itself refuses a value for a control that is disabled, that is not a control, or whose shape is wrong, and only
  the newest value of each control is carried between two passes over the panel, however fast it changes.
- A compiled OVI carries the version of the host contract it was compiled against, and the engine refuses to run one of
  another version with a message that says to compile it again (DT-126). Each function a compiled OVI asks of its
  host names the capability it belongs to (clocks, debugger, dialogs, instruments, files, panel, libraries, globals),
  the base of the build targets to come.
- Decimal, Hexadecimal and Octal String To Number read an integer exactly, as LabVIEW does: the number went through a
  double and an I64 or U64 past 2⁵³ lost its last digits. Decimal saturates in the output's range and an unsigned output
  takes no minus sign; hexadecimal and octal read a bit pattern (FFFFFFFF into an I32 is −1), the largest value when the
  digits do not fit, and now take a minus sign, which negates modulo the width.
- String Subset, Replace Substring, Search and Replace String (without regular expressions), To Upper Case, To Lower
  Case, Reverse String, Rotate String, Trim Whitespace and the comparison of strings (in Comparison functions and in a
  Case selector) are computed inside the compiled OVI by the runtime library (DT-120), and so is Number/String
  Conversion: Number To Decimal, Hexadecimal, Octal, Fractional, Exponential and Engineering String, and Decimal,
  Hexadecimal, Octal and Fract/Exp String To Number, and Array To Spreadsheet String and Spreadsheet String To Array.
  A width or precision in their format counts bytes, as a LabVIEW string is bytes. Write and Read Delimited
  Spreadsheet compute their text and arrays inside too; only the file is left to the computer. So do Format Into
  String and Scan From String, with the source of their errors ("… (arg 2) in A.ovi->B.ovi"): no string function is
  computed in JavaScript any more.
- Random Number, Random Number (Range) and the Expression Node's rand() are computed inside the compiled OVI by one
  generator (SplitMix64) that the Run seeds from the computer's entropy, the same on every engine; two clumps on two
  threads never draw the same number (DT-120 §3).
- The file functions (Open/Create/Replace File, Close File, Write to and Read from Text File, Get File Size, Delete,
  Write and Read Delimited Spreadsheet, File Dialog) are computed inside the compiled OVI by the runtime library, as
  steps between requests the computer answers: open, read, write, close, a dialog (DT-125). Read Delimited
  Spreadsheet's mark after read and max characters per row count bytes, as a LabVIEW string is bytes.
- On wasmtime, a Run on the pool of threads could fail with "Offset is outside the bounds of the DataView" when a
  thread had grown the memory and the coordinator then read it, as the automatic error dialog does.
- The Expression Node's mathematical functions (sin, cos, tan, their inverses and hyperbolic forms, exp, expm1, ln,
  lnp1, log, log2, cot, csc, sec, sinc, getexp, getman, mod, rem, sign) and `**` are computed inside the compiled OVI,
  correctly rounded: each result is the double nearest to the exact value, the same on every engine (DT-123). They
  were JavaScript's, which misses the last digit on some arguments. getexp and getman of the largest double gave a
  mantissa of 0, and NaN ** 0 gave 1 where LabVIEW gives NaN.
- An I64 or U64 keeps every digit outside the compiled OVI (DT-122): indicators, arrays and clusters showed values
  past 2⁵³ rounded (an I64 9007199254740993 as …992, the largest U64 as 18446744073709552000), typing into a 64-bit
  control or constant rounded them too, and a U64 array constant past I64's range was compiled as 0. A 64-bit value is
  now a BigInt on the panel, in constants, probes and the clipboard, and the `.ovi` file keeps all its digits, which
  Solder reads back exactly.
- Sort 1D Array sorts U32 and U64 arrays by their unsigned value and puts NaN after every number, as LabVIEW does;
  values of 2³¹ and more sorted before the small ones.
- The path functions (Build Path, Strip Path, Path To String, String To Path, Path Type, Path to Array of Strings,
  Array of Strings to Path, Empty Path? and Equal? on paths) are computed inside the compiled OVI by Solder's runtime
  library, written in Rust and compiled to WebAssembly (DT-121).
- The array functions Replace Array Subset, Insert Into Array, Delete From Array, Sort 1D Array, Rotate 1D Array,
  Split 1D Array and Increment/Decrement Array Element are computed inside the compiled OVI, in WebAssembly, no longer
  by the host (DT-120).
- Concatenating and Conditional tunnels (DT-119), as measured in LabVIEW: a loop's output tunnel can be Last Value,
  Indexing or Concatenating, which joins the arrays of every iteration (the rows of 2D arrays, the shorter ones padded),
  and any of the three can be Conditional, taking an iteration's value only when its condition is true. An unwired
  condition breaks the OVI with LabVIEW's message, and a scalar into a Concatenating tunnel breaks its wires.
- The schema of the `.ovi` file knows Build Array's Concatenate Inputs, which every saved Build Array writes.
- The For Loop's conditional terminal (DT-118), as measured in LabVIEW: Visible Items ▸ Conditional Terminal on the
  loop's border adds it, and the loop stops at N, at the end of an indexed input or after the iteration whose condition
  stops it, whichever comes first; Stop if True or Continue if True, and N's terminal shows it. An unwired terminal
  and an unwired N break the OVI with LabVIEW's messages. OVIs are saved as format version 13.
- Global variables run in the core (DT-116), as measured in LabVIEW: a global is an `.ovi` of kind global (format
  version 12), and a Global Variable node reads or writes one of its controls or indicators by label. Its value is one
  for every Run, subOVI and clone, starts at the global's saved default and is not reset when a Run starts; it is kept
  by the engine's store of globals, in Rust, and moved as flat bytes the module makes itself. An unwired node, an item
  that is not there and a missing global break the OVI with LabVIEW's messages. In the editor, File ▸ New ▸ Global
  Variable opens a global's Front Panel alone, "Global N", with LabVIEW's toolbar and corner; the Global Variable is
  on the Structures palette, drawn as in LabVIEW (its globe, its item, black when the item is gone, faded when the
  global's file is missing), with its menu: Select Item, Change To Read or Write, Create, Open Front Panel (a new
  untitled global for a node with none), Remove and Rewire, and its label. Select an OVI... on a global places a node
  writing its first item. An OVI that uses an untitled global asks to save it first, and then follows its file. A
  global's open Front Panel shows its values live while OVIs write them, and what is typed there is what the OVIs read;
  a global forgets its values and starts again from its defaults once nothing open uses it.
- Fixed: a cluster control with an array inside lost the array when the OVI ran, so the diagram saw it empty.
- Contributors now sign a Contributor License Agreement (`CLA.md`) once, by a comment on their first pull request:
  they keep their copyright and give anlaco a licence to use and relicense their code (DT-117). `CONTRIBUTING.md`
  explains how to contribute.
- Local variables run in the core (DT-111), as measured in LabVIEW: a local writes its control so that the terminal,
  the panel and the next Run see the new value; it reads an indicator's last value, which a Run does not reset; it
  writes a chart's history; and in a subOVI the local and the terminal share one value. A Boolean with a latch action
  and a local, a local with no item and an unwired local break the OVI with LabVIEW's messages. In the editor it is on
  the Structures palette and on every control's and indicator's Create menu, drawn as in LabVIEW, with its menu: Select
  Item, Change To Read or Write, Find, Create, Remove and Rewire, and its label. The editor now bundles the free
  Liberation Sans font, so a local is as wide on every system.
- A second engine runs OVIs (DT-113, DT-114, experimental): wasmtime inside Solder's addon, with every host function
  still answered by today's JavaScript. `SOLDER_ENGINE=wasmtime` picks it on the command line and in the editor (or
  `--engine=wasmtime` for the editor), where the Runs then execute in the I/O process; V8 stays the default. `npm test`
  runs the tests that run OVIs on both engines.
- On the wasmtime engine, VISA Open, Write, Read and Close are answered by the engine itself, in Rust, and LabVIEW's
  behavior around them (an error in passed on, the defaults, the error out and its source) is computed inside the
  compiled OVI, so the same code will serve built applications (DT-128). A Read waiting for an instrument still holds
  back nothing else, and Abort still ends the Run at once. Linux only until the Windows engine is rebuilt.
- Running an OVI that opens an instrument without closing it opened a new connection every time, which an instrument
  that takes one connection refused; a VISA Close or Write given only a resource name did not find the session another
  OVI had left open. As in LabVIEW, an Open of a resource already open now gives its session, and a name finds its open
  session from any OVI, after the one that opened it stopped (DT-128, measured).

## 0.15.3-beta — 2026-11-27

- The Feedback Node runs (DT-109), as measured in LabVIEW: its initializer, its delay, its enable terminal, the memory
  it keeps from one Run to the next when nothing initializes it, and an initializer moved out to a loop. It is on the
  Structures palette, drawn as in LabVIEW (its delay, enable terminal, Z-transform header and an initializer on a loop's
  border), with its menu (Show Enable Terminal, Change Direction, Move Initializer One Loop Out and In) and its
  Properties dialog. A wire finished from an output to an input that would close a cycle becomes a Feedback Node, as
  LabVIEW does (arrow left for a wire that goes leftwards, right for one that goes forwards), and a shift register
  and a Feedback Node swap with Replace with Feedback Node and Replace with Shift Register, the initializer and the
  wires of the pair going where LabVIEW puts them.

- '\' Codes Display on string constants, controls and indicators (#23, DT-110): `\n`, `\r`, `\t`, `\s`, `\b`, `\f`,
  `\\` and `\XX` are shown and typed as in LabVIEW, so `*IDN?\n` typed in '\' Codes ends with a real line feed. The
  display style is saved with the OVI. Strings now keep every byte: a byte that is not valid UTF-8 (an instrument's
  binary answer, a `\FF` typed in '\' Codes) is no longer turned into U+FFFD on its way through the panel, the file
  and the runtime.

- Fix: VISA Close did nothing when an error came into it, so an OVI whose VISA Read ended in a timeout (the usual
  ending of a Read over a SOCKET resource, as in #23) left its connection to the instrument open, one more on every
  Run, until an instrument that takes few connections stopped answering. Close now closes its session with an error in
  too and passes that error on unchanged, as LabVIEW does (measured).

## 0.15.2-beta — 2026-11-26

- Fix: a numeric value of Inf, -Inf or NaN (a constant, a control's default, an array's element, a cluster's element)
  was saved as nothing and came back as 0 when the OVI was opened again, changing what the OVI computes without a
  word; the same when it was copied into another OVI. It is saved as LabVIEW shows it, `"Inf"`, `"-Inf"` or `"NaN"`
  (DT-108). An OVI saved before with such a value still opens with 0 there: the value is not in the file.

- Fix (#22): an `.ovi` whose constant or control holds a value of the wrong kind, such as a String Constant's value
  written `{ "type": "string", "value": "X" }` instead of `"X"` by a tool, is refused when it is opened, with a message
  that names the object and says what its value must be. Before, it was read, the compiler failed with a JavaScript
  error and the editor's window closed without a word. Files that Solder writes were never affected.

- Fix: Abort pressed in the first instant of a Run, while it was still getting ready, could be lost, and the OVI ran
  on to its end as if nothing had been pressed. It now stops, however early it is pressed.

## 0.15.1-beta — 2026-11-26

- Fix (#23): VISA, the file functions and the Call Library Function Node work in the installed app. Every installed
  copy, on Windows and on Linux, stopped the first OVI that used them with "Solder's I/O could not be loaded: the
  memory bridge does not load" (LoadLibraryExW or dlopen failed): the bridge was looked for inside the app's archive,
  which the system cannot load a library from, instead of beside it. Running from the repository was not affected.

## 0.15.0-beta — 2026-11-25

- Fix: in the docked view, a control editor's window (it stays floating) opened with no menu bar and no toolbar; it
  keeps its own now, and the docked OVIs still use the docked window's.
- A panel Numeric control linked to a type definition shows its menu rows (Review and Update, Auto-Update, Open Type Def.,
  Disconnect, Show OVI Hierarchy, Explore...), and Make Type Def. works on a free one. A scalar instance follows its
  definition's block when it changes (a Numeric replaced by a Round LED), staying a control or an indicator. The control
  editor's page title takes the kind of the file it opened.
- New controls the LabVIEW way (DT-107): My Computer's or a virtual folder's New ▸ Type Definition, File ▸ New... ▸
  Other Files ▸ Custom Control and Type Definition (with Add to project), and Edit ▸ Customize Control... or Advanced ▸
  Customize... on one control, which opens an unlinked copy. A new control editor opens empty, 1092 × 697, and closes
  with no question while empty; one of a project is an item of its tree until it is saved or closed. Select a
  Control... in the Controls palette, and dragging an `.octl` from the Project Explorer, place it on the Front Panel: a
  custom control copied, a type definition linked; on the Block Diagram, Select an OVI... or the drag places a type
  definition of a numeric as a linked constant. A file of no object or several places nothing, as in LabVIEW.
- Format version 10: an `.octl` holds the control editor's whole panel, `objects`, none or several, as LabVIEW saves a
  `.ctl`; only one with exactly one object is placed or followed. Before, a second control dropped in the control
  editor was lost on Save. Files of version 9 and older still open.
- Fix, cosmetic (measured in LabVIEW): a constant that follows a type definition shows LabVIEW's dark corner triangle,
  and a linked control's terminal a black one; the linked menus put Find ▸ and Description and Tip... where LabVIEW
  does; the Application Instance box at the bottom left shows only for an OVI in a project, sized to its text with a
  black border, and its right click opens LabVIEW's two rows; Old School's enum field no longer sticks out 6 px of its
  box; docked, a new OVI's Block Diagram no longer flashes before its Front Panel.
- Front Panel: the Enum, Text Ring, Menu Ring and DAQ name controls resize both ways, down to LabVIEW's narrowest
  boxes; a taller enum or ring keeps its arrows at their size, at the top and the bottom, and a taller VISA resource
  name or DAQ name its dropdown arrow, centred. Every resize rule is now LabVIEW's measured one: Booleans shrink to
  5 × 5, the error cluster to 13 × 13, the graphs to 99 × 55 (the XY Graph 97 × 55), and a file refnum no longer
  resizes.
- Front Panel: the elements of a cluster are edited as the controls they are (DT-106): select them alone with their handles,
  operate them, move them within the cluster and out of it, delete, cut, copy, paste, nudge them with the arrow keys, and
  drop controls from the palette into the cluster's interior; the control editor's background opens the Controls palette.
  A click on a cluster's empty interior selects nothing (only its frame selects the cluster).
- Type definitions: the objects that follow one now follow it (DT-104, stage b). An OVI opens with its instances
  updated from their definitions, silently (not modified); one whose update would lose a default it holds, or that has
  Auto-Update unticked and differs, breaks the OVI and says so in the Error list. In the control editor File ▸ Apply
  Changes (enabled once the ring or the object changes in more than default values, as measured) updates the open OVIs
  that follow it; Save writes the file and does not apply, so the instances that differ break until Apply. The
  instance's menu has Disconnect from Type Def. (asks, then unlinks the object and changes nothing else) and
  Auto-Update from Type Def. (ticking it again follows at once). The elements of a linked cluster cannot be cut or
  deleted, and an object dropped on it stays outside. Review and Update from Type Def... stays greyed until its
  window is built. File ▸ Save and Save As work in the control editor. Its Edit menu has the Front Panel's rows
  (Undo, Redo, Cut, Copy, Paste, Delete, Select All, Make Current Values Default, Reinitialize Values to Default), so a
  definition's default values can be set; changing only a default leaves Apply Changes greyed. A type definition keeps
  its cluster's size (the `.octl` has an optional `w` and `h`); a strict instance takes it and a non-strict one keeps its
  own. Ctrl+S pressed again while a save is still asking about new, unsaved files no longer stacks another question.
- Fix: saving an OVI that follows a type definition made by Make Type Def. and never saved no longer writes a link to
  nothing. As in LabVIEW, it first asks '"Untitled 1" refers to new, unsaved files…' (Yes / Cancel), names each
  definition in "Name the Control (Control N)" and then saves the OVI, its objects following the files (DT-104, stage
  a3); the same for an OVI closed with Defer Decision.
- Type definitions: Make Type Def. and Open Type Def. on a panel cluster, a Cluster Constant and a Numeric Constant
  (DT-104, stages a2 and a2b); a constant's type definition holds the control it becomes. Make Type Def. links the
  object at once to an unsaved "Control N" kept in memory, with no window, and the OVI is modified; the cluster's menu
  then has Open Type Def. and the measured rows of a linked instance in Make Type Def.'s place, and Open Type Def. opens
  the control editor from memory or from its `.octl`. Closing that editor while an OVI follows it offers Defer Decision;
  saving it moves the links of the open OVIs to its file.
- Type definitions: the control editor's window (DT-104, stage a1). An `.octl` opens in its own 616 × 413 window, titled
  "Control N Type Def" / "Point.octl Type Def", cascaded, as the Front Panel page editing the file's one object; its
  toolbar has the "Control Type" ring (Control, Type Def., Strict Type Def.) and no Run, and its menus are declared from
  the measurements (File's Apply Changes and Control Properties, Window's Show Parts Window and Operate's Change to
  Customize Mode greyed with their reason).
- Projects: Dependencies lists what the project's OVIs call, at any depth (subOVIs, polymorphic instances, type
  definitions), with Solder's library in an `ovi.lib` folder first, as LabVIEW's vi.lib; it follows every edit and
  every saved OVI, and Refresh reads it again. A dependency opens from its row.
- Projects: an auto-populating folder shows the folder on disk and follows its changes; Stop Auto-populating turns it
  into virtual folders, Convert to Auto-populating Folder... connects a virtual folder to a disk folder, and a folder
  deleted on disk becomes a virtual folder, as in LabVIEW.
- Projects: Close Project closes the project's OVIs too, asking about each one with unsaved changes ("Save changes?
  (Close Project)", with Save - All and Don't Save - All for the rest), and the project last.
- Projects: Rename... (F2) on an OVI of the tree renames its file through "Save the OVI (…) As"; the item and an open
  OVI's windows follow.
- The OVI windows have LabVIEW's Window menu (Show Block Diagram / Show Front Panel, Show Project, Tile Left and Right,
  the open windows with the most recently active first) and Project menu; Show Project brings the OVI's Project
  Explorer forward, and Save Project and Close Project, in the File and Project menus, act on the OVI's project.
- Projects: the Files tab shows the project's files as they are on disk, from the drive down (items, auto-populating
  folders, dependencies and the project file), with LabVIEW's menus; Ctrl+E (Window ▸ Show Other Project View), Show in
  Files View and Show in Items View switch tabs keeping the selection.
- An OVI open in a project says where in its window's footer ("P.sdproj/My Computer"), as in LabVIEW.
- Fix: on Linux, saving with the extension typed ("first.ovi") no longer writes `first.ovi.ovi`; the same for a
  polymorphic OVI and a project.

- Fix: a running OVI's values reach the Front Panel once per frame of the display, and the Block Diagram no longer
  repaints itself, whole, for each of them. Before, every value message (every 16 ms) repainted both windows; a
  diagram that took longer than that fell further and further behind, and a busy panel could stall.
- Fix: an OVI's windows are shown once they have drawn themselves, not blank before (100 to 320 ms), and the first
  drawing no longer compiles the OVI. Docked, a new OVI's tab opens behind the current one until it has drawn, and
  the toolbar row and the menus no longer go empty for ~0.7 s while it loads.

## 0.14.1-beta — 2026-11-20

- Fix: a double click on an OVI of the Project Explorer's tree, or its menu's Open, opens it in the project, its
  titles saying "on <project>/My Computer" as in LabVIEW. A new OVI not saved yet comes to the front. Before, the
  OVIs of a project could only be opened with File ▸ Open....

## 0.14.0-beta — 2026-11-19

- Comments in Solder's files (DT-100 §6): any object of an `.ovi`, `.octl`, `.sdp` or `.sdproj` (the file itself, a
  front-panel item, a node, a structure, a wire, a cluster element, a project item, an instance) may hold
  `"comment": "<text>"`. Solder keeps it on its object when it saves, a node's comment goes with the node, and the
  compiler never reads it. The editor shows none yet. The formats go to `.ovi`/`.octl` version 8 and `.sdp` and
  `.sdproj` version 2; older files open unchanged.

- Solder's docked view, experimental (DT-101): a switch at the foot of the Project Explorer puts every window into one,
  the Project Explorer on the left and one tab per open OVI in the middle, with a switch between its Front Panel and
  Block Diagram at the top left (Ctrl+E) and Ctrl+T splitting the middle in half. As in Eclipse, the docked window has
  one native menu bar and one toolbar row, Run included, for the active window, instead of one per window. It switches
  live, keeping unsaved edits and undo, and is remembered. LabVIEW's floating windows stay the default: "if you come from LabVIEW, use the
  floating windows; if you start from scratch, use the docked view".

- New ▸ OVI in a project (DT-099): right-click My Computer or a virtual folder ▸ New ▸ OVI, or the Project Explorer's
  File ▸ New OVI, makes an "Untitled N" item and opens the OVI, whose titles say "on <project>/My Computer", as in
  LabVIEW. Its first Save proposes the project's folder and turns the item into the file; closed unsaved, the item goes;
  Save Project first asks to save the new OVIs.

- A subOVI behaves as LabVIEW's subVI in memory (DT-102): while a caller runs, the subOVI's open windows are in run
  mode and refuse edits until the caller stops; and closing a subOVI with unsaved changes while a caller is open offers
  Save, Defer Decision and Cancel, keeping the changes in memory for the callers until the last one closes, when it is
  asked about again with Don't Save.

- Fix: a menu taller than the Project Explorer's window scrolls with the wheel; before, its File menu was cut off and
  File ▸ Exit could not be reached.

- Fix: in the docked view, the connector pane of the toolbar row picks the cell that is clicked, so a control can be
  given a terminal, and its right-click menu acts on that cell; before, a click there assigned nothing.

- Fix: a subOVI node's terminal whose control has no label shows no name, as LabVIEW shows none for an empty label,
  instead of the control's internal name (`control_1`).

- Fix (#20): a caller sees and runs an open subOVI as it is in memory, with its unsaved edits, as LabVIEW looks for a
  subVI in memory first (DT-045 §8). An edit to a subOVI redraws its open callers at once, and closing it without
  saving takes them back to the saved file.

- Fix (#21): every control and indicator on the front panel can be resized by its handles, as in LabVIEW. VISA resource
  name, string, numeric and path behave as measured: eight handles (a numeric only the left and right ones, it never
  grows taller), LabVIEW's narrowest width and the default height as the smallest, the text field taking the extra
  room, and a taller string or VISA resource name wrapping its text onto more rows. Enums, rings, DAQ names, Booleans,
  refnums, error clusters and graphs resize too, by analogy, pending a check against LabVIEW. The size is kept in the
  `.ovi`.

- Projects begin (DT-099): Solder's core reads and writes a project as `.sdproj`, LabVIEW's `.lvproj` copied one to one
  in JSON: My Computer with its items, virtual, snapshot and auto-populating folders, Dependencies and Build
  Specifications, in LabVIEW's order. The Project Explorer window comes next.

- The Project Explorer window (DT-099, stage a1): the tree of a project (Project, My Computer, its items, Dependencies
  and Build Specifications) with its eight menus, its toolbar and the right-click menus of each kind of item, all as
  measured in LabVIEW. Rows select, expand and collapse, and Expand All and Collapse All work; what is not built yet is
  greyed and says why. Creating, opening and saving a project comes next.

- Creating, opening, saving and closing projects (DT-099, stage a2): File ▸ Create Project... (also from Getting Started's
  Create Project button) opens the Create Project dialog with LabVIEW's tree and its 17 rows; Blank Project opens a new
  "Untitled Project N" and Blank OVI a new OVI, the other rows are greyed until templates exist. With OVIs open, a new
  project first asks LabVIEW's "Open Items" question. Open Project... and File ▸ Open... open a `.sdproj` at the place
  its file kept; Save Project asks "Name the Project" the first time; closing a project with changes asks "Save changes?
  (Close Project)" and closing the last one leaves Getting Started minimized, as LabVIEW does. The Project Explorer's
  Window menu lists the open windows. Several projects can be open at once.

- Editing a project's tree (DT-099, stage b), as measured in LabVIEW: Add ▸ File, Folder (Snapshot) and Folder
  (Auto-populating), with "Unable to Add Items" for what cannot be added; New ▸ Virtual Folder named in place; F2 renames
  a folder; Remove From Project asks "Remove Items"; items are dragged into folders. Items always keep LabVIEW's order,
  and their paths are stored relative to the `.sdproj`, rebased when it is first saved. Adding a new OVI and renaming an
  OVI item come later.

- An OVI can follow a type definition (DT-096): a control, indicator or constant stores the `.octl` file it follows and a
  copy of its definition, and the `.ovi` format goes to version 7 (older files open unchanged). An OVI whose `.octl` is
  missing opens with its copy but does not run, and the Error list says, as LabVIEW does, "Type Definition '<label>':
  Type definition not found or contains errors." Making and editing type definitions in the editor comes next.

- Fixed: a Cluster Constant saved with its elements did not validate against the format's schema, and a cluster inside
  a cluster was saved with internal names.

- Fixed: an OVI saved after Change to Indicator or Change to Control on a wired array, ring or DAQ name could not be
  opened again ("has no output port"). The wire, broken because it now faces the wrong way, is saved and opens as it
  was, as in LabVIEW.

- The Cluster Constant (Functions ▸ Programming ▸ Cluster, Class & Variant) is built on the Block Diagram: a 100 × 100 frame
  into which numeric, Boolean and string constants are dropped or dragged as its elements, which are typed into, deleted,
  dragged out and moved with it; its wire follows the cluster's type and the frame is resized by eight handles (DT-095).
  Its right-click menu, as LabVIEW has it, shows or hides its label, turns it into a cluster control or indicator on the
  panel (Change to Control, Change to Indicator), creates a copy, a wired indicator or a control (Create ▸), and sets the
  order of its elements by clicks on the diagram (Reorder Controls In Cluster...); each element has a menu of its own,
  whose Representation ▸ changes that element's type. The rows not built yet are greyed with their reason.

- Bundle and Unbundle (Functions ▸ Programming ▸ Cluster, Class & Variant) are built on the Block Diagram: each follows the
  cluster wired to it at once (Bundle at its top), with one row per element, so adding or removing an element of the
  source reshapes them and a wire stays on its row (DT-098). They look as LabVIEW draws them (32 px wide, 8 px a row, a
  type mark per row) and an unwired Bundle is stretched by its bottom handle. Their menus are LabVIEW's, with Add Input
  and Remove Input on an unwired Bundle's rows. Create ▸ Control and Indicator on a cluster make a panel cluster whose
  elements have the cluster's types; they are greyed while a Bundle's output type is still undefined.

- Change to Indicator and Change to Control on a cluster's shell flip the cluster, every element in it and its
  terminal together, as LabVIEW does (DT-095).

- Reorder Controls In Cluster... sets the order of a cluster's elements as LabVIEW does: the panel darkens, each element
  shows its new and current number, a click gives it the toolbar field's number, ✗ restores the order and ✓ applies it
  (DT-095).

- Fixed: a cluster's value was a record by element name, so two elements with the same label or none, as in a
  Cluster Constant holding 1 and 2, gave one value twice (2 and 2). A cluster's value is now the list of its elements'
  values in cluster order, as LabVIEW gives it; the error cluster, a VISA resource name and a DAQ task are still read
  by name (DT-095 §1).

- Fixed, each as measured in LabVIEW: Quotient & Remainder of integers divided by zero gave the largest integer (it
  gives quotient 0 and remainder x) and lost the last digits of a large I64; a NaN converted to an integer gave 0 (it
  gives the largest value of the type); Scale By Power Of 2 of an integer by the width of its type or more gave a
  wrong value (it gives 0, or −1 for a negative number scaled down); Compound Arithmetic with an inverted output did
  not wrap an 8- or 16-bit result, and in Multiply mode with an inverted input it stopped the Run on a zero (it
  divides in DBL and gives Inf).

- Fixed: two loops that called the same non-reentrant subOVI at the same time could get each other's results when the
  subOVI had nothing that waits (no loop, no Wait, no I/O). Such a subOVI now serves one call at a time, like any other
  non-reentrant one (DT-045, DT-063 §2). A call costs a little more for it; a reentrant subOVI is called as before.

- Fixed: two shift registers of strings, arrays or clusters that exchanged their values in a loop both ended with the
  same value, and an output tunnel wired to such a register's left terminal gave the new value instead of the one the
  last iteration began with.

- Fixed: in a Case Structure whose frames each held two or more functions that take time (two Waits, two file or VISA
  functions with error out unwired), only the first frame read the values of the input tunnels; the others read zero.

- The `.ovi` format is version 6 (DT-095): a cluster can hold its elements, each a control or constant of its own, in
  cluster order. Files of earlier versions open unchanged; this version's files do not open in 0.13 or earlier. The
  editor's side of the clusters made by the user comes next.

- Controls ▸ Modern ▸ Array, Matrix & Cluster ▸ Cluster puts a cluster on the Front Panel (DT-095): a 100 × 100 shell
  with LabVIEW's bevel into which controls are dropped, or dragged, and become its elements in drop order; the shell
  resizes by its handles and has its measured right-click menu (Visible Items ▸ Label works, the rest is greyed with its
  reason). Its terminal is the 38 × 38 icon, magenta for mixed contents and brown for numbers only, and a cluster wire
  is 3 px with a dotted core. Reordering, Change to Indicator and AutoSizing come next.

- OVIs are saved as `.ovi` files, the name of Solder's program unit (DT-094). Files saved as `.sdg` or `.qvi` still open,
  and Ctrl+S keeps their name, because the OVIs that call them name them so; Save As offers the same name with `.ovi`.
  The examples, ovi.lib and the DAQ add-on are renamed: an OVI saved with an earlier version that calls
  `<ovilib>/…/X.sdg` finds `X.ovi`. The installer associates `.ovi` too. The DAQ add-on of this version needs this
  version, which is the first that opens `.ovi`.

## 0.13.0-beta — 2026-11-16

Solder's DAQ add-on closes its first stage: besides analog input, it now writes analog outputs, reads and writes digital
lines and starts a task on a digital trigger, on the simulated devices, and its OVIs mark their inputs Required as NI's
do. The add-on is `Solder-DAQ-0.13.0-beta-<platform>.zip`: unzip it into `~/.local/share/solder/addons` on Linux or
`%APPDATA%\Solder\Addons` on Windows and restart Solder. It needs this version: its OVIs use rings, which 0.12 cannot
open.

- Create ▸ Constant and Create ▸ Control on a subOVI input make the control's own class with its default value, not a 0: a
  numeric constant holding the default (Timing's rate gives 1000) and, for a Text or Menu Ring input, a Ring Constant (or ring
  control) carrying the items, the default and Allow Undefined Values (Trigger's edge gives Rising). The constant sits 8 px
  left of the node, right-aligned, as LabVIEW places it.
- The Polymorphic OVI window's instance list scrolls, by the mouse wheel and with a scrollbar when its rows overflow, and
  keeps the selected row in view; rows past the fourth two-line row used to be out of reach (DAQ Read has six).
- A ring's Edit Items no longer saves two items with the same value: an item still being typed, or a new item with
  "Sequential values" ticked, is counted before OK, so the warning appears and OK is greyed as in LabVIEW.
- Edit Name... in the Polymorphic OVI window takes LabVIEW's keyboard: Tab and Shift+Tab go round Menu Name, Selector
  Name, OK, Cancel and Help, selecting the text of the field they enter; Enter and Shift+Enter type a line break in
  either field and no longer close the dialog; a focused button is pressed by Enter or Space.
- A click anywhere on a diagram constant selects it: as in LabVIEW, a constant wires only by a 6 x 12 px patch just
  outside its right edge, and not while selected (its right half used to begin a wire, so Delete after a node's dialog
  removed the node that stayed selected instead of the clicked constant).
- A Text Ring or Menu Ring's terminal on the diagram draws a ring, coloured by its representation: a ring that replaced
  a DBL control keeps DBL, its orange terminal and its wire, as in LabVIEW.
- The DAQ OVIs weigh their inputs as NI's DAQmx VIs do (measured): task/channels in, physical channels, lines, rate,
  a trigger's source and a write's data are Required (bold in Context Help, and a call is broken without them); Read's
  and Write's timeout are Optional. DAQ Timing (Sample Clock) takes sample mode and active edge as I32 Text Rings
  (Finite Samples, Continuous Samples, Hardware Timed Single Point; Rising, Falling). The digital Create Virtual Channel
  OVIs pass the driver's extended error information on into their error out, as the analog ones do.
- Replace ▸ on a front-panel object (DT-092): the row opens the Controls palette as a submenu and picking an item
  replaces the object in place, keeping its terminal and wires, label, representation, value and its role of control
  or indicator (what Solder lacks is greyed, as in the palette); a change of data type leaves the wires that no longer
  fit broken. A control's or indicator's terminal on the diagram wires only by a 16 x 12 px patch at its data side, 6 px
  of it outside the icon, as LabVIEW does, and a selected terminal has no wiring zone.
- DAQ digital lines and start triggers, closing DAQ's stage A (DT-076 §10): Create Virtual Channel (Digital Input,
  Digital Output), DAQ Read (Digital Bool 1Line 1Point, Digital U32 1Chan 1Samp), DAQ Write (Digital Bool 1Line 1Point)
  and a polymorphic DAQ Trigger (Start None, Start Digital Edge), now on the DAQ palette. Solder's DAQ driver gives the
  simulated devices' measured ports and lines, line groupings and channel names, the simulated counter a read gives,
  lines held by a started task, timing on digital tasks and the trigger's checks at Start, with LabVIEW's error codes. A
  task now refuses a channel of another kind (an analog input beside an output is -200559, as in LabVIEW).
- Delete after a single click on a control's or indicator's terminal on the diagram now removes the terminal and its
  panel object (the click used to begin a wire: a control or indicator terminal wires only by its arrow, the rest of
  its icon selects it). Deleting a node inside a structure removes the wire from an input tunnel to it, as LabVIEW
  does; the wire to an output tunnel stays broken, and tunnels stay.
- DAQ Write: Create Virtual Channel (AO Voltage) and DAQ Write (Analog DBL 1Chan 1Samp, 1D DBL 1Chan NSamp, 2D DBL NChan
  NSamp), polymorphic and on the DAQ palette, over analog outputs in Solder's DAQ driver with the simulated devices'
  measured behaviour (ranges, auto start, finite and continuous generation, LabVIEW's error codes).
- Numpad Enter and Ctrl+Enter end the editing of a control's or terminal's label, as in LabVIEW (the main Enter still
  types a new line). File ▸ New... works from the block diagram's menu too.
- `.sdg` format version 5 (DT-091): a ring's items are saved as text–value pairs; a ring constant of an older file opens
  with its items numbered by position, as before. A file saved by this version does not open in 0.12 or older.
- DAQ Create Virtual Channel (AI Voltage) takes `input terminal configuration` and `units` as I32 Text Rings with the
  driver's values (Default, RSE, NRSE, Differential, Pseudodifferential; Volts, From Custom Scale), as LabVIEW's.
- The polymorphic OVI's selector: a ":" in a Menu Name makes cascading submenus, in the ring's dropdown (which now opens
  over the ring, as in LabVIEW) and in Select Type ▸, with ticks along the path to the instance; Automatic and its separator
  appear only when the OVI adapts to the data type. Enter in the Selector Name field of Edit Name... types a line break: the ring
  draws one line per line and the list's row grows. DAQ Read's instances have DAQmx's menu tree and two-line selector names.
- The Text Ring and the Menu Ring (DT-091): Controls ▸ Modern ▸ Ring & Enum places them on the panel as plain U16 numerics
  with LabVIEW's sizes and looks (a Text Ring with arrows and no triangle, a Menu Ring with the triangle and no arrows). In
  operate mode a click opens the list of the items with the current one checked, and a pick gives the ring that item's value.
  Their right-click menus, the Ring Constant's too, have LabVIEW's rows: Change to Indicator / Control, Representation (the
  item values wrap as in LabVIEW), Allow Undefined Values, Select Item... and Edit Items...; Edit Items has the Sequential
  values box, an editable Values column and the warning that greys OK when two items share a value. Data Entry..., Disable
  Item, Hide Last Item When Running and the `<Other>...` row are greyed with their reason.
  In Edit Items the list scrolls with the wheel (enum's too), a blank row made by Enter is not an item, the Values column
  shows whole values, and a Text Ring's down arrow from a value with no item goes to the first item.
- The DAQ name controls and indicators have their right-click menu on the panel, in LabVIEW's order: a Task Name's with New DAQ
  Task, Edit DAQ Task and Generate Code (greyed: Solder has no task configuration tool), the other kinds with a Physical
  Channel's rows, and the indicator's with Change to Control and Hide Indicator. Change to Indicator / Control and Data
  Operations work; the rest is greyed with its reason. The control's arrow button opens a list with Browse..., greyed until
  the editor can ask the DAQ engine for names. On a Call Library Function Node a parameter's terminal has its own menu, and its
  Create greys Constant, Control and Indicator while an Adapt to Type parameter is unwired, as LabVIEW does.

## 0.12.0-beta — 2026-11-14

Solder's DAQ add-on acquires: Measurement I/O ▸ DAQ - Data Acquisition places LabVIEW's DAQmx analog-input OVIs, built in
Solder, which run against Solder's own `nilvaiu` and its simulated devices with LabVIEW's error codes. The add-on is a
download of its own, `Solder-DAQ-0.12.0-beta-<platform>.zip`: unzip it into `~/.local/share/solder/addons` on Linux or
`%APPDATA%\Solder\Addons` on Windows and restart Solder.

- The OVI Server Reference constant (DT-090): Functions ▸ Programming ▸ Application Control opens with LabVIEW's 5 x 5 grid
  (the other 24 cells greyed with their reason), and its OVI Server Reference places a teal constant "This OVI" with its label,
  whose Link to ▸ This Application / This OVI changes its class. Its right-click menu has LabVIEW's rows; Create, Help and the
  rest are greyed.
- Fixed: Ctrl+A in a text field of the Call Library Function Node's dialog selects its text, and Delete erases a text
  selected with Ctrl+A on the panel and the diagram, as Backspace did.
- Fixed: Paste centres the copy on the last click on the canvas, as LabVIEW does, not on where the pointer last was.
- Fixed: dragging a wire from the inner half of a wired Case tunnel (just past the glyph) starts a wire from the tunnel
  and makes the output tunnel, instead of dragging the wire's first segment and leaving a stub.
- Measurement I/O ▸ DAQ - Data Acquisition, the DAQ add-on's palette (DT-086, DT-087): LabVIEW's DAQmx palette with DAQ for
  DAQmx, its 6 × 4 grid and empty cells as measured. DAQ Create Virtual Channel, DAQ Read and DAQ Timing are polymorphic
  OVIs with their selector shown, as LabVIEW's; the DAQ Task Name and Global Channel constants, Wait Until Done, Start,
  Stop and Clear Task place what they say; Create Task is under DAQ Advanced Task Options; the rest is greyed with its
  reason. Add-on palette files can now give their grid's columns, empty cells, constants and greyed entries.
- The DAQ add-on's first OVIs, built in the editor (DT-087): DAQ Create Task, DAQ Create Virtual Channel (AI Voltage),
  DAQ Timing (Sample Clock), DAQ Start Task, DAQ Read (the four analog reads of doubles), DAQ Wait Until Done, DAQ Stop
  Task, DAQ Clear Task and DAQ Fill In Error Info, with LabVIEW's connector (4833) and terminals,
  calling the add-on's `nilvaiu`; a whole finite analog-input acquisition runs on the simulated device with LabVIEW's
  error codes. As in LabVIEW, Stop Task and Clear Task do their work even when given an error, and pass it on.
  The ring controls of Create Virtual Channel are I32 controls until Solder has rings with free values.
- Fixed: a name typed into a DAQ name constant was lost on Enter; it is kept, as a VISA resource name's.
- Fixed: a Call Library Function Node with an array parameter left unwired broke the OVI; it now passes an empty array,
  as LabVIEW does (NI's DAQmx reads leave theirs unwired).
- A refnum wired into an Adapt to Type parameter of the Call Library Function Node is passed as the address of its
  value, as LabVIEW does (DT-090), so This Application goes into DAQmx's `lvAppReference`.
- Fixed: a Case structure's output tunnel refused a VISA resource name, a DAQ name or an array (a broken wire); it now
  takes any type, as in LabVIEW.
- Connector pane, Patterns ▸ (DT-075): every one of the 36 patterns can be chosen. Each assigned terminal moves to the
  nearest cell of the new pattern, as LabVIEW does, and those left without a cell are dropped (their controls stay).
- DAQ name controls and indicators (DT-076 §5): Controls ▸ Modern ▸ I/O ▸ DAQ Name Controls (DAQmx Name Controls in LabVIEW)
  holds the seven kinds as measured, each putting a control with its terminal; the indicator comes from Change to Indicator
  or Create ▸ Indicator. They look as a VISA resource name's, wider on a control (168 × 26, 104 × 26 the indicator). A task
  control gives the empty task, or the caller's task in a subOVI, and a task indicator shows its name. Create ▸ Constant, Control
  and Indicator on any DAQ name terminal make the object of the same kind, which also reaches the DAQ name constant, and Change
  to Control / Indicator flip a terminal. The dropdown of names and the menus' other rows are greyed.
- DAQ's driver, `nilvaiu` (DT-087): Solder's own library with the 20 functions DAQmx's VIs call in LabVIEW, under NI's
  names and with the parameters measured on them, over Solder's DAQ engine and its simulated devices. A task travels as
  measured in LabVIEW: Create writes the address of a task record the I/O process keeps, and the other functions get the
  address of the driver's own task object, checked before use (0 or any other address gives -200088). Creating tasks and
  analog-input voltage channels, sample-clock timing, Start, Stop, Wait Until Done and the four analog reads of doubles
  work; analog output, digital lines, the digital start trigger and the writes answer -1 with a text saying they are not
  built in Solder yet. Errors leave their details in `extendedErrorInfo` after `<append>`, as DAQmx does. Start on a task
  with no channels is now -200478, as measured. One task's read or wait no longer holds up the others.
- DAQ names in the diagram (DT-076 §5, DT-087 §7): one type with LabVIEW's kinds (task, global channel, physical
  channel, terminal, scale, device, switch), in DAQ's purple with the zigzag wire, and a DAQ name constant. Every kind
  coerces to a string with a coercion dot, and two different kinds do not connect. The Call Library Function Node passes
  a task wire as LabVIEW does: to an Adapt to Type parameter (Handles by Value) as a cell holding the task's record, whose
  task comes back on the output, and to a pointer-sized integer as the driver's task object, 0 for an empty task. So an
  OVI can create a task in `nilvaiu`, use it and destroy it through its wire.
- The DAQ add-on (DT-087 §8): its folders in `addons/`, with Solder's `nilvaiu` built into them. A Call Library Function
  Node that names a library without a folder, as DAQmx's VIs name `nilvaiu.*`, now loads the copy an installed add-on
  brings in its `resource/` folder, by its full path, before the system searches for it.
- The Call Library Function Node passes strings and arrays as LabVIEW's handles (DT-088): String Handle and Array Handle,
  of any element type and number of dimensions, reach the library with their length or sizes in front and come back as
  the library left them. Its prototypes follow LabVIEW's formats (C and Pascal strings, handles and pointers to handles,
  `Array1DDouble **`), its dialog offers Minimum size only where LabVIEW does and a returned string only C or Pascal,
  and the most dimensions is 63. Every format runs. A string or an array passed as a pointer to a handle reaches the
  library as a null handle when it is empty, as in LabVIEW, and the library may replace the handle or leave it null; if it
  leaves an address that is not a handle, the node gives error 1097 instead of reading it. A Pascal string
  runs, as a parameter and as the return value, as measured in LabVIEW: its length byte and its letters, cut to 255; the
  library always gets 256 bytes, so one that writes a longer string than it was given does not overrun it.
  A library can resize the handles it is given with LabVIEW's memory functions, which Solder offers under
  their own names (`DSNewHandle`, `DSNewHClr`, `DSSetHandleSize`, `DSGetHandleSize`, `DSDisposeHandle`,
  `NumericArrayResize`, `MoveBlock`), so it can return a string or an array longer than it was given; on Windows they are offered as `lvrt.dll`, where a
  library built with LabVIEW's `labview.lib` looks them up. An array handle
  lays its elements out as LabVIEW's `extcode.h` does on a 64-bit system, aligned after the dimension sizes (the first
  double of a 1D array at byte 8).
- Fixed: `node scripts/build-native.mjs` built nothing on Windows, without a word, so a Windows build or release step
  silently kept old native files; it now recognises that it was run directly there too.
- Fixed: a Call Library Function Node parameter that is an array of two or more dimensions refused a wire of that array,
  expecting a 1D one.
- Add-ons (DT-081), first part: Solder reads the add-ons folders at start-up, the system's and the user's
  (`~/.local/share/solder/addons` on Linux, `%APPDATA%\Solder\Addons` on Windows), and an OVI of an add-on is found
  by its symbolic `<ovilib>/…` path, so a `.sdg` that uses it opens wherever the add-on is installed. A broken
  add-on is logged and skipped. A copy in the user's folder wins over the system's. A new add-on appears after
  restarting Solder.
- Add-on palettes (DT-086, step 1): an add-on can fill the palette Measurement I/O, which stays grey until one does. It
  brings `menus/Categories/Measurement/daq.json`, a JSON file with the structure of LabVIEW's `.mnu` (a title and an
  ordered list of items, sub-palettes and spacers), and its functions place the OVIs it ships by their `<ovilib>/…`
  paths. As in LabVIEW, the parent names the file ahead of time and a missing one is skipped silently. A broken file is
  logged and the palette stays grey. Spacers are not drawn yet.
- Free labels (DT-085), as in LabVIEW: a double click on empty space of the panel or the diagram writes a comment
  there. Enter starts a line, Ctrl+Enter or a click away confirms, Escape cancels; they move, resize by their handles
  (the text then wraps), copy and delete as any object, move with the structure they sit in, and have LabVIEW's
  right-click menu with Size To Text. The compiler ignores them. The `.sdg` format goes to version 4.
## 0.11.0-beta — 2026-11-07

Solder talks to LAN instruments by the resource name NI MAX gives them, and the Case Structure takes an error cluster.

- A Case Structure takes an error cluster on its selector (DT-083), as in LabVIEW: frames No Error and Error .., and
  frames by code (Error 7, Error 1..5); a warning runs No Error. Wiring an error cluster to a Boolean Case turns True
  into No Error and False into Error ...
- Bundle By Name (DT-083), the mirror of Unbundle By Name: replaces the elements its rows name and passes the rest.
- examples/error-no-error/ErrorNoError.sdg, built one to one from a LabVIEW VI, gives LabVIEW's results run after run.
- VISA opens LAN instruments by their `TCPIP::host::INSTR` resource (DT-084): Solder speaks VXI-11 itself, so
  `TCPIP0::192.168.1.36::inst0::INSTR` works as NI MAX writes it, with no NI-VISA. HiSLIP is not spoken yet.
- Fixed: a Property Node writing Value to an unwired Boolean indicator showed a number instead of TRUE or FALSE.

## 0.10.0-beta — 2026-11-06

Solder can call native libraries, as LabVIEW does with the Call Library Function Node. This is the first beta that
arrives by itself to whoever has 0.9.

- An OVI can call functions of native libraries with the Call Library Function Node (DT-080), as in LabVIEW: numbers by
  value or by pointer, strings and arrays by their address, the return value, and LabVIEW's errors 7, 12 and 15 when the
  library or the function is missing. The library runs in Solder's I/O process, so a fault in it is error 1097 and
  Solder keeps running, where LabVIEW with Error Checking Disabled crashes. Works on Linux and Windows.
- The Call Library Function Node has its editor (DT-080): Functions ▸ Connectivity ▸ Libraries & Executables places it; the node is
  drawn as LabVIEW's (40 × 27 empty, a row per parameter and for the return value, header orange for Run in UI thread and pale
  yellow for any thread, path pins with Specify path on diagram); its dialog "Call Library Function" (Function, Parameters,
  Callbacks, Error Checking, with the live C prototype) opens by double click and Configure..., and OK applies it as one step of
  undo with the wires following their parameters. The function list, the callbacks, the wizard, Create C File and System Exec.vi
  are greyed with their reason.

## 0.9.0-beta — 2026-11-06

Solder updates itself: from this version on, each new beta is offered when Solder starts. This one is still
installed by hand.

- When it starts, Solder looks for a newer beta and, if there is one, offers it; once accepted, it is downloaded and
  installed when Solder closes, on Windows, AppImage and `.deb` (DT-082). The update replaces `ovi.lib`, and the
  message says so. Updating to this version is still by hand; the next ones arrive by themselves.

## 0.8.0-beta — 2026-11-06

Solder's program unit is now the OVI, and it grows as LabVIEW's VIs do: polymorphic OVIs and Solder's own
`ovi.lib`, the Property Node and control references, VISA over serial ports, LabVIEW's 36 connector patterns,
the first Express VIs and spreadsheet files; the canvases scroll and each OVI remembers its windows. The `.sdg`
format goes to version 3: files of 0.4 to 0.7 open as before, migrated, but a file saved by 0.8 does not open
in an older Solder.

- The Front Panel and the Block Diagram scroll as LabVIEW's do: Windows 11 overlay scrollbars (a thin thumb that widens
  with its arrows under the pointer), a range a quarter of the view past the content that always includes the view,
  30 px per wheel notch, 32 px (panel) and 30 px (diagram) per arrow, a whole view per track click, arrows that repeat
  while held, and the canvas scrolls by itself when something is dragged out of it.
- An OVI saves where its windows were and how far each was scrolled, and opens them there again, as LabVIEW does
  (DT-078); moving or scrolling a window does not make it modified. The `.sdg` format goes to version 3; files of
  version 2 open as before.
- VISA Configure Serial Port, in Instrument I/O ▸ Serial and VISA Advanced ▸ Bus/Interface Specific ▸ Serial: a
  polymorphic OVI of ovi.lib, (Instr) and (Serial Instr), drawn anew from LabVIEW's, with its connector (pattern 4833),
  defaults and optional terminals. Stop bits and flow control are numeric controls until Solder has ring controls.
- Connector panes know LabVIEW's 36 patterns, numbered as LabVIEW numbers them (DT-075): an OVI's pane and its subOVI
  node follow its own pattern. The `.sdg` format goes to version 2 (a terminal's cell is LabVIEW's connector index);
  files of version 1 open as before, migrated. Choosing another pattern is not built yet.
- ovi.lib, Solder's own library of OVIs (DT-073): a subOVI can be named by a symbolic `<ovilib>/…` path.
- Polymorphic OVIs in the editor (DT-074): Select an OVI... takes a `.sdp`; its node shows the polymorphic OVI's icon, an
  optional selector ring (Visible Items), a menu with Select Type ▸ and Automatic that follows what is wired, and opens
  the instance it calls.
- File ▸ New... opens the New dialog (OVI ▸ Blank OVI, Polymorphic OVI), and the Polymorphic OVI window edits a `.sdp`: its
  list of instance OVIs with their menu and selector names, the icon and selector options, saved as a `.sdp` that File ▸
  Open takes and Open Polymorphic OVI on a node opens. Edit Icon... takes an SVG file until there is an icon editor. VISA
  Configure Serial Port is placed from both Serial palettes with its terminals at once.
- VISA Bytes at Serial Port, in Instrument I/O ▸ Serial and VISA Advanced ▸ Bus/Interface Specific ▸ Serial: a VISA
  Property Node that reads how many bytes wait in a serial port, as LabVIEW places it. A Property Node whose rows
  are all read-only greys Change All To Write.
- The Property Node runs (DT-072), so far from the command line: a node linked to a numeric, Boolean or string
  control or indicator reads and writes Value, Visible, Disabled, Key Focus and Label.Text, and a VISA one reads and
  writes Timeout Value, the termination character and the serial settings, with LabVIEW's rules for errors (a
  failing row stops the node, Ignore Errors inside Node runs them all). In the editor's Run, Visible hides a control,
  Disabled stops it (2 also greys it), and Position and Bounds read and move it.
- The Property Node in the editor (DT-072): Create ▸ Property Node ▸ on a numeric or Boolean control's terminal or
  panel object lists the control's properties as LabVIEW does, the ones not done yet greyed, and the picked one hangs
  from the cursor as an implicit node with LabVIEW's look (cream header, the control's label above, a row per
  property in its type's colour). Its menus change a row's property, turn rows to write or read, add and remove
  rows, relink the node to another control (Link to ▸ Pane ▸), set Ignore Errors inside Node and create a constant,
  control or indicator wired to a row. The VISA Property Node is in Functions ▸ Instrument I/O ▸ VISA ▸ VISA
  Advanced and in Create ▸ Property for Instr Class ▸ of a VISA resource name. A numeric control's panel object now
  has its right-click menu.
- Control references (DT-072): Create ▸ Reference on a numeric or Boolean control makes a control reference
  constant with LabVIEW's look and teal wire; its Create ▸ Property for <class> Class ▸ makes a Property Node fed
  by a reference, and Disconnect From Control turns a control's Property Node into one. A node fed by a reference
  runs as a control's own Property Node does, passes the reference on through reference out (even after an error),
  and gives error 1055 for a refnum that names no control, as LabVIEW. Create ▸ Control and Indicator on a reference
  make a control refnum on the panel, which carries a reference into a subOVI; on the reference constant these two
  rows work in Solder, where they close LabVIEW 2026 Q3. Not A Number/Path/Refnum? takes a control reference. A
  right-click menu taller than the window scrolls with the wheel.
- The editor calls Solder's program unit an OVI, Open Virtual Instrument, where LabVIEW says VI (DT-071): File ▸ New
  OVI, OVI Properties, Select an OVI..., subOVI and Express OVI in the menus, palettes and dialogs, Recent OVIs in the
  Getting Started window, and the run and error messages. NI's own file names, such as `Trim Whitespace.vi`, keep
  theirs.
- VISA Open, Write, Read and Close talk over serial ports (DT-070): `ASRL<n>::INSTR` (on Windows `COM<n>`, also as
  the alias `COM<n>`), `ASRL<device>::INSTR` such as `ASRL/dev/ttyUSB0::INSTR`, and aliases kept in Solder's
  `visa-ports.conf`. A new serial session has LabVIEW's settings (9600 baud, 8 data bits, no parity, 1 stop bit,
  2 s timeout) and a Read stops at the line feed with no warning, as measured. The serial code is Solder's own, on
  termios and on the Win32 API. VISA Open writes a resource name back with its keywords in capitals, and a name that
  is no resource is "not found" (-1073807343), as LabVIEW says. VISA Configure Serial Port and Bytes at Serial Port
  stay greyed until the Property Node.
- Array To Spreadsheet String and Spreadsheet String To Array, in Functions ▸ String, write and read arrays of
  numbers and strings as LabVIEW does (DT-067).
- Write Delimited Spreadsheet and Read Delimited Spreadsheet, in Functions ▸ File I/O, write, append and read
  delimited files as LabVIEW does, with Read's instance ring choosing Double, Integer or String (DT-067).
- A wire's junction dot is drawn where its branches part, as in LabVIEW, so it no longer stays behind when a node
  moves or a segment is dragged; a segment that branches share moves with all of them, and a branch finished on
  another wire starts where LabVIEW starts it (DT-068).
- A file function whose path is unwired opens the system's own file dialog, with LabVIEW's title for each function
  and operation (or the wired prompt), in the folder of the last file chosen; a Cancel gives LabVIEW's outputs.
  Open/Create/Replace File's "replace or create with confirmation" and Delete's confirm now ask before they replace
  or delete, instead of always cancelling. The command line still answers every dialog Cancel (DT-067).
- Time Delay, in Functions ▸ Programming ▸ Timing, is the first Express VI (DT-069): placing it opens its
  configuration dialog ("Configure Time Delay [Time Delay]"), as do a double click and Properties; OK configures it as one
  undo step ("Undo Change Attribute") and the Delay Time terminal moves into a row under the icon, keeping its wire.
  The node and its right-click menu are drawn as LabVIEW's; the rows the editor cannot do yet are greyed with their reason.
  Dragging the node's bottom edge shows more terminals as rows, and View As Icon draws it as its icon alone.
- File Dialog, in Functions ▸ File I/O ▸ Advanced File Functions, is the second Express VI: it asks with the system's
  dialog for a file or a folder, existing, new or either, one or several, with its prompt, button label and pattern,
  and says whether what was chosen exists, as LabVIEW does (DT-069, DT-067). Arrays of paths now run and show on the
  panel.
- Fixed: a path constant, dropped from the palette or made with Create ▸ Constant, is ready to type into at once,
  as in LabVIEW; what was typed into it first was lost, and the Run then gave error 1430.
- Fixed: the toolbar's Abort tooltip, the Debug Window and the Error List name the VI by its file once it is saved,
  instead of keeping "Untitled N".

## 0.7.0-beta — 2026-10-28

A VI can now talk to instruments and read and write files, as in LabVIEW:
Solder's own VISA over TCP sockets and the text file functions, both served by
a library of Solder's own in Rust that the Linux and Windows packages carry. Files
saved by 0.6 open unchanged.

### Instruments

- Solder speaks to instruments through its own VISA, written in Rust, with no
  NI-VISA needed (DT-065). VISA Open, Write, Read and Close run in a VI from the
  command line, against a TCP socket instrument, with LabVIEW's codes and
  behavior: a Read keeps what arrived at a timeout, Write and Read on a name
  never opened open it, and closing a closed session is a warning (DT-066). In
  the editor they run in a process of their own, so that a fault in the
  instrument code cannot close the editor.
- The editor draws and edits the VISA resource name: its purple wire, the
  constant on the diagram, the control and indicator on the panel with their
  terminals, the dropdown arrow (its menu only has Refresh, greyed, until
  Solder can find resources), their right-click menus as LabVIEW has them, and
  Controls ▸ Modern ▸ I/O with VISA resource name done.
- Functions ▸ Instrument I/O, with its VISA, Serial, GPIB and Instrument Drivers
  folders as LabVIEW lays them out. VISA Open, Write, Read and Close are placed from it,
  drawn as 32 × 32 nodes with their terminals where LabVIEW has them, wired and run
  (their right-click menus are LabVIEW's); the other elements are greyed with their reason.

### Files

- The path type (DT-067): a path is kept as its kind and components, read and
  written with the rules of the system Solder runs on, and saved in the `.sdg`
  as components, so a VI keeps its paths on another system. Build Path, Strip
  Path, Path To String, String To Path, Path Type, Path to Array of Strings,
  Array of Strings to Path, the Path, Empty Path and Not A Path constants, and
  Equal?, Not Equal?, Empty String/Path? and Not A Number/Path/Refnum? on paths
  run in a VI with LabVIEW's results, measured case by case on Windows. A path
  never wires to a string, as in LabVIEW. Names beyond ASCII work, without
  LabVIEW's byte limit. The editor draws and edits the path: its teal dashed
  wire, the terminals, the Path, Empty Path and Not A Path constants on the
  diagram, and the File Path Control and Indicator on the panel, whose browse
  button opens the system's file dialog.
- Functions ▸ Programming ▸ File I/O opens with every subpalette as LabVIEW lays it
  out; from it, Build Path, Strip Path, the three path constants, Path To String,
  String To Path, Path to Array of Strings, Array of Strings to Path and Path
  Type are placed (the four conversions also from String), and File Path Control
  and Indicator from Controls ▸ Modern ▸ String & Path. The right-click menus of
  the path objects are LabVIEW's, with Data Operations and View As Icon working;
  the rest of File I/O is greyed with its reason.
- Open/Create/Replace File, Close File, Write to Text File, Read from Text File,
  Get File Size and Delete are placed from File I/O, and a Run that uses them gets the editor's I/O process (DT-067).
  The two text functions have Convert EOL and Read Lines in their right-click
  menus, as LabVIEW does; Create on Open's operation and access makes an enum
  with LabVIEW's items. They give LabVIEW's bytes, positions and error codes, and
  the files a Run leaves open are closed when it finishes. The nodes are 32 × 32
  with LabVIEW's terminal rectangles (the prompt on top, Open's disable buffering
  at the bottom), the file refnum's wire is the path's teal but solid, and Read
  from Text File's icon changes with Read Lines.
- A path too long for a File Path Control or Indicator shows its root and its tail
  with "..." between, cut inside a component, as LabVIEW does (`C:\...ree\file.txt`),
  and `...\...` when nothing fits. Ctrl+A while typing in a text box (a control's,
  a constant's or a label's) selects all its text.

## 0.6.0-beta — 2026-10-25

A VI now runs on every core of the computer, as in LabVIEW: its parallel loops
and branches are shared out among one thread per logical processor. What a VI
computes does not change; files saved by 0.5 open unchanged.

### Running a VI

- One scheduler of Solder's own runs every clump of a VI (DT-061): parallel loops,
  waits, subVI calls and dialogs resume in the same order on every operating
  system, and a VI whose clumps can no longer go on stops with an error that
  names them instead of hanging.
- A clump that waits saves its state and returns instead of suspending its
  stack (DT-063 §8), so it can go on on any thread, as LabVIEW's clumps do. VIs
  no longer need JSPI: the command line and the tests run on any Node with no
  flag. A loop runs as fast as before with Allow Debugging off, and about a
  third faster with it on while nobody is debugging.
- A Run uses every core, as in LabVIEW (DT-063): its clumps run on a pool of
  one thread per logical processor that share one memory, and a thread with
  nothing to do takes work from another's queue. Two loops that only compute
  run side by side. The editor keeps its pool between Runs, so a Run starts at
  once; the command line takes `--threads N` (1 runs the clumps in the exact
  order). The scheduler is WebAssembly inside the compiled VI, and the editor's
  windows are cross-origin isolated, which a shared memory needs.
- The front panel lives in that shared memory, as LabVIEW's transfer buffer
  (DT-063 §10): the diagram writes indicators without waiting for the editor
  (a million writes to an indicator take about 21 ms) and the panel shows the
  last value at each pass; a chart still gets every point its history holds.
  A large control is read whole even while it is being written.

### Fixes

- The toolbar's Abort button stops a VI whose loop writes to the panel all the
  time: the window is no longer rebuilt on every value, so a click on a button
  reaches it while the VI runs (Ctrl+. already worked).
- In the editor, the source of an error raised inside a subVI names the chain
  of VIs again ("Scan From String (arg 1) in Parse Reply.sdg->Instrument
  Protocol.sdg"), as the command line already did.

## 0.5.0-beta — 2026-10-23

From this version on, until 1.0, every beta comes from the development line:
a release with new features raises MINOR, one with fixes only raises PATCH, and
0.4 is no longer maintained (DT-062). Files saved by 0.4 open unchanged.

### The Front Panel

- The panel is drawn as plain HTML and dressed by a panel style (DT-058): Old
  School keeps LabVIEW 2026 Q3's look pixel by pixel, and the new Solder and
  Solder Night styles give it Solder's own. The installed app shows Solder;
  `SOLDER_PANEL_STYLE=old-school|plain|solder|solder-night` chooses another.
- A VI can have a style of its own: a `.css` with its name next to its `.sdg`,
  shown at once when it is created, edited or deleted.

### Arrays as in LabVIEW

- A new Array or Array Constant is born empty and breaks the VI ("Control
  contains no elements and is undefined") until a control, indicator or
  constant is dropped inside; that element gives the whole array its type and,
  on the panel, makes it a control or an indicator (DT-060).
- The element has its own right-click menu: Representation retypes the whole
  array, and Change to Indicator or Control flips it, keeping its wires.
- The element of a panel array can be selected by its edge and dragged out,
  cut or deleted, as in LabVIEW; the array is left empty with its wires.
- A right-click on a panel array's terminal on the Block Diagram opens its
  menu, as in LabVIEW, and View As Icon draws the terminal compact.

### Fixes

- `npm test` and the command line run on Node 26, which refuses to start with
  `--experimental-wasm-jspi`: the flag is passed only to a Node that still
  needs it (24.19 and older). Checked on Node 24.19, 24.22 and 26.12.
- Everything fixed in 0.4.1, 0.4.2 and 0.4.3, below.

## 0.4.3-beta — 2026-10-23

### Fixes

- On Windows, a VI with two loops that wait in parallel no longer hangs: when
  both waits ended together, one loop stopped after its first iteration and the
  VI never finished
  ([#1](https://github.com/anlaco/solder/issues/1)).
- One-dimensional arrays are drawn as in LabVIEW: the array constant's index
  with its double line, its elements as 13 × 19 tiles and its greyed element;
  the panel array's shell, its index box level with the shell, the smaller
  element of a numeric indicator array and the dark bevel around its elements;
  and the array terminal's index cells and 123 field at LabVIEW's size.

## 0.4.2-beta — 2026-10-18

### Fixes

- The pointer over a numeric or string control on the Front Panel says what a
  press will do, as in LabVIEW: the arrow on its edge and label, the I-beam in
  the value box and the hand over the incrementer; the arrow all over once the
  control is selected.
- A selected numeric or string control moves when dragged from its value box;
  a click there no longer types, and a double click types over the whole value.
  Dragging the label of a selected control moves the control with it.

## 0.4.1-beta — 2026-10-17

### Fixes

- A numeric or string control on the Front Panel can be moved again: a press
  within 4 px of its edge drags it, as in LabVIEW, and a press deeper in the
  value box still types in it. Before, the whole control typed and could not be
  dragged.

## 0.4.0-beta — 2026-10-17

The first beta: the maintainable version (DT-048, DT-055). The `.sdg` format is
frozen as version 1, and every later change to it will come with an automatic
migration, so the files you save now keep opening. The next month brings only
fixes (`0.4.x-beta`).

### Files

- VIs are saved as `.sdg`; a `.qvi` saved by an alpha still opens. A file of a
  newer format version is refused instead of read halfway.

### Programs as in LabVIEW

- The three examples in `examples/` give, value by value, what the same VIs
  give in LabVIEW 2026 Q3, and a test checks them.
- Enums are editable: Edit Items… and Select Item… on the constant, the control
  and the indicator, and a Case on an enum names its frames by item.
- Unbundle By Name reads the elements of a cluster, such as the status of an
  error cluster.
- A control keeps its current value apart from the default the file saves: Make
  Current Values Default and Reinitialize Values to Default set and restore it.
- Numbers show LabVIEW's significant digits.

### The editor

- File ▸ New VI, Close and Close All work as in LabVIEW, and Solder starts on its
  Getting Started window.
- A constant grows to the left while it is typed into; a new wire turns 7 px
  after its source; palettes stay inside the window.
- The explanations of greyed items and the error messages are in English, and
  the explanation over a dialog closes on a click elsewhere in it.

### Themes

- Solder has a look of its own: the Solder theme, with white nodes, graphite
  lines, a dotted canvas and an orange accent. Wires and terminals keep
  LabVIEW's type colors, and every node takes the same space as before.
- The Old School theme keeps the LabVIEW 2026 Q3 look, pixel by pixel. Start
  Solder with `SOLDER_THEME=old-school` to use it (`SOLDER_THEME=solder` for the
  other); there is no option in the interface yet.

### Debugging

- Tunnels, shift registers, a loop's i and N show their values to probes and to
  Highlight Execution; the tag of an array wire shows its element count (#4).
- Single stepping stops where LabVIEW does: before a structure runs, at the end
  of each iteration, after a Case's frame, at the end of each Flat Sequence frame
  and at the end of the diagram, with LabVIEW's tooltips; it no longer stops at
  constants or panel terminals.
- The Error list shows warnings with Show Warnings (constants nothing reads,
  unwired panel terminals), and the List Warnings triangle opens it.

## 0.3.0-alpha — 2026-10-10

The first fixes from writing three real programs with Solder (`examples/`),
each checked against LabVIEW 2026 Q3.

- Two calls of the same non-reentrant subVI that run at the same time no longer
  mix their inputs: each call answers its own (bug #30).
- A Case Structure takes a string selector: frames match the exact string, or
  ignore upper and lower case with Case Insensitive Match (marked `A=a` on the
  frame); `""` is the empty string and `"a".."c"` a range that stops before
  `"c"`. Wiring a string turns the frames into `"True"` and `"False", Default`.
- A Case Structure takes an enum selector: frames are named by the enum's items,
  a Case with a frame for every item needs no Default, and Add Case for Every
  Value adds the missing ones.
- Errors 81 to 85 of Format Into String and Scan From String have a description,
  and their source names the VIs of the call, as in
  `Scan From String (arg 1) in Parse Reply.qvi->Instrument Protocol.qvi`.

## 0.2.1-alpha — 2026-10-09

Fixes found by installing and using 0.2.0-alpha on Windows.

- A wire that leaves a structure and goes back into the same structure is now
  broken with a clear reason; before, it passed the check and the compiler
  produced invalid WebAssembly.
- Solder has its own icon (two wires joined by a bead of solder), on the
  installer, the program, its windows and `.qvi` files.
- On Windows the program is `Solder.exe`, `.qvi` files open in Solder with a
  double click (in the running Solder if there is one), and the shortcut no
  longer describes the app in internal jargon. Uninstalling no longer leaves
  a copy of the installer nor the `.qvi` registration behind.
- File ▸ Exit (Ctrl+Q) asks about each VI with unsaved changes (Save, Don't Save,
  Cancel) and quits, instead of closing the VI and opening a blank one.
- A new VI opens its Front Panel in front and its Block Diagram behind it, as
  LabVIEW does; Ctrl+T tiles them left and right and Ctrl+E goes from one to the
  other.
- Create Constant, Control and Indicator work on the condition terminal of a
  While Loop (Create Control makes a Stop button) and on the count and iteration
  terminals of the loops.
- The two windows of a VI can no longer swap their copies of the diagram when
  both change at the same moment, so Save always writes the latest one.
- A control dropped on the Front Panel exists at once, with its terminal on the
  diagram and the VI marked modified, while its label is still being typed.
  Save, Save As, Exit, Run and switching windows commit a label or value being
  typed first.
- A Run no longer changes the VI: operating a control while it runs (a Stop
  button, for instance) does not mark it modified nor change the values the
  file saves, and a latched Boolean is FALSE again once it has been read.

## 0.2.0-alpha — 2026-10-09

### Broken wires (DT-046)
- Delete on the diagram, and deleting a control or indicator on the panel, leave
  their wires broken with a loose end, as LabVIEW does; Cut still takes them.
- A VI whose subVI lost a connector terminal always opens, with those wires
  broken, instead of failing to open.
- Edit ▸ Remove Broken Wires (Ctrl+B) removes every broken wire, or only the
  selected ones; a loose end can be wired again onto a terminal.
- Broken wires are drawn as in LabVIEW and their reason shows on hover, in the
  wire menu (List Errors) and in the Error List.

## 0.1.0-alpha — 2026-10-09

The first version you can write real programs with: data, decisions, loops,
subVIs, graphs and debugging, cloned from LabVIEW 2026 Q3.

### The language
- Numbers (I8 to U64, SGL, DBL) with LabVIEW's coercion, Booleans, strings,
  arrays of one and two dimensions, clusters and the error cluster.
- Numeric (with Conversion, Data Manipulation and the scientific constants),
  Boolean, Comparison, String, Array and part of Timing.
- Format Into String and Scan From String, checked case by case against LabVIEW.
- While Loop, For Loop with shift registers and auto-indexing, Case Structure,
  Flat and Stacked Sequence.
- SubVIs: one compiled module per hierarchy, non-reentrant by default with its
  state kept between calls and Runs, preallocated clones.
- Everything compiles to WebAssembly and runs by dataflow, parallel branches at
  the same time.

### The editor
- Front Panel and Block Diagram windows, palettes and menus cloned from
  LabVIEW; what is not done yet is greyed out and says why.
- Wiring, undo, Create ▸ Constant/Control/Indicator, copy, cut and paste,
  several VIs open at once, the connector pane, VI Properties ▸ Execution.
- Waveform Chart, Waveform Graph and XY Graph.
- Debugging: Highlight Execution, probes and the Debug Window, breakpoints and
  stepping, the Error List.

### Known gaps
The icon editor, broken wires (next), more than two array dimensions, the
other graphs and chart modes, file and instrument I/O, the Event Structure and
much more. See [`docs/design/labview-plan.md`](docs/design/labview-plan.md).
