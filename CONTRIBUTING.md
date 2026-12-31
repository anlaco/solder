# Contributing to Solder

Thank you for wanting to help. Solder is free software under the GNU AGPL-3.0 (see [LICENSE](LICENSE)).

Where the project is going, how decisions are made and what help is welcome are in [ROADMAP.md](ROADMAP.md): read it
first. A new feature or a change of architecture is agreed in an issue before any code.

## The Contributor License Agreement

Before a pull request can be merged, every author of its commits signs the [Contributor License Agreement](CLA.md)
once (version 1.1, decision DT-177). You keep the copyright in your code and give Angel Laforga Olabarria (ANLACO) a
licence to use it and to offer it under additional terms, commercial ones included, but never instead of the AGPL: the
public Solder stays under the AGPL for ever, and if that promise is broken or the project is abandoned, the rights come
back to you. The text is pending review by an intellectual property lawyer. A bot comments on your first pull request;
sign by replying with:

> I have read the CLA Document and I hereby sign the CLA

If you cannot sign (your employer's rules, for example), say so in the pull request before doing more work on it.

## How the work is done

- Everything in the repository is in English: code, comments, documentation and commit messages.
- Solder is inspired by LabVIEW 2026 Q3 and every public text says so (DT-139); its behaviour is measured in LabVIEW,
  never written from memory. Never copy NI's bitmaps or texts: icons are drawn and help texts written anew.
- Code follows Robert C. Martin's *Clean Code*: descriptive names, small functions, comments that say why.
- Every change keeps `npm test` green, and a fix comes with a test that fails without it.
- Pull requests go to `main`. Report a fault in an issue with the `.ovi` that shows it, when you can.
