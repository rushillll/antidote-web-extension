/*
 Tells the page which switches are off: the stylesheets by an attribute on the page, and
 instagram.js by a copy in the site's own storage. The copy is needed because the
 extension's storage answers too late, after the first posts are drawn.

 A page keeps to the switches it was loaded with, so a change shows after a refresh.
*/
(() => {
    "use strict";

    const key = "antidote-off";
    const site = location.hostname.includes("facebook") ? "facebook" : "instagram";

    async function loadOff() {
        return (await Switches.loadOff())[site].join(" ");
    }

    function copy(off) {
        localStorage.setItem(key, off);
    }

    const used = localStorage.getItem(key) ?? "";
    document.documentElement.setAttribute("data-antidote-off", used);

    chrome.storage.onChanged.addListener(async changes => {
        if (changes.off) copy(await loadOff());
    });

    // The copy is out of date if a switch was changed while no page of this site was open.
    // The page has barely started, so start it again, unless the copy can't be saved.
    loadOff().then(off => {
        if (off === used) return;
        copy(off);
        if (localStorage.getItem(key) === off) location.reload();
    });
})();
