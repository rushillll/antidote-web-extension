// Run with: node --test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const read = name => readFileSync(new URL(`../extension/${name}`, import.meta.url), "utf8");

/** Runs the counter with this in storage. */
function counter(stored) {
    const storage = { ...stored };
    const listeners = {};
    const context = vm.createContext({
        document: { addEventListener: (name, listener) => { listeners[name] = listener; } },
        chrome: {
            storage: {
                local: { get: async () => storage, set: async values => { Object.assign(storage, values); } },
                onChanged: { addListener: listener => { listeners.changed = listener; } },
            },
        },
    });
    const Skips = vm.runInContext(`${read("skips.js")}; Skips`, context);
    vm.runInContext(read("counter.js"), context);
    return { Skips, storage, listeners };
}

test("adds to today and keeps the other days", async () => {
    const { Skips, storage, listeners } = counter({ skips: { "2020-01-01": 4 } });
    await Skips.load();
    listeners["antidote-skip"]();
    listeners["antidote-skip"]();
    assert.deepEqual({ ...storage.skips }, { "2020-01-01": 4, [Skips.day()]: 2 });
});

test("carries on from what another tab saved", async () => {
    const { Skips, storage, listeners } = counter({});
    await Skips.load();
    listeners.changed({ skips: { newValue: { [Skips.day()]: 5 } } });
    listeners["antidote-skip"]();
    assert.equal(storage.skips[Skips.day()], 6);
});

test("adds up today and the six days before", () => {
    const { Skips } = counter({});
    const skips = { [Skips.day()]: 1, [Skips.day(6)]: 10, [Skips.day(7)]: 100 };
    assert.equal(Skips.lastWeek(skips), 11);
    assert.equal(Skips.lastWeek({}), 0);
});
