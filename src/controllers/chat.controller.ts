/**
 * Order Chat Controller
 */
import { Request, Response, NextFunction } from 'express';
import { chatService } from '../services/chat.service.js';
import { UserRole } from '../types/index.js';

export class ChatController {
  async sendMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const orderId = req.params.id;
      const { text } = req.body;

      if (!text || !text.trim()) {
        res.status(400).json({ success: false, message: 'Message text is required' });
        return;
      }

      const message = await chatService.sendMessage({
        orderId,
        senderId: req.user!.id,
        senderRole: req.user!.role,
        senderName: req.user!.email.split('@')[0],
        messageText: text,
      });

      res.status(201).json({
        success: true,
        message: 'Message sent',
        data: message,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const orderId = req.params.id;
      const messages = await chatService.getOrderMessages(orderId, req.user!.id, req.user!.role);
      res.status(200).json({
        success: true,
        data: messages,
      });
    } catch (error) {
      next(error);
    }
  }

  async adminGetAllChats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const chats = await chatService.getAllActiveChats();
      res.status(200).json({
        success: true,
        data: chats,
      });
    } catch (error) {
      next(error);
    }
  }

  async adminFlagMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const message = await chatService.flagMessage(req.params.messageId, req.user!.id, req.body.reason);
      res.status(200).json({
        success: true,
        message: 'Message flagged for review',
        data: message,
      });
    } catch (error) {
      next(error);
    }
  }

  async adminDeleteMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await chatService.deleteMessage(req.params.messageId, req.user!.id);
      res.status(200).json({
        success: true,
        message: 'Message deleted by administrator',
      });
    } catch (error) {
      next(error);
    }
  }
}

export const chatController = new ChatController();
