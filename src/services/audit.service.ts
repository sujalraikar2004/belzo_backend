/**
 * Audit Logging Service - Immutable Activity Trails
 */
import { db, AuditLogRecord } from '../repositories/dataStore.js';
import { UserRole } from '../types/index.js';

export interface CreateAuditInput {
  actorId: string;
  actorRole: UserRole | string;
  action: string;
  entity: string;
  entityId: string;
  before?: any;
  after?: any;
  reason?: string;
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

export class AuditService {
  async log(input: CreateAuditInput): Promise<AuditLogRecord> {
    const id = db.generateId();
    const record: AuditLogRecord = {
      _id: id,
      id,
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId,
      before: input.before,
      after: input.after,
      reason: input.reason,
      requestId: input.requestId,
      ip: input.ip,
      userAgent: input.userAgent,
      timestamp: new Date().toISOString(),
    };

    db.auditLogs.set(id, record);
    console.log(`[Audit] ${input.action} on ${input.entity}:${input.entityId} by ${input.actorRole}:${input.actorId}`);
    return record;
  }

  async getLogs(page = 1, limit = 50, entity?: string) {
    let logs = Array.from(db.auditLogs.values());
    if (entity) {
      logs = logs.filter((l) => l.entity === entity);
    }
    logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const total = logs.length;
    const start = (page - 1) * limit;
    const paged = logs.slice(start, start + limit);

    return {
      logs: paged,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}

export const auditService = new AuditService();
