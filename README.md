# @lunizunie/sleep

A promise-based `sleep` for Node.js with drift reporting, error compensation, abort support, and an optional high-precision mode.

## Usage

```js
const sleep = require("./sleep.js");

await sleep(250);

const drift = await sleep(250);

await sleep(250, { precise: true });

const ctl = new AbortController();
setTimeout(() => ctl.abort(), 100);
await sleep(5_000, { signal: ctl.signal });
```

## Signature

```
sleep(ms, options?) -> Promise<number>
```

| Argument | Type | Description |
| --- | --- | --- |
| `ms` | `number` | Requested delay in milliseconds. Zero and negative values resolve as soon as possible. |
| `options` | `object` | Optional. See below. |

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `error` | `number` | `0` | Drift from a previous sleep. The wait is shortened by this amount (never below zero) so a loop can compensate for accumulated lateness. |
| `signal` | `AbortSignal` | none | Aborting resolves the promise early with `0` and clears the underlying timer. An already aborted signal resolves with `0` immediately. |
| `precise` | `boolean` | `false` | Waits with `setTimeout` for all but the last 4 ms, then spins on `performance.now()` until the exact deadline. |

## Return value

The promise resolves with the drift in milliseconds: how far the actual wake-up landed from the deadline, with `error` folded in.

```
drift = error + elapsed - ms
```

Feed it back into the next call to keep a loop on schedule:

```js
let drift = 0;
for (let i = 0; i < 100; i++) {
    drift = await sleep(100, { error: drift });
}
```

When the sleep is aborted the promise resolves with `0`, not a drift value.

## Errors

All errors are promise rejects.

| Condition | Error |
| --- | --- |
| `ms` is not a number or is `NaN` | `TypeError` |
| `options` is `null` or not an object | `TypeError` |
| `error` is not a finite number | `TypeError` |
| `ms - error` exceeds 2,147,483,647 (about 24.8 days) | `RangeError` |

The ceiling exists because `setTimeout` treats larger delays as 1 ms and would fire almost immediately.

## Precise mode

`setTimeout` can wake up a millisecond or more late, and the lateness varies with system load; precise mode is mroe accurate but uses more CPU.