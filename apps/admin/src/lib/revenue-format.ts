/**
 * Format revenue buckets without combining different currencies.
 * Amounts are stored in the currency's minor unit; currency metadata determines
 * the number of fractional digits (for example, JPY=0, SAR=2, KWD=3).
 */
export interface RevenueCurrencyBucket {
  currency: string;
  totalMinor: number;
}

export function formatRevenueByCurrency(
  buckets: RevenueCurrencyBucket[] | null | undefined,
): string {
  if (!Array.isArray(buckets) || buckets.length === 0) return '—';

  return buckets
    .map(({ currency, totalMinor }) => {
      const code =
        typeof currency === 'string' && currency.trim() ? currency.trim().toUpperCase() : 'UNKNOWN';
      const amount = Number(totalMinor);
      if (!Number.isFinite(amount)) return `${code} —`;

      let fractionDigits = 2;
      try {
        fractionDigits = new Intl.NumberFormat('en', {
          style: 'currency',
          currency: code,
        }).resolvedOptions().maximumFractionDigits ?? 2;
      } catch {
        // Unknown or legacy currency codes retain the platform's two-decimal fallback.
      }

      const formatted = (amount / 10 ** fractionDigits).toLocaleString(undefined, {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      });
      return `${code} ${formatted}`;
    })
    .join(' · ');
}
