import { Response, NextFunction } from 'express';
import AuditLogModel from '../models/AuditLogModel';
import { AuthRequest, AuditActorType } from '../types';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Mengekstrak entity_type dan entity_id secara heuristik dari URL endpoint
 * Contoh:
 * - /api/grounds/3       -> { entityType: 'grounds', entityId: '3' }
 * - /api/guides/rules/12 -> { entityType: 'rules', entityId: '12' }
 * - /api/catalogs        -> { entityType: 'catalogs', entityId: null }
 */
const parseEntityFromEndpoint = (cleanPath: string): { entityType: string | null; entityId: string | null } => {
  const segments = cleanPath.split('/').filter(Boolean);
  if (segments.length === 0) {
    return { entityType: null, entityId: null };
  }

  const startIdx = segments[0] === 'api' ? 1 : 0;
  const routeParts = segments.slice(startIdx);
  if (routeParts.length === 0) {
    return { entityType: null, entityId: null };
  }

  const lastSegment = routeParts[routeParts.length - 1];
  const isLikelyId = /^\d+$/.test(lastSegment) || (routeParts.length >= 2 && lastSegment.length <= 2);

  if (routeParts.length >= 3 && isLikelyId) {
    return {
      entityType: routeParts[1].slice(0, 50),
      entityId: lastSegment.slice(0, 50)
    };
  }

  if (routeParts.length >= 2 && isLikelyId) {
    return {
      entityType: routeParts[0].slice(0, 50),
      entityId: lastSegment.slice(0, 50)
    };
  }

  return {
    entityType: routeParts[0].slice(0, 50),
    entityId: null
  };
};

/**
 * Mengekstrak IP address client secara aman
 */
const extractClientIp = (req: AuthRequest): string | null => {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  const rawIp = req.ip || req.socket?.remoteAddress || null;
  return rawIp ? String(rawIp).slice(0, 64) : null;
};

/**
 * Middleware Audit & Observability (Non-Blocking)
 * Mencatat setiap request mutasi (POST, PUT, PATCH, DELETE) beserta latency_ms ke tabel audit_logs
 */
export const auditMiddleware = (req: AuthRequest, res: Response, next: NextFunction) => {
  const method = req.method.toUpperCase();
  if (!MUTATION_METHODS.has(method)) {
    return next();
  }

  const startTime = Date.now();

  res.on('finish', () => {
    const latencyMs = Math.max(0, Date.now() - startTime);
    const cleanPath = (req.originalUrl || req.url || '/').split('?')[0].slice(0, 255);
    const { entityType, entityId } = parseEntityFromEndpoint(cleanPath);
    const adminId = req.admin?.id ?? null;
    const actorType: AuditActorType = req.admin ? 'admin' : 'public';
    const action = `${method} ${cleanPath}`.slice(0, 100);
    const ipAddress = extractClientIp(req);

    // Eksekusi asinkron non-blocking agar tidak pernah mengganggu respons API utama
    void (async () => {
      try {
        await AuditLogModel.create({
          admin_id: adminId,
          actor_type: actorType,
          action,
          entity_type: entityType,
          entity_id: entityId,
          http_method: method,
          endpoint: cleanPath,
          status_code: res.statusCode,
          ip_address: ipAddress,
          latency_ms: latencyMs
        });
      } catch (err: any) {
        console.warn('[AuditMiddleware Warning] Gagal menyimpan audit_logs:', err?.message || err);
      }
    })();
  });

  next();
};

export default auditMiddleware;
