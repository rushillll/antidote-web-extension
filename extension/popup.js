Statistics.load().then(statistics => {
    for (const kind of Statistics.kinds) {
        document.getElementById(kind).textContent = Statistics.total(statistics, kind).toLocaleString("en");
    }
    document.getElementById("since").textContent =
        new Date(`${statistics.since}T00:00`).toLocaleDateString("en-GB", { dateStyle: "long" });
});

// Builds a menu of switches for each site. The buttons above them choose which one shows.
Switches.loadOff().then(off => {
    for (const [site, labels] of Object.entries(Switches.labels)) {
        const inputs = Object.fromEntries(Object.entries(labels).map(([name, text]) => {
            const input = Object.assign(document.createElement("input"), {
                type: "checkbox",
                role: "switch",
                name,
                checked: !off[site].includes(name),
            });
            const label = document.createElement("label");
            label.append(text, input);
            document.getElementById(site).append(label);
            return [name, input];
        }));

        // The timer is part of asking, so it does nothing without it.
        const updateTimer = () => {
            if (inputs.timer) inputs.timer.disabled = !inputs.ask.checked;
        };
        updateTimer();

        for (const [name, input] of Object.entries(inputs)) {
            input.addEventListener("change", async () => {
                updateTimer();
                await Switches.set(site, name, input.checked);
                document.getElementById("refresh").hidden = false;
            });
        }
    }
});

const siteButtons = document.querySelectorAll("nav button");
for (const button of siteButtons) {
    button.addEventListener("click", () => {
        for (const other of siteButtons) {
            const isChosen = other === button;
            other.setAttribute("aria-pressed", isChosen);
            document.getElementById(other.value).hidden = !isChosen;
        }
    });
}
