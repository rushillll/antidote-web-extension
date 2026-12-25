// Firefox and Chrome both understand "chrome", so this file works in either.
chrome.action.onClicked.addListener(() => {
    chrome.tabs.create({ url: "https://www.instagram.com/" });
});
