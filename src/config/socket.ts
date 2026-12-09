/**
 * Real-Time Socket.IO Server & Room Management
 */
import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from './env.js';
import { AuthenticatedUser, UserRole } from '../types/index.js';
import { db } from '../repositories/dataStore.js';

let io: Server | null = null;

export interface SocketUserPayload {
  userId: string;
  role: UserRole;
  email: string;
  restaurantId?: string;
  deliveryPartnerId?: string;
}

export function initSocketServer(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    path: '/socket.io',
    pingInterval: 15000,
    pingTimeout: 10000,
  });

  // Socket Authentication Middleware
  io.use((socket: Socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace('Bearer ', '') ||
      (socket.handshake.query?.token as string);

    if (!token) {
      // Allow unauthenticated connection but with restricted room subscription
      socket.data.user = null;
      return next();
    }

    try {
      const decoded = jwt.verify(token, config.jwt.accessSecret) as any;
      socket.data.user = {
        userId: decoded.id || decoded.userId,
        role: decoded.role,
        email: decoded.email,
        restaurantId: decoded.restaurantId,
        deliveryPartnerId: decoded.deliveryPartnerId,
      } as SocketUserPayload;
      next();
    } catch (err) {
      console.warn('[Socket.IO] Authentication failed for socket:', socket.id);
      socket.data.user = null;
      next();
    }
  });

  io.on('connection', (socket: Socket) => {
    const user: SocketUserPayload | null = socket.data.user;
    console.log(`[Socket.IO] Client connected: ${socket.id}, User: ${user?.userId || 'Guest'}`);

    // Auto-join personal room if authenticated
    if (user?.userId) {
      socket.join(`user:${user.userId}`);

      if (user.role === UserRole.RESTAURANT_OWNER || user.role === UserRole.RESTAURANT_STAFF) {
        if (user.restaurantId) {
          socket.join(`restaurant:${user.restaurantId}`);
        }
      }

      if (user.role === UserRole.DELIVERY_PARTNER && user.deliveryPartnerId) {
        socket.join(`delivery:${user.deliveryPartnerId}`);
      }

      if (user.role === UserRole.ADMIN) {
        socket.join('admin:operations');
      }
    }

    // Room subscription handler
    socket.on('subscribe:order', (orderId: string) => {
      if (!orderId) return;
      const order = db.orders.get(orderId);
      if (!order || !user) return;
      const isCustomer = order.customerId === user.userId && user.role === UserRole.CUSTOMER;
      const isPartner = order.deliveryPartnerId && (order.deliveryPartnerId === user.deliveryPartnerId || Array.from(db.deliveryPartners.values()).some((partner) => partner.id === order.deliveryPartnerId && partner.userId === user.userId));
      const isRestaurant = order.restaurantId === user.restaurantId && [UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF].includes(user.role);
      if (!isCustomer && !isPartner && user.role !== UserRole.ADMIN && !isRestaurant) return;
      socket.join(`order:${orderId}`);
      console.log(`[Socket.IO] ${socket.id} subscribed to order:${orderId}`);
    });

    socket.on('unsubscribe:order', (orderId: string) => {
      if (!orderId) return;
      socket.leave(`order:${orderId}`);
    });

    // Chat typing notification
    socket.on('chat:typing', (data: { orderId: string; isTyping: boolean }) => {
      if (!data?.orderId) return;
      socket.to(`order:${data.orderId}`).emit('chat:typing', {
        userId: user?.userId,
        role: user?.role,
        isTyping: data.isTyping,
      });
    });

    socket.on('subscribe:restaurant', (restaurantId: string) => {
      // Only allow if user is owner/staff of restaurant or admin
      if (
        user?.role === UserRole.ADMIN ||
        (user?.restaurantId === restaurantId)
      ) {
        socket.join(`restaurant:${restaurantId}`);
      }
    });

    socket.on('subscribe:delivery', (deliveryPartnerId: string) => {
      if (user?.role === UserRole.ADMIN || user?.deliveryPartnerId === deliveryPartnerId || Array.from(db.deliveryPartners.values()).some((partner) => partner.id === deliveryPartnerId && partner.userId === user?.userId)) {
        socket.join(`delivery:${deliveryPartnerId}`);
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
    });
  });

  return io;
}

export function getIO(): Server {
  if (!io) {
    throw new Error('Socket.io has not been initialized yet');
  }
  return io;
}

export const socketEmitter = {
  toUser(userId: string, event: string, data: any) {
    if (io) io.to(`user:${userId}`).emit(event, data);
  },
  toRestaurant(restaurantId: string, event: string, data: any) {
    if (io) io.to(`restaurant:${restaurantId}`).emit(event, data);
  },
  toDeliveryPartner(partnerId: string, event: string, data: any) {
    if (io) io.to(`delivery:${partnerId}`).emit(event, data);
  },
  toOrder(orderId: string, event: string, data: any) {
    if (io) io.to(`order:${orderId}`).emit(event, data);
  },
  toAdmin(event: string, data: any) {
    if (io) io.to('admin:operations').emit(event, data);
  },
  broadcast(event: string, data: any) {
    if (io) io.emit(event, data);
  },
};
