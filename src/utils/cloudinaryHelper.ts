import cloudinary, { isCloudinaryConfigured } from '../config/cloudinary';

const CLOUDINARY_UPLOAD_TIMEOUT_MS = 30000;

export interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
  bytes: number;
  format: string;
}

export type CloudinaryFileInput =
  | Buffer
  | string
  | Express.Multer.File
  | { buffer?: Buffer; path?: string };

/**
 * Mengekstrak Cloudinary public_id dari URL Cloudinary (secure_url)
 * Contoh: https://res.cloudinary.com/<cloud>/image/upload/v12345/bedengan/maps/abc.png -> bedengan/maps/abc
 */
export const extractCloudinaryPublicId = (url?: string | null): string | null => {
  if (!url || typeof url !== 'string' || !url.includes('res.cloudinary.com')) return null;
  const match = url.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+(?:\?.*)?$/);
  return match ? match[1] : null;
};

/**
 * Mengunggah buffer file (memoryStorage) atau objek Multer ke Cloudinary menggunakan upload_stream
 * Aman untuk ephemeral filesystem (Render/Railway/Vercel) karena tidak menulis ke disk lokal
 */
export const uploadToCloudinary = (
  fileInput: CloudinaryFileInput,
  folder: string = 'bedengan'
): Promise<CloudinaryUploadResult> => {
  return new Promise((resolve, reject) => {
    if (!isCloudinaryConfigured()) {
      return reject(
        new Error(
          'Konfigurasi Cloudinary belum lengkap di environment variables (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET atau CLOUDINARY_URL).'
        )
      );
    }

    const target: Buffer | string | undefined = Buffer.isBuffer(fileInput)
      ? fileInput
      : typeof fileInput === 'string'
        ? fileInput
        : fileInput && typeof fileInput === 'object'
          ? (Buffer.isBuffer(fileInput.buffer) ? fileInput.buffer : fileInput.path)
          : undefined;

    if (!target) {
      return reject(new Error('File tidak ditemukan untuk diunggah ke Cloudinary.'));
    }

    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`Timeout setelah ${CLOUDINARY_UPLOAD_TIMEOUT_MS / 1000} detik saat mengunggah gambar ke Cloudinary.`));
      }
    }, CLOUDINARY_UPLOAD_TIMEOUT_MS);

    const done = (err: any, result?: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err || !result) {
        return reject(err || new Error('Gagal mengunggah gambar ke Cloudinary.'));
      }
      resolve({
        secure_url: result.secure_url,
        public_id: result.public_id,
        bytes: result.bytes,
        format: result.format
      });
    };

    if (typeof target === 'string') {
      cloudinary.uploader.upload(
        target,
        {
          folder,
          resource_type: 'image'
        },
        done
      );
      return;
    }

    // Streaming langsung dari RAM Buffer (Multer memoryStorage) ke Cloudinary
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image'
      },
      done
    );

    uploadStream.end(target);
  });
};

/**
 * Menghapus file dari Cloudinary berdasarkan public_id
 */
export const deleteFromCloudinary = async (publicId: string): Promise<any> => {
  if (!publicId || !isCloudinaryConfigured()) return null;
  return cloudinary.uploader.destroy(publicId, {
    resource_type: 'image'
  });
};

export default {
  uploadToCloudinary,
  deleteFromCloudinary,
  extractCloudinaryPublicId
};
