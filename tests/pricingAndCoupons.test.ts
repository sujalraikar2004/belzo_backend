/**
 * Test Suite: Pricing Calculation & Coupon Validation
 */
import { pricingService } from '../src/services/pricing.service.js';
import { db } from '../src/repositories/dataStore.js';
import { seedDatabase } from '../scripts/seed.js';

export async function runPricingAndCouponTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  console.log('\n--- Running Pricing & Coupon Engine Tests ---');
  await seedDatabase();

  // Test 1: Price calculation recalculates prices from database ignoring client tampering
  try {
    const result = await pricingService.calculateOrderPricing({
      customerId: 'usr_cust_om',
      restaurantId: 'rest_spice_garden',
      items: [
        {
          menuItemId: 'menu_biryani_chicken',
          quantity: 2,
        },
      ],
      distanceKm: 3.0,
    });

    assert(result.pricing.itemsSubtotal === 578, 'Calculates itemsSubtotal correctly from database (2 * 289 = 578)');
    assert(result.pricing.platformFee === 10, 'Adds platform fee of ₹10');
    assert(result.pricing.deliveryFee === 30, 'Calculates base delivery fee of ₹30 for 3 km');
    assert(result.pricing.total > 578, 'Total includes taxes and fees');
  } catch (err: any) {
    assert(false, `Price calculation threw error: ${err.message}`);
  }

  // Test 2: Unavailable menu item rejection
  const paneerItem = db.menuItems.get('menu_biryani_paneer');
  if (paneerItem) {
    paneerItem.isAvailable = false;
    db.menuItems.set(paneerItem.id, paneerItem);

    try {
      await pricingService.calculateOrderPricing({
        customerId: 'usr_cust_om',
        restaurantId: 'rest_spice_garden',
        items: [{ menuItemId: 'menu_biryani_paneer', quantity: 1 }],
        distanceKm: 2,
      });
      assert(false, 'Should NOT allow ordering unavailable menu item');
    } catch {
      assert(true, 'Customer cannot order unavailable menu item (rejected)');
    }

    // Restore
    paneerItem.isAvailable = true;
    db.menuItems.set(paneerItem.id, paneerItem);
  }

  // Test 3: Valid Coupon Application
  try {
    const resultWithCoupon = await pricingService.calculateOrderPricing({
      customerId: 'usr_cust_om',
      restaurantId: 'rest_spice_garden',
      items: [{ menuItemId: 'menu_biryani_chicken', quantity: 2 }],
      couponCode: 'BITEGO50',
      distanceKm: 2.0,
    });

    assert(resultWithCoupon.pricing.couponDiscount === 100, 'Applies 50% discount capped at max ₹100');
  } catch (err: any) {
    assert(false, `Coupon test failed: ${err.message}`);
  }

  // Test 4: Expired or invalid coupon rejection
  try {
    await pricingService.calculateOrderPricing({
      customerId: 'usr_cust_om',
      restaurantId: 'rest_spice_garden',
      items: [{ menuItemId: 'menu_biryani_chicken', quantity: 1 }],
      couponCode: 'INVALID_CODE_999',
      distanceKm: 2.0,
    });
    assert(false, 'Should reject invalid coupon code');
  } catch {
    assert(true, 'Invalid coupon code is rejected');
  }

  return { passed, failed };
}
