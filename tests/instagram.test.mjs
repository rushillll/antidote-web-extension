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
    constructor() { this.children = []; this.attributes = {}; this.listeners = {}; this.style = {}; }
    append(...children) {
        for (const child of children) { child.parentElement = this; this.children.push(child); }
    }
    remove() {
        const siblings = this.parentElement?.children;
        siblings?.splice(siblings.indexOf(this), 1);
        this.parentElement = null;
    }
    setAttribute(name, value) { this.attributes[name] = value; }
    removeAttribute(name) { delete this.attributes[name]; }
    getBoundingClientRect() { return this.rect; }
    addEventListener(name, listener) { this.listeners[name] = listener; }
    animate() {}
}

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

const makeVideo = () => Object.assign(new Element(), {
    paused: false,
    pause() { this.paused = true; },
    async play() { this.paused = false; },
    rect: rect(400, 50, 400, 700),
    style: {},
});

/** A post with a reel in it: the card, a rounded box as big as the video, a wrapper without a size, the video. */
function makePost(video) {
    const [card, box, wrapper] = [new Element(), new Element(), new Element()];
    card.rect = rect(400, 50, 800, 700);
    box.rect = rect(400, 50, 400, 700);
    box.style.borderRadius = "12px";
    wrapper.rect = rect(400, 50, 400, 0);
    card.append(box);
    box.append(wrapper);
    wrapper.append(video);
    return { card, box };
}

const boxOf = video => video.parentElement.parentElement;

/** Runs the script in a fresh page-like world, with its own JSON, Response and address. */
function page(path = "/", off = "") {
    class Response {
        constructor(text) { this.text = text; }
        async json() { return JSON.parse(this.text); }
    }
    const root = new Element();
    const video = makeVideo();
    const post = makePost(video);
    const videos = [video];
    const frames = [];
    let timers = [];
    const counts = {};
    const location = { pathname: path };
    const pageListeners = {};
    const context = vm.createContext({
        Response,
        console,
        location,
        localStorage: { getItem: key => key === "antidote-off" ? off : null },
        document: {
            documentElement: root,
            body: root,
            createElement: () => new Element(),
            querySelectorAll: selector => selector === "video" ? videos : [],
            addEventListener: (name, listener) => { pageListeners[name] = listener; },
            dispatchEvent: ({ type, detail }) => { counts[type] = (counts[type] ?? 0) + detail; },
        },
        history: {
            length: 2,
            wentBack: false,
            pushState(state, title, url) { location.pathname = url; },
            replaceState(state, title, url) { location.pathname = url; },
            back() { this.wentBack = true; },
        },
        addEventListener() {},
        CustomEvent: class { constructor(type, { detail }) { Object.assign(this, { type, detail }); } },
        requestAnimationFrame: callback => { frames.push(callback); },
        setTimeout: (callback, delay) => { timers.push({ callback, delay }); },
        getComputedStyle: element => ({ position: "static", borderRadius: "0px", overflowX: "visible", ...element.style }),
        innerWidth: 1280,
        innerHeight: 800,
    });
    vm.runInContext(script, context);
    return Object.assign(context, {
        root,
        video,
        videos,
        post,
        pageListeners,
        /** Lets this many seconds go by. */
        wait(seconds) {
            timers.forEach(timer => { timer.delay -= seconds * 1000; });
            const due = timers.filter(timer => timer.delay <= 0);
            timers = timers.filter(timer => timer.delay > 0);
            due.forEach(timer => timer.callback());
        },
        count: kind => counts[`antidote-${kind}`] ?? 0,
        nextFrame: () => frames.splice(0).forEach(callback => callback()),
        go: url => context.history.pushState(null, "", url),
        screen: () => videos.map(boxOf).flatMap(box => box.children).find(child => child.id === "antidote-screen"),
    });
}

const connection = data => data.data.xdt_api__v1__feed__timeline__connection;
const ids = data => Array.from(connection(data).edges, edge => edge.node.id);

test("removes reels from the feed that comes with the page", () => {
    const data = vm.runInContext("JSON", page()).parse(feed);
    assert.deepEqual(ids(data), ["photo", "carousel"]);
});

test("removes reels from the feed loaded while scrolling, and keeps the marker for the next batch", async () => {
    const { Response } = page();
    const data = await new Response(feed).json();
    assert.deepEqual(ids(data), ["photo", "carousel"]);
    assert.equal(connection(data).page_info.end_cursor, "next");
});

/** One batch of the feed, from entries that each have an id. */
const batch = (cursor, ...nodes) => JSON.stringify({
    data: {
        xdt_api__v1__feed__timeline__connection: {
            edges: nodes.map(node => ({ node })),
            page_info: { end_cursor: cursor, has_next_page: true },
        },
    },
});
const by = (following, more) => ({ product_type: "feed", user: { friendship_status: { following } }, ...more });
const suggested = { id: "suggested", explore_story: { media: by(false) } };
const followed = { id: "followed", media: by(true) };

test("keeps only posts from people you follow in the feed, and ads", () => {
    const data = vm.runInContext("JSON", page()).parse(batch(
        "next",
        followed,
        { id: "stranger", media: by(false) },
        { id: "your own", media: { product_type: "feed", user: {} } },
        { id: "shared with someone you follow", media: by(false, { coauthor_producers: [{ friendship_status: { following: true } }] }) },
        suggested,
        { id: "accounts to follow", suggested_users: { suggestions: [] } },
        { id: "suggested stories", stories_netego: {} },
        { id: "ad", ad: { items: [] } },
        { id: "caught up", end_of_feed_demarcator: { title: "You're all caught up" } },
    ));

    assert.deepEqual(ids(data), ["followed", "your own", "shared with someone you follow", "ad", "caught up"]);
});

test("follows the switches for reels and suggestions", () => {
    const parsed = off => vm.runInContext("JSON", page("/", off)).parse(feed);
    assert.deepEqual(ids(parsed("reels")), ["photo", "reel", "carousel"]);
    assert.deepEqual(ids(parsed("suggestions")), ["photo", "carousel", "suggested photo"]);
    assert.equal(ids(parsed("reels suggestions")).length, 6);

    const grid = vm.runInContext("JSON", page("/explore/", "reels")).parse(`{"clips":0,${explore.slice(1)}`);
    assert.equal(grid.sectional_items[1].layout_type, "one_by_two_left");
});

test("never ends the feed when suggestions are shown", () => {
    const json = vm.runInContext("JSON", page("/", "suggestions"));
    for (const cursor of ["1", "2", "3", "4"]) {
        assert.equal(connection(json.parse(batch(cursor, suggested))).page_info.has_next_page, true);
    }
});

test("does not count suggested photos as hidden reels", () => {
    const tab = page();
    vm.runInContext("JSON", tab).parse(batch("next", suggested));
    assert.equal(tab.count("hidden"), 0);
});

test("ends the feed after three batches with nothing from people you follow", () => {
    const json = vm.runInContext("JSON", page());
    const goesOn = (cursor, ...nodes) => connection(json.parse(batch(cursor, ...nodes))).page_info.has_next_page;

    assert.equal(goesOn("1", suggested), true);
    assert.equal(goesOn("2", suggested), true);
    // Instagram can read the same batch twice.
    assert.equal(goesOn("2", suggested), true);
    // Even a reel shows that people you follow still have posts to come.
    assert.equal(goesOn("3", suggested, { id: "reel", media: by(true, { product_type: "clips" }) }), true);
    assert.equal(goesOn("4", suggested), true);
    assert.equal(goesOn("5", suggested), true);
    assert.equal(goesOn("6", suggested), false);
});

test("removes suggestions from the older kind of feed data", () => {
    const data = vm.runInContext("JSON", page()).parse(JSON.stringify({
        more_available: true,
        feed_items: [
            { media_or_ad: by(true, { code: "followed" }) },
            { media_or_ad: by(false, { code: "stranger" }) },
            { media_or_ad: by(false, { code: "ad", ad_id: "1" }) },
        ],
    }));

    assert.deepEqual(Array.from(data.feed_items, item => item.media_or_ad.code), ["followed", "ad"]);
    assert.equal(data.more_available, true);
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

test("asks about reels that are opened, and nothing else", () => {
    const tab = page();
    vm.runInContext("JSON", tab).parse(JSON.stringify(reel("reelcode")));
    const paths = [
        "/reel/abc/", "/", "/reels/", "/reels/abc/", "/someone/", "/someone/reel/abc/", "/someone/reels/",
        "/p/reelcode/", "/p/photo/", "/someone/p/reelcode/", "/explore/", "/direct/inbox/", "/stories/someone/1/",
    ];
    const blocked = paths.filter(path => {
        tab.go(path);
        return tab.screen() !== undefined;
    });

    assert.deepEqual(blocked, [
        "/reel/abc/", "/reels/", "/reels/abc/", "/someone/reel/abc/", "/p/reelcode/", "/someone/p/reelcode/",
    ]);
});

test("asks about a reel that turns out to be one only once its data arrives", () => {
    const tab = page("/p/reelcode/");
    assert.equal(tab.screen(), undefined);
    vm.runInContext("JSON", tab).parse(JSON.stringify(reel("reelcode")));
    assert.notEqual(tab.screen(), undefined);
});

test("stops videos under the screen only", () => {
    const tab = page("/reel/abc/");
    assert.equal(tab.video.paused, true);

    const later = makeVideo();
    tab.pageListeners.play({ target: later });
    assert.equal(later.paused, true);

    tab.go("/");
    const story = makeVideo();
    tab.pageListeners.play({ target: story });
    assert.equal(story.paused, false);
});

/** Presses the button with this label, and returns false when there is none to press. */
function press(tab, label) {
    const button = tab.screen().children.find(child => child.textContent === label);
    if (!button || button.disabled) return false;
    button.listeners.click();
    return true;
}

test("going back leaves the reel stopped", () => {
    const tab = page("/reel/abc/");
    assert.ok(press(tab, "Go back"));
    assert.equal(tab.history.wentBack, true);
    assert.equal(tab.video.paused, true);
});

test("watching plays that reel only", () => {
    const tab = page("/reels/abc/");
    tab.wait(5);
    assert.ok(press(tab, "Watch this reel"));
    assert.equal(tab.screen(), undefined);
    assert.equal(tab.video.paused, false);

    // The same reel under its other address.
    tab.go("/someone/reel/abc/");
    assert.equal(tab.screen(), undefined);

    tab.go("/reels/next/");
    assert.notEqual(tab.screen(), undefined);
    assert.equal(tab.video.paused, true);

    tab.go("/reels/abc/");
    assert.notEqual(tab.screen(), undefined);
});

test("the Reels tab itself can't be watched, but the reel it leads to can", () => {
    const tab = page("/reels/");
    tab.wait(5);
    assert.equal(press(tab, "Watch this reel"), false);
    tab.go("/reels/abc/");
    tab.wait(5);
    assert.equal(press(tab, "Watch this reel"), true);
});

test("puts the screen in the reel's own box, with its corners, and leaves the box as it was", () => {
    const tab = page("/reel/abc/");
    const { box, card } = tab.post;
    assert.equal(tab.screen().parentElement, box);
    assert.equal(tab.screen().style.borderRadius, "12px");
    assert.equal(box.attributes["data-antidote-box"], "static");
    assert.deepEqual(card.children, [box]);

    tab.go("/");
    assert.equal(tab.screen(), undefined);
    assert.deepEqual(box.attributes, {});
});

test("leaves the corners to the reel's box when it already cuts them", () => {
    const tab = page("/");
    tab.post.box.style.overflowX = "hidden";
    tab.go("/reel/abc/");
    assert.equal(tab.screen().style.borderRadius, "");
});

test("puts the screen back when Instagram redraws the reel", () => {
    const tab = page("/reel/abc/");
    const redrawn = makeVideo();
    makePost(redrawn);
    tab.videos.splice(0, 1, redrawn);
    tab.nextFrame();
    assert.equal(tab.screen().parentElement, boxOf(redrawn));
    assert.deepEqual(tab.post.box.attributes, {});
});

test("waits for the video before showing the screen", () => {
    const tab = page("/");
    const [video] = tab.videos.splice(0);
    tab.go("/reel/abc/");
    assert.equal(tab.screen(), undefined);
    tab.videos.push(video);
    tab.nextFrame();
    assert.notEqual(tab.screen(), undefined);
});

test("a reel can be watched only after a wait, which starts again for the next one", () => {
    const tab = page("/reels/abc/");
    assert.equal(press(tab, "Watch this reel"), false);
    tab.wait(4);
    assert.equal(press(tab, "Watch this reel"), false);

    tab.go("/reels/next/");
    tab.wait(4);
    assert.equal(press(tab, "Watch this reel"), false);
    tab.wait(1);
    assert.ok(press(tab, "Watch this reel"));
});

test("the wait starts when the screen can be seen", () => {
    const tab = page("/");
    const [video] = tab.videos.splice(0);
    tab.go("/reel/abc/");
    tab.wait(5);
    tab.videos.push(video);
    tab.nextFrame();
    assert.equal(press(tab, "Watch this reel"), false);
    tab.wait(5);
    assert.ok(press(tab, "Watch this reel"));
});

test("counts a reel once when it is left without watching, whichever way", () => {
    const tab = page("/reel/abc/");
    press(tab, "Go back");
    assert.equal(tab.count("skipped"), 1);
    tab.go("/");
    assert.equal(tab.count("skipped"), 1);

    tab.go("/reels/abc/");
    tab.go("/reels/next/");
    assert.equal(tab.count("skipped"), 2);
    tab.go("/direct/inbox/");
    assert.equal(tab.count("skipped"), 3);
});

test("does not count as skipped a watched reel, the Reels tab, or a screen that never showed", () => {
    const tab = page("/reel/abc/");
    tab.wait(5);
    press(tab, "Watch this reel");
    assert.equal(tab.count("watched"), 1);
    tab.go("/");

    tab.go("/reels/");
    tab.go("/");

    tab.videos.length = 0;
    tab.go("/reel/unseen/");
    tab.go("/");
    assert.equal(tab.count("skipped"), 0);
});

test("counts each reel removed from the feed and Explore once", async () => {
    const tab = page();
    const { Response } = tab;
    await new Response(explore).json();
    assert.equal(tab.count("hidden"), 3);
    await new Response(explore).json();
    assert.equal(tab.count("hidden"), 3);
    // One reel, one suggested reel, and a row with none listed.
    await new Response(feed).json();
    assert.equal(tab.count("hidden"), 5);
});

test("does not count reels it leaves in place", () => {
    const tab = page();
    vm.runInContext("JSON", tab).parse(JSON.stringify({ messages: [reel("sent")] }));
    assert.equal(tab.count("hidden"), 0);
});

test("reels play at once when the reel screen is off", () => {
    const tab = page("/reel/abc/", "ask");
    assert.equal(tab.screen(), undefined);
    assert.equal(tab.video.paused, false);
    tab.go("/");
    assert.equal(tab.count("skipped"), 0);
});

test("a reel can be watched at once when the wait is off", () => {
    const tab = page("/reel/abc/", "wait");
    assert.notEqual(tab.screen(), undefined);
    assert.ok(press(tab, "Watch this reel"));
});
