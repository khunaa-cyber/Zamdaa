/**
 * The one money format of the app: `1,500₮`. Groups digits by hand because
 * Intl locale data differs between Hermes, Android and web.
 */
export function formatMnt(amount: number): string {
  const rounded = Math.round(amount);
  const digits = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${rounded < 0 ? '−' : ''}${digits}₮`;
}
