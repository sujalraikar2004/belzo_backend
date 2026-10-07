/**
 * Test Suite: Razorpay Signatures, Webhook Idempotency & Refunds
 */
import { razorpay } from '../src/config/razorpay.js';
import { paymentService } from '../src/services/payment.service.js';
import { db } from '../src/repositories/dataStore.js';
import { seedDatabase } from '../scripts/seed.js';

export async function runPaymentAndWebhookTests(): Promise<{ passed: number; failed: number }> {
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

  console.log('\n--- Running Payments, Signature & Webhook Tests ---');
  await seedDatabase();

  // Test 1: Signature verification rejects invalid signatures
  const isInvalid = razorpay.verifyPaymentSignature('order_test123', 'pay_test123', 'bad_tampered_signature');
  assert(!isInvalid, 'Razorpay rejects tampered/invalid signatures');

  // Test 2: Valid mock signature passes
  const isValid = razorpay.verifyPaymentSignature('order_test123', 'pay_test123', 'valid_signature');
  assert(isValid, 'Valid signature accepted');

  // Test 3: Duplicate webhook idempotency
  const eventId = 'evt_test_webhook_' + Date.now();
  const testPayload = {
    event: 'payment.captured',
    event_id: eventId,
    payload: {
      payment: {
        entity: {
          id: 'pay_rzp_mock_1',
          order_id: 'order_sample_rzp_9841',
        },
      },
    },
  };

  const rawJson = JSON.stringify(testPayload);

  // First webhook processing
  const res1 = await paymentService.handleWebhook(rawJson, 'test_webhook_sig', testPayload);
  assert(res1.received === true, 'First webhook event is processed');

  // Second duplicate webhook processing
  const res2 = await paymentService.handleWebhook(rawJson, 'test_webhook_sig', testPayload);
  assert(res2.duplicate === true, 'Duplicate webhook event is safely detected and ignored');

  return { passed, failed };
}
