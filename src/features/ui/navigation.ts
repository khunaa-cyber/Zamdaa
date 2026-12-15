import { router, type Href } from 'expo-router';

/**
 * A screen opened by router.replace or a direct link may have no history, so
 * going "back" would do nothing. Fall back to a sensible screen instead.
 */
export function goBack(fallback: Href = '/'): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** Ends a flow: pops back to `href` if it is in the stack, otherwise replaces. */
export function finishFlow(href: Href): void {
  router.dismissTo(href);
}
