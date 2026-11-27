/**
 * VAT registration thresholds for a Czech non-payer (calendar-year turnover), as applied since 2025.
 * Confirm the current figures with the accountant before relying on them.
 */
export const VAT_THRESHOLD_SOFT_MINOR = 2_000_000_00; // payer from 1 January of the following year
export const VAT_THRESHOLD_HARD_MINOR = 2_536_500_00; // payer from the following day
export const VAT_WARNING_RATIO = 0.8;
