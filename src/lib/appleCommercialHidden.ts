/**
 * App Store 3.1.1: inside the iOS app no plan, price, subscription, wallet or payment-gateway surface is shown;
 * those stay on the website. These helpers filter tab lists and are false-safe on the web (nothing is hidden there).
 */
import { isAppleNativeShell } from './appleNativeShell';

/** Tab ids that carry plans, prices, subscriptions, wallets, invoices or the payment gateway. */
export const COMMERCIAL_TAB_IDS: readonly string[] = ['plans', 'commercial', 'billing', 'subscription', 'payments', 'wallet', 'pricing'];

export function withoutCommercialTabs<T extends { id: string }>(items: T[], native: boolean = isAppleNativeShell()): T[] {
  return native ? items.filter(i => !COMMERCIAL_TAB_IDS.includes(i.id)) : items;
}
