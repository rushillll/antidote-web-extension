// Run with: node --test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const script = readFileSync(new URL("../extension/instagram.js", import.meta.url), "utf8");

// A feed response in the shape Instagram sends, reduced to what matters here.
const feed = JSON.stringify({
    data: {
        xdt_api__v1__feed__timeline__connection: {
            edges: [
                { node: { id: "photo", media: { product_type: "feed" }, explore_story: null } },
                { node: { id: "reel", media: { product_type: "clips" } } },
                { node: { id: "carousel", media: { product_type: "carousel_container", carousel_media: [{ product_type: "carousel_item" }] } } },
                { node: { id: "suggested reel", media: null, explore_story: { media: { product_type: "clips" } } } },
                { node: { id: "suggested photo", media: null, explore_story: { media: { product_type: "feed" } } } },
                { node: { id: "row of reels", media: null, clips_netego: { items: [] } } },
            ],
            page_info: { end_cursor: "next", has_next_page: true },
        },
    },
});

/** Runs the script in a fresh page-like world, with its own JSON and Response. */
function page() {
    class Response {
        constructor(text) { this.text = text; }
        async json() { return JSON.parse(this.text); }
    }
    const context = vm.createContext({ Response, console });
    vm.runInContext(script, context);
    return context;
}

const connection = data => data.data.xdt_api__v1__feed__timeline__connection;
const ids = data => Array.from(connection(data).edges, edge => edge.node.id);

test("removes reels from the feed that comes with the page", () => {
    const data = vm.runInContext("JSON", page()).parse(feed);
    assert.deepEqual(ids(data), ["photo", "carousel", "suggested photo"]);
});

test("removes reels from the feed loaded while scrolling, and keeps the marker for the next batch", async () => {
    const { Response } = page();
    const data = await new Response(feed).json();
    assert.deepEqual(ids(data), ["photo", "carousel", "suggested photo"]);
    assert.equal(connection(data).page_info.end_cursor, "next");
});

test("leaves reels outside the feed data alone", () => {
    const json = vm.runInContext("JSON", page());
    const data = json.parse('{"feed_": 1, "messages": [{"media": {"product_type": "clips"}}]}');
    assert.equal(data.messages.length, 1);
});
