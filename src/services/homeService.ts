import { Request } from 'express';
import ConfigModel from '../models/ConfigModel';
import GroundModel from '../models/GroundModel';
import CatalogModel from '../models/CatalogModel';
import ReviewModel from '../models/ReviewModel';
import AiLogModel from '../models/AiLogModel';
import AuditLogModel from '../models/AuditLogModel';
import { formatImageUrl } from '../utils/responseHelper';
import {
  uploadToCloudinary,
  deleteFromCloudinary,
  extractCloudinaryPublicId
} from '../utils/cloudinaryHelper';

export class HomeServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * Helper: Format seluruh site_configs dengan URL gambar absolut
 */
const formatSiteConfigs = (req: Request | any, rawConfigs: Record<string, any>) => {
  const configs: Record<string, any> = {};
  Object.entries(rawConfigs || {}).forEach(([key, val]) => {
    let formattedVal = val;
    if (key.includes('map_url') || key.includes('image')) {
      formattedVal = formatImageUrl(req, val as string);
    }
    configs[key] = formattedVal;
  });

  return configs;
};

export const homeService = {
  /**
   * Mengambil seluruh konfigurasi situs
   */
  getConfigs: async (req: Request | any) => {
    const rawConfigs = await ConfigModel.getAll();
    return formatSiteConfigs(req, rawConfigs);
  },

  /**
   * Mengambil data halaman beranda publik
   */
  getHomeData: async (req: Request | any) => {
    // 1. Ambil site_configs
    const rawConfigs = await ConfigModel.getAll();
    const configs = formatSiteConfigs(req, rawConfigs);

    // 2. Ringkasan Statistik
    const totalGrounds = await GroundModel.countActive();
    const totalRentals = await CatalogModel.countByCategoryAndStatus('rental', 'approved');
    const totalWarungs = await CatalogModel.countByCategoryAndStatus('warung', 'approved');
    const totalPhotographers = await CatalogModel.countByCategoryAndStatus('photographer', 'approved');
    const totalPending = await CatalogModel.countPending();

    // 3. Ulasan Pengunjung
    const reviews = await ReviewModel.findPublished(10);

    return {
      about_bedengan: configs.about_bedengan || 'Bumi Perkemahan Bedengan, Dau, Kabupaten Malang.',
      location: {
        latitude: parseFloat(configs.location_lat || '-7.9396234'),
        longitude: parseFloat(configs.location_lng || '112.5310838'),
        address: 'Jl. Raya Selorejo, Dusun Selokerto, Selorejo, Kec. Dau, Kabupaten Malang, Jawa Timur 65151'
      },
      fees: {
        camping_fee: configs.camping_fee || 'Rp 25.000 / orang / malam',
        park_fee: configs.park_fee || 'Motor: Rp 5.000 | Mobil: Rp 10.000'
      },
      summary: {
        total_grounds: totalGrounds,
        total_rentals: totalRentals,
        total_warungs: totalWarungs,
        total_photographers: totalPhotographers,
        pending_applications: totalPending
      },
      reviews,
      configs
    };
  },

  /**
   * Mengambil data statistik dashboard admin
   */
  getDashboardStats: async () => {
    const totalGrounds = await GroundModel.countAll();
    const totalRentals = await CatalogModel.countByCategoryAndStatus('rental', 'approved');
    const totalWarungs = await CatalogModel.countByCategoryAndStatus('warung', 'approved');
    const totalPhotographers = await CatalogModel.countByCategoryAndStatus('photographer', 'approved');

    const pendingRows = await CatalogModel.findPending(10);
    const recentActivities = await CatalogModel.findRecentActivities(5);

    return {
      total_warung: totalWarungs,
      total_rental: totalRentals,
      total_photographer: totalPhotographers,
      total_grounds: totalGrounds,
      pending_count: pendingRows.length,
      pending_registrations: pendingRows,
      recent_activities: recentActivities
    };
  },

  /**
   * Mengambil data analitik siap-grafik untuk Dashboard Web Admin (AI, Rating Ulasan, & Audit Logs)
   */
  getAnalytics: async () => {
    const [aiSummary, topicDistribution, reviewDistribution, recentAuditLogs] = await Promise.all([
      AiLogModel.getSummaryStats(),
      AiLogModel.getTopicDistribution(),
      ReviewModel.getRatingDistribution(),
      AuditLogModel.findRecent(20)
    ]);

    return {
      ai_analytics: {
        ...aiSummary,
        topic_distribution: topicDistribution
      },
      review_distribution: reviewDistribution,
      recent_audit_logs: recentAuditLogs
    };
  },

  /**
   * Menghapus ulasan pengunjung
   */
  deleteReview: async (id: number | string) => {
    const existing = await ReviewModel.findById(id);
    if (!existing) {
      throw new HomeServiceError('Ulasan tidak ditemukan.', 404);
    }

    await ReviewModel.delete(id);
    return existing;
  },

  /**
   * Memperbarui banyak konfigurasi situs sekaligus
   */
  updateConfigs: async (req: Request | any, updates: Record<string, any>) => {
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      throw new HomeServiceError('Payload konfigurasi tidak valid.', 400);
    }

    const updatedConfigs = await ConfigModel.upsertMany(updates);

    return formatSiteConfigs(req, updatedConfigs);
  },

  /**
   * Mengunggah gambar peta perkemahan atau evakuasi ke Cloudinary (beserta pembersihan aset peta lama)
   */
  uploadMapImage: async (req: Request | any, file: any, mapType?: string) => {
    if (!file) {
      throw new HomeServiceError('File gambar peta wajib diunggah!', 400);
    }

    const configKey = mapType === 'evacuation' ? 'evacuation_map_url' : 'overall_ground_map_url';
    const existingConfigs = await ConfigModel.getByKeys([configKey]);
    const oldMapUrl = existingConfigs[configKey] as string | undefined;

    // 1. Upload gambar peta baru ke Cloudinary terlebih dahulu
    const cloudRes = await uploadToCloudinary(file.buffer, 'bedengan/maps');

    // 2. Simpan secure_url baru ke site_configs (rollback Cloudinary jika DB gagal)
    try {
      await ConfigModel.upsert(configKey, cloudRes.secure_url);
    } catch (dbErr) {
      await deleteFromCloudinary(cloudRes.public_id).catch((err) =>
        console.error('[Cloudinary Rollback Map Error]', err)
      );
      throw dbErr;
    }

    // 3. Hapus aset peta lama di Cloudinary setelah data baru sukses tersimpan
    const oldPublicId = extractCloudinaryPublicId(oldMapUrl);
    if (oldPublicId && oldPublicId !== cloudRes.public_id) {
      await deleteFromCloudinary(oldPublicId).catch((err) =>
        console.error('[Cloudinary Delete Old Map Error]', err)
      );
    }

    return {
      config_key: configKey,
      public_id: cloudRes.public_id,
      relative_path: cloudRes.secure_url,
      full_url: cloudRes.secure_url
    };
  }
};

export default homeService;
