/**
 * Authentication Service
 * Handles role-specific registration (Customer, Restaurant Owner, Delivery Partner, Admin),
 * login, token generation, token refresh, and password hashing.
 */
import bcrypt from 'bcryptjs';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { createHash, randomInt, randomUUID } from 'crypto';
import { config } from '../config/env.js';
import { cache } from '../config/redis.js';
import { getPermissionsForUser } from '../constants/permissions.js';
import { emailService } from './email.service.js';
import { withKeyLock } from '../utils/keyedLock.js';
import {
  db,
  DeliveryPartnerRecord,
  RestaurantRecord,
  UserRecord,
} from '../repositories/dataStore.js';
import {
  AdminRole,
  AuthenticatedUser,
  DeliveryPartnerStatus,
  RestaurantStatus,
  UserRole,
  VerificationStatus,
} from '../types/index.js';

export interface TokenPayload {
  id: string;
  email: string;
  role: UserRole;
  adminRole?: AdminRole;
  restaurantId?: string;
  deliveryPartnerId?: string;
}

interface OtpChallenge {
  id: string;
  purpose: 'REGISTER' | 'LOGIN';
  email: string;
  phone: string;
  name?: string;
  role?: UserRole;
  adminRole?: AdminRole;
  adminSecretKey?: string;
  emailOtpHash?: string;
  phoneOtpHash: string;
  expiresAt: number;
  attempts: number;
}

export class AuthService {
  private get isDevelopment(): boolean {
    return process.env.NODE_ENV !== 'production';
  }

  async hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  }

  async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  private hashOtp(otp: string): string {
    return createHash('sha256').update(otp).digest('hex');
  }

  private createOtp(): string {
    return randomInt(100000, 1000000).toString();
  }

  private normalizePhone(phone?: string): string | undefined {
    if (!phone) return undefined;
    const compact = phone.trim().replace(/[\s()-]/g, '');
    const normalized = /^\d{10}$/.test(compact)
      ? `+91${compact}`
      : /^91\d{10}$/.test(compact)
        ? `+${compact}`
        : compact;
    if (!/^\+[1-9]\d{9,14}$/.test(normalized)) {
      const error: any = new Error('Phone number must include a valid country code (for example, +919876543210)');
      error.status = 400;
      error.code = 'INVALID_PHONE_NUMBER';
      throw error;
    }
    return normalized;
  }

  private normalizeEmail(email?: string): string | undefined {
    const normalized = email?.trim().toLowerCase();
    return normalized || undefined;
  }

  private async sendWhatsAppOtp(phone: string, otp: string): Promise<void> {
    if (!config.fast2sms.apiKey || !config.fast2sms.messageId || !config.fast2sms.phoneNumberId) {
      const error: any = new Error('Fast2SMS WhatsApp is not fully configured. Set FAST2SMS_API_KEY, FAST2SMS_MESSAGE_ID, and FAST2SMS_PHONE_NUMBER_ID.');
      error.status = 503;
      error.code = 'FAST2SMS_NOT_CONFIGURED';
      throw error;
    }

    // The configured Fast2SMS WhatsApp template is for Indian mobile numbers.
    const indianNumber = phone.replace(/^\+91/, '');
    if (!/^\d{10}$/.test(indianNumber)) {
      const error: any = new Error('Fast2SMS WhatsApp OTP currently supports Indian mobile numbers only');
      error.status = 400;
      error.code = 'FAST2SMS_UNSUPPORTED_NUMBER';
      throw error;
    }

    try {
      const response = await axios.get(config.fast2sms.endpoint, {
        params: {
          authorization: config.fast2sms.apiKey,
          message_id: config.fast2sms.messageId,
          phone_number_id: config.fast2sms.phoneNumberId,
          numbers: indianNumber,
          variables_values: otp,
        },
        headers: { Accept: 'application/json' },
      });

      const details = response.data;
      if (details?.return !== true) {
        const providerMessage = Array.isArray(details?.message) ? details.message.join(', ') : details?.message;
        const error: any = new Error(providerMessage || 'Fast2SMS WhatsApp delivery failed');
        error.status = 502;
        error.code = 'FAST2SMS_DELIVERY_FAILED';
        throw error;
      }
    } catch (cause) {
      if (axios.isAxiosError(cause) && cause.response) {
        const details = cause.response.data;
        const providerMessage = Array.isArray(details?.message) ? details.message.join(', ') : details?.message;
        const error: any = new Error(providerMessage || `Fast2SMS WhatsApp delivery failed with status ${cause.response.status}`);
        error.status = 502;
        error.code = 'FAST2SMS_DELIVERY_FAILED';
        throw error;
      }
      if ((cause as any)?.code === 'FAST2SMS_DELIVERY_FAILED') throw cause;

      const error: any = new Error('Unable to connect to Fast2SMS');
      error.status = 502;
      error.code = 'FAST2SMS_UNAVAILABLE';
      throw error;
    }
  }

  async requestOtp(data: {
    purpose: 'REGISTER' | 'LOGIN';
    email?: string;
    phone?: string;
    name?: string;
    role?: UserRole;
    adminRole?: AdminRole;
    adminSecretKey?: string;
  }): Promise<{ challengeId: string; expiresInSeconds: number; phoneDelivery: 'WHATSAPP'; requiresEmailOtp: boolean }> {
    if (data.purpose === 'REGISTER' && data.role === UserRole.RESTAURANT_STAFF) {
      throw Object.assign(new Error('Staff accounts must be provisioned by the restaurant owner'), { status: 403 });
    }
    if (data.purpose === 'REGISTER' && data.role === UserRole.ADMIN) {
      const expectedKey = process.env.ADMIN_REGISTRATION_KEY;
      if (!data.adminSecretKey || data.adminSecretKey !== expectedKey) {
        throw new Error('Invalid administrative registration key');
      }
    }
    const email = this.normalizeEmail(data.email);
    const phone = this.normalizePhone(data.phone);
    const existingUser = data.purpose === 'LOGIN' && phone
      ? Array.from(db.users.values()).find((user) => user.phone === phone)
      : undefined;
    const existingRegistrationEmail = email
      ? Array.from(db.users.values()).find((user) => user.email === email)
      : undefined;
    if (data.purpose === 'REGISTER' && !email) throw new Error('Email is required for registration');
    if (data.purpose === 'REGISTER' && existingRegistrationEmail) {
      throw new Error('User with this email already exists');
    }
    if (data.purpose === 'LOGIN' && !phone) throw new Error('Phone number is required for login');
    if (data.purpose === 'LOGIN' && !existingUser) throw new Error('Invalid phone number');
    if (data.purpose === 'REGISTER' && !phone) throw new Error('Phone number is required for registration');
    if (data.purpose === 'REGISTER' && Array.from(db.users.values()).some((user) => user.phone === phone)) {
      throw Object.assign(new Error('This phone number is already registered. In development, sign in through the requested portal instead of registering it again.'), { status: 409, code: 'PHONE_ALREADY_EXISTS' });
    }
    if (data.purpose === 'LOGIN' && !existingUser?.phone) throw new Error('Invalid phone number');
    if (existingUser && !existingUser.isActive) {
      throw Object.assign(new Error('Account is inactive'), { status: 403 });
    }
    if (existingUser && data.role && data.role !== existingUser.role && !this.isDevelopment) {
      throw Object.assign(new Error('Account is inactive or belongs to another portal'), { status: 403 });
    }

    const verifiedEmail = existingUser?.email || email!;
    const verifiedPhone = existingUser?.phone || phone!;

    const phoneOtp = this.createOtp();
    const emailOtp = data.purpose === 'REGISTER' ? this.createOtp() : undefined;
    const challengeId = randomUUID();
    await cache.set(`auth:otp:${challengeId}`, JSON.stringify({
      id: challengeId,
      purpose: data.purpose,
      email: verifiedEmail,
      phone: verifiedPhone,
      name: data.name,
      role: data.role,
      adminRole: data.adminRole,
      adminSecretKey: data.adminSecretKey,
      emailOtpHash: emailOtp ? this.hashOtp(emailOtp) : undefined,
      phoneOtpHash: this.hashOtp(phoneOtp),
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    }), 600);

    try {
      await this.sendWhatsAppOtp(verifiedPhone, phoneOtp);
      if (emailOtp && !await emailService.sendLoginOtp(verifiedEmail, emailOtp)) {
        throw Object.assign(new Error('Email verification could not be delivered. Please try again.'), { status: 502 });
      }
    } catch (error) {
      await cache.del(`auth:otp:${challengeId}`);
      throw error;
    }

    return { challengeId, expiresInSeconds: 600, phoneDelivery: 'WHATSAPP', requiresEmailOtp: data.purpose === 'REGISTER' };
  }

  async verifyOtp(challengeId: string, emailOtp: string | undefined, phoneOtp: string): Promise<{
    user: any;
    tokens: { accessToken: string; refreshToken: string };
    context?: any;
  }> {
    return withKeyLock(`otp:${challengeId}`, async () => {
    const challengeData = await cache.get(`auth:otp:${challengeId}`);
    const challenge = challengeData ? (JSON.parse(challengeData) as OtpChallenge) : undefined;
    if (!challenge || challenge.expiresAt < Date.now()) {
      await cache.del(`auth:otp:${challengeId}`);
      throw Object.assign(new Error('OTP challenge is invalid or expired. Request new codes.'), { status: 400 });
    }
    if (challenge.attempts >= 5) {
      await cache.del(`auth:otp:${challengeId}`);
      throw Object.assign(new Error('Maximum OTP verification attempts exceeded. Request new codes.'), { status: 429 });
    }
    if (challenge.purpose === 'REGISTER' && !challenge.emailOtpHash) {
      await cache.del(`auth:otp:${challengeId}`);
      throw Object.assign(new Error('Registration verification has changed. Request new email and phone codes.'), { status: 400 });
    }
    const emailValid = challenge.purpose === 'LOGIN' || Boolean(emailOtp && this.hashOtp(emailOtp) === challenge.emailOtpHash);
    if (!emailValid || this.hashOtp(phoneOtp) !== challenge.phoneOtpHash) {
      challenge.attempts += 1;
      await cache.set(`auth:otp:${challengeId}`, JSON.stringify(challenge), Math.max(1, Math.ceil((challenge.expiresAt - Date.now()) / 1000)));
      throw Object.assign(new Error(challenge.purpose === 'REGISTER' ? 'Invalid email or phone OTP' : 'Invalid phone OTP'), { status: 400 });
    }

    await cache.del(`auth:otp:${challengeId}`);
    if (challenge.purpose === 'REGISTER') {
      if (!challenge.name || !challenge.role) throw new Error('Incomplete registration challenge');
      const result = await this.registerUser({
        name: challenge.name,
        email: challenge.email,
        phone: challenge.phone,
        role: challenge.role,
        adminRole: challenge.adminRole,
      });
      const registered = db.users.get(result.user.id)!;
      registered.isEmailVerified = true;
      registered.isPhoneVerified = true;
      db.users.set(registered.id, registered);
      result.user = this.sanitizeUser(registered);
      return result;
    }

    const user = Array.from(db.users.values()).find((item) => item.email === challenge.email);
    if (!user || user.phone !== challenge.phone || !user.isActive) {
      throw new Error('Invalid or inactive account');
    }
    if (challenge.role && user.role !== challenge.role && !this.isDevelopment) {
      throw new Error(`This account is registered as ${user.role}, not ${challenge.role}`);
    }
    const effectiveRole = challenge.role || user.role;
    const effectiveUser = effectiveRole === user.role
      ? user
      : {
          ...user,
          role: effectiveRole,
          adminRole: effectiveRole === UserRole.ADMIN ? user.adminRole || AdminRole.SUPER_ADMIN : user.adminRole,
        };
    const tokens = this.generateTokens(effectiveUser);
    user.refreshToken = tokens.refreshToken;
    user.updatedAt = new Date().toISOString();
    db.users.set(user.id, user);
    return { user: this.sanitizeUser(effectiveUser), tokens };
    });
  }

  generateTokens(user: UserRecord): { accessToken: string; refreshToken: string } {
    const payload: TokenPayload = {
      id: user.id,
      email: user.email,
      role: user.role,
      adminRole: user.adminRole,
      restaurantId: user.restaurantId,
      deliveryPartnerId: user.deliveryPartnerId,
    };

    const accessToken = jwt.sign(payload, config.jwt.accessSecret, {
      expiresIn: config.jwt.accessExpiresIn as any,
    });

    const refreshToken = jwt.sign({ id: user.id }, config.jwt.refreshSecret, {
      expiresIn: config.jwt.refreshExpiresIn as any,
    });

    return { accessToken, refreshToken };
  }

  verifyAccessToken(token: string): TokenPayload {
    return jwt.verify(token, config.jwt.accessSecret) as TokenPayload;
  }

  verifyRefreshToken(token: string): { id: string } {
    return jwt.verify(token, config.jwt.refreshSecret) as { id: string };
  }

  toAuthUser(user: UserRecord): AuthenticatedUser {
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      adminRole: user.adminRole,
      permissions: getPermissionsForUser(user.role, user.adminRole),
      restaurantId: user.restaurantId,
      deliveryPartnerId: user.deliveryPartnerId,
    };
  }

  sanitizeUser(user: UserRecord) {
    const { passwordHash, refreshToken, ...safeUser } = user;
    return {
      ...safeUser,
      permissions: getPermissionsForUser(user.role, user.adminRole),
    };
  }

  /**
   * 1. Register Customer
   */
  async registerCustomer(data: {
    name: string;
    email: string;
    phone: string;
    password?: string;
  }): Promise<{ user: any; tokens: { accessToken: string; refreshToken: string } }> {
    return this.registerUser({
      name: data.name,
      email: data.email,
      phone: data.phone,
      password: data.password,
      role: UserRole.CUSTOMER,
    });
  }

  /**
   * 2. Register Restaurant Partner (creates User + Restaurant Profile atomically)
   */
  async registerRestaurantOwner(data: {
    name?: string;
    ownerName?: string;
    email: string;
    phone: string;
    password: string;
    restaurantName?: string;
    cuisine?: string[];
    street?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  }): Promise<{ user: any; restaurant: any; tokens: { accessToken: string; refreshToken: string } }> {
    const result = await this.registerUser({
      name: data.name || data.ownerName || '',
      email: data.email,
      phone: data.phone,
      password: data.password,
      role: UserRole.RESTAURANT_OWNER,
    });
    return { ...result, restaurant: undefined };
  }

  /**
   * 3. Register Delivery Partner (creates User + DeliveryPartner Profile atomically)
   */
  async registerDeliveryPartner(data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    vehicleType?: 'BIKE' | 'SCOOTER' | 'BICYCLE' | 'CAR';
    vehicleModel?: string;
    registrationNumber?: string;
    city?: string;
  }): Promise<{ user: any; deliveryPartner: any; tokens: { accessToken: string; refreshToken: string } }> {
    const result = await this.registerUser({ ...data, role: UserRole.DELIVERY_PARTNER });
    return { ...result, deliveryPartner: undefined };
  }

  async completeRestaurantOnboarding(user: UserRecord, data: {
    restaurantName: string;
    cuisine: string[];
    street: string;
    city: string;
    state: string;
    postalCode: string;
    coordinates?: [number, number];
    bankAccountNumber?: string;
    bankIfscCode?: string;
    documents: {
      businessLicenseUrl: string;
      foodLicenseUrl: string;
      ownerIdentityUrl: string;
      bankProofUrl: string;
    };
  }): Promise<RestaurantRecord> {
    if (user.role !== UserRole.RESTAURANT_OWNER) {
      throw new Error('Only restaurant owners can complete restaurant onboarding');
    }
    if (!user.isEmailVerified || !user.isPhoneVerified) {
      throw Object.assign(new Error('Verify both email and phone before submitting KYC'), { status: 403 });
    }
    const previous = user.restaurantId ? db.restaurants.get(user.restaurantId) : undefined;
    if (previous && previous.status !== RestaurantStatus.REJECTED) {
      throw Object.assign(new Error('An application already exists. Wait for admin review.'), { status: 409 });
    }

    const now = new Date().toISOString();
    const restaurantId = user.restaurantId || db.generateId();
    const restaurant: RestaurantRecord = {
      _id: restaurantId,
      id: restaurantId,
      name: data.restaurantName,
      slug: `${data.restaurantName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${data.city.toLowerCase()}`,
      description: `Authentic ${data.cuisine.join(', ')} restaurant on Belzo`,
      ownerId: user.id,
      phone: user.phone,
      email: user.email,
      logo: '',
      coverImage: '',
      cuisine: data.cuisine,
      categoryIds: [],
      address: { street: data.street, city: data.city, state: data.state, postalCode: data.postalCode },
      location: { type: 'Point', coordinates: data.coordinates! },
      operatingHours: { open: '10:00', close: '23:00', daysOpen: [0, 1, 2, 3, 4, 5, 6] },
      isAvailable: false,
      status: RestaurantStatus.PENDING_APPROVAL,
      verificationStatus: VerificationStatus.PENDING,
      rating: 0,
      reviewCount: 0,
      commissionPercent: 15,
      onboardingCompleted: true,
      documents: data.documents,
      bankDetails: data.bankAccountNumber
        ? {
            accountNumber: data.bankAccountNumber,
            ifscCode: data.bankIfscCode || '',
            bankName: 'Pending verification',
            beneficiaryName: user.name,
          }
        : undefined,
      createdAt: db.restaurants.get(restaurantId)?.createdAt || now,
      updatedAt: now,
    };

    user.restaurantId = restaurantId;
    user.updatedAt = now;
    db.restaurants.set(restaurantId, restaurant);
    db.users.set(user.id, user);
    return restaurant;
  }

  async completeDeliveryOnboarding(user: UserRecord, data: {
    vehicleType: 'BIKE' | 'SCOOTER' | 'BICYCLE' | 'CAR';
    vehicleModel: string;
    registrationNumber: string;
    city: string;
    coordinates?: [number, number];
    bankAccountNumber?: string;
    bankIfscCode?: string;
    documents: {
      identityProofUrl: string;
      drivingLicenseUrl: string;
      vehicleRegistrationUrl: string;
      bankProofUrl: string;
      selfieUrl?: string;
    };
  }): Promise<DeliveryPartnerRecord> {
    if (user.role !== UserRole.DELIVERY_PARTNER) {
      throw new Error('Only delivery partners can complete delivery onboarding');
    }

    const now = new Date().toISOString();
    const partnerId = user.deliveryPartnerId || db.generateId();
    const existing = db.deliveryPartners.get(partnerId);
    const partner: DeliveryPartnerRecord = {
      _id: partnerId,
      id: partnerId,
      userId: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      vehicle: {
        type: data.vehicleType,
        model: data.vehicleModel,
        registrationNumber: data.registrationNumber,
      },
      verificationStatus: VerificationStatus.PENDING,
      documents: data.documents,
      onboardingCompleted: true,
      onlineStatus: existing?.onlineStatus || DeliveryPartnerStatus.OFFLINE,
      currentLocation: existing?.currentLocation || {
        type: 'Point',
        coordinates: data.coordinates || [77.5946, 12.9716],
        heading: 0,
        speed: 0,
        updatedAt: now,
      },
      rating: existing?.rating || 5,
      completedDeliveries: existing?.completedDeliveries || 0,
      acceptanceRate: existing?.acceptanceRate || 100,
      cancellationRate: existing?.cancellationRate || 0,
      totalEarnings: existing?.totalEarnings || 0,
      currentBalance: existing?.currentBalance || 0,
      bankDetails: data.bankAccountNumber
        ? { accountNumber: data.bankAccountNumber, ifscCode: data.bankIfscCode || '', bankName: 'Pending verification' }
        : existing?.bankDetails,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    user.deliveryPartnerId = partnerId;
    user.updatedAt = now;
    db.deliveryPartners.set(partnerId, partner);
    db.users.set(user.id, user);
    return partner;
  }

  /**
   * 4. Register Admin (Protected by admin passkey)
   */
  async registerAdmin(data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    adminRole: AdminRole;
    adminSecretKey?: string;
  }): Promise<{ user: any; tokens: { accessToken: string; refreshToken: string } }> {
    // Basic authorization key validation
    const expectedKey = process.env.ADMIN_REGISTRATION_KEY;
    if (!data.adminSecretKey || data.adminSecretKey !== expectedKey) {
      throw new Error('Invalid administrative registration key');
    }

    return this.registerUser({
      name: data.name,
      email: data.email,
      phone: data.phone,
      password: data.password,
      role: UserRole.ADMIN,
      adminRole: data.adminRole,
    });
  }

  /**
   * Generic User Registration
   */
  async registerUser(data: {
    name: string;
    email: string;
    phone: string;
    password?: string;
    role?: UserRole;
    adminRole?: AdminRole;
  }): Promise<{ user: any; tokens: { accessToken: string; refreshToken: string } }> {
    const email = this.normalizeEmail(data.email);
    const phone = this.normalizePhone(data.phone);
    if (!email) throw Object.assign(new Error('Email is required'), { status: 400 });
    if (!phone) throw Object.assign(new Error('Phone number is required'), { status: 400 });

    // Email and phone are platform-wide identities. The lock closes the race
    // between two OTP verifications arriving at the same time.
    return withKeyLock('user-registration', async () => {
      const existingEmail = Array.from(db.users.values()).find((u) => u.email === email);
      if (existingEmail) {
        throw Object.assign(new Error('User with this email already exists'), { status: 409, code: 'EMAIL_ALREADY_EXISTS' });
      }

      const existingPhone = Array.from(db.users.values()).find((u) => u.phone === phone);
      if (existingPhone) {
        throw Object.assign(new Error('User with this phone number already exists'), { status: 409, code: 'PHONE_ALREADY_EXISTS' });
      }

      const passwordHash = data.password ? await this.hashPassword(data.password) : undefined;
      const id = db.generateId();
      const now = new Date().toISOString();
      const user: UserRecord = {
        _id: id, id, name: data.name, email, phone, passwordHash,
        role: data.role || UserRole.CUSTOMER, adminRole: data.adminRole,
        isEmailVerified: false, isPhoneVerified: false, isActive: true,
        createdAt: now, updatedAt: now,
      };

      const tokens = this.generateTokens(user);
      user.refreshToken = tokens.refreshToken;
      db.users.set(id, user);
      return { user: this.sanitizeUser(user), tokens };
    });
  }

  /**
   * Multi-Role Login with Role-Specific Metadata
   */
  async login(
    email: string,
    password: string,
    expectedRole?: UserRole
  ): Promise<{
    user: any;
    tokens: { accessToken: string; refreshToken: string };
    context?: {
      restaurant?: RestaurantRecord;
      deliveryPartner?: DeliveryPartnerRecord;
      permissions?: string[];
      onboarding?: {
        completed: boolean;
        verificationStatus: VerificationStatus | 'NOT_STARTED';
        operationalAccess: boolean;
      };
    };
  }> {
    const user = Array.from(db.users.values()).find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      throw new Error('Invalid email or password');
    }

    if (!user.isActive) {
      throw new Error('Account has been suspended or deactivated. Contact support.');
    }

    if (expectedRole && user.role !== expectedRole) {
      throw new Error(`This account is registered as ${user.role}, not ${expectedRole}`);
    }

    const isValid = user.passwordHash ? await this.comparePassword(password, user.passwordHash) : false;
    if (!isValid) {
      throw new Error('Invalid email or password');
    }

    const tokens = this.generateTokens(user);
    user.refreshToken = tokens.refreshToken;
    user.updatedAt = new Date().toISOString();
    db.users.set(user.id, user);

    // Build role-tailored context
    let context: any = {};
    if (user.role === UserRole.RESTAURANT_OWNER) {
      context.restaurant = user.restaurantId
        ? db.restaurants.get(user.restaurantId)
        : Array.from(db.restaurants.values()).find((r) => r.ownerId === user.id);
      context.onboarding = {
        completed: Boolean(context.restaurant?.onboardingCompleted),
        verificationStatus: context.restaurant?.verificationStatus || 'NOT_STARTED',
        operationalAccess:
          context.restaurant?.status === RestaurantStatus.ACTIVE &&
          context.restaurant?.verificationStatus === VerificationStatus.VERIFIED,
      };
    } else if (user.role === UserRole.DELIVERY_PARTNER) {
      context.deliveryPartner = user.deliveryPartnerId
        ? db.deliveryPartners.get(user.deliveryPartnerId)
        : Array.from(db.deliveryPartners.values()).find((p) => p.userId === user.id);
      context.onboarding = {
        completed: Boolean(context.deliveryPartner?.onboardingCompleted),
        verificationStatus: context.deliveryPartner?.verificationStatus || 'NOT_STARTED',
        operationalAccess:
          Boolean(context.deliveryPartner?.onboardingCompleted) &&
          context.deliveryPartner?.verificationStatus === VerificationStatus.VERIFIED,
      };
    } else if (user.role === UserRole.ADMIN) {
      context.permissions = getPermissionsForUser(user.role, user.adminRole);
    }

    return {
      user: this.sanitizeUser(user),
      tokens,
      context,
    };
  }

  async refreshToken(refreshToken: string): Promise<{ tokens: { accessToken: string; refreshToken: string } }> {
    let payload: { id: string };
    try {
      payload = this.verifyRefreshToken(refreshToken);
    } catch {
      throw Object.assign(new Error('Invalid or expired refresh token. Please sign in again.'), { status: 401, code: 'INVALID_REFRESH_TOKEN' });
    }

    const user = db.users.get(payload.id);
    // Production uses one-token rotation per account. Development allows
    // multiple valid sessions because one test account may be used by all
    // portals at the same time.
    if (!user || (!this.isDevelopment && user.refreshToken !== refreshToken) || !user.isActive) {
      throw Object.assign(new Error('Invalid refresh token. Please sign in again.'), { status: 401, code: 'INVALID_REFRESH_TOKEN' });
    }

    // Token rotation
    const tokens = this.generateTokens(user);
    user.refreshToken = tokens.refreshToken;
    user.updatedAt = new Date().toISOString();
    db.users.set(user.id, user);

    return { tokens };
  }

  async logout(userId: string): Promise<void> {
    const user = db.users.get(userId);
    if (user) {
      user.refreshToken = undefined;
      user.updatedAt = new Date().toISOString();
      db.users.set(user.id, user);
    }
  }
}

export const authService = new AuthService();
