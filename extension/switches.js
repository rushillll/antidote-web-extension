/*
 The switches in the toolbar menu, separate for each site. Everything is on to begin with,
 so only the names of those turned off are saved, in this browser:

 { off: { instagram: ["timer"], facebook: [] } }

 Used by the menu, which changes them, and by follow-switches.js.
*/
const Switches = {
    labels: {
        instagram: {
            "reels-tab": "Hide Reels Tab",
            "explore-reels": "Hide Reels in Explore Feed",
            "suggestions": "Hide Suggested Posts in Feed",
            "ask": "Ask before playing reel",
            "timer": "Enable timer before playing reel",
        },
        facebook: {
            "reels-tab": "Hide Reels Tab",
            "feed-reels": "Hide Reels in Feed",
        },
    },

    /** The names of the switches that are off, for each site. */
    async loadOff() {
        const { off } = await chrome.storage.local.get("off");
        return Object.fromEntries(Object.entries(Switches.labels).map(([site, labels]) =>
            [site, Object.keys(labels).filter(name => off?.[site]?.includes(name))]
        ));
    },

    async set(site, name, isOn) {
        const off = await Switches.loadOff();
        const others = off[site].filter(other => other !== name);
        off[site] = isOn ? others : [...others, name];
        await chrome.storage.local.set({ off });
    },
};
