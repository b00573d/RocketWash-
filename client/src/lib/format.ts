/**
 * Format number with dot as thousands separator (300.000 format)
 * @param num - Number to format (can be null or undefined)
 * @returns Formatted string like "300.000" or "0" for null/undefined
 */
export function formatNumber(num: number | null | undefined): string {
  if (num === null || num === undefined) {
    return '0';
  }
  return num.toLocaleString('de-DE');
}
