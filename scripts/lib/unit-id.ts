const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** Sprint/dash dir name: `YYYYMMDDHHmm-<slug>`, timestamp in UTC. */
export function unitId(date: Date, slug: string): string {
  if (!SLUG.test(slug)) throw new Error(`invalid slug "${slug}" — use lowercase letters, digits, and single hyphens`);
  const stamp =
    pad(date.getUTCFullYear(), 4) +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes());
  return `${stamp}-${slug}`;
}
