# vrack2-test.Assert

`devices/vrack2-test/Assert.js` · vrack2-core 2.0.0 · verified 2026-11-13 (fixtures `devices/vrack2-ingest/tests/ingest.js`, `devices/vrack2-basic/tests/{aggregate,channel-filter}.js`, MCP `device-lab`)

Expectation store + verdict oracle: the checker reads `ok|fail`, it never compares values by hand.

## Contract

| | |
|---|---|
| inputs | `in1..inN` (`inputs` 1..64), one per observed output · `gate` → evaluate against `options.expect` |
| outputs | `result` `{verdict,passed,failed,checks}` · `fail` one message per mismatch |
| options | `inputs` · `label` · `expect`: `[30,10]` exact sequence · `{count:N}` exactly N values · `42` single value |
| actions | `check` (compare, keep accumulating) · `verdict` (compare, reset) · `expect {expect:{…}}` (set expectation for next phase, reset) · `seen` |
| metrics | `assert.passed`, `assert.failed` |

## Notes

- One expectation per phase. `verdict` clears the series, so `expect` must be called before each phase; skipping it produced false `fail` on phases 2–3.
- Empty expectation → `verdict: 'incomplete'`, never `ok`.
- Stored values are snapshots: primitives raw, objects → `util.inspect(depth:2)` text. On object edges assert `{count:N}` and read the shape from `got`.
- Mismatch raises `alert` (visible in `deviceStatus.lastAlert`/`alertCount` and the service journal) and pushes to `fail`.
- `options.expect` applies until action `expect` installs a live one.

## Checks (observed 2026-11-13)

| case | expectation | result |
|---|---|---|
| `ingest.edges` — 5 `Coord` edges, 6-event batch | `{count: 2/1/1/0/2}` | `ok` 5/5 |
| shape drift `{"temp":"24"}` | same | `fail` 3/5; reason `metric data['temp'] must be a finite number` visible in `got` |
| transport stopped, request refused | `{count:0}` ×5 | `ok` |
| Aggregate modes (`aggregate.js`) | `[30] [10] [20] [7]` | `ok`; drift 30→31 → `in1 got [31]`, `in3 got [20.333…]` |
| ChannelFilter blocked channel | `{count:0}` | `ok`; allowed channel → `[7] [2] [1]` `ok` |

## Not covered

`gate` input as trigger; consumers of the `fail` output; two phases driven concurrently in different services.
