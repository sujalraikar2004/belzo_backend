import { createHmac } from 'crypto';
import { razorpay, RazorpayClient } from '../src/config/razorpay.js';
import { config } from '../src/config/env.js';
import { paymentService } from '../src/services/payment.service.js';

export async function runPaymentAndWebhookTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0; let failed = 0;
  function check(condition: boolean, name: string) { if (condition) { passed++; console.log('  ✓ ' + name); } else { failed++; console.error('  ✗ ' + name); } }
  const oldConfig = { ...config.razorpay };
  config.razorpay.keySecret = 'unit-test-secret';
  config.razorpay.webhookSecret = 'unit-test-webhook-secret';
  const client = new RazorpayClient();
  Object.assign(config.razorpay, oldConfig);
  check(!client.verifyPaymentSignature('order_1', 'pay_1', 'valid_signature'), 'Legacy magic signature is rejected');
  check(!client.verifyPaymentSignature('order_1', 'pay_1', 'test_sig_anything'), 'Legacy test prefix is rejected');
  const signature = createHmac('sha256', 'unit-test-secret').update('order_1|pay_1').digest('hex');
  check(client.verifyPaymentSignature('order_1', 'pay_1', signature), 'Correct HMAC is accepted');
  check(!client.verifyPaymentSignature('order_OTHER', 'pay_1', signature), 'Cross-order signature is rejected');
  check(!client.verifyPaymentSignature('order_1', 'pay_1', 'z'.repeat(64)), 'Malformed signature is rejected');
  check(!client.verifyWebhookSignature('{}', 'test_webhook_sig'), 'Legacy webhook bypass is rejected');
  const payload = { event: 'test.unsupported', id: 'test-' + Date.now() };
  const raw = JSON.stringify(payload);
  const webhookSignature = createHmac('sha256', 'unit-test-webhook-secret').update(raw).digest('hex');
  check(client.verifyWebhookSignature(raw, webhookSignature), 'Webhook HMAC is accepted');
  check(!client.verifyWebhookSignature(raw + ' ', webhookSignature), 'Raw body tampering is rejected');
  const original = razorpay.verifyWebhookSignature;
  razorpay.verifyWebhookSignature = client.verifyWebhookSignature.bind(client);
  try {
    const first = await paymentService.handleWebhook(raw, webhookSignature, payload);
    const second = await paymentService.handleWebhook(raw, webhookSignature, payload);
    check(first.received && second.duplicate === true, 'Webhook retries are idempotent');
  } finally { razorpay.verifyWebhookSignature = original; }
  return { passed, failed };
}
