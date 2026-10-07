/**
 * Notification Service
 * Manages in-app notifications, push notifications, and real-time delivery
 */
import { socketEmitter } from '../config/socket.js';
import { db, NotificationRecord } from '../repositories/dataStore.js';
import { UserRole } from '../types/index.js';

export interface SendNotificationInput {
  recipientId: string;
  role?: UserRole;
  type: string;
  title: string;
  message: string;
  data?: any;
}

export class NotificationService {
  private deviceTokens = new Map<string, Set<string>>(); // userId -> pushTokens

  registerDeviceToken(userId: string, token: string): void {
    if (!this.deviceTokens.has(userId)) {
      this.deviceTokens.set(userId, new Set());
    }
    this.deviceTokens.get(userId)!.add(token);
  }

  removeDeviceToken(userId: string, token: string): void {
    const tokens = this.deviceTokens.get(userId);
    if (tokens) {
      tokens.delete(token);
    }
  }

  async send(input: SendNotificationInput): Promise<NotificationRecord> {
    const id = db.generateId();
    const notification: NotificationRecord = {
      _id: id,
      id,
      recipientId: input.recipientId,
      role: input.role,
      type: input.type,
      title: input.title,
      message: input.message,
      data: input.data,
      isRead: false,
      createdAt: new Date().toISOString(),
    };

    db.notifications.set(id, notification);

    // Emit live socket event
    socketEmitter.toUser(input.recipientId, 'notification:new', notification);

    // Push notification trigger
    const pushTokens = this.deviceTokens.get(input.recipientId);
    if (pushTokens && pushTokens.size > 0) {
      console.log(`[Push Notification] Dispatched to ${pushTokens.size} devices for user ${input.recipientId}`);
    }

    return notification;
  }

  getUserNotifications(userId: string): NotificationRecord[] {
    return Array.from(db.notifications.values())
      .filter((n) => n.recipientId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  markAsRead(notificationId: string, userId: string): boolean {
    const notif = db.notifications.get(notificationId);
    if (notif && notif.recipientId === userId) {
      notif.isRead = true;
      db.notifications.set(notif.id, notif);
      return true;
    }
    return false;
  }
}

export const notificationService = new NotificationService();
