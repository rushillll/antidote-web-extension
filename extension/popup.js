Statistics.load().then(statistics => {
    for (const kind of Statistics.kinds) {
        document.getElementById(kind).textContent = Statistics.total(statistics, kind).toLocaleString("en");
    }
    document.getElementById("since").textContent =
        new Date(`${statistics.since}T00:00`).toLocaleDateString("en-GB", { dateStyle: "long" });
});

const switches = Object.fromEntries(Switches.names.map(name => [name, document.getElementById(name)]));

// The wait is part of the reel screen, so it does nothing without it.
function updateWait() {
    switches.wait.disabled = !switches.ask.checked;
}

Switches.loadOff().then(off => {
    for (const [name, input] of Object.entries(switches)) {
        input.checked = !off.includes(name);
        input.addEventListener("change", async () => {
            updateWait();
            await Switches.set(name, input.checked);
            document.getElementById("refresh").hidden = false;
        });
    }
    updateWait();
});
