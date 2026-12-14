const { test } = require("node:test");
const assert = require("node:assert/strict");
const { getEventListeners } = require("node:events");
const sleep = require("./index.js");

const time = (async function (fn) {
    const now = performance.now();
    const ret = await fn();
    return [ performance.now() - now, ret ];
});

test("resolves after roughly ms", async () => {
    const [ x ] = await time(() => sleep(50));
    assert.ok(x >= 49 && x < 100);
});

test("resolves with a numeric drift", async () => {
    const ret = await sleep(20);
    assert.equal(typeof ret, "number");
    assert.ok(ret > -2 && ret < 50);
});

test("zero, negative and oversized error resolve promptly", async () => {
    for (const args of [ [ 0 ], [ -5 ], [ 10, { error: 50 } ] ]) {
        const [ x ] = await time(() => sleep(...args));
        assert.ok(x < 50);
    }
});

test("error shortens the wait and is folded into the drift", async () => {
    const [ x, ret ] = await time(() => sleep(100, { error: 60 }));
    assert.ok(x >= 39 && x < 90);
    assert.ok(ret > -2 && ret < 50);
});

test("abort resolves 0 early and clears the timer", async () => {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), 20);
    const [ x, ret ] = await time(() => sleep(60_000, { signal: ctl.signal }));
    assert.equal(ret, 0);
    assert.ok(x < 500);
});

test("already aborted signal resolves 0 immediately", async () => {
    const [ x, ret ] = await time(() => sleep(60_000, { signal: AbortSignal.abort() }));
    assert.equal(ret, 0);
    assert.ok(x < 50);
});

test("abort listener is removed after completion", async () => {
    const ctl = new AbortController();
    await sleep(10, { signal: ctl.signal });
    assert.equal(getEventListeners(ctl.signal, "abort").length, 0);
});

test("abort listener is removed after abort", async () => {
    const ctl = new AbortController();
    const p = sleep(60_000, { signal: ctl.signal });
    ctl.abort();
    await p;
    assert.equal(getEventListeners(ctl.signal, "abort").length, 0);
});

test("rejects invalid arguments with TypeError", async () => {
    await assert.rejects(sleep("5"), TypeError);
    await assert.rejects(sleep(NaN), TypeError);
    await assert.rejects(sleep(), TypeError);
    await assert.rejects(sleep(10, null), TypeError);
    await assert.rejects(sleep(10, 5), TypeError);
    await assert.rejects(sleep(10, { error: "1" }), TypeError);
    await assert.rejects(sleep(10, { error: Infinity }), TypeError);
    await assert.rejects(sleep(10, { error: NaN }), TypeError);
});

test("rejects delays beyond the timer ceiling with RangeError", async () => {
    await assert.rejects(sleep(Infinity), RangeError);
    await assert.rejects(sleep(2_147_483_648), RangeError);
});

test("the ceiling applies to ms minus error", async () => {
    const ret = await sleep(2_147_483_648, { error: 2_147_483_647 });
    assert.equal(typeof ret, "number");
});

test("precise never undershoots and never drifts negative", async () => {
    for (let i = 0; i < 20; i++) {
        const [ x, ret ] = await time(() => sleep(5, { precise: true }));
        assert.ok(x >= 5);
        assert.ok(ret >= 0);
    }
});

test("precise median drift stays under 1 ms", async () => {
    const arr = [ ];
    for (let i = 0; i < 25; i++) arr.push(await sleep(5, { precise: true }));
    arr.sort((a, b) => a - b);
    assert.ok(arr[12] < 1);
});

test("precise sleep still honors abort", async () => {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), 20);
    const [ x, ret ] = await time(() => sleep(60_000, { precise: true, signal: ctl.signal }));
    assert.equal(ret, 0);
    assert.ok(x < 500);
});

test("precise honors abort during the final polling window", async () => {
    const ctl = new AbortController();
    const p = sleep(14, { precise: true, signal: ctl.signal });
    setImmediate(() => ctl.abort());
    assert.equal(await p, 0);
    assert.equal(getEventListeners(ctl.signal, "abort").length, 0);
});

test("precise with a short delay resolves without waiting for the margin twice", async () => {
    const [ x ] = await time(() => sleep(1, { precise: true }));
    assert.ok(x >= 1 && x < 50);
});