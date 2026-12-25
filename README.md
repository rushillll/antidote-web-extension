# Antidote

Instagram without short-form content.

Antidote is a Firefox extension, built in small pieces. So far it adds a button that opens Instagram, hides the Reels tab, removes reels from the feed and Explore, and asks before playing any reel that is opened.

## Run it in Firefox

You need Firefox 128 or later.

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Press **Load Temporary Add-on…** and choose `manifest.json` in the `extension` folder.
3. Press the green **A** in the toolbar to open Instagram.

Firefox removes temporary add-ons when it closes, so repeat these steps after a restart.

## Update it

Run this in Terminal, then press **Reload** next to Antidote on the same Firefox page:

```
~/antidoteapp/update.sh
```

It gets the latest merged version. To try a piece that isn't merged yet, add its branch name at the end.
