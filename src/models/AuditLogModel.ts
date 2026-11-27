import pool from '../config/db';
import { CreateAuditLogDTO } from '../types';

/**
 * Data Access Layer (DAL) untuk Tabel audit_logs (Kategori 5 — Audit & Observability)
 */
export const AuditLogModel = {
  /**
   * Menyimpan entri log audit aktivitas mutasi API
   */
  create: async (data: CreateAuditLogDTO) => {
    const [result]: any = await pool.query(
      `INSERT INTO audit_logs (
        admin_id,
        actor_type,
        action,
        entity_type,
        entity_id,
        http_method,
        endpoint,
        status_code,
        ip_address,
        latency_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.admin_id ?? null,
        data.actor_type || 'public',
        data.action,
        data.entity_type ?? null,
        data.entity_id ?? null,
        data.http_method,
        data.endpoint,
        data.status_code,
        data.ip_address ?? null,
        data.latency_ms ?? 0
      ]
    );
    return result.insertId;
  },

  /**
   * Mengambil riwayat audit terbaru dengan LEFT JOIN admins (tanpa mengekspos password_hash)
   */
  findRecent: async (limit: number = 20) => {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
    const [rows]: any = await pool.query(
      `SELECT
        al.id,
        al.admin_id,
        al.actor_type,
        al.action,
        al.entity_type,
        al.entity_id,
        al.http_method,
        al.endpoint,
        al.status_code,
        al.ip_address,
        al.latency_ms,
        al.created_at,
        a.name AS admin_name,
        a.role AS admin_role
       FROM audit_logs al
       LEFT JOIN admins a ON al.admin_id = a.id
       ORDER BY al.created_at DESC
       LIMIT ?`,
      [safeLimit]
    );
    return rows;
  }
};

export default AuditLogModel;
