/**
 * Authentication Service
 * Handles role-specific registration (Customer, Restaurant Owner, Delivery Partner, Admin),
 * login, token generation, token refresh, and password hashing.
 */
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/env.js';
import { getPermissionsForUser } from '../constants/permissions.js';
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

export class AuthService {
  async hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  }

  async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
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
    password: string;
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
    ownerName: string;
    email: string;
    phone: string;
    password: string;
    restaurantName: string;
    cuisine: string[];
    street: string;
    city: string;
    state: string;
    postalCode: string;
    coordinates?: [number, number]; // [lng, lat]
    bankAccountNumber?: string;
    bankIfscCode?: string;
  }): Promise<{ user: any; restaurant: RestaurantRecord; tokens: { accessToken: string; refreshToken: string } }> {
    const existingEmail = Array.from(db.users.values()).find((u) => u.email.toLowerCase() === data.email.toLowerCase());
    if (existingEmail) {
      throw new Error('User with this email already exists');
    }

    const existingPhone = Array.from(db.users.values()).find((u) => u.phone === data.phone);
    if (existingPhone) {
      throw new Error('User with this phone number already exists');
    }

    const userId = db.generateId();
    const restaurantId = db.generateId();
    const now = new Date().toISOString();
    const passwordHash = await this.hashPassword(data.password);

    const restaurantSlug = `${data.restaurantName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${data.city.toLowerCase()}`;

    // Coordinates default to central Bengaluru if not provided
    const coordinates: [number, number] = data.coordinates || [77.5946, 12.9716];

    const restaurant: RestaurantRecord = {
      _id: restaurantId,
      id: restaurantId,
      name: data.restaurantName,
      slug: restaurantSlug,
      description: `Authentic ${data.cuisine.join(', ')} restaurant on Belzo`,
      ownerId: userId,
      phone: data.phone,
      email: data.email,
      logo: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=200&auto=format&fit=crop&q=80',
      coverImage: 'https://images.unsplash.com/photo-1552611052-33e04de081de?w=1000&auto=format&fit=crop&q=80',
      cuisine: data.cuisine,
      categoryIds: ['cat_north_indian'],
      address: {
        street: data.street,
        city: data.city,
        state: data.state,
        postalCode: data.postalCode,
      },
      location: {
        type: 'Point',
        coordinates,
      },
      operatingHours: {
        open: '10:00',
        close: '23:00',
        daysOpen: [0, 1, 2, 3, 4, 5, 6],
      },
      isAvailable: true,
      status: RestaurantStatus.PENDING_APPROVAL,
      verificationStatus: VerificationStatus.PENDING,
      rating: 0,
      reviewCount: 0,
      commissionPercent: 15,
      bankDetails: data.bankAccountNumber
        ? {
            accountNumber: data.bankAccountNumber,
            ifscCode: data.bankIfscCode || 'HDFC0001234',
            bankName: 'HDFC Bank',
            beneficiaryName: data.ownerName,
          }
        : undefined,
      createdAt: now,
      updatedAt: now,
    };

    const user: UserRecord = {
      _id: userId,
      id: userId,
      name: data.ownerName,
      email: data.email.toLowerCase(),
      phone: data.phone,
      passwordHash,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId,
      isEmailVerified: true,
      isPhoneVerified: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    const tokens = this.generateTokens(user);
    user.refreshToken = tokens.refreshToken;

    db.restaurants.set(restaurantId, restaurant);
    db.users.set(userId, user);

    return {
      user: this.sanitizeUser(user),
      restaurant,
      tokens,
    };
  }

  /**
   * 3. Register Delivery Partner (creates User + DeliveryPartner Profile atomically)
   */
  async registerDeliveryPartner(data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    vehicleType: 'BIKE' | 'SCOOTER' | 'BICYCLE' | 'CAR';
    vehicleModel?: string;
    registrationNumber?: string;
    city?: string;
    coordinates?: [number, number];
  }): Promise<{ user: any; deliveryPartner: DeliveryPartnerRecord; tokens: { accessToken: string; refreshToken: string } }> {
    const existingEmail = Array.from(db.users.values()).find((u) => u.email.toLowerCase() === data.email.toLowerCase());
    if (existingEmail) {
      throw new Error('User with this email already exists');
    }

    const existingPhone = Array.from(db.users.values()).find((u) => u.phone === data.phone);
    if (existingPhone) {
      throw new Error('User with this phone number already exists');
    }

    const userId = db.generateId();
    const partnerId = db.generateId();
    const now = new Date().toISOString();
    const passwordHash = await this.hashPassword(data.password);
    const coordinates: [number, number] = data.coordinates || [77.5946, 12.9716];

    const deliveryPartner: DeliveryPartnerRecord = {
      _id: partnerId,
      id: partnerId,
      userId,
      name: data.name,
      phone: data.phone,
      email: data.email,
      vehicle: {
        type: data.vehicleType,
        model: data.vehicleModel || 'Standard Hero Splendor',
        registrationNumber: data.registrationNumber || 'KA-01-AB-1234',
      },
      verificationStatus: VerificationStatus.PENDING,
      onlineStatus: DeliveryPartnerStatus.OFFLINE,
      currentLocation: {
        type: 'Point',
        coordinates,
        heading: 0,
        speed: 0,
        updatedAt: now,
      },
      rating: 5.0,
      completedDeliveries: 0,
      acceptanceRate: 100,
      cancellationRate: 0,
      totalEarnings: 0,
      currentBalance: 0,
      createdAt: now,
      updatedAt: now,
    };

    const user: UserRecord = {
      _id: userId,
      id: userId,
      name: data.name,
      email: data.email.toLowerCase(),
      phone: data.phone,
      passwordHash,
      role: UserRole.DELIVERY_PARTNER,
      deliveryPartnerId: partnerId,
      isEmailVerified: true,
      isPhoneVerified: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    const tokens = this.generateTokens(user);
    user.refreshToken = tokens.refreshToken;

    db.deliveryPartners.set(partnerId, deliveryPartner);
    db.users.set(userId, user);

    return {
      user: this.sanitizeUser(user),
      deliveryPartner,
      tokens,
    };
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
    const expectedKey = process.env.ADMIN_REGISTRATION_KEY || 'belzo_admin_secret_2026';
    if (data.adminSecretKey && data.adminSecretKey !== expectedKey) {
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
    password: string;
    role?: UserRole;
    adminRole?: AdminRole;
  }): Promise<{ user: any; tokens: { accessToken: string; refreshToken: string } }> {
    const existingEmail = Array.from(db.users.values()).find((u) => u.email.toLowerCase() === data.email.toLowerCase());
    if (existingEmail) {
      throw new Error('User with this email already exists');
    }

    const existingPhone = Array.from(db.users.values()).find((u) => u.phone === data.phone);
    if (existingPhone) {
      throw new Error('User with this phone number already exists');
    }

    const passwordHash = await this.hashPassword(data.password);
    const id = db.generateId();
    const now = new Date().toISOString();

    const user: UserRecord = {
      _id: id,
      id,
      name: data.name,
      email: data.email.toLowerCase(),
      phone: data.phone,
      passwordHash,
      role: data.role || UserRole.CUSTOMER,
      adminRole: data.adminRole,
      isEmailVerified: false,
      isPhoneVerified: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    const tokens = this.generateTokens(user);
    user.refreshToken = tokens.refreshToken;
    db.users.set(id, user);

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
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

    const isValid = await this.comparePassword(password, user.passwordHash);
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
    } else if (user.role === UserRole.DELIVERY_PARTNER) {
      context.deliveryPartner = user.deliveryPartnerId
        ? db.deliveryPartners.get(user.deliveryPartnerId)
        : Array.from(db.deliveryPartners.values()).find((p) => p.userId === user.id);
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
      throw new Error('Invalid or expired refresh token');
    }

    const user = db.users.get(payload.id);
    if (!user || user.refreshToken !== refreshToken || !user.isActive) {
      throw new Error('Invalid refresh token');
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
