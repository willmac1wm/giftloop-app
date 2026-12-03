/**
 * Server-side affiliate hook for wish list product links.
 *
 * If AFFILIATE_AMAZON_TAG is set in the environment, that Amazon Associates
 * tag is appended to Amazon product links in member-page responses. When it
 * is not set (the default — William has not supplied a tag yet), links pass
 * through untouched. No affiliate account is created or assumed anywhere.
 */

export function amazonTagFromEnv() {
  return String(process.env.AFFILIATE_AMAZON_TAG || '').trim();
}

export function isAmazonUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.includes('amazon.') || host === 'amzn.to' || host === 'www.amzn.to';
  } catch {
    return false;
  }
}

/** Append the configured Associates tag to an Amazon URL (no-op otherwise). */
export function applyAmazonTag(url, tag = amazonTagFromEnv()) {
  if (!url || !tag || !isAmazonUrl(url)) return url;
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'amzn.to' || parsed.hostname === 'www.amzn.to') return url;
    parsed.searchParams.set('tag', tag);
    return parsed.toString();
  } catch {
    return url;
  }
}
