/*
 What Antidote has done since it was installed, kept in this browser only:

 { since: "2026-12-26", days: { "2026-12-26": { hidden: 40, skipped: 3, watched: 1 } } }

 Used by the page, which adds to it, and by the toolbar menu, which shows it.
*/
const Statistics = {
    kinds: ["hidden", "skipped", "watched"],

    async load() {
        const { statistics } = await chrome.storage.local.get("statistics");
        return statistics ?? { since: Statistics.today(), days: {} };
    },

    /** Today's date by the clock on this computer. */
    today() {
        const date = new Date();
        const pad = number => String(number).padStart(2, "0");
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    },

    /** A copy with this many more of one kind today. */
    adding(statistics, kind, amount) {
        const today = Statistics.today();
        const counts = statistics.days[today] ?? {};
        return {
            ...statistics,
            days: { ...statistics.days, [today]: { ...counts, [kind]: (counts[kind] ?? 0) + amount } },
        };
    },

    total(statistics, kind) {
        return Object.values(statistics.days).reduce((sum, counts) => sum + (counts[kind] ?? 0), 0);
    },
};
