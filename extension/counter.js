/*
 Saves the skipped reels that instagram.js reports. That script runs as part of the page,
 where an extension's storage is out of reach, so this one does it.
*/
(() => {
    "use strict";

    // Kept at hand, because the page may be gone before a slow answer from storage.
    let skips = {};
    Skips.load().then(saved => { skips = saved; });
    chrome.storage.onChanged.addListener(changes => {
        if (changes.skips) skips = changes.skips.newValue ?? {};
    });

    document.addEventListener("antidote-skip", () => {
        const today = Skips.day();
        skips = { ...skips, [today]: (skips[today] ?? 0) + 1 };
        chrome.storage.local.set({ skips });
    });
})();
