import { router, type Href } from 'expo-router';

/**
 * Bottom-tab switches use router.replace, so a screen opened from a tab has no
 * history. Going "back" then did nothing and users were stuck (e.g. driver
 * onboarding). Fall back to a sensible screen instead.
 */
export function goBack(fallback: Href = '/'): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** Ends a flow: pops back to `href` if it is in the stack, otherwise replaces. */
export function finishFlow(href: Href): void {
  router.dismissTo(href);
}
