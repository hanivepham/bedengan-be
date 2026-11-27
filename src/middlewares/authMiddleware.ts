import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import AdminModel from '../models/AdminModel';
import { errorResponse } from '../utils/responseHelper';
import { AuthRequest } from '../types';

/**
 * Middleware untuk verifikasi token JWT admin
 * Menggunakan AdminModel (DAL) tanpa query SQL langsung
 */
export const authMiddleware = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return errorResponse(res, 'Akses ditolak. Token otentikasi tidak ditemukan.', 401);
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return errorResponse(res, 'Akses ditolak. Format token tidak valid.', 401);
    }

    const envSecret = process.env.JWT_SECRET;
    if (process.env.NODE_ENV === 'production' && (!envSecret || !envSecret.trim())) {
      return errorResponse(
        res,
        'Konfigurasi keamanan server tidak lengkap: JWT_SECRET wajib disetel pada mode produksi.',
        500
      );
    }

    const jwtSecret = envSecret && envSecret.trim() ? envSecret.trim() : 'secret';
    let decoded: any;

    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch (err) {
      return errorResponse(res, 'Sesi tidak valid atau token telah kedaluwarsa. Silakan login kembali.', 401);
    }

    const admin = await AdminModel.findById(decoded.id);

    if (!admin) {
      return errorResponse(res, 'Akun admin tidak ditemukan atau telah dinonaktifkan.', 401);
    }

    req.admin = {
      ...admin,
      role: admin.role || decoded.role || 'admin'
    };
    next();
  } catch (error: any) {
    return errorResponse(res, 'Terjadi kesalahan pada verifikasi autentikasi.', 500, error.message);
  }
};

/**
 * Middleware RBAC untuk membatasi akses berdasarkan peran (role) admin
 */
export const authorizeRoles = (...allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.admin) {
      return errorResponse(res, 'Akses ditolak. Pengguna belum terautentikasi.', 401);
    }

    const currentRole = String(req.admin.role || '').toLowerCase();
    const normalizedAllowed = allowedRoles.map((r) => r.toLowerCase());

    if (!normalizedAllowed.includes(currentRole)) {
      return errorResponse(
        res,
        `Akses ditolak (Forbidden). Peran '${req.admin.role || 'unknown'}' tidak memiliki izin untuk aksi ini.`,
        403
      );
    }

    next();
  };
};

export default authMiddleware;
