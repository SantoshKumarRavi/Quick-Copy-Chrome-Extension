import { easyApplyFollowSetting } from "../services/EasyApplyFollow.js";

const scope = globalThis as typeof globalThis & {
  quickCopyEasyApplyLoaded?: boolean;
};
if (!scope.quickCopyEasyApplyLoaded) {
  scope.quickCopyEasyApplyLoaded = true;
  initialize();
}

function initialize(): void {
  const handled = new WeakSet<HTMLElement>();
  let frame: number | undefined;

  function scheduleScan(): void {
    frame ??= requestAnimationFrame(() => {
      frame = undefined;
      uncheckFollowOptions(handled);
    });
  }

  const observer = new MutationObserver(scheduleScan);
  function setEnabled(enabled: boolean): void {
    observer.disconnect();
    document.removeEventListener("change", rememberManualChoice, true);
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    if (!enabled) return;

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        "aria-checked",
        "aria-hidden",
        "aria-label",
        "aria-labelledby",
        "checked",
        "disabled",
        "hidden",
      ],
    });
    document.addEventListener("change", rememberManualChoice, true);
    scheduleScan();
  }

  function rememberManualChoice(event: Event): void {
    if (event.isTrusted && event.target instanceof HTMLElement)
      handled.add(event.target);
  }

  let settingChanged = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[easyApplyFollowSetting]) return;
    settingChanged = true;
    setEnabled(changes[easyApplyFollowSetting].newValue === true);
  });
  void chrome.storage.local
    .get(easyApplyFollowSetting)
    .then((settings) => {
      if (!settingChanged)
        setEnabled(settings[easyApplyFollowSetting] === true);
    })
    .catch(() => setEnabled(false));
}

function uncheckFollowOptions(handled: WeakSet<HTMLElement>): void {
  for (const dialog of document.querySelectorAll<HTMLElement>(
    'dialog[open], [role="dialog"], .jobs-easy-apply-modal',
  )) {
    if (
      !dialog.getClientRects().length ||
      dialog.closest('[hidden], [aria-hidden="true"]')
    )
      continue;
    const title =
      accessibleText(dialog) ||
      normalize(dialog.querySelector('h1, h2, [role="heading"]')?.textContent);
    const isApplication =
      dialog.classList.contains("jobs-easy-apply-modal") ||
      /^(?:linkedin )?easy apply\b|^apply to\b/.test(title);
    const hasSubmitButton = Array.from(
      dialog.querySelectorAll('button, [role="button"]'),
    ).some(
      (button) =>
        (accessibleText(button) || normalize(button.textContent)) ===
        "submit application",
    );
    if (!isApplication && !hasSubmitButton) continue;

    for (const control of dialog.querySelectorAll<HTMLElement>(
      'input[type="checkbox"], [role="checkbox"]',
    )) {
      const native = control instanceof HTMLInputElement;
      if (!native && control.querySelector('input[type="checkbox"]')) continue;
      const checked = native
        ? control.checked
        : control.getAttribute("aria-checked") === "true";
      if (
        !checked ||
        handled.has(control) ||
        control.matches(":disabled") ||
        control.closest(
          '[hidden], [aria-hidden="true"], [aria-disabled="true"]',
        )
      )
        continue;

      const labels = native ? Array.from(control.labels ?? []) : [];
      const label = normalize(
        [
          accessibleText(control),
          ...labels.map((item) => item.textContent),
          native ? "" : control.textContent,
        ].join(" "),
      );
      const knownControl = [control.id, control.getAttribute("name")].some(
        (name) =>
          /^(?:follow-company(?:-checkbox)?|followCompany)$/.test(name ?? ""),
      );
      const followLabel =
        /^follow\b.+\b(?:stay up to date|stay updated|company updates|receive updates|see updates)\b/.test(
          label,
        ) ||
        /^(?:follow (?:the |this )?company|follow company page)\b/.test(label);
      if (!followLabel && !knownControl) continue;
      if (
        !control.getClientRects().length &&
        !labels.some((item) => item.getClientRects().length)
      )
        continue;

      handled.add(control);
      // Use the real control so LinkedIn's change handler receives the update.
      control.click();
    }
  }
}

function accessibleText(element: Element): string {
  const ids =
    element.getAttribute("aria-labelledby")?.trim().split(/\s+/) ?? [];
  const labels = ids.map((id) => document.getElementById(id)?.textContent);
  return (
    normalize(labels.join(" ")) || normalize(element.getAttribute("aria-label"))
  );
}

function normalize(value?: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}
