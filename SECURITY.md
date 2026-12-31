# Security

## Reporting a fault

Report it in private, with GitHub's **Report a vulnerability** (the repository's Security tab), and not in a public
issue. Say the version of Solder, the system, and how to reproduce it; a file that shows it helps most.

## Which versions are repaired

The latest release. Solder is a beta: a serious fault goes out at once in a release of its own.

## What Solder protects you from, and what it does not

- **Opening** an `.ovi` or a project made by somebody else should do nothing but show it. If opening one runs a program,
  writes a file or reaches the network, that is a fault: report it.
- **Running** an OVI, or an application built with Solder, is running a program: it can read and write your files, talk
  to your instruments and call libraries, as you can. Solder does not isolate it. Run only what comes from someone you trust.
- **An instrument or a server** that answers anything at all should give an error, and never close Solder or fill the memory. If
  it does, report it.
- **Updates** are checked against the developer's signature before they are offered, from the first version that
  carries its key. The first installation is not: take it from this repository's releases.
