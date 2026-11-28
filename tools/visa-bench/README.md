# VISA bench

A strict SCPI instrument on another machine of the LAN, and three clients that ask it the same queries: Solder's
own VISA through a Run, the addon of an installed Solder, and NI-VISA. Built for issue #23 (2026-11-28), to check
Solder's VISA against a peer that Solder did not write; it is also how an instrument of our own will be checked.

## The instrument

`strict_instrument.py` behaves like a real signal generator:

- `TCPIP::host::5025::SOCKET`: a command runs only when its line feed arrives.
- `TCPIP::host::inst0::INSTR`: VXI-11, served by [python-vxi11-server](https://github.com/coburnw/python-vxi11-server)
  (MIT, Coburn Wightman; cloned on the target, never copied here). A command runs on the END flag or a line feed.

Every byte and VXI-11 call goes to `~/visa-lab/instrument.log` on the target with its flags, so what each client sent
can be compared. No root is needed: it registers with the system's `rpcbind`.

```bash
tools/visa-bench/deploy.sh user@host         # install and start (Raspberry Pi OS: python3, git, rpcbind)
ssh user@host '~/visa-lab/restart-instrument.sh'
ssh user@host 'tail -f ~/visa-lab/instrument.log'
```

## The clients

| Client | What it checks | Command |
|---|---|---|
| `query-run.mjs` | the compiler, the runtime and the addon built from the source | `node tools/visa-bench/query-run.mjs <host>` |
| `probe-addon.cjs` | the native addon of an installed Solder, without the editor | `ELECTRON_RUN_AS_NODE=1 Solder.exe probe-addon.cjs <addon> <host>` |
| `probe-nivisa.ps1` | NI-VISA, the reference (Windows) | `powershell -ExecutionPolicy Bypass -File probe-nivisa.ps1 -VisaHost <host>` |

## Measured on 2026-11-28

A Raspberry Pi 4 on Wi-Fi as the instrument; the clients from Linux and from the Windows 11 VM (Solder 0.15.3-beta
installed, NI-VISA 26.5). Solder's VISA and NI-VISA gave the same statuses, bytes and times in every case:

- SOCKET, termination character disabled (the default of both, Timeout Value 2000 ms): the reply and
  `VI_ERROR_TMO` (-1073807339) after about 2 s, since Read waits for its 100 bytes.
- SOCKET, termination character enabled: `VI_SUCCESS_TERM_CHAR` (1073676293) in a few milliseconds.
- SOCKET without the line feed: nothing read, `VI_ERROR_TMO`.
- INSTR (VXI-11), with or without the line feed: the reply and `VI_SUCCESS` in 15–50 ms.

The VXI-11 calls differed only in `io_timeout` (Solder 1999, NI-VISA 2000) and in the `term_char` sent while the
termination character flag is clear (Solder 0, NI-VISA 10). Not seen without a packet capture: how each asks the
portmapper (Solder by TCP) and the parameters of `create_link`.
