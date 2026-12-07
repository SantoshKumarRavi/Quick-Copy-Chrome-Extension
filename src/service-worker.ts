import {
  easyApplyFollowSetting,
  isEasyApplyFollowEnabled,
  setEasyApplyFollowEnabled,
} from "./services/EasyApplyFollow.js";

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error: unknown) =>
    console.error("Could not enable the Quick Copy side panel:", error),
  );

chrome.permissions.onRemoved.addListener(({ origins }) => {
  if (!origins?.length) return;
  void stopEasyApplyAfterAccessRemoval().catch((error: unknown) =>
    console.error("Could not update LinkedIn Easy Apply access:", error),
  );
});

async function stopEasyApplyAfterAccessRemoval(): Promise<void> {
  const settings = await chrome.storage.local.get(easyApplyFollowSetting);
  if (settings[easyApplyFollowSetting] && !(await isEasyApplyFollowEnabled()))
    await setEasyApplyFollowEnabled(false);
}
