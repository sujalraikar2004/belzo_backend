/**
 * Order Chat Service
 * Manages real-time bidirectional messaging between Customer and Delivery Partner
 * with full Administrative oversight and moderation controls.
 */
import { socketEmitter } from '../config/socket.js';
import { db, ChatMessageRecord } from '../repositories/dataStore.js';
import { UserRole } from '../types/index.js';
import { notificationService } from './notification.service.js';

export interface SendMessageInput {
  orderId: string;
  senderId: string;
  senderRole: UserRole;
  senderName: string;
  messageText: string;
}

export class ChatService {
  /**
   * Send a chat message within an order conversation
   */
  async sendMessage(input: SendMessageInput): Promise<ChatMessageRecord> {
    const order = db.orders.get(input.orderId);
    if (!order) {
      throw new Error(`Order ${input.orderId} not found`);
    }

    // Role-based validation
    const isCustomer = order.customerId === input.senderId;
    const isDriver = order.deliveryPartnerId && order.deliveryPartnerId === input.senderId;
    const isAdmin = input.senderRole === UserRole.ADMIN;

    if (!isCustomer && !isDriver && !isAdmin) {
      // Check if driver is matched via userId
      const driverRecord = Array.from(db.deliveryPartners.values()).find(
        (p) => p.userId === input.senderId
      );
      if (!driverRecord || driverRecord.id !== order.deliveryPartnerId) {
        throw new Error('You are not authorized to participate in this order chat');
      }
    }

    const id = db.generateId();
    const now = new Date().toISOString();

    const message: ChatMessageRecord = {
      _id: id,
      id,
      orderId: input.orderId,
      senderId: input.senderId,
      senderRole: input.senderRole,
      senderName: input.senderName,
      messageText: input.messageText.trim(),
      isFlagged: false,
      isDeleted: false,
      readBy: [input.senderId],
      createdAt: now,
    };

    db.chatMessages.set(id, message);

    // Broadcast in real-time via Socket.IO to the order room
    socketEmitter.toOrder(input.orderId, 'chat:message', message);
    socketEmitter.toAdmin('admin:chatMessage', message);

    // Send in-app notification to the counterpart
    if (isCustomer && order.deliveryPartnerId) {
      const partner = db.deliveryPartners.get(order.deliveryPartnerId);
      if (partner) {
        notificationService.send({
          recipientId: partner.userId,
          role: UserRole.DELIVERY_PARTNER,
          type: 'CHAT_MESSAGE',
          title: `New message from customer (${order.customerName})`,
          message: input.messageText.slice(0, 100),
          data: { orderId: order.id, messageId: id },
        });
      }
    } else if (isDriver || (!isCustomer && !isAdmin)) {
      notificationService.send({
        recipientId: order.customerId,
        role: UserRole.CUSTOMER,
        type: 'CHAT_MESSAGE',
        title: `Message from your delivery partner`,
        message: input.messageText.slice(0, 100),
        data: { orderId: order.id, messageId: id },
      });
    }

    return message;
  }

  /**
   * Fetch conversation history for an order
   */
  async getOrderMessages(orderId: string, currentUserId: string, userRole: UserRole): Promise<ChatMessageRecord[]> {
    const order = db.orders.get(orderId);
    if (!order) {
      throw new Error(`Order ${orderId} not found`);
    }

    // Authorization check
    if (userRole !== UserRole.ADMIN && order.customerId !== currentUserId) {
      const driver = Array.from(db.deliveryPartners.values()).find((p) => p.userId === currentUserId || p.id === currentUserId);
      if (!driver || driver.id !== order.deliveryPartnerId) {
        throw new Error('Unauthorized to view this order chat');
      }
    }

    const messages = Array.from(db.chatMessages.values())
      .filter((m) => m.orderId === orderId && !m.isDeleted)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    // Mark as read by current user
    for (const msg of messages) {
      if (!msg.readBy.includes(currentUserId)) {
        msg.readBy.push(currentUserId);
      }
    }

    return messages;
  }

  /**
   * Admin Moderation: flag, delete, or intervene
   */
  async flagMessage(messageId: string, adminId: string, reason?: string): Promise<ChatMessageRecord> {
    const msg = db.chatMessages.get(messageId);
    if (!msg) {
      throw new Error('Message not found');
    }
    msg.isFlagged = true;
    db.chatMessages.set(msg.id, msg);
    return msg;
  }

  async deleteMessage(messageId: string, adminId: string): Promise<void> {
    const msg = db.chatMessages.get(messageId);
    if (!msg) {
      throw new Error('Message not found');
    }
    msg.isDeleted = true;
    db.chatMessages.set(msg.id, msg);

    // Notify room of message deletion
    socketEmitter.toOrder(msg.orderId, 'chat:messageDeleted', { messageId, orderId: msg.orderId });
  }

  async getAllActiveChats() {
    const activeOrders = Array.from(db.orders.values()).filter((o) =>
      ['DELIVERY_PARTNER_ASSIGNED', 'PARTNER_ACCEPTED', 'PARTNER_REACHED_RESTAURANT', 'ORDER_PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status)
    );

    return activeOrders.map((o) => {
      const messages = Array.from(db.chatMessages.values())
        .filter((m) => m.orderId === o.id)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      return {
        orderId: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        deliveryPartnerName: o.deliveryPartnerName || 'Unassigned',
        status: o.status,
        messageCount: messages.length,
        lastMessage: messages.length > 0 ? messages[messages.length - 1] : null,
      };
    });
  }
}

export const chatService = new ChatService();
