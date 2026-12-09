/**
 * Support Ticket Routes
 */
import { Router } from 'express';
import { supportController } from '../controllers/support.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { requirePermission } from '../middleware/permission.middleware.js';
import { validateRequest } from '../middleware/validation.middleware.js';
import { UserRole } from '../types/index.js';
import { createSupportTicketSchema } from '../validators/index.js';

const router = Router();

router.use(authMiddleware);

// User support tickets
router.post(
  '/tickets',
  validateRequest({ body: createSupportTicketSchema }),
  (req, res, next) => supportController.createTicket(req, res, next)
);

router.get('/tickets', (req, res, next) => supportController.getMyTickets(req, res, next));
router.get('/tickets/:id', (req, res, next) => supportController.getTicketById(req, res, next));
router.post('/tickets/:id/messages', (req, res, next) =>
  supportController.addMessage(req, res, next)
);

// Admin view all
router.get(
  '/admin/tickets',
  requireRole(UserRole.ADMIN),
  requirePermission('support.view'),
  (req, res, next) => supportController.getAllTickets(req, res, next)
);

export default router;
