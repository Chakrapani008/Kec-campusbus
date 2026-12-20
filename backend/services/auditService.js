import { AuditLog } from '../models/AuditLog.js';

export async function recordAudit({
  actor = null,
  actorRole = 'system',
  action,
  entityType,
  entityId = null,
  details = {},
  ipAddress = '',
}) {
  try {
    await AuditLog.create({
      actor,
      actorRole,
      action,
      entityType,
      entityId: entityId ? String(entityId) : null,
      details,
      ipAddress,
    });
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('[AuditLog Error]', err.message);
    }
  }
}
