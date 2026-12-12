export interface BrowserEstimate {
  usage: number;
  quota: number;
}

export async function estimateBrowserStorage(): Promise<BrowserEstimate | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    if (
      typeof usage !== 'number' ||
      typeof quota !== 'number' ||
      !Number.isFinite(usage) ||
      !Number.isFinite(quota) ||
      usage < 0 ||
      quota < 0
    )
      return null;
    return { usage, quota };
  } catch {
    return null;
  }
}

export async function isStoragePersistent(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted
      ? await navigator.storage.persisted()
      : null;
  } catch {
    return null;
  }
}

export async function requestStoragePersistence(): Promise<boolean | null> {
  try {
    return navigator.storage?.persist
      ? await navigator.storage.persist()
      : null;
  } catch {
    return null;
  }
}
