/*
 Saves the numbers that instagram.js reports. That script runs as part of the page,
 where an extension's storage is out of reach, so this one does it.
*/
(() => {
    "use strict";

    // Kept at hand, because the page may be gone before a slow answer from storage.
    let statistics = null;
    // What is reported before the saved numbers have arrived.
    const early = [];

    function add(kind, amount) {
        if (!Number.isInteger(amount) || amount < 1) return;
        if (statistics === null) {
            early.push([kind, amount]);
            return;
        }
        statistics = Statistics.adding(statistics, kind, amount);
        chrome.storage.local.set({ statistics });
    }

    for (const kind of Statistics.kinds) {
        document.addEventListener(`antidote-${kind}`, event => add(kind, event.detail));
    }

    // Other tabs add to the same numbers.
    chrome.storage.onChanged.addListener(changes => {
        if (statistics && changes.statistics?.newValue) statistics = changes.statistics.newValue;
    });

    Statistics.load().then(saved => {
        statistics = saved;
        early.splice(0).forEach(([kind, amount]) => add(kind, amount));
    });
})();
