/*
 Keeps reels out of Instagram, in two steps:

 1. Reels are taken out of the home feed and Explore before Instagram draws them.
 2. If a reel is opened anyway, a screen covers it, stops it playing and offers a way back.

 The feed is a virtual list: Instagram measures every post to work out what to
 draw next. Hiding a post afterwards leaves a gap or stops the feed loading, so
 step 1 changes the data the page is built from. The manifest runs this in the
 page's own world, before Instagram's code, because it has to wrap the page's
 JSON parsing.

 Anything step 1 misses is blanked out by instagram.css.
*/
(() => {
    const isReel = media => media?.product_type === "clips";

    // The codes that identify reels in addresses. A reel can also open as an ordinary
    // post, at /p/<code>/, and then only the data says that it is a reel.
    const reelCodes = new Set();

    // MARK: Removing reels from the data

    // A feed entry holds its post under a key that depends on its kind, such as
    // "media" or "explore_story". A row of suggested reels has a "clips..." key instead.
    const isReelEntry = entry =>
        isReel(entry) || Object.entries(entry ?? {}).some(([key, value]) =>
            value && (key.startsWith("clips") || isReel(value) || isReel(value.media))
        );

    // Explore is a list of sections, each laying out a few posts in its own pattern.
    function withoutReelSections(sections) {
        const kept = [];
        const loosePosts = [];
        let pattern;

        for (const section of sections) {
            const posts = postsIn(section?.layout_content);
            if (!posts.some(post => isReel(post.media))) {
                kept.push(section);
                continue;
            }
            // Most patterns need a reel, so what is left moves to plain rows of three.
            pattern ??= section;
            loosePosts.push(...posts.filter(post => !isReel(post.media)));
        }

        for (let i = 0; i < loosePosts.length; i += 3) {
            const medias = loosePosts.slice(i, i + 3);
            kept.push({ ...pattern, layout_type: "media_grid", layout_content: { medias } });
        }
        return kept;
    }

    function postsIn(layout) {
        if (layout === null || typeof layout !== "object") return [];
        return layout.media ? [layout] : Object.values(layout).flatMap(postsIn);
    }

    function filter(data) {
        if (data === null || typeof data !== "object") return;
        if (isReel(data) && data.code) reelCodes.add(data.code);

        // Look inside first, so that reels are noted before they are removed.
        for (const [key, value] of Object.entries(data)) {
            filter(value);
            if (key.includes("feed__timeline") && Array.isArray(value?.edges)) {
                value.edges = value.edges.filter(edge => !isReelEntry(edge?.node));
            } else if (key === "feed_items" && Array.isArray(value)) {
                data[key] = value.filter(item => !isReelEntry(item));
            } else if (key === "sectional_items" && Array.isArray(value)) {
                data[key] = withoutReelSections(value);
            }
        }
    }

    // A mistake here must never stop Instagram from loading.
    function filtered(data) {
        try {
            filter(data);
            update();
        } catch (error) {
            console.error("Antidote could not filter this data", error);
        }
        return data;
    }

    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
        const data = parse.call(this, text, ...rest);
        // Most of what Instagram parses is unrelated, so skip the search unless it can matter.
        return typeof text === "string" && text.includes('"clips') ? filtered(data) : data;
    };

    const json = Response.prototype.json;
    Response.prototype.json = async function () {
        return filtered(await json.call(this));
    };

    // MARK: Blocking a reel that is opened

    function isReelOpen() {
        const path = location.pathname;
        // /reel/<code>/, /reels/, /reels/<code>/ and /<account>/reel/<code>/.
        // Not /<account>/reels/, which is a tab on a profile.
        if (/^\/reels?(\/|$)/.test(path) || /^\/[^/]+\/reel\/[^/]/.test(path)) return true;

        const post = path.match(/^\/(?:[^/]+\/)?p\/([^/]+)/);
        return post !== null && reelCodes.has(post[1]);
    }

    let blockScreen = null;

    function update() {
        document.documentElement.toggleAttribute(
            "data-antidote-explore",
            /^\/explore\/?$/.test(location.pathname)
        );

        if (!isReelOpen()) {
            blockScreen?.remove();
            blockScreen = null;
            return;
        }
        document.querySelectorAll("video").forEach(video => video.pause());
        if (blockScreen) return;

        blockScreen = document.createElement("div");
        blockScreen.id = "antidote-block";
        blockScreen.setAttribute("role", "dialog");
        blockScreen.setAttribute("aria-label", "Reel blocked");

        const title = document.createElement("h1");
        title.textContent = "Reel blocked";
        const message = document.createElement("p");
        message.textContent = "Antidote keeps short videos out of Instagram.";
        const button = document.createElement("button");
        button.textContent = "Go back";
        button.addEventListener("click", () => {
            if (history.length > 1) history.back();
            else location.replace("/");
        });
        blockScreen.append(title, message, button);
        // Outside <body>, which Instagram redraws.
        document.documentElement.append(blockScreen);
    }

    // Instagram starts videos itself, often after the page has changed.
    document.addEventListener("play", event => {
        if (blockScreen) event.target.pause();
    }, true);

    // Instagram changes pages without loading a new one, so follow the address.
    for (const name of ["pushState", "replaceState"]) {
        const original = history[name];
        history[name] = function (...args) {
            const result = original.apply(this, args);
            update();
            return result;
        };
    }
    addEventListener("popstate", update);
    update();
})();
