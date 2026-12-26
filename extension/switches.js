/*
 The switches in the toolbar menu. Everything is on to begin with, so only the names
 of those turned off are saved, in this browser: { off: ["wait"] }

 Used by the menu, which changes them, and by follow-switches.js.
*/
const Switches = {
    names: ["reels", "suggestions", "ask", "wait"],

    async loadOff() {
        const { off } = await chrome.storage.local.get("off");
        return Switches.names.filter(name => off?.includes(name));
    },

    async set(name, isOn) {
        const off = (await Switches.loadOff()).filter(other => other !== name);
        await chrome.storage.local.set({ off: isOn ? off : [...off, name] });
    },
};
