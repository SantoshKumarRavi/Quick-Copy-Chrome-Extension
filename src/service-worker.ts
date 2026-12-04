chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error: unknown) =>
    console.error("Could not enable the Quick Copy side panel:", error),
  );
