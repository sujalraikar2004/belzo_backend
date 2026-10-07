/**
 * Order Chat Routes
 * Real-time messaging between Customer and Delivery Partner with Admin Moderation
 */
import { Router } from 'express';
import { chatController } from '../controllers/chat.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { UserRole } from '../types/index.js';

const router = Router();

router.use(authMiddleware);

// Order Conversation
router.post('/orders/:id/chat', (req, res, next) => chatController.sendMessage(req, res, next));
router.get('/orders/:id/chat', (req, res, next) => chatController.getMessages(req, res, next));

// Admin Moderation & Oversight
router.get('/admin/chats', requireRole(UserRole.ADMIN), (req, res, next) =>
  chatController.adminGetAllChats(req, res, next)
);

router.post('/admin/chat/messages/:messageId/flag', requireRole(UserRole.ADMIN), (req, res, next) =>
  chatController.adminFlagMessage(req, res, next)
);

router.delete('/admin/chat/messages/:messageId', requireRole(UserRole.ADMIN), (req, res, next) =>
  chatController.adminDeleteMessage(req, res, next)
);

export default router;
