# vrack2-test.SineWave

`devices/vrack2-test/SineWave.js` · vrack2-core 2.0.0 · verified 2026-11-13 (MCP `device-lab`: `Gen1` 4ch/4000/0.25/200, `Gen2` 2ch/2000/0.5/250 → `Sink1`)

Stimulus generator with a predictable invariant. Verified by reading, not by expectation — there is no discrete "correct value", only cadence and shape.

## Contract

| | |
|---|---|
| inputs | none |
| outputs | `out1..outN` (`dynamic(channels)`, **`noCapture()`**) |
| options | `channels` 1..256 (6) · `period` 100..60000 ms (4000) · `phase` 0..1 (0.5) · `step` 20..10000 ms (50) |
| actions | none |
| shares | `{ values: [...], at }` — all channels at one instant |

## Notes

- Push happens only if the output is connected: unconnected output is silent, and `serviceDeviceOutputListen` on it times out on a fully healthy device.
- `noCapture()` only drops the container `device.port` event; `serviceDeviceOutputListen` on a connected output still returns a `util.inspect` string with ANSI codes (observed `"\u001b[33m35\u001b[39m"`) — use a Sink for comparisons.
- `v[i] = 50 + 50·sin(2π(t/period + i·phase))` — `phase` is a fraction of the period per next channel. At `phase: 0.5` channels are exact mirrors: `values[0] + values[1] === 100`.

## Checks (observed 2026-11-13)

| what | how | result |
|---|---|---|
| cadence = `step` | `Sink1.values.in1` (`Gen1.out1`, step 200) | ≈5 values/s, buffer capped at Sink `limit` 20 |
| range and full cycle | same array | contains 0, 50, 100; nothing outside 0..100 |
| **phase invariant** | `values.in12` vs `values.in13` (`Gen2`, phase 0.5) | `15/85`, `0/100`, `50/50` at every index |
| channel count | `serviceDeviceShares {device:'Gen1'}` | `values.length === 4` |

## Not covered

Generator as source of a specific scheme (covered by consumer cards); tick skipping when `step` < consumer processing time; boundary `channels` 1 and 256.
