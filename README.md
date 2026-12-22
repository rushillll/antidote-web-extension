# Antidote

An iPhone app for using Instagram and Facebook without short-form content.

Antidote is being built in small pieces. So far it opens both sites, switches between them and keeps you logged in. On Instagram, the Reels tab is hidden, reels are removed from the feed and Explore, and any reel that is opened is blocked.

## Run it

You need a Mac with Xcode 16 or later, and iOS 17 or later on the iPhone.

1. Open `Antidote.xcodeproj` in Xcode.
2. Pick an iPhone simulator at the top of the window and press Run (⌘R).

To run it on your own iPhone, connect the phone, select the Antidote target, open **Signing & Capabilities** and choose your Apple Account as the team. Then pick your phone at the top and press Run.

## Update it

Quit Xcode, then run this in Terminal:

```
~/antidoteapp/update.sh
```

It gets the latest merged version, keeps your signing team and opens the project. To try a piece that isn't merged yet, add its branch name at the end.
