Statistics.load().then(statistics => {
    for (const kind of Statistics.kinds) {
        document.getElementById(kind).textContent = Statistics.total(statistics, kind).toLocaleString("en");
    }
    document.getElementById("since").textContent =
        new Date(`${statistics.since}T00:00`).toLocaleDateString("en-GB", { dateStyle: "long" });
});
