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
                local: { get: async () => ({ ...storage }), set: async values => { Object.assign(storage, values); } },
                onChanged: { addListener: listener => { listeners.changed = listener; } },
            },
        },
    });
    const Statistics = vm.runInContext(`${read("statistics.js")}; Statistics`, context);
    vm.runInContext(read("counter.js"), context);
    return {
        Statistics,
        storage,
        listeners,
        report: (kind, amount) => listeners[`antidote-${kind}`]({ detail: amount }),
        loaded: () => new Promise(resolve => setImmediate(resolve)),
        totals: () => Array.from(Statistics.kinds, kind => Statistics.total(storage.statistics, kind)),
    };
}

const saved = { since: "2020-01-01", days: { "2020-01-01": { hidden: 10, skipped: 4, watched: 1 } } };

test("adds to what is saved, also when a report comes before it has loaded", async () => {
    const tab = counter({ statistics: saved });
    tab.report("hidden", 5);
    await tab.loaded();
    tab.report("skipped", 1);
    assert.deepEqual(tab.totals(), [15, 5, 1]);
    assert.equal(tab.storage.statistics.since, "2020-01-01");
});

test("starts counting from today", async () => {
    const tab = counter({});
    await tab.loaded();
    tab.report("watched", 1);
    assert.deepEqual(tab.totals(), [0, 0, 1]);
    assert.equal(tab.storage.statistics.since, tab.Statistics.today());
});

test("carries on from what another tab saved", async () => {
    const tab = counter({});
    await tab.loaded();
    tab.listeners.changed({ statistics: { newValue: saved } });
    tab.report("hidden", 2);
    assert.deepEqual(tab.totals(), [12, 4, 1]);
});

test("ignores reports that are not a number", async () => {
    const tab = counter({ statistics: saved });
    await tab.loaded();
    tab.report("hidden", "many");
    tab.report("hidden", -1);
    assert.deepEqual(tab.totals(), [10, 4, 1]);
});
