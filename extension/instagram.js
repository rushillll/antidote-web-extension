/*
 Keeps reels out of Instagram, and suggestions out of its home feed, in two steps:

 1. Reels are taken out of the home feed and Explore before Instagram draws them. So
    is anything in the home feed from accounts you don't follow, except ads.
 2. If a reel is opened anyway, a screen covers it, stops it playing and asks whether to
    watch that one reel or go back.

 The feed is a virtual list: Instagram measures every post to work out what to
 draw next. Hiding a post afterwards leaves a gap or stops the feed loading, so
 step 1 changes the data the page is built from. The manifest runs this in the
 page's own world, before Instagram's code, because it has to wrap the page's
 JSON parsing.

 Anything step 1 misses is blanked out by instagram.css.
*/
(() => {
    // The switches in the toolbar menu, which follow-switches.js copies here.
    const off = localStorage.getItem("antidote-off")?.split(" ") ?? [];
    const isOn = name => !off.includes(name);

    const isReel = media => media?.product_type === "clips";

    // The codes that identify reels in addresses. A reel can also open as an ordinary
    // post, at /p/<code>/, and then only the data says that it is a reel.
    const reelCodes = new Set();

    // MARK: Counting, for the statistics in the toolbar menu

    // Tells counter.js, which saves the numbers.
    function report(kind, amount = 1) {
        document.dispatchEvent(new CustomEvent(`antidote-${kind}`, { detail: amount }));
    }

    // Instagram can send the same reel twice, so each one counts once until the page is reloaded.
    const hiddenReels = new Set();
    let unreported = 0;

    function countHidden(data) {
        if (data === null || typeof data !== "object") return;
        if (!isReel(data)) {
            Object.values(data).forEach(countHidden);
            return;
        }
        const reel = data.code ?? data.pk ?? data.id ?? data;
        if (hiddenReels.has(reel)) return;
        hiddenReels.add(reel);
        unreported++;
    }

    // MARK: Removing reels from the data

    // A feed entry holds its post under a key that depends on its kind, such as
    // "media" or "explore_story". A row of suggested reels has a "clips..." key instead.
    const isReelEntry = entry =>
        isReel(entry) || Object.entries(entry ?? {}).some(([key, value]) =>
            value && (key.startsWith("clips") || isReel(value) || isReel(value.media))
        );

    // Explore is a list of sections, each laying out a few posts in its own pattern.
    function withoutReelSections(sections) {
        if (!isOn("reels")) return sections;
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
            loosePosts.push(...withoutReels(posts, post => isReel(post.media)));
        }

        for (let i = 0; i < loosePosts.length; i += 3) {
            const medias = loosePosts.slice(i, i + 3);
            kept.push({ ...pattern, layout_type: "media_grid", layout_content: { medias } });
        }
        return kept;
    }

    function withoutReels(entries, isReelIn) {
        if (!isOn("reels")) return entries;
        return entries.filter(entry => {
            if (!isReelIn(entry)) return true;
            countHidden(entry);
            return false;
        });
    }

    // MARK: Removing suggestions from the home feed

    // The post in a feed entry, unless it is an ad.
    function postIn(entry) {
        const post = entry?.media ?? entry?.media_or_ad;
        return entry?.ad || post?.ad_id || post?.injected ? null : post;
    }

    // Instagram leaves the friendship out for some posts, such as your own, so only a
    // clear "not following" counts. A shared post stays if you follow any of its authors.
    function isFromStranger(post) {
        const authors = [post?.user ?? post?.owner, ...(post?.coauthor_producers ?? [])];
        return authors[0]?.friendship_status?.following === false
            && !authors.some(author => author?.friendship_status?.following);
    }

    // Suggested posts are under "explore_story". The "..._netego" keys are rows of
    // suggestions, such as stories.
    const isSuggestion = entry =>
        isFromStranger(postIn(entry)) || Object.entries(entry ?? {}).some(([key, value]) =>
            value && (["explore_story", "suggested_users"].includes(key) || key.endsWith("_netego"))
        );

    // Batches of the feed that held suggestions and nothing from people you follow.
    // Suggestions never run out, so after a few of these the feed ends. One isn't
    // enough, because more posts from people you follow can come after it.
    const batchesToEnd = 3;
    let suggestedBatches = new Set();

    function isFeedOver(entries, cursor) {
        if (!isOn("suggestions")) return false;
        if (entries.some(entry => postIn(entry) && !isSuggestion(entry))) {
            suggestedBatches = new Set();
        } else if (entries.some(isSuggestion)) {
            suggestedBatches.add(cursor);
        }
        return suggestedBatches.size >= batchesToEnd;
    }

    // Reels go first, so that suggested ones are counted as hidden too.
    const calmed = (entries, entryIn) =>
        withoutReels(entries, entry => isReelEntry(entryIn(entry)))
            .filter(entry => !isOn("suggestions") || !isSuggestion(entryIn(entry)));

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
                const { edges, page_info: pageInfo } = value;
                if (isFeedOver(edges.map(edge => edge?.node), pageInfo?.end_cursor) && pageInfo) {
                    pageInfo.has_next_page = false;
                }
                value.edges = calmed(edges, edge => edge?.node);
            } else if (key === "feed_items" && Array.isArray(value)) {
                if (isFeedOver(value, data.next_max_id)) data.more_available = false;
                data[key] = calmed(value, entry => entry);
            } else if (key === "sectional_items" && Array.isArray(value)) {
                data[key] = withoutReelSections(value);
            }
        }
    }

    // A mistake here must never stop Instagram from loading.
    function filtered(data) {
        try {
            filter(data);
            if (unreported > 0) report("hidden", unreported);
            unreported = 0;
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
        return typeof text === "string" && /"clips|feed__timeline|"feed_items"/.test(text) ? filtered(data) : data;
    };

    const json = Response.prototype.json;
    Response.prototype.json = async function () {
        return filtered(await json.call(this));
    };

    // MARK: Asking before a reel is watched

    // The code of the reel the page is showing, "" for the Reels tab itself, or null.
    function openReel() {
        const path = location.pathname;
        // /reel/<code>/, /reels/, /reels/<code>/ and /<account>/reel/<code>/.
        // Not /<account>/reels/, which is a tab on a profile.
        const reel = path.match(/^\/reels?(?:\/([^/]*)|$)/) ?? path.match(/^\/[^/]+\/reel\/([^/]+)/);
        if (reel) return reel[1] ?? "";

        const post = path.match(/^\/(?:[^/]+\/)?p\/([^/]+)/);
        return post && reelCodes.has(post[1]) ? post[1] : null;
    }

    // How long the screen makes you wait before a reel can be watched.
    const secondsToWait = 5;

    let screen = null;
    // The part of Instagram's page that the screen is in.
    let box = null;
    // Starts the wait, if there is one, once the screen can be seen.
    let startWait = null;
    let coveredReel = null;
    // Whether leaving the covered reel has been counted.
    let isCounted = false;
    // The one reel that may play. Moving on to any other page asks again.
    let allowedReel = null;
    let stoppedVideo = null;

    function update() {
        const path = location.pathname;
        const page = path === "/" ? "feed" : /^\/explore\/?$/.test(path) ? "explore" : "other";
        document.documentElement.setAttribute("data-antidote-page", page);

        const reel = isOn("ask") ? openReel() : null;
        if (reel !== allowedReel) allowedReel = null;
        if (reel === null || reel === allowedReel) {
            countSkip();
            uncover();
            return;
        }
        document.querySelectorAll("video").forEach(stop);
        if (screen && reel === coveredReel) return;
        countSkip();
        uncover();
        cover(reel);
    }

    function stop(video) {
        if (video.paused) return;
        video.pause();
        stoppedVideo = video;
    }

    function uncover() {
        detach();
        startWait = null;
        screen = null;
        coveredReel = null;
    }

    // Counts a reel that is left without watching, by any way out.
    // The Reels tab has no reel of its own, and a screen still waiting for its video was never seen.
    function countSkip() {
        if (!coveredReel || startWait || isCounted) return;
        isCounted = true;
        report("skipped");
    }

    function cover(reel) {
        coveredReel = reel;
        isCounted = false;
        screen = document.createElement("div");
        screen.id = "antidote-screen";
        screen.setAttribute("role", "group");
        screen.setAttribute("aria-label", "Misclick?");

        const title = document.createElement("h1");
        title.textContent = "Misclick?";
        screen.append(title, button("Go back", goBack));
        if (reel) {
            const watchButton = button("Watch this reel", () => watch(reel));
            startWait = () => {};
            if (isOn("wait")) {
                watchButton.disabled = true;
                // Lies over the button while it is locked, and empties from right to left.
                const filter = document.createElement("div");
                watchButton.append(filter);
                startWait = () => {
                    const wait = secondsToWait * 1000;
                    filter.animate({ transform: ["scaleX(1)", "scaleX(0)"] }, { duration: wait, fill: "forwards" });
                    setTimeout(() => { watchButton.disabled = false; }, wait);
                };
            }
            screen.append(watchButton);
        }

        // The cover sits inside the reel's own box, so keep its clicks from Instagram's
        // controls there, such as pressing the video to play it.
        for (const name of ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "keydown", "keyup"]) {
            screen.addEventListener(name, event => event.stopPropagation());
        }
        attach();
    }

    // Puts the screen inside the box that holds the reel, so it scrolls with the page and
    // is cut to the same shape. Instagram can redraw that box or move on to another video,
    // so check again on every frame. Without a video there is nothing to cover.
    function attach() {
        if (!screen) return;
        const video = reelVideo();
        const found = video && boxAround(video);
        if (!found) {
            detach();
        } else if (found !== box || screen.parentElement !== box) {
            detach();
            box = found;
            const isStatic = getComputedStyle(box).position === "static";
            box.setAttribute("data-antidote-box", isStatic ? "static" : "positioned");
            screen.style.borderRadius = cornersOf(video, box);
            box.append(screen);
            startWait?.();
            startWait = null;
        }
        requestAnimationFrame(attach);
    }

    function detach() {
        screen?.remove();
        box?.removeAttribute("data-antidote-box");
        box = null;
    }

    // The reel on show: the video that takes up the most of the window.
    function reelVideo() {
        // A reel opened on top of another page is in a dialog, and that page may have videos too.
        const inDialog = document.querySelectorAll('[role="dialog"] video');
        const videos = inDialog.length > 0 ? inDialog : document.querySelectorAll("video");

        let largest = null;
        let largestArea = 0;
        for (const video of videos) {
            const { left, top, right, bottom } = video.getBoundingClientRect();
            const width = Math.min(right, innerWidth) - Math.max(left, 0);
            const height = Math.min(bottom, innerHeight) - Math.max(top, 0);
            if (width > 0 && height > 0 && width * height > largestArea) {
                largest = video;
                largestArea = width * height;
            }
        }
        // Scrolled out of sight, so stay where it is.
        return largest ?? box?.querySelector("video") ?? null;
    }

    // The outermost element of the same size as the video's own box. Its controls, such as
    // the sound button, are in between, so the screen covers those too.
    function boxAround(video) {
        let found = null;
        let size = null;
        for (let element = video.parentElement; element && element !== document.body; element = element.parentElement) {
            const { width, height } = element.getBoundingClientRect();
            // Some wrappers have no size, because what is in them is placed freely.
            if (width === 0 || height === 0) continue;
            if (found && (Math.abs(width - size.width) > 2 || Math.abs(height - size.height) > 2)) break;
            found = element;
            size ??= { width, height };
        }
        return found;
    }

    // The rounded corners of the reel, which can be set on any of the elements around it.
    function cornersOf(video, outermost) {
        // Already cut to shape by its box. Doing it twice lets a thin line of video through.
        const { borderRadius, overflowX } = getComputedStyle(outermost);
        if (isRounded(borderRadius) && overflowX !== "visible") return "";

        for (let element = video; element; element = element.parentElement) {
            const corners = getComputedStyle(element).borderRadius;
            if (isRounded(corners)) return corners;
            if (element === outermost) break;
        }
        return "";
    }

    function isRounded(corners) {
        return corners !== "" && !/^0(px|%)?$/.test(corners);
    }

    function button(label, action) {
        const element = document.createElement("button");
        element.textContent = label;
        element.addEventListener("click", action);
        return element;
    }

    function goBack() {
        countSkip();
        stoppedVideo = null;
        if (history.length > 1) history.back();
        else location.replace("/");
    }

    function watch(reel) {
        allowedReel = reel;
        report("watched");
        uncover();
        // If the browser refuses, Instagram's own play button is there.
        stoppedVideo?.play().catch(() => {});
        stoppedVideo = null;
    }

    // Instagram starts videos itself, often after the page has changed.
    document.addEventListener("play", event => {
        if (screen) stop(event.target);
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
