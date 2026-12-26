// Firefox and Chrome both understand "chrome", so this file works in either.
for (const button of document.querySelectorAll("button")) {
    button.addEventListener("click", async () => {
        await chrome.tabs.create({ url: button.dataset.url });
        window.close();
    });
}
