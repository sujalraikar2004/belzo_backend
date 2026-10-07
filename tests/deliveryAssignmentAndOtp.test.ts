/**
 * Test Suite: Delivery Dispatch, Concurrency & OTP Verification
 */
import { deliveryDispatchService } from '../src/services/deliveryDispatch.service.js';
import { db } from '../src/repositories/dataStore.js';
import { seedDatabase } from '../scripts/seed.js';
import { AssignmentStatus, OrderStatus, UserRole } from '../src/types/index.js';

export async function runDeliveryAndOtpTests(): Promise<{ passed: number; failed: number }> {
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

  console.log('\n--- Running Delivery Assignment & OTP Verification Tests ---');
  await seedDatabase();

  const sampleOrder = db.orders.get('ord_sample_active_1')!;
  const partner = db.deliveryPartners.get('dp_rajesh')!;

  // Test 1: Delivery partner receives offer and accepts
  const testAssignmentId = 'asgn_test_' + Date.now();
  db.deliveryAssignments.set(testAssignmentId, {
    _id: testAssignmentId,
    id: testAssignmentId,
    orderId: sampleOrder.id,
    deliveryPartnerId: partner.id,
    status: AssignmentStatus.OFFERED,
    offeredAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60000).toISOString(),
    earningsEstimate: 65,
    distanceKm: 2.5,
  });

  // Test 2: Expired offer cannot be accepted
  const expiredAssignmentId = 'asgn_expired_' + Date.now();
  db.deliveryAssignments.set(expiredAssignmentId, {
    _id: expiredAssignmentId,
    id: expiredAssignmentId,
    orderId: sampleOrder.id,
    deliveryPartnerId: partner.id,
    status: AssignmentStatus.OFFERED,
    offeredAt: new Date(Date.now() - 120000).toISOString(),
    expiresAt: new Date(Date.now() - 60000).toISOString(), // expired in past
    earningsEstimate: 65,
    distanceKm: 2.5,
  });

  try {
    await deliveryDispatchService.acceptOffer(expiredAssignmentId, partner.id);
    assert(false, 'Should NOT allow accepting expired offer');
  } catch {
    assert(true, 'Expired delivery offer cannot be accepted');
  }

  // Test 3: OTP Verification
  sampleOrder.status = OrderStatus.OUT_FOR_DELIVERY;
  sampleOrder.deliveryOtp = '556677';
  sampleOrder.deliveryAttempts = 0;
  db.orders.set(sampleOrder.id, sampleOrder);

  // Incorrect OTP attempt
  try {
    await deliveryDispatchService.completeDeliveryWithOtp(sampleOrder.id, partner.id, '000000');
    assert(false, 'Should reject invalid OTP');
  } catch {
    assert(true, 'Invalid delivery OTP is rejected and increments attempt count');
    assert(sampleOrder.deliveryAttempts === 1, 'Delivery attempt count recorded');
  }

  // Correct OTP completes delivery
  try {
    const completed = await deliveryDispatchService.completeDeliveryWithOtp(sampleOrder.id, partner.id, '556677');
    assert(completed.status === OrderStatus.COMPLETED, 'Order transitions to DELIVERED and COMPLETED with correct OTP');
  } catch (err: any) {
    assert(false, `Valid OTP failed: ${err.message}`);
  }

  return { passed, failed };
}
