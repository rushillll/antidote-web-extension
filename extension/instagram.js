/*
 Takes reels out of the Instagram home feed before Instagram draws it.

 The feed is a virtual list: Instagram measures every post to work out what to
 draw next. Hiding a post afterwards leaves a gap or stops the feed loading, so
 this removes reels from the data the feed is built from. The manifest runs it
 in the page's own world, before Instagram's code, because it has to wrap the
 page's JSON parsing.

 Anything this misses is blanked out by instagram.css.
*/
(() => {
    const isReel = media => media?.product_type === "clips";

    // A feed entry holds its post under a key that depends on its kind, such as
    // "media" or "explore_story". A row of suggested reels has a "clips..." key instead.
    const isReelEntry = entry =>
        isReel(entry) || Object.entries(entry ?? {}).some(([key, value]) =>
            value && (key.startsWith("clips") || isReel(value) || isReel(value.media))
        );

    function removeReels(data) {
        if (data === null || typeof data !== "object") return;

        for (const [key, value] of Object.entries(data)) {
            if (key.includes("feed__timeline") && Array.isArray(value?.edges)) {
                value.edges = value.edges.filter(edge => !isReelEntry(edge?.node));
            } else if (key === "feed_items" && Array.isArray(value)) {
                data[key] = value.filter(item => !isReelEntry(item));
            } else {
                removeReels(value);
            }
        }
    }

    // A mistake here must never stop Instagram from loading.
    function withoutReels(data) {
        try {
            removeReels(data);
        } catch (error) {
            console.error("Antidote could not filter the feed", error);
        }
        return data;
    }

    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
        const data = parse.call(this, text, ...rest);
        // Most of what Instagram parses is unrelated, so skip the search unless it can matter.
        const mayHoldReels = typeof text === "string" && text.includes('"clips') && text.includes("feed_");
        return mayHoldReels ? withoutReels(data) : data;
    };

    const json = Response.prototype.json;
    Response.prototype.json = async function () {
        return withoutReels(await json.call(this));
    };
})();
