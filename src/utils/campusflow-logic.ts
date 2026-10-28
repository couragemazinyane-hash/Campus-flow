/**
 * CampusFlow Pure Core Logic
 * Handles currency formatting, exchange conversions, and input sanitization.
 */

export interface CurrencyConfig {
  currency: 'USD' | 'ZMW' | 'ZAR';
  usdToZmw: number;
  usdToZar: number;
}

export const DEFAULT_RATES = {
  usdToZmw: 27000,
  usdToZar: 18.5,
};

export function formatCurrency(
  usdAmount: number,
  currency: 'USD' | 'ZMW' | 'ZAR' = 'USD',
  rates = DEFAULT_RATES,
  decimals = 0
): string {
  if (usdAmount === 0) return 'Free / Custom';

  switch (currency) {
    case 'USD':
      return `$${Number(usdAmount).toFixed(decimals)}`;
    case 'ZMW':
      return `K${Math.round(usdAmount * rates.usdToZmw).toLocaleString()}`;
    case 'ZAR':
      return `R${(usdAmount * rates.usdToZar).toFixed(decimals > 0 ? decimals : 0)}`;
    default:
      return `$${Number(usdAmount).toFixed(decimals)}`;
  }
}

export function formatRange(
  minUsd: number,
  maxUsd: number,
  currency: 'USD' | 'ZMW' | 'ZAR' = 'USD',
  rates = DEFAULT_RATES
): string {
  if (minUsd === 0) return 'Free / Custom';
  return `${formatCurrency(minUsd, currency, rates)} – ${formatCurrency(maxUsd, currency, rates)}`;
}

export function sanitizeInput(str: string): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .trim()
    .substring(0, 2000);
}

export function convertBetweenCurrencies(
  amount: number,
  from: 'USD' | 'ZMW' | 'ZAR',
  to: 'USD' | 'ZMW' | 'ZAR',
  rates = DEFAULT_RATES
): number {
  if (from === to) return amount;
  
  // Convert from -> USD
  let usd = amount;
  if (from === 'ZMW') usd = amount / rates.usdToZmw;
  if (from === 'ZAR') usd = amount / rates.usdToZar;

  // Convert USD -> to
  if (to === 'USD') return usd;
  if (to === 'ZMW') return usd * rates.usdToZmw;
  if (to === 'ZAR') return usd * rates.usdToZar;

  return amount;
}
