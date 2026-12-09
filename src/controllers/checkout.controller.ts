import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'crypto';
import { config } from '../config/env.js';
import { db } from '../repositories/dataStore.js';
import { paymentService } from '../services/payment.service.js';

// A short-lived, order-scoped capability. Never expose the customer's access token
// to a browser checkout URL or accept a client-supplied payment amount.
function session(req: Request) {
  const token = req.method === 'GET' ? req.query.session : req.body.session;
  if (typeof token !== 'string') throw Object.assign(new Error('Checkout session required'), { status: 401 });
  let payload: jwt.JwtPayload;
  try { payload = jwt.verify(token, config.jwt.accessSecret, { algorithms: ['HS256'], audience: 'belzo-checkout' }) as jwt.JwtPayload; }
  catch { throw Object.assign(new Error('Checkout session expired. Reopen payment from the app.'), { status: 401 }); }
  const order = db.orders.get(payload.orderId);
  if (!order || order.customerId !== payload.sub) throw Object.assign(new Error('Invalid checkout session'), { status: 403 });
  return { token, order };
}

export const checkoutController = {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const gateway = await paymentService.createRazorpayOrder(req.body.orderId, req.user!.id);
      const token = jwt.sign({ orderId: req.body.orderId }, config.jwt.accessSecret, { algorithm: 'HS256', audience: 'belzo-checkout', subject: req.user!.id, expiresIn: '15m' });
      res.json({ success: true, data: { ...gateway, checkoutPath: `/payments/checkout?session=${encodeURIComponent(token)}` } });
    } catch (error) { next(error); }
  },
  async page(req: Request, res: Response, next: NextFunction) {
    try {
      const { token, order } = session(req);

      // A customer can reopen an old checkout URL after the payment has
      // already been captured (for example from browser history or a retry
      // tap). Do not attempt to create another Razorpay order or return a 500;
      // the payment is complete and the app can safely resume order tracking.
      if (order.paymentStatus === 'CAPTURED') {
        res.setHeader('Cache-Control', 'no-store');
        res.type('html').send(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Payment complete</title></head><body style="font:18px system-ui;max-width:520px;margin:80px auto;padding:24px"><h1>Payment already complete</h1><p>This order has already been paid successfully. Return to the Belzo app to continue tracking your order.</p></body></html>`);
        return;
      }

      const gateway = await paymentService.createRazorpayOrder(order.id, order.customerId);
      const nonce = randomBytes(18).toString('base64');
      const scriptData = JSON.stringify({ token, gateway, orderId: order.id }).replace(/</g, '\\u003c');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self' 'nonce-${nonce}' https://checkout.razorpay.com; frame-src https://*.razorpay.com; connect-src 'self' https://*.razorpay.com; img-src 'self' data: https://*.razorpay.com; style-src 'unsafe-inline'`);
      res.type('html').send(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Belzo secure payment</title></head><body style="font:18px system-ui;max-width:520px;margin:80px auto;padding:24px"><h1>Complete your payment</h1><p id="message">Pay securely with Razorpay. Return to Belzo after payment.</p><button id="pay" style="padding:16px 24px">Pay now</button><script nonce="${nonce}" src="https://checkout.razorpay.com/v1/checkout.js"></script><script nonce="${nonce}">
const data=${scriptData}; const message=document.getElementById('message'); const button=document.getElementById('pay');
button.onclick=()=>{ button.disabled=true; const checkout=new Razorpay({key:data.gateway.keyId,amount:data.gateway.amountPaise,currency:'INR',order_id:data.gateway.razorpayOrderId,name:'Belzo',description:data.gateway.orderNumber,modal:{ondismiss:()=>{button.disabled=false;message.textContent='Payment was not completed. You can retry.'}},handler:async(result)=>{try{const response=await fetch('/api/v1/payments/checkout/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session:data.token,razorpayOrderId:result.razorpay_order_id,razorpayPaymentId:result.razorpay_payment_id,razorpaySignature:result.razorpay_signature})});const body=await response.json();if(!response.ok||!body.success)throw new Error(body.message||'Verification pending');message.textContent='Payment verified. Return to the Belzo app to track your order.';button.hidden=true;}catch(error){message.textContent=error.message+' Return to Belzo and check payment status before retrying.';}}});checkout.on('payment.failed',()=>{message.textContent='Payment attempt failed. Please retry or return to Belzo.';button.disabled=false;});checkout.open();};
</script></body></html>`);
    } catch (error) { next(error); }
  },
  async verify(req: Request, res: Response, next: NextFunction) {
    try {
      const { order } = session(req);
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
      if (![razorpayOrderId, razorpayPaymentId, razorpaySignature].every(value => typeof value === 'string' && value.length < 200)) throw Object.assign(new Error('Invalid payment response'), { status: 400 });
      const result = await paymentService.verifyPayment({ orderId: order.id, razorpayOrderId, razorpayPaymentId, razorpaySignature });
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  },
};
