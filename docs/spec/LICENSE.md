# Licence of the `.ovi` format

> **Pending review by an intellectual property lawyer.** Not legal advice. Decision DT-133.

The `.ovi` format is an **open standard**. Anyone may read, write and implement it, in any program under any licence,
free or proprietary, without asking for permission and without paying.

## What is under which licence

| Part | Where | Licence |
|---|---|---|
| The specification's text | `docs/spec/` | [CC-BY-4.0](../../LICENSES/CC-BY-4.0.txt) |
| The format's schemas | `docs/schema/qvi.schema.json`, `octl.schema.json`, `sdp.schema.json`, `sdproj.schema.json` | [Apache-2.0](../../LICENSES/Apache-2.0.txt) |
| The schemas' examples | `docs/schema/examples/` | [Apache-2.0](../../LICENSES/Apache-2.0.txt) |

Solder itself, the program that implements the format, stays under the AGPL-3.0-only: implementing the format does not
make a program a work derived from Solder.

Attribution under CC-BY-4.0: "`.ovi` format specification, Copyright (C) 2026 Angel Laforga Olabarria (ANLACO),
CC-BY-4.0", with a link to this repository.

## No claims against implementations

Angel Laforga Olabarria (ANLACO), and whoever takes the position under Solder's [CLA](../../CLA.md), will not assert any
copyright or patent they hold or control against anyone for making, using, selling or distributing an implementation of
the `.ovi` format, to the extent that it implements the format: reading, writing, validating, converting or executing
`.ovi` files.

## Which version is normative

The normative `.ovi` format is the one ANLACO publishes in this repository, with its version number. Anyone may extend
the format in a fork, but may not present an extension as an official version of it: a fork does not call its own format
"OVI" with a version number, nor say it is the `.ovi` format, unless it is a version ANLACO published. Saying truthfully
that a program "reads and writes OVI 1.x files" is always allowed.
