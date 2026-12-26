# Antidote

Instagram and Facebook without short-form content.

Antidote is a Firefox extension, built in small pieces.

- **Instagram:** hides the Reels tab, removes reels from the feed and Explore, removes suggested posts and accounts from the home page, and covers any reel that is opened. You can go back, or wait five seconds and watch that one. The toolbar menu shows how many reels were hidden, skipped and watched, and has switches for each site. The numbers and switches never leave your browser.
- **Facebook:** hides the Reels tab, and removes reels from the feed. Facebook posts nearly every video as a reel, so posts with a video go too. The screen for opened reels is still to come.

## Run it in Firefox

You need Firefox 128 or later.

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Press **Load Temporary Add-on…** and choose `manifest.json` in the `extension` folder.
3. Open Instagram or Facebook. The sapling in the toolbar shows your stats.

Firefox removes temporary add-ons when it closes, so repeat these steps after a restart.

## Install it permanently

Firefox only keeps extensions that Mozilla has signed. Signing is free and doesn't list Antidote publicly.

1. Raise `version` in `extension/manifest.json` and commit it. Mozilla refuses a version it has already seen.
2. Package the extension: `git archive --format=zip --output=antidote.zip HEAD:extension`
3. Upload `antidote.zip` at https://addons.mozilla.org/developers/, choosing **On your own**.
4. When Mozilla emails you, download the signed file. In Firefox's **Add-ons and themes** page, press the cog and choose **Install Add-on From File…**

## Update it

Run this in Terminal, then press **Reload** next to Antidote on the same Firefox page:

```
~/antidoteapp/update.sh
```

It gets the latest merged version. To try a piece that isn't merged yet, add its branch name at the end.
