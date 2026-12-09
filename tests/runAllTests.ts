/**
 * Master Test Suite Runner for Belzo Central Backend
 */
import { runOrderStateMachineTests } from './orderStateMachine.test.js';
import { runPricingAndCouponTests } from './pricingAndCoupons.test.js';
import { runDeliveryAndOtpTests } from './deliveryAssignmentAndOtp.test.js';
import { runPaymentAndWebhookTests } from './paymentAndWebhooks.test.js';
import { runRbacTests } from './rbacAndPermissions.test.js';
import { runChatAndNavigationTests } from './chatAndNavigation.test.js';
import { runDeliveryRegionTests } from './deliveryRegion.test.js';

async function runAll() {
  console.log('====================================================');
  console.log('       Belzo Central Backend Test Suite             ');
  console.log('====================================================');

  let totalPassed = 0;
  let totalFailed = 0;

  // 1. Order State Machine
  const r1 = runOrderStateMachineTests();
  totalPassed += r1.passed;
  totalFailed += r1.failed;

  // 2. Pricing and Coupons
  const r2 = await runPricingAndCouponTests();
  totalPassed += r2.passed;
  totalFailed += r2.failed;

  // 3. Delivery and OTP
  const r3 = await runDeliveryAndOtpTests();
  totalPassed += r3.passed;
  totalFailed += r3.failed;

  // 4. Payments and Webhooks
  const r4 = await runPaymentAndWebhookTests();
  totalPassed += r4.passed;
  totalFailed += r4.failed;

  // 5. RBAC
  const r5 = runRbacTests();
  totalPassed += r5.passed;
  totalFailed += r5.failed;

  // 6. Chat, Navigation Deep Links & Role Onboarding
  const r6 = await runChatAndNavigationTests();
  totalPassed += r6.passed;
  totalFailed += r6.failed;

  const r7 = runDeliveryRegionTests();
  totalPassed += r7.passed;
  totalFailed += r7.failed;

  console.log('\n====================================================');
  console.log(`Test Execution Summary: ${totalPassed} PASSED, ${totalFailed} FAILED`);
  console.log('====================================================');

  if (totalFailed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAll();
