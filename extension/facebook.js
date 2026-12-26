/*
 Tells facebook.css which page is open, so that videos are only hidden in the home feed.

 The manifest runs this in the page's own world, because Facebook changes pages without
 loading a new one and only code there can notice.
*/
(() => {
    function update() {
        const isFeed = ["/", "/home.php"].includes(location.pathname);
        document.documentElement.setAttribute("data-antidote-page", isFeed ? "feed" : "other");
    }

    for (const name of ["pushState", "replaceState"]) {
        const original = history[name];
        history[name] = function (...args) {
            const result = original.apply(this, args);
            update();
            return result;
        };
    }
    addEventListener("popstate", update);
    update();
})();
