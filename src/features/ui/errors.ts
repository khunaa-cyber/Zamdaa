const CYRILLIC = /[А-Яа-яЁёӨөҮү]/;
const OFFLINE = /network request failed|failed to fetch|networkerror|fetch failed|load failed|timed? ?out/i;

/**
 * An error message fit for the screen. Repository errors read
 * "<Mongolian sentence>: <technical detail>"; the detail (often English, from
 * PostgREST or Google) is dropped, a lost connection gets a plain sentence,
 * and a purely technical message becomes a generic one.
 */
export function plainError(message: string | null | undefined): string {
  const text = (message ?? '').trim();
  if (OFFLINE.test(text)) return 'Интернэт холболтоо шалгаад дахин оролдоно уу.';
  if (!CYRILLIC.test(text)) return 'Алдаа гарлаа. Дахин оролдоно уу.';
  const split = text.indexOf(': ');
  if (split > 0 && !CYRILLIC.test(text.slice(split + 2))) {
    const head = text.slice(0, split).trim();
    return /[.!?…]$/.test(head) ? head : `${head}.`;
  }
  return text;
}
