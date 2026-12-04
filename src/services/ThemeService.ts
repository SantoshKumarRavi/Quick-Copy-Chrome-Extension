export type Theme = "light" | "dark";

const THEME_STORAGE_KEY = "quickCopyTheme";

/** Applies and persists the selected color theme in Chrome local storage. */
export class ThemeService {
  constructor(private readonly onChange: (theme: Theme) => void) {}

  async initialize(): Promise<void> {
    const stored = await chrome.storage.local.get(THEME_STORAGE_KEY);
    const value: unknown = stored[THEME_STORAGE_KEY];
    this.apply(value === "dark" ? "dark" : "light");
  }

  async toggle(): Promise<void> {
    const nextTheme: Theme =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    await chrome.storage.local.set({ [THEME_STORAGE_KEY]: nextTheme });
    this.apply(nextTheme);
  }

  private apply(theme: Theme): void {
    document.documentElement.dataset.theme = theme;
    this.onChange(theme);
  }
}
