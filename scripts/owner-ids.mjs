/**
 * Parse `GROUP_OWNER_IDS`: comma-separated `provider:accountId` pairs.
 * Both sides must match exactly. Entries without a single colon are ignored.
 *
 * @param {string | undefined} raw
 * @returns {{ provider: string, accountId: string }[]}
 */
export function parseOwnerIds(raw) {
  if (!raw) return [];
  /** @type {{ provider: string, accountId: string }[]} */
  const owners = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const sep = trimmed.indexOf(":");
    if (sep <= 0 || sep !== trimmed.lastIndexOf(":")) continue;
    const provider = trimmed.slice(0, sep).trim().toLowerCase();
    const accountId = trimmed.slice(sep + 1).trim();
    if (!provider || !accountId) continue;
    owners.push({ provider, accountId });
  }
  return owners;
}
