const testEntitlementKey = 'kitapdf_commerce_test_entitlement_v1';
const testProviders = new Set(['midtrans', 'lemon-squeezy']);

export function createCommerce({ storage = () => localStorage, isTestMode = () => false } = {}) {
  return {
    isTestMode,
    isNoAdsActive() {
      return isTestMode() && storage().getItem(testEntitlementKey) === 'active';
    },
    activateTestPurchase(provider) {
      if (!isTestMode()) throw new Error('Commerce test mode is disabled.');
      if (!testProviders.has(provider)) throw new Error('Unsupported test provider.');
      storage().setItem(testEntitlementKey, 'active');
    },
    clearTestPurchase() {
      if (!isTestMode()) throw new Error('Commerce test mode is disabled.');
      storage().removeItem(testEntitlementKey);
    }
  };
}

export const commerce = createCommerce({
  isTestMode: () => new URLSearchParams(globalThis.location?.search || '').get('commerceTest') === '1'
});
