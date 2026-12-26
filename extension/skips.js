/*
 Counts the reels that were opened and left without watching.

 Kept in this browser only, as a number for each day: { "2026-12-26": 3 }.
 Used by the page, which adds to it, and by the toolbar menu, which shows it.
*/
const Skips = {
    async load() {
        const { skips = {} } = await chrome.storage.local.get("skips");
        return skips;
    },

    /** The day by the clock on this computer, a number of days ago. */
    day(daysAgo = 0) {
        const date = new Date();
        date.setDate(date.getDate() - daysAgo);
        const pad = number => String(number).padStart(2, "0");
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    },

    /** Today and the six days before it. */
    lastWeek(skips) {
        let total = 0;
        for (let daysAgo = 0; daysAgo < 7; daysAgo++) total += skips[Skips.day(daysAgo)] ?? 0;
        return total;
    },
};
