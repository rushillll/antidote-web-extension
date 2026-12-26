// Firefox and Chrome both understand "chrome", so this file works in either.
for (const button of document.querySelectorAll("button")) {
    button.addEventListener("click", async () => {
        await chrome.tabs.create({ url: button.dataset.url });
        window.close();
    });
}

Statistics.load().then(statistics => {
    // Past 9,999 the numbers are shortened, such as 12K, to fit.
    const format = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
    for (const kind of Statistics.kinds) {
        const total = Statistics.total(statistics, kind);
        document.getElementById(kind).textContent = total > 9999 ? format.format(total) : total;
    }
    document.getElementById("since").textContent =
        new Date(`${statistics.since}T00:00`).toLocaleDateString("en-GB", { dateStyle: "long" });
});
