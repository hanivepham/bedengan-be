import dotenv from 'dotenv';
import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';

dotenv.config();

// Konfigurasi Kredensial Cloudinary dari Environment Variables (.env)
export const cloudinaryConfig = {
  cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  apiKey: process.env.CLOUDINARY_API_KEY || '',
  apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  cloudinaryUrl: process.env.CLOUDINARY_URL || ''
};

const MAX_UPLOAD_SIZE = parseInt(process.env.MAX_FILE_SIZE || String(5 * 1024 * 1024), 10) || 5 * 1024 * 1024;

// Konfigurasi penyimpanan sementara di memori (RAM) untuk dikirim ke Cloudinary
const storage = multer.memoryStorage();

// Filter jenis file (hanya gambar)
const fileFilter = (req: any, file: any, cb: any) => {
  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];

  if (allowedExtensions.includes(ext) && allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        'Format file tidak didukung. Hanya gambar dengan format .jpg, .jpeg, .png, atau .webp yang diperbolehkan!'
      ),
      false
    );
  }
};

export const upload = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_SIZE
  },
  fileFilter
});

// Middleware wrapper untuk menangani error multer secara ramah JSON
export const handleUpload = (fieldName: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const uploadSingle = upload.single(fieldName);
    uploadSingle(req, res, (err: any) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            status: 'error',
            message: 'Ukuran file terlalu besar! Maksimal ukuran file adalah 5MB.'
          });
        }
        return res.status(400).json({
          status: 'error',
          message: `Kesalahan unggah file: ${err.message}`
        });
      } else if (err) {
        return res.status(400).json({
          status: 'error',
          message: err.message
        });
      }
      // Jika tidak ada file diunggah atau unggah berhasil, lanjutkan ke controller
      next();
    });
  };
};

// Middleware wrapper untuk menangani upload multiple fields (misal 'image' dan 'item_images')
export const handleUploadFields = (fields: multer.Field[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const uploadFields = upload.fields(fields);
    uploadFields(req, res, (err: any) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            status: 'error',
            message: 'Ukuran file terlalu besar! Maksimal ukuran file adalah 5MB.'
          });
        }
        return res.status(400).json({
          status: 'error',
          message: `Kesalahan unggah file: ${err.message}`
        });
      } else if (err) {
        return res.status(400).json({
          status: 'error',
          message: err.message
        });
      }
      next();
    });
  };
};

export default {
  cloudinaryConfig,
  upload,
  handleUpload,
  handleUploadFields
};

