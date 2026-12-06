import { Request } from 'express';
import GroundModel from '../models/GroundModel';
import ConfigModel from '../models/ConfigModel';
import CloudImageModel from '../models/CloudImageModel';
import { formatImageUrl } from '../utils/responseHelper';
import {
  uploadToCloudinary,
  deleteFromCloudinary,
  extractCloudinaryPublicId,
  CloudinaryUploadResult
} from '../utils/cloudinaryHelper';
import { isEmpty, validateEnum, validateLength } from '../utils/validator';
import { CreateGroundDTO, UpdateGroundDTO, GroundEntity } from '../types';

export class GroundServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * Helper: Parsing nilai is_active dengan dukungan fallback key `status` ('active' / 'inactive')
 */
const parseGroundActiveStatus = (
  isActiveInput: boolean | number | string | undefined,
  statusInput: string | undefined,
  defaultValue: number
): number => {
  if (isActiveInput !== undefined) {
    const normalized = String(isActiveInput).trim().toLowerCase();
    if (
      isActiveInput === false ||
      isActiveInput === 0 ||
      normalized === 'false' ||
      normalized === '0' ||
      normalized === 'inactive'
    ) {
      return 0;
    }
    return 1;
  }

  if (statusInput !== undefined) {
    const normalizedStatus = String(statusInput).trim().toLowerCase();
    if (normalizedStatus === 'inactive' || normalizedStatus === 'false' || normalizedStatus === '0') {
      return 0;
    }
    if (normalizedStatus === 'active' || normalizedStatus === 'true' || normalizedStatus === '1') {
      return 1;
    }
  }

  return defaultValue;
};

/**
 * Helper: Format output ground item dengan URL Cloudinary/lokal dan specs objek
 */
export const formatGroundItem = (req: Request | any, g: any): GroundEntity | null => {
  if (!g) return null;
  const fullImageUrl = formatImageUrl(req, g.image_url || g.file_url);
  return {
    ...g,
    is_active: Boolean(g.is_active),
    image_url: fullImageUrl,
    specs: {
      area_size: g.area_size || '',
      terrain_feature: g.terrain_feature || '',
      nearby_facility: g.nearby_facility || '',
      toilet_distance: g.toilet_distance || ''
    }
  };
};

export const groundService = {
  /**
   * Mengambil semua daftar ground beserta peta & etika
   */
  getAllGrounds: async (req: Request | any) => {
    const configs = await ConfigModel.getByKeys([
      'overall_ground_map_url',
      'etiquette_title',
      'etiquette_description'
    ]);

    const grounds = await GroundModel.findAll();
    const formattedGrounds = grounds.map((g: any) => formatGroundItem(req, g));

    return {
      overall_ground_map_url: formatImageUrl(
        req,
        configs.overall_ground_map_url || process.env.DEFAULT_GROUND_MAP_URL || null
      ),
      etiquette_summary: {
        title: configs.etiquette_title || 'Etika Berkemah di Bedengan',
        description: configs.etiquette_description || 'Mohon jaga kelestarian alam hutan pinus Bedengan. Bawa kantong sampah sendiri, hindari membuat perapian liar di akar pohon pinus, dan hormati ketenangan sesama camper setelah pukul 22.00 WIB.'
      },
      grounds: formattedGrounds
    };
  },

  /**
   * Mengambil detail satu ground berdasarkan kode atau ID
   */
  getGroundDetail: async (req: Request | any, code: string) => {
    const g = await GroundModel.findByCodeOrId(code);
    if (!g) {
      throw new GroundServiceError(`Ground dengan kode atau ID '${code}' tidak ditemukan.`, 404);
    }
    return formatGroundItem(req, g);
  },

  /**
   * Menambahkan zona ground baru
   */
  createGround: async (req: Request | any, payload: CreateGroundDTO, file?: any) => {
    const {
      code,
      name,
      capacity_badge,
      capacity,
      description,
      area_size,
      terrain_feature,
      nearby_facility,
      toilet_distance,
      highlight_text,
      highlight_theme,
      is_active,
      status
    } = payload;

    // Fallback FormData dari bedengan-adminnext: capacity -> capacity_badge
    const resolvedCapacityBadge = capacity_badge !== undefined ? capacity_badge : capacity;

    if (isEmpty(code) || isEmpty(name) || isEmpty(resolvedCapacityBadge)) {
      throw new GroundServiceError('Field code, name, dan capacity_badge wajib diisi!', 400);
    }

    const cleanCode = String(code).trim().toUpperCase();
    const codeRegex = /^[A-Za-z0-9]{1,2}$/;
    if (!codeRegex.test(cleanCode)) {
      throw new GroundServiceError('Kode ground wajib 1 s/d 2 karakter alfanumerik (contoh: A, B, M, 01)!', 400);
    }

    // Periksa duplikasi kode
    const existing = await GroundModel.findByCode(cleanCode);
    if (existing) {
      throw new GroundServiceError(`Kode ground '${cleanCode}' sudah digunakan!`, 400);
    }

    // Validasi tema
    let theme = 'green';
    if (!isEmpty(highlight_theme)) {
      const themeVal = validateEnum(highlight_theme, ['green', 'blue', 'orange', 'teal', 'purple'], 'Highlight Theme');
      if (!themeVal.isValid) throw new GroundServiceError(themeVal.error || 'Highlight Theme tidak valid', 400);
      theme = themeVal.value;
    }

    // Validasi panjang
    const nameCheck = validateLength(name, 50, 'Nama ground');
    if (!nameCheck.isValid) throw new GroundServiceError(nameCheck.error || 'Nama ground terlalu panjang.', 400);

    const capCheck = validateLength(resolvedCapacityBadge, 100, 'Kapasitas badge');
    if (!capCheck.isValid) throw new GroundServiceError(capCheck.error || 'Kapasitas badge terlalu panjang.', 400);

    let imageUrl: string | null = null;
    let cloudRes: CloudinaryUploadResult | null = null;
    if (file) {
      cloudRes = await uploadToCloudinary(file.buffer, 'bedengan/grounds');
      imageUrl = cloudRes.secure_url;
    } else if (payload.image_url && typeof payload.image_url === 'string') {
      imageUrl = payload.image_url;
    }

    let newGround: any;
    try {
      newGround = await GroundModel.create({
        code: cleanCode,
        name: String(name).trim(),
        capacity_badge: String(resolvedCapacityBadge).trim(),
        description: description || '',
        area_size: area_size || '',
        terrain_feature: terrain_feature || '',
        nearby_facility: nearby_facility || '',
        toilet_distance: toilet_distance || '',
        highlight_text: highlight_text || '',
        highlight_theme: theme,
        image_url: imageUrl,
        is_active: parseGroundActiveStatus(is_active, status, 1)
      });

      if (cloudRes && newGround?.id) {
        await CloudImageModel.create({
          file_key: cloudRes.public_id,
          file_url: cloudRes.secure_url,
          ground_id: newGround.id,
          uploader_id: req.admin?.id || null,
          file_size: cloudRes.bytes || file?.size || null,
          mime_type: file?.mimetype || null
        });
      }
    } catch (dbErr) {
      if (cloudRes?.public_id) {
        await deleteFromCloudinary(cloudRes.public_id).catch((err) =>
          console.error('[Cloudinary Rollback Create Ground Error]', err)
        );
      }
      throw dbErr;
    }

    return formatGroundItem(req, newGround);
  },

  /**
   * Memperbarui data ground
   */
  updateGround: async (req: Request | any, id: number | string, payload: UpdateGroundDTO, file?: any) => {
    const oldGround = await GroundModel.findById(id);
    if (!oldGround) {
      throw new GroundServiceError('Ground tidak ditemukan.', 404);
    }

    let cleanCode = oldGround.code;
    if (payload.code !== undefined) {
      cleanCode = String(payload.code).trim().toUpperCase();
      const codeRegex = /^[A-Za-z0-9]{1,2}$/;
      if (!codeRegex.test(cleanCode)) {
        throw new GroundServiceError('Kode ground wajib 1 s/d 2 karakter alfanumerik!', 400);
      }
      if (cleanCode !== oldGround.code) {
        const existing = await GroundModel.findByCode(cleanCode);
        if (existing) {
          throw new GroundServiceError(`Kode ground '${cleanCode}' sudah digunakan!`, 400);
        }
      }
    }

    let theme = oldGround.highlight_theme;
    if (payload.highlight_theme !== undefined) {
      const themeVal = validateEnum(payload.highlight_theme, ['green', 'blue', 'orange', 'teal', 'purple'], 'Highlight Theme');
      if (!themeVal.isValid) throw new GroundServiceError(themeVal.error || 'Tema highlight tidak valid.', 400);
      theme = themeVal.value;
    }

    if (payload.name !== undefined) {
      if (isEmpty(payload.name)) throw new GroundServiceError('Nama tidak boleh kosong!', 400);
      const nameCheck = validateLength(payload.name, 50, 'Nama ground');
      if (!nameCheck.isValid) throw new GroundServiceError(nameCheck.error || 'Nama ground terlalu panjang.', 400);
    }

    // Fallback FormData dari bedengan-adminnext: capacity -> capacity_badge
    const incomingCapacityBadge =
      payload.capacity_badge !== undefined ? payload.capacity_badge : payload.capacity;

    if (incomingCapacityBadge !== undefined) {
      if (isEmpty(incomingCapacityBadge)) throw new GroundServiceError('Kapasitas badge tidak boleh kosong!', 400);
      const capCheck = validateLength(incomingCapacityBadge, 100, 'Kapasitas badge');
      if (!capCheck.isValid) throw new GroundServiceError(capCheck.error || 'Kapasitas badge terlalu panjang.', 400);
    }

    let imageUrl = oldGround.image_url;
    let cloudRes: CloudinaryUploadResult | null = null;
    const oldImages = file ? await CloudImageModel.getByGroundId(id) : [];

    // 1. Upload gambar baru ke Cloudinary DULU sebelum menghapus aset lama (anti dead-link jika upload gagal)
    if (file) {
      cloudRes = await uploadToCloudinary(file.buffer, 'bedengan/grounds');
      imageUrl = cloudRes.secure_url;
    } else if (payload.image_url !== undefined) {
      imageUrl = payload.image_url;
    }

    // Fallback FormData dari bedengan-adminnext: status ('active'/'inactive') -> is_active (1/0)
    const isActive = parseGroundActiveStatus(
      payload.is_active,
      payload.status,
      oldGround.is_active ? 1 : 0
    );

    // 2. Simpan perubahan ke database (rollback Cloudinary baru jika DB gagal)
    let updatedGround: any;
    try {
      updatedGround = await GroundModel.update(id, {
        code: cleanCode,
        name: payload.name !== undefined ? String(payload.name).trim() : oldGround.name,
        capacity_badge: incomingCapacityBadge !== undefined ? String(incomingCapacityBadge).trim() : oldGround.capacity_badge,
        description: payload.description !== undefined ? payload.description : oldGround.description,
        area_size: payload.area_size !== undefined ? payload.area_size : oldGround.area_size,
        terrain_feature: payload.terrain_feature !== undefined ? payload.terrain_feature : oldGround.terrain_feature,
        nearby_facility: payload.nearby_facility !== undefined ? payload.nearby_facility : oldGround.nearby_facility,
        toilet_distance: payload.toilet_distance !== undefined ? payload.toilet_distance : oldGround.toilet_distance,
        highlight_text: payload.highlight_text !== undefined ? payload.highlight_text : oldGround.highlight_text,
        highlight_theme: theme,
        image_url: imageUrl,
        is_active: isActive
      });

      if (cloudRes) {
        await CloudImageModel.deleteByGroundId(id);
        await CloudImageModel.create({
          file_key: cloudRes.public_id,
          file_url: cloudRes.secure_url,
          ground_id: id,
          uploader_id: req.admin?.id || null,
          file_size: cloudRes.bytes || file?.size || null,
          mime_type: file?.mimetype || null
        });
      }
    } catch (dbErr) {
      if (cloudRes?.public_id) {
        await deleteFromCloudinary(cloudRes.public_id).catch((err) =>
          console.error('[Cloudinary Rollback Update Ground Error]', err)
        );
      }
      throw dbErr;
    }

    // 3. Hapus aset Cloudinary lama setelah upload baru & update DB berhasil
    if (cloudRes) {
      const keysToDelete = new Set<string>();
      for (const img of oldImages) {
        if (img.file_key && img.file_key !== cloudRes.public_id) {
          keysToDelete.add(img.file_key);
        }
      }
      const fallbackOldKey = extractCloudinaryPublicId(oldGround.image_url);
      if (fallbackOldKey && fallbackOldKey !== cloudRes.public_id) {
        keysToDelete.add(fallbackOldKey);
      }
      for (const publicId of keysToDelete) {
        await deleteFromCloudinary(publicId).catch((err) =>
          console.error('[Cloudinary Delete Old Ground Error]', err)
        );
      }
    }

    return formatGroundItem(req, updatedGround);
  },

  /**
   * Menghapus zona ground beserta seluruh aset gambar Cloudinary terkait
   */
  deleteGround: async (id: number | string) => {
    const oldGround = await GroundModel.findById(id);
    if (!oldGround) {
      throw new GroundServiceError('Ground tidak ditemukan.', 404);
    }

    const oldImages = await CloudImageModel.getByGroundId(id);
    const keysToDelete = new Set<string>();
    for (const img of oldImages) {
      if (img.file_key) keysToDelete.add(img.file_key);
    }
    const fallbackKey = extractCloudinaryPublicId(oldGround.image_url);
    if (fallbackKey) keysToDelete.add(fallbackKey);

    for (const publicId of keysToDelete) {
      await deleteFromCloudinary(publicId).catch((err) =>
        console.error('[Cloudinary Delete Ground Error]', err)
      );
    }
    await CloudImageModel.deleteByGroundId(id);

    await GroundModel.delete(id);
    return oldGround;
  }
};

export default groundService;

