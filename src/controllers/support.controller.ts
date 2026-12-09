/**
 * Support Ticket Controller
 */
import { Request, Response, NextFunction } from 'express';
import { db, SupportTicketRecord } from '../repositories/dataStore.js';
import { SupportTicketStatus, TicketPriority, UserRole } from '../types/index.js';

export class SupportController {
  async createTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = db.generateId();
      const ticketNumber = `TICK-${Math.floor(10000 + Math.random() * 90000)}`;
      const now = new Date().toISOString();

      const ticket: SupportTicketRecord = {
        _id: id,
        id,
        ticketNumber,
        createdBy: req.user!.id,
        creatorName: req.user!.email.split('@')[0],
        userType: req.user!.role,
        orderId: req.body.orderId,
        category: req.body.category,
        priority: req.body.priority || TicketPriority.MEDIUM,
        subject: req.body.subject,
        status: SupportTicketStatus.OPEN,
        messages: [
          {
            id: db.generateId(),
            senderId: req.user!.id,
            senderRole: req.user!.role,
            senderName: req.user!.email.split('@')[0],
            text: req.body.message,
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      db.supportTickets.set(id, ticket);
      res.status(201).json({ success: true, message: 'Support ticket created', data: ticket });
    } catch (error) {
      next(error);
    }
  }

  async getMyTickets(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tickets = Array.from(db.supportTickets.values())
        .filter((t) => t.createdBy === req.user!.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      res.status(200).json({ success: true, data: tickets });
    } catch (error) {
      next(error);
    }
  }

  async getTicketById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticket = db.supportTickets.get(req.params.id);
      if (!ticket || (ticket.createdBy !== req.user!.id && req.user!.role !== UserRole.ADMIN)) {
        res.status(404).json({ success: false, message: 'Ticket not found' });
        return;
      }
      res.status(200).json({ success: true, data: ticket });
    } catch (error) {
      next(error);
    }
  }

  async addMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticket = db.supportTickets.get(req.params.id);
      if (!ticket || (ticket.createdBy !== req.user!.id && req.user!.role !== UserRole.ADMIN)) {
        res.status(404).json({ success: false, message: 'Ticket not found' });
        return;
      }

      if (typeof req.body.text !== 'string' || !req.body.text.trim() || req.body.text.length > 5000) {
        res.status(400).json({ success: false, message: 'Message must contain 1–5000 characters' });
        return;
      }
      const now = new Date().toISOString();
      const message = {
        id: db.generateId(),
        senderId: req.user!.id,
        senderRole: req.user!.role,
        senderName: req.user!.email.split('@')[0],
        text: req.body.text,
        createdAt: now,
      };

      ticket.messages.push(message);
      ticket.updatedAt = now;
      db.supportTickets.set(ticket.id, ticket);

      res.status(200).json({ success: true, message: 'Message added', data: ticket });
    } catch (error) {
      next(error);
    }
  }

  async getAllTickets(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tickets = Array.from(db.supportTickets.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      res.status(200).json({ success: true, data: tickets });
    } catch (error) {
      next(error);
    }
  }
}

export const supportController = new SupportController();
