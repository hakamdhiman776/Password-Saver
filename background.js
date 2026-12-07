/* Password Saver — background service worker.
   Single job: open the side panel when the toolbar icon is clicked. */

'use strict';

function enablePanelOnActionClick() {
  // Clicking the toolbar icon opens the side panel (Manifest V3, Chrome 116+).
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((err) => console.warn('setPanelBehavior failed:', err));
}

chrome.runtime.onInstalled.addListener(enablePanelOnActionClick);
chrome.runtime.onStartup.addListener(enablePanelOnActionClick);

// Keyboard shortcut: Alt+Shift+P
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'open-panel') return;
  try {
    if (!chrome.sidePanel || !chrome.sidePanel.open) return;
    const win = await chrome.windows.getLastFocused({ populate: false });
    if (win && win.id != null) {
      await chrome.sidePanel.open({ windowId: win.id });
    }
  } catch (err) {
    console.warn('Could not open side panel:', err);
  }
});
