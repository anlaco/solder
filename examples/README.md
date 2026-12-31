# Examples

Five typical acquisition and control programs. The first three are the yardstick of the road to the maintainable
version (plan, "Road to a maintainable version", step 3): **nothing else is implemented until each one
behaves in Solder exactly as in LabVIEW 2026 Q3** (rule decided on 2026-10-10).

Each example is written as a LabVIEW user would write it, without workarounds, and with deterministic
inputs (no Random Number) so that the outputs can be compared value by value. The LabVIEW versions were
built in the virtual machine on 2026-10-09/10 (`Desktop\solder'examples`); the outputs below were read
from them and are the reference.

> **Status (2026-10-15):** the three examples were rebuilt in the Solder editor without workarounds, as
> described below ([`real-programs-0.3.md`](../docs/design/real-programs-0.3.md)), and
> `test/end-to-end/examples.test.mjs` checks every value of the tables below against them.

LabVIEW setting used for the reference: *Tools ▸ Options ▸ Front Panel ▸ Use localized decimal point* is
**off**. With it on, as in a fresh install on a Spanish Windows, Format Into String writes `5,0000` and
numbers are shown with a comma.

## 1. Temperature Monitor

**Read Sensor** (subVI): `Sample` (DBL control) → Expression Node `20+5*sin(x/10)` → `Temperature` (DBL
indicator). Connector 4-2-2-4: `Sample` left, second row; `Temperature` right, second row.

**Temperature Monitor**: a While Loop. Each iteration: `i` → Read Sensor → Waveform Chart `Temperature`;
`Greater?` (temperature, `High limit`) → Round LED `Alarm`; a shift register initialized to 0 accumulates
the sum and `Average` = sum / (i + 1); `Wait Until Next ms Multiple` (`Period (ms)`). The loop stops when
`Stop` OR (i + 1) ≥ `Samples`. Defaults: Period 100, High limit 24, Samples 100.

| Output after a run | LabVIEW |
|--------------------|---------|
| Iterations | 100 (i = 0…99), about 10 s |
| Average | 20.9324 (exactly 20.932369884762963) |
| Alarm at the end | FALSE (last temperature 17.7123) |
| Chart | the 100 values of 20 + 5·sin(i/10), from 15.0004 to 24.9979; Y autoscale shows 14 to 26 in steps of 2 |
| Chart history | kept between runs: a second run continues the X axis (589–689 after earlier runs) |

## 2. Instrument Protocol

**Simulated Instrument** (subVI): `Command` (string control) → Case Structure with a **string selector**:
`"*IDN?"` → `SOLDER,SIM-1,0,0.2`; `"MEAS:VOLT?"` → Format Into String `%.4f` of the DBL constant 5;
`Default` → `ERR unknown command`. Output `Reply` (string indicator). Connector: `Command` left and
`Reply` right, second row.

**Parse Reply** (subVI): `Reply` (string), `error in` → Scan From String `%f` → `Value` (DBL), `error out`.
Connector: `Reply` left top, `error in` left bottom, `Value` right top, `error out` right bottom.

**Instrument Protocol**: before the loop, `"*IDN?"` → Simulated Instrument → `Identification`. A While
Loop: `Command` → Simulated Instrument → Parse Reply, whose error goes round a shift register (not
initialized); `Value` → Waveform Chart `Voltage`; Unbundle By Name `status` of the error OR `Stop` → loop
condition; Wait (ms) 100. After the loop: Simple Error Handler → `error out`. Default Command:
`MEAS:VOLT?`.

| Case | LabVIEW |
|------|---------|
| Identification | `SOLDER,SIM-1,0,0.2` |
| Command `MEAS:VOLT?` | every iteration plots 5; runs until Stop; the Y autoscale of a constant 5 shows 4.4 to 5.6; after Stop, `error out` has no error and no dialog appears |
| Command `FOO` | one iteration: Scan From String fails, the chart gets one point 0 (Scan's default) after the history of the previous run, the loop stops |
| Dialog of `FOO` | "Error 85 occurred at Scan From String (arg 1) in Parse Reply.vi->Instrument Protocol.vi", "Possible reason(s):", "LabVIEW: (Hex 0x55) Scan failed. The input string does not contain data in the expected format.", button **Continue**, link "Search ni.com for error" (texts read to compare, not to copy) |
| `error out` of `FOO` | status TRUE, code 85, source `Scan From String (arg 1) in Parse Reply.vi->Instrument Protocol.vi` |

## 3. Oven Controller

A state machine: a While Loop with three shift registers. The state is an **enum** `Init, Heat, Hold,
Cool, Done` initialized to `Init`; the temperature, a DBL initialized to 20; the hold counter, an I32
initialized to 0. A Case Structure on the state (frames `"Init", Default`, `"Heat"`, `"Hold"`, `"Cool"`,
`"Done"`):

| Frame | Next state | Temperature | Counter | Heater / Fan |
|-------|-----------|-------------|---------|--------------|
| Init | Heat | 20 | 0 | default (FALSE) |
| Heat | Hold if temperature + 1.5 ≥ `Setpoint`, else Heat | + 1.5 | unchanged | TRUE / default |
| Hold | Cool if counter + 1 ≥ 20, else Hold | unchanged | + 1 | TRUE / default |
| Cool | Done if temperature − 2 ≤ 25, else Cool | − 2 | unchanged | default / TRUE |
| Done | Done | unchanged | unchanged | default |

Heater and Fan leave through tunnels with *Use Default If Unwired*. Outside the Case: the temperature →
Waveform Chart `Temperature`; the next state → enum indicator `State` (made with Create ▸ Indicator on the
wire); `Equal?` (next state, `Done`) OR `Stop` → loop condition; Wait (ms) 100. Default Setpoint: 60.

| Output after a run | LabVIEW |
|--------------------|---------|
| Iterations | 66: Init 1, Heat 27, Hold 20, Cool 18 |
| Chart | 20, 21.5, 23 … 60.5; twenty times 60.5; 58.5 … 24.5. Y autoscale shows 20 to 70 |
| At the end | State `Done`, Heater FALSE, Fan TRUE |

## 4. Burst Bench

A producer/consumer with events (DT-146), built on 2026-12-22 in Solder and in LabVIEW for Linux: a bench that raises the pressure in a
hose until it holds the target or bursts at 75 bar.

**The operator's loop:** a While Loop with an Event Structure, its timeout unwired. Each case puts a command, a cluster of a string and a DBL,
in a queue. The terminals of `Test`, `Vent` and `Stop` (latch when released) are in the case of their event.

| Case | Command | Besides |
|------|---------|---------|
| `Target (bar)`: Value Change | `Target`, NewVal − OldVal | |
| `Test`: Value Change | `Test`, the value of `Target (bar)` | locks the panel |
| `Vent`: Value Change | `Vent`, with Enqueue Element At Opposite End: it goes before any other | locks the panel |
| `Stop`: Value Change | `Exit` | locks the panel; ends the loop |
| Panel Close? | `Exit` | TRUE to Discard?; ends the loop |

**The bench's loop:** Dequeue Element, whose timeout is a shift register: −1 at rest, 50 ms while the pressure rises. A Dequeue that times out
gives the default element, so the case `"", Default` is the step: + 5 bar. The commands' cases write a line of the `Log`.

| Done by the operator, in one run | Lines added to `Log` | `Pressure (bar)` |
|----------------------------------|----------------------|------------------|
| `Test` (target 60) | Test to 60 bar; Holding 60 bar | 0, 5 … 60 |
| `Vent`, 90 in `Target (bar)`, `Test` | Vented; Target +30 bar; Test to 90 bar; Burst at 75 bar | 0, 0, 0, 5 … 70, 0; `Burst` TRUE |
| `Test`, and `Vent` 0.3 s later | Test to 90 bar; Vented | rises from 0 until the click, then 0 |
| `Test`, and the window's X 0.3 s later | Test to 90 bar; Made safe | rises from 0 until the click, then 0 |

After the last one the window is still open and the program has ended by itself, in both. `test/end-to-end/burst-bench.test.mjs` checks the
log and the chart. LabVIEW for Windows was not measured.

## 5. Settings Bench

A producer/consumer whose messages carry a variant (DT-147), built on 2026-12-24 in Solder and in LabVIEW for Linux: a bench that is sent
its settings, whatever their types, and gives back a result that says what it was made with. A message is a cluster of a string, the
command, and a variant.

**The operator's loop:** a While Loop with an Event Structure, its timeout unwired.

| Case | Command | Data |
|------|---------|------|
| `Target (bar)`, `Cycles`, `Operator`: Value Change | `Changed` | NewVal, a variant since the three are a DBL, an I32 and a string |
| `Test`: Value Change (locks the panel) | `Test` | an empty variant with the attributes `target`, `cycles` and `operator` |
| `Stop`: Value Change (locks the panel) | `Exit` | an empty variant; ends the loop |

**The bench's loop:** `Changed` shows the data in `Last change` and counts it. `Test` asks for each attribute by its name, with a default of its
type, takes `cycles` readings (the target plus half a bar more each time) and puts their mean in `Result` with the attributes `cycles` and
`operator`. Each command writes a line of the `Log`, but `Changed`.

| Done by the operator, in one run | `Last change` | `Changes` | `Result` | Line added to `Log` |
|----------------------------------|---------------|-----------|----------|---------------------|
| `Test` (60, 3, Ana) | | 0 | `60.500E+0`, 2 attributes: 3 and "Ana" | Ana: 3 cycles at 60.0 bar, mean 60.500 bar |
| 42.5 in `Target (bar)` | `42.500E+0` | 1 | | |
| 4 in `Cycles` | `4` | 2 | | |
| Eve in `Operator`, `Test` | `"Eve"` | 3 | `43.250E+0`, 2 attributes: 4 and "Eve" | Eve: 4 cycles at 42.5 bar, mean 43.250 bar |
| `Stop` | | | | Made safe |

`test/end-to-end/settings-bench.test.mjs` checks the table. Not measured: LabVIEW for Windows.

## ErrorNoError (one to one with a LabVIEW VI)

Not one of the three yardsticks: a copy of `ErrorNoError.vi`, a small VI built in LabVIEW 2026 Q3 on the virtual
machine's desktop, read object by object and rebuilt in Solder (DT-083). Two implicit Property Nodes write FALSE to the
LEDs `No Error` and `Error`; Bundle By Name writes the `Boolean` switch into the error's `status`; a Case with an error
selector lights `No Error` (through Not) in its No Error frame and `Error` in its Error .. frame; the error goes out.

| Run (in a row) | Boolean | error in | No Error | Error | error out |
|----------------|---------|----------|----------|-------|-----------|
| 1 | F | F, 5, "warn" | T | F | F, 5, "warn" |
| 2 | T | no error | F | T | T, 0, "" |
| 3 | F | T, 7, "boom" | T | T (kept) | F, 7, "boom" |
| 4 | T | T, 7, "boom" | T (kept) | T | T, 7, "boom" |

With an error in, the Property Nodes write nothing, so an LED keeps the previous run's value.
`test/end-to-end/error-no-error.test.mjs` checks the table.
