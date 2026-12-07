export const FREE_ENTRY_LIMIT = 50;
const STORAGE_KEY = "quickCopyLicense";
const DAY = 86_400_000;

export interface LicenseConfig {
  organizationId: string;
  benefitId: string;
  checkoutUrl: string;
  apiOrigin: string;
}

interface Activation {
  key: string;
  id: string;
  checkedAt: number;
}

function isActivation(value: unknown): value is Activation {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.key === "string" && typeof record.id === "string" &&
    typeof record.checkedAt === "number" && Number.isFinite(record.checkedAt);
}

export class LicenseService {
  private config: LicenseConfig | null = null;
  private activation: Activation | null = null;
  private refreshTask?: Promise<void>;
  private readonly ready = this.load();

  get checkout(): string | undefined {
    return this.config?.checkoutUrl;
  }

  get configured(): boolean {
    return this.config !== null;
  }

  get active(): boolean {
    if (!this.activation?.checkedAt) return false;
    const elapsed = Date.now() - this.activation.checkedAt;
    return elapsed >= 0 && elapsed < 7 * DAY;
  }

  async initialize(): Promise<void> {
    await this.ready;
  }

  async entryLimit(): Promise<number> {
    await this.ready;
    if (this.activation && Date.now() - this.activation.checkedAt >= DAY)
      await this.refresh();
    return this.active ? Infinity : FREE_ENTRY_LIMIT;
  }

  async activate(key: string): Promise<void> {
    await this.ready;
    await this.refreshTask;
    if (this.activation?.key === key) {
      await this.refresh();
      if (!this.active) throw new Error("Could not verify this activation. Check your key and connection.");
      return;
    }
    const result = await this.request("activate", key, { label: "Quick Copy Vault — Chrome" });
    if (typeof result?.id !== "string")
      throw new Error("Activation was declined. Check your key and your available activations in Polar.");
    const activation = { key, id: result.id, checkedAt: 0 };
    try {
      if (!(await this.validate(activation)))
        throw new Error("This license is invalid for Quick Copy Vault.");
      await this.save({ ...activation, checkedAt: Date.now() });
    } catch (error) {
      await this.request("deactivate", key, { activation_id: activation.id }).catch(() => {});
      throw error;
    }
  }

  refresh(): Promise<void> {
    this.refreshTask ??= this.refreshActivation().finally(() => {
      this.refreshTask = undefined;
    });
    return this.refreshTask;
  }

  private async load(): Promise<void> {
    const response = await fetch(chrome.runtime.getURL("license-config.json"));
    this.config = await response.json() as LicenseConfig | null;
    if (!this.config) return;
    const stored = (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY] as
      { benefitId?: unknown; activation?: unknown } | undefined;
    if (stored?.benefitId === this.config.benefitId && isActivation(stored.activation))
      this.activation = stored.activation;
  }

  private async refreshActivation(): Promise<void> {
    await this.ready;
    const activation = this.activation;
    if (!activation) return;
    try {
      if (await this.validate(activation)) {
        await this.save({ ...activation, checkedAt: Date.now() });
      } else {
        await this.save(null);
      }
    } catch {
      // Temporary network or provider failures use the remaining offline grace period.
    }
  }

  private async save(activation: Activation | null): Promise<void> {
    this.activation = activation;
    if (activation) {
      await chrome.storage.local.set({
        [STORAGE_KEY]: { benefitId: this.config?.benefitId, activation },
      });
    } else {
      await chrome.storage.local.remove(STORAGE_KEY);
    }
  }

  private async validate(activation: Activation): Promise<boolean> {
    const result = await this.request("validate", activation.key, {
      activation_id: activation.id,
      benefit_id: this.config?.benefitId,
    });
    if (!result) return false;
    if (typeof result.status !== "string" || typeof result.benefit_id !== "string")
      throw new Error("Polar returned an unexpected license response.");
    return result.status === "granted" && result.benefit_id === this.config?.benefitId;
  }

  private async request(
    action: "activate" | "validate" | "deactivate",
    key: string,
    fields: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
    if (!this.config) throw new Error("License activation is not available in this build.");
    const response = await fetch(
      `${this.config.apiOrigin}/v1/customer-portal/license-keys/${action}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "Polar-Version": "2026-10" },
        body: JSON.stringify({ key, organization_id: this.config.organizationId, ...fields }),
        signal: AbortSignal.timeout(5000),
      },
    );
    if ([400, 403, 404, 422].includes(response.status)) return null;
    if (!response.ok) throw new Error("Could not reach Polar. Try again.");
    return response.status === 204 ? null : await response.json();
  }
}
