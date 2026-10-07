/**
 * Test Suite: Order State Machine Transitions & Business Rules
 */
import { canTransitionOrder } from '../src/constants/orderStateMachine.js';
import { OrderStatus, UserRole } from '../src/types/index.js';

export function runOrderStateMachineTests(): { passed: number; failed: number } {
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

  console.log('\n--- Running Order State Machine Tests ---');

  // Test 1: Valid customer payment confirmation transition
  const t1 = canTransitionOrder(OrderStatus.CREATED, OrderStatus.PAYMENT_PENDING, UserRole.CUSTOMER);
  assert(t1.allowed, 'Customer can move order from CREATED to PAYMENT_PENDING');

  // Test 2: Restaurant accept transition
  const t2 = canTransitionOrder(OrderStatus.PAYMENT_CONFIRMED, OrderStatus.RESTAURANT_ACCEPTED, UserRole.RESTAURANT_OWNER);
  assert(t2.allowed, 'Restaurant Owner can accept confirmed order');

  // Test 3: Customer CANNOT mark order DELIVERED
  const t3 = canTransitionOrder(OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED, UserRole.CUSTOMER);
  assert(!t3.allowed, 'Customer CANNOT mark order DELIVERED');

  // Test 4: Restaurant CANNOT mark order DELIVERED
  const t4 = canTransitionOrder(OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED, UserRole.RESTAURANT_OWNER);
  assert(!t4.allowed, 'Restaurant Owner CANNOT mark order DELIVERED');

  // Test 5: Illegal transition from CREATED directly to PREPARING
  const t5 = canTransitionOrder(OrderStatus.CREATED, OrderStatus.PREPARING, UserRole.RESTAURANT_OWNER);
  assert(!t5.allowed, 'Illegal transition CREATED -> PREPARING is rejected');

  // Test 6: Illegal transition from OUT_FOR_DELIVERY to PREPARING
  const t6 = canTransitionOrder(OrderStatus.OUT_FOR_DELIVERY, OrderStatus.PREPARING, UserRole.ADMIN);
  assert(!t6.allowed, 'Illegal backward transition OUT_FOR_DELIVERY -> PREPARING is rejected');

  // Test 7: Delivery partner marks reached restaurant and picked up
  const t7 = canTransitionOrder(OrderStatus.PARTNER_ACCEPTED, OrderStatus.PARTNER_REACHED_RESTAURANT, UserRole.DELIVERY_PARTNER);
  assert(t7.allowed, 'Delivery partner can mark PARTNER_REACHED_RESTAURANT');

  const t8 = canTransitionOrder(OrderStatus.PARTNER_REACHED_RESTAURANT, OrderStatus.ORDER_PICKED_UP, UserRole.DELIVERY_PARTNER);
  assert(t8.allowed, 'Delivery partner can mark ORDER_PICKED_UP');

  // Test 8: Admin can issue refund from COMPLETED or CANCELLED
  const t9 = canTransitionOrder(OrderStatus.COMPLETED, OrderStatus.REFUNDED, UserRole.ADMIN);
  assert(t9.allowed, 'Admin can transition COMPLETED to REFUNDED');

  return { passed, failed };
}
