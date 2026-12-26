// Run with: node --test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const read = name => readFileSync(new URL(`../extension/${name}`, import.meta.url), "utf8");
const settled = () => new Promise(resolve => setImmediate(resolve));

/** Loads a page with these switches saved, and this copy left from the last visit. */
async function visit(off, copy, { canSave = true } = {}) {
    const storage = { off };
    const site = { "antidote-off": copy };
    const tab = { site, reloads: 0, attributes: {} };
    let changed;
    const context = vm.createContext({
        document: { documentElement: { setAttribute: (name, value) => { tab.attributes[name] = value; } } },
        localStorage: {
            getItem: key => site[key] ?? null,
            setItem: (key, value) => { if (canSave) site[key] = value; },
        },
        location: { reload: () => { tab.reloads++; } },
        chrome: {
            storage: {
                local: {
                    get: async () => ({ ...storage }),
                    set: async values => { Object.assign(storage, values); changed({ off: {} }); },
                },
                onChanged: { addListener: listener => { changed = listener; } },
            },
        },
    });
    tab.Switches = vm.runInContext(`${read("switches.js")}; Switches`, context);
    vm.runInContext(read("follow-switches.js"), context);
    await settled();
    return tab;
}

test("everything is on to begin with, without loading the page twice", async () => {
    const tab = await visit(undefined, undefined);
    assert.equal(tab.attributes["data-antidote-off"], "");
    assert.equal(tab.reloads, 0);
});

test("a switch changed while the page is open counts from the next refresh", async () => {
    const tab = await visit(["wait"], "wait");
    await tab.Switches.set("reels", false);
    await settled();
    assert.equal(tab.site["antidote-off"], "reels wait");
    assert.equal(tab.attributes["data-antidote-off"], "wait");
    assert.equal(tab.reloads, 0);

    await tab.Switches.set("wait", true);
    await settled();
    assert.equal(tab.site["antidote-off"], "reels");
});

test("a switch changed while no page was open loads the page again, once", async () => {
    const tab = await visit(["ask"], undefined);
    assert.equal(tab.reloads, 1);
    assert.equal((await visit(["ask"], tab.site["antidote-off"])).reloads, 0);
});

test("never loads the page again when the copy can't be saved", async () => {
    assert.equal((await visit(["ask"], undefined, { canSave: false })).reloads, 0);
});
