import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { authService } from '../src/services/auth.service.js';
import { emailService } from '../src/services/email.service.js';
import { config } from '../src/config/env.js';
import { db } from '../src/repositories/dataStore.js';
import { UserRole } from '../src/types/index.js';
import { adminController } from '../src/controllers/admin.controller.js';
import { requireVerifiedPartner } from '../src/middleware/role.middleware.js';

test('registration requires both codes, login requires only phone, and KYC requires admin approval', async () => {
  db.clearAll();
  config.fast2sms.apiKey = 'unit-test-only';
  config.fast2sms.messageId = 'unit-test-message';
  config.fast2sms.phoneNumberId = 'unit-test-phone';
  let phoneCode = ''; let emailCode = ''; let emailCalls = 0;
  mock.method(axios, 'get', async (_url: string, options: any) => { phoneCode = options.params.variables_values; return {data: {return: true}}; });
  mock.method(emailService, 'sendLoginOtp', async (_email: string, code: string) => { emailCode = code; emailCalls++; return true; });
  try {
    const registration = await authService.requestOtp({purpose: 'REGISTER', name: 'Test Owner', email: 'owner@example.test', phone: '+919123456789', role: UserRole.RESTAURANT_OWNER});
    assert.equal(registration.requiresEmailOtp, true);
    await assert.rejects(authService.verifyOtp(registration.challengeId, undefined, phoneCode), {status: 400});
    const wrongCode = phoneCode === '111111' ? '222222' : '111111';
    await assert.rejects(authService.verifyOtp(registration.challengeId, emailCode, wrongCode), {status: 400});
    assert.equal(db.users.size, 0);
    const registered = await authService.verifyOtp(registration.challengeId, emailCode, phoneCode);
    assert.equal(registered.user.isEmailVerified, true);
    assert.equal(registered.user.isPhoneVerified, true);
    await assert.rejects(authService.verifyOtp(registration.challengeId, emailCode, phoneCode));
    const login = await authService.requestOtp({purpose: 'LOGIN', phone: '+919123456789', role: UserRole.RESTAURANT_OWNER});
    assert.equal(login.requiresEmailOtp, false);
    assert.equal(emailCalls, 1);
    const loggedIn = await authService.verifyOtp(login.challengeId, undefined, phoneCode);
    assert.equal(loggedIn.user.id, registered.user.id);
    const owner = db.users.get(loggedIn.user.id)!;
    const restaurant = await authService.completeRestaurantOnboarding(owner, {restaurantName: 'Test Restaurant', cuisine: ['Test cuisine'], street: 'Test street', city: 'Test city', state: 'Test state', postalCode: '560001', coordinates: [77,12], documents: {businessLicenseUrl:'https://example.test/business',foodLicenseUrl:'https://example.test/food',ownerIdentityUrl:'https://example.test/identity',bankProofUrl:'https://example.test/bank'}});
    assert.equal(restaurant.status, 'PENDING_APPROVAL');
    let status = 200; let passed = false;
    const response: any = {status(code: number) { status = code; return this; }, json() { return this; }};
    requireVerifiedPartner({user: authService.toAuthUser(owner)} as any, response, () => { passed = true; });
    assert.equal(status, 403); assert.equal(passed, false);
    await adminController.approveRestaurant({params: {id: restaurant.id}, body: {}, user: {id:'test-admin',role:UserRole.ADMIN}} as any, response, (error: any) => { if (error) throw error; });
    assert.equal(restaurant.status, 'ACTIVE');
    requireVerifiedPartner({user: authService.toAuthUser(owner)} as any, response, () => { passed = true; });
    assert.equal(passed, true);
    await assert.rejects(authService.completeRestaurantOnboarding(owner, {} as any), {status: 409});
  } finally { mock.restoreAll(); db.clearAll(); }
});

test('phone delivery failure never returns a successful challenge', async () => {
  mock.method(emailService, 'sendLoginOtp', async () => true);
  mock.method(axios, 'get', async () => { throw new Error('Provider unavailable'); });
  try {
    await assert.rejects(authService.requestOtp({purpose:'REGISTER',name:'Test Customer',email:'customer@example.test',phone:'+919123456788',role:UserRole.CUSTOMER}), {status:502});
    assert.equal(db.users.size, 0);
  } finally { mock.restoreAll(); }
});
