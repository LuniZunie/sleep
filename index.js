const sleep = (function (ms, opts = { }) {
    return new Promise((resolve, reject) => {
        if (typeof ms !== "number" || Number.isNaN(ms)) return void(reject(new TypeError("ms must be a number")));
        if (opts === null || typeof opts !== "object") return void(reject(new TypeError("options must be an object")));

        const { error = 0, signal, precise = false } = opts;
        if (!Number.isFinite(error)) return void(reject(new TypeError("error must be a finite number")));
        if (signal?.aborted) return void(resolve(0));

        const t = Math.max(ms - error, 0);
        if (t > this.MAX) return void(reject(new RangeError("ms minus error exceeds the maximum timer delay")));

        const now = performance.now(), end = now + t, lead = precise ? t - this.MARGIN : t;
        let id, imm;
        const done = () => {
            signal?.removeEventListener("abort", onAbort);
            resolve(error + performance.now() - now - ms);
        };
        const tick = () => performance.now() < end ? void(imm = setImmediate(tick)) : done();
        const onAbort = () => {
            clearTimeout(id);
            clearImmediate(imm);
            resolve(0);
        };

        signal?.addEventListener("abort", onAbort, { once: true });
        if (precise && lead <= 0) tick();
        else id = setTimeout(precise ? tick : done, Math.max(lead, 0));
    });
}).bind({ MAX: 2_147_483_647, MARGIN: 16 });

module.exports = sleep;
Object.defineProperties(sleep, {
    __esModule: { value: true },
    default: { value: sleep, enumerable: true }
});