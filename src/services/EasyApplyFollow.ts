export const easyApplyFollowSetting = "quickCopyEasyApplyUncheckFollow";
const linkedInOrigin = "https://www.linkedin.com/*";
const scriptId = "easy-apply-uncheck-follow";
const scriptFile = "linkedin/easy-apply.js";
const siteAccess = { origins: [linkedInOrigin] };

export async function isEasyApplyFollowEnabled(): Promise<boolean> {
  const settings = await chrome.storage.local.get(easyApplyFollowSetting);
  return (
    settings[easyApplyFollowSetting] === true &&
    (await chrome.permissions.contains(siteAccess))
  );
}

export async function setEasyApplyFollowEnabled(
  enabled: boolean,
): Promise<void> {
  if (enabled) {
    if (!(await chrome.permissions.request(siteAccess)))
      throw new Error(
        "Allow access to LinkedIn in Chrome to enable this setting.",
      );

    const registered = await chrome.scripting.getRegisteredContentScripts({
      ids: [scriptId],
    });
    if (!registered.length) {
      await chrome.scripting.registerContentScripts([
        {
          id: scriptId,
          matches: [linkedInOrigin],
          js: [scriptFile],
          runAt: "document_idle",
        },
      ]);
    }
  }

  await chrome.storage.local.set({ [easyApplyFollowSetting]: enabled });
  if (!enabled) {
    const registered = await chrome.scripting.getRegisteredContentScripts({
      ids: [scriptId],
    });
    if (registered.length)
      await chrome.scripting.unregisterContentScripts({ ids: [scriptId] });
    return;
  }

  const tabs = await chrome.tabs.query({ url: linkedInOrigin });
  await Promise.allSettled(
    tabs.flatMap(({ id }) =>
      id === undefined
        ? []
        : [
            chrome.scripting.executeScript({
              target: { tabId: id },
              files: [scriptFile],
            }),
          ],
    ),
  );
}
