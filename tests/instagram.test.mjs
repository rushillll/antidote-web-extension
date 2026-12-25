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

// An Explore response: one section without reels, and two whose patterns are built around a reel.
const post = code => ({ media: { code, product_type: "feed" } });
const reel = code => ({ media: { code, product_type: "clips" } });
const explore = JSON.stringify({
    more_available: true,
    sectional_items: [
        { layout_type: "media_grid", layout_content: { medias: [post("a"), post("b"), post("c")] } },
        {
            layout_type: "one_by_two_left",
            layout_content: {
                one_by_two_item: { clips: { items: [reel("reel1")] } },
                fill_items: [post("d"), reel("reel2"), post("e")],
            },
        },
        { layout_type: "media_grid", layout_content: { medias: [post("f"), reel("reel3"), post("g")] } },
    ],
});

/** Stands in for a page element, with only what the script uses. */
class Element {
    constructor() { this.children = []; this.attributes = {}; this.listeners = {}; }
    append(...children) {
        for (const child of children) { child.parent = this; this.children.push(child); }
    }
    remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }
    setAttribute(name, value) { this.attributes[name] = value; }
    toggleAttribute(name, on) {
        if (on) this.attributes[name] = "";
        else delete this.attributes[name];
    }
    addEventListener(name, listener) { this.listeners[name] = listener; }
}

/** Runs the script in a fresh page-like world, with its own JSON, Response and address. */
function page(path = "/") {
    class Response {
        constructor(text) { this.text = text; }
        async json() { return JSON.parse(this.text); }
    }
    const root = new Element();
    const video = { paused: false, pause() { this.paused = true; } };
    const location = { pathname: path };
    const pageListeners = {};
    const context = vm.createContext({
        Response,
        console,
        location,
        document: {
            documentElement: root,
            createElement: () => new Element(),
            querySelectorAll: () => [video],
            addEventListener: (name, listener) => { pageListeners[name] = listener; },
        },
        history: {
            length: 2,
            wentBack: false,
            pushState(state, title, url) { location.pathname = url; },
            replaceState(state, title, url) { location.pathname = url; },
            back() { this.wentBack = true; },
        },
        addEventListener() {},
    });
    vm.runInContext(script, context);
    return Object.assign(context, {
        root,
        video,
        pageListeners,
        go: url => context.history.pushState(null, "", url),
        blockScreen: () => root.children.find(child => child.id === "antidote-block"),
    });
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

test("keeps posts in Explore and drops reels", async () => {
    const { Response } = page("/explore/");
    const data = await new Response(explore).json();
    const rows = Array.from(data.sectional_items, section => [
        section.layout_type,
        ...section.layout_content.medias.map(item => item.media.code),
    ].join(" "));

    assert.deepEqual(rows, ["media_grid a b c", "media_grid d e f", "media_grid g"]);
    assert.equal(data.more_available, true);
});

test("blocks reels that are opened, and nothing else", () => {
    const tab = page();
    vm.runInContext("JSON", tab).parse(JSON.stringify(reel("reelcode")));
    const paths = [
        "/reel/abc/", "/", "/reels/", "/reels/abc/", "/someone/", "/someone/reel/abc/", "/someone/reels/",
        "/p/reelcode/", "/p/photo/", "/someone/p/reelcode/", "/explore/", "/direct/inbox/", "/stories/someone/1/",
    ];
    const blocked = paths.filter(path => {
        tab.go(path);
        return tab.blockScreen() !== undefined;
    });

    assert.deepEqual(blocked, [
        "/reel/abc/", "/reels/", "/reels/abc/", "/someone/reel/abc/", "/p/reelcode/", "/someone/p/reelcode/",
    ]);
});

test("blocks a reel that turns out to be one only once its data arrives", () => {
    const tab = page("/p/reelcode/");
    assert.equal(tab.blockScreen(), undefined);
    vm.runInContext("JSON", tab).parse(JSON.stringify(reel("reelcode")));
    assert.notEqual(tab.blockScreen(), undefined);
});

test("stops videos under the block screen only", () => {
    const tab = page("/reel/abc/");
    assert.equal(tab.video.paused, true);

    const later = { paused: false, pause() { this.paused = true; } };
    tab.pageListeners.play({ target: later });
    assert.equal(later.paused, true);

    tab.go("/");
    const story = { paused: false, pause() { this.paused = true; } };
    tab.pageListeners.play({ target: story });
    assert.equal(story.paused, false);
});

test("the button goes back", () => {
    const tab = page("/reel/abc/");
    tab.blockScreen().children.at(-1).listeners.click();
    assert.equal(tab.history.wentBack, true);
});
