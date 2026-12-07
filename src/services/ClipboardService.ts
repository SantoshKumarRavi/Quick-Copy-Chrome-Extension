export class ClipboardService {
  async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
  }

  async copyFormatted(html: string, text: string): Promise<void> {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      }),
    ]);
  }

  async pasteIntoActiveField(text: string): Promise<boolean> {
    const [tab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });
    if (tab?.id === undefined) return false;

    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [text],
      func: (value: string): boolean => {
        const target = document.activeElement;
        if (
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement
        ) {
          if (target.disabled || target.readOnly) return false;
          const start = target.selectionStart ?? target.value.length;
          const end = target.selectionEnd ?? start;
          target.setRangeText(value, start, end, "end");
          target.dispatchEvent(new Event("input", { bubbles: true }));
          target.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }
        if (target instanceof HTMLElement && target.isContentEditable) {
          const selection = window.getSelection();
          if (!selection) return false;
          const range = selection.rangeCount
            ? selection.getRangeAt(0)
            : document.createRange();
          if (!selection.rangeCount) range.selectNodeContents(target);
          range.deleteContents();
          const textNode = document.createTextNode(value);
          range.insertNode(textNode);
          range.setStartAfter(textNode);
          range.collapse(true);
          selection.removeAllRanges();
          selection.addRange(range);
          target.dispatchEvent(
            new InputEvent("input", {
              bubbles: true,
              inputType: "insertText",
              data: value,
            }),
          );
          return true;
        }
        return false;
      },
    });
    return result?.result === true;
  }
}
