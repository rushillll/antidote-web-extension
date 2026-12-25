# Antidote

Instagram without short-form content.

Antidote is being built in small pieces, first as a Firefox extension for laptops. So far it adds a button that opens Instagram, and hides the Reels tab.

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

## iPhone app

The iPhone app is on hold. It opens Instagram and Facebook, hides Instagram's Reels tab, removes reels from the feed and Explore, and blocks any reel that is opened.

You need a Mac with Xcode 16 or later, and iOS 17 or later on the iPhone.

1. Open `Antidote.xcodeproj` in Xcode.
2. Pick an iPhone simulator at the top of the window and press Run (⌘R).

To run it on your own iPhone, connect the phone, select the Antidote target, open **Signing & Capabilities** and choose your Apple Account as the team. Then pick your phone at the top and press Run.
