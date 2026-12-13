# vrack2-test.Sink

`devices/vrack2-test/Sink.js` · vrack2-core 2.0.0 · verified 2026-11-13 (MCP `device-lab`)

Value receiver. Needed because devices push only when the output is connected: without a receiver "nothing arrives" is indistinguishable from "device broken".

## Contract

| | |
|---|---|
| inputs | `in1..inN` (`inputs` 1..64), one per observed output |
| outputs | none — read via `shares` |
| options | `inputs` · `limit` 1..1000 (default 20) per-input buffer size |
| actions | `clear` → `{cleared:true}` |
| shares | `{ values: { in1: [...], … }, count }` |

## Notes

- Stores snapshots (`snapshot.js`): primitives raw, objects → `util.inspect(depth:2, colors:false)` text. Live references would leak into `Master` on shares serialization.
- `shares.count` stops growing once an input buffer overflows (`shift` path): after `limit` arrivals `count` ≠ total. For arrival counting use `Assert {count:N}` or the device's own counters.
- `render()` fires on every arrival and after `clear`: shares are always fresh.
- Wiring a Sink turns on devices' `if (port.connected)` guard — the device "starts talking" once observed. Expected, not a fix.

## Checks (observed 2026-11-13)

| case | how | result |
|---|---|---|
| `Aggregate` manual gate before commit | `serviceDeviceShares {device:'Sink1'}` | `values.in7=[]`, `values.in8=[]`; after 2nd `gate` — values appear; also proves "2 `unit` pushes = 1 sample" |

## Not covered

Arrival order under concurrent connections; overflow behaviour (`limit` never exercised below default).
