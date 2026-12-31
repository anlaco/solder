# Idea — An AI-friendly Solder

> Status: **PROPOSED, for a series of sessions some day** · Date: 2026-12-21
>
> This is an idea, not a commitment. It does not go into `spec/` or `design/` until a DT takes a piece of it. The
> developer, 2026-12-21: some day, not now, a series of sessions to make Solder very AI-friendly ("MCP nativo, Skill
> etc."). See also [`developer-tools.md`](developer-tools.md), which shares its keystone.

## The aim

From the start every choice of Solder's (files as text, web technologies, Chromium) was made so an AI can read and
change them easily (the goal of 2026-10-09: an AI can program Solder). The aim is to say "Claude, make me this in
Solder" and have it done, almost as it writes Python or TypeScript; and, in the editor, to ask an AI for changes and
see the diagram change live.

## Where we are (measured 2026-12-21)

- The `.ovi` is JSON that reads itself: wires by name (`"from": "control_1.result", "to": "expression-node_1.x"`),
  the positions apart in `layout`.
- An `.ovi` with its `layout` removed still compiles: `solder check` says it can run.
- `solder check` names what is wrong (a wire to a missing port: `"expression-node" has no input port "y"`); `solder
  run` runs and prints the indicators (`Temperature = 20`). The loop write, check, run exists.
- A schema and a catalog (`docs/schema/qvi.schema.json`, `blocks.json`); the format frozen since the beta (DT-055).

## What is missing for "Claude, make me this"

1. **A reference of the language for an AI.** Claude knows Python's `round()` from millions of examples and has seen
   no Solder. One page per node: inputs, outputs, types, behaviour at the edges, LabVIEW's name, an example in JSON;
   generated mostly from `blocks.json`, the texts written anew (rule 3). `docs/reference/` has none today. *The
   biggest gap.*
2. **Running with inputs and checking outputs.** `solder run` runs with the defaults; no way was seen to give the
   controls values or to have the outputs as JSON. Without it an AI cannot write its own tests ("3 and 4 must give
   5"), which is how it works in Python.
3. **Laying out the diagram itself.** An `.ovi` with no `layout` runs, but opens as a heap. Clean Up Diagram, for the
   diagram and the panel, on opening or as a command; else what an AI makes cannot be read by a person.
4. **The structures.** Loops, Case, shift registers and tunnels are where an AI writing JSON will err most: clear
   examples in the reference, and `check` errors that say how to fix, not only what is wrong.
5. **A Solder skill for Claude** that brings the reference, the format's rules, examples and the check/run loop into
   the context: the difference between "Claude knows Solder" and "Claude finds it out each time".
6. **Measuring it.** A battery of about 20 real tasks ("read a sensor each second and warn above 50", "a state machine
   of three states"), given to Claude now and then: how many come out right at once, how many after corrections.
   Every improvement of 1 to 5 shows in that number.

A textual language (`.tovi`, reserved by DT-140; the candidates in `textual-language.md`) only if the battery shows JSON is the bottleneck; the guess is that,
with a good reference and good errors, it is not.

## An AI assistant in the editor, changing the diagram live

LabVIEW has an AI assistant of NI's (Nigel, as the developer recalls); what it does in 2026 Q3, whether it changes the
diagram or only advises, and where its window opens, is **not measured**: measured in LabVIEW first (rules 1 and 2).

Two ways, compared:

- **The AI rewrites the `.ovi` and the editor reloads it.** Simple, and works with any agent at once. But a person and
  the AI writing at the same time lose one's change (the last writer wins); undo takes back the whole document or
  nothing; the AI sees only what is saved; each change reads and rewrites the whole file, many tokens on a big
  diagram; an invalid change is seen only when it loads broken. Only a patch, with that debt.
- **Proposed: an MCP served by the open editor**, whose tools are the editor's own editing commands (place a node, wire,
  change a constant, put something in a loop). Each change is an ordinary command: checked at once, broken wires seen
  live, undone one by one ("undo what the AI did"). The person and the AI edit together without overwriting, through
  one queue of commands. "Change this" can mean the selection, which the AI asks the editor for. The AI reads little
  (a node and its wires, not the file). It can propose before applying: the change shown highlighted, accepted or
  refused.

**The condition**, the same as in `developer-tools.md`: the editing commands live in the core (`core/model`), not spread
in the windows' code, so the editor and the MCP use one logic. How much does today is **not measured**. That one piece
serves three things: this assistant, the MCP for an AI that programs Solder, and the LabVIEW differential bench.

The window, in two steps:

1. **No window of our own first.** The editor serves the MCP; the person talks to Claude from Claude Desktop or Claude
   Code connected to it, and sees the changes live. Less work, and a better AI.
2. **A window inside Solder later**, a thin client on the same MCP, placed where LabVIEW places its assistant's.
   **Off by default, and able to use a local model**: for the defence sector's offline installations, sending a
   diagram to a cloud is not acceptable.

## The series of sessions, when it comes

A first order, to be revised then:

1. Measure: the battery of tasks, run on the Solder of that day, the score kept.
2. Measure in LabVIEW what its AI assistant does.
3. The editing commands in the core (a DT: where they live, their API), the editor moved onto them.
4. `solder run` with inputs and JSON outputs; Clean Up Diagram as a command.
5. The reference of the nodes, generated; better errors for the structures.
6. The Solder skill.
7. The editor's native MCP server (a DT: local only, how a client is allowed in).
8. The battery again; then the window inside Solder, if it is still wanted.
