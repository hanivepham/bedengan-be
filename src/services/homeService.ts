import { Request } from 'express';
import ConfigModel from '../models/ConfigModel';
import GroundModel from '../models/GroundModel';
import CatalogModel from '../models/CatalogModel';
import ReviewModel from '../models/ReviewModel';
import AiLogModel from '../models/AiLogModel';
import AuditLogModel from '../models/AuditLogModel';
import { formatImageUrl } from '../utils/responseHelper';
import { uploadToCloudinary } from '../utils/cloudinaryHelper';
import { isEmpty, validateLength } from '../utils/validator';
import { CreateReviewDTO } from '../types';

export class HomeServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const DEFAULT_GMAPS_CONFIG = {
  gmaps_rating: '4.6',
  gmaps_total_reviews: '6800',
  gmaps_place_url:
    'https://www.google.com/maps/place/Bumi+Perkemahan+Bedengan,+Selorejo/@-7.9396234,112.5285089,17z/data=!3m1!4b1!4m9!3m8!1s0x2e7883de82b88e3b:0xef56b8f39f00d6e0!5m2!4m1!1i2!8m2!3d-7.9396234!4d112.5310838!16s%2Fg%2F11b6xgzj_2'
};

/**
 * Helper: Format seluruh site_configs dengan URL gambar absolut & fallback aman Google Maps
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

  if (configs.gmaps_rating === undefined || configs.gmaps_rating === null || String(configs.gmaps_rating).trim() === '') {
    configs.gmaps_rating = DEFAULT_GMAPS_CONFIG.gmaps_rating;
  }
  if (
    configs.gmaps_total_reviews === undefined ||
    configs.gmaps_total_reviews === null ||
    String(configs.gmaps_total_reviews).trim() === ''
  ) {
    configs.gmaps_total_reviews = DEFAULT_GMAPS_CONFIG.gmaps_total_reviews;
  }
  if (
    configs.gmaps_place_url === undefined ||
    configs.gmaps_place_url === null ||
    String(configs.gmaps_place_url).trim() === ''
  ) {
    configs.gmaps_place_url = DEFAULT_GMAPS_CONFIG.gmaps_place_url;
  }

  return configs;
};

/**
 * Helper: Parse konfigurasi Google Maps menjadi objek numerik aman (tanpa NaN) untuk analytics
 */
const parseGoogleMapsAnalytics = (rawConfigs: Record<string, any>) => {
  const rawRating = rawConfigs?.gmaps_rating;
  const parsedRating = parseFloat(String(rawRating ?? ''));
  const rating = Number.isFinite(parsedRating) && parsedRating >= 0 && parsedRating <= 5 ? parsedRating : 4.6;

  const rawTotal = rawConfigs?.gmaps_total_reviews;
  const parsedTotal = parseInt(String(rawTotal ?? ''), 10);
  const total_reviews = Number.isFinite(parsedTotal) && parsedTotal >= 0 ? parsedTotal : 6800;

  const rawUrl = rawConfigs?.gmaps_place_url ? String(rawConfigs.gmaps_place_url).trim() : '';
  const place_url = rawUrl || DEFAULT_GMAPS_CONFIG.gmaps_place_url;

  return {
    rating,
    total_reviews,
    place_url
  };
};

export const homeService = {
  /**
   * Mengambil seluruh konfigurasi situs (termasuk fallback Google Maps rating)
   */
  getConfigs: async (req: Request | any) => {
    const rawConfigs = await ConfigModel.getAll();
    return formatSiteConfigs(req, rawConfigs);
  },

  /**
   * Mengambil data halaman beranda publik
   */
  getHomeData: async (req: Request | any) => {
    // 1. Ambil site_configs dengan fallback default aman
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
   * Mengambil data analitik siap-grafik untuk Dashboard Web Admin (AI, Rating Ulasan, Google Maps, & Audit Logs)
   */
  getAnalytics: async () => {
    const [aiSummary, topicDistribution, reviewDistribution, recentAuditLogs, gmapsConfigs] = await Promise.all([
      AiLogModel.getSummaryStats(),
      AiLogModel.getTopicDistribution(),
      ReviewModel.getRatingDistribution(),
      AuditLogModel.findRecent(20),
      ConfigModel.getByKeys(['gmaps_rating', 'gmaps_total_reviews', 'gmaps_place_url'])
    ]);

    return {
      ai_analytics: {
        ...aiSummary,
        topic_distribution: topicDistribution
      },
      review_distribution: reviewDistribution,
      google_maps: parseGoogleMapsAnalytics(gmapsConfigs),
      recent_audit_logs: recentAuditLogs
    };
  },

  /**
   * Menambahkan ulasan pengunjung baru
   */
  createReview: async (payload: CreateReviewDTO) => {
    const { visitor_name, rating, comment, visit_date } = payload;

    if (isEmpty(visitor_name) || isEmpty(rating) || isEmpty(comment)) {
      throw new HomeServiceError('Nama pengunjung, rating (1-5), dan komentar wajib diisi!', 400);
    }

    const nameCheck = validateLength(visitor_name, 100, 'Nama pengunjung');
    if (!nameCheck.isValid) throw new HomeServiceError(nameCheck.error || 'Nama pengunjung terlalu panjang.', 400);

    const parsedRating = parseInt(rating as string, 10);
    if (isNaN(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      throw new HomeServiceError('Rating harus berupa angka 1 sampai 5.', 400);
    }

    return ReviewModel.create({
      visitor_name: String(visitor_name).trim(),
      rating: parsedRating,
      comment: String(comment).trim(),
      visit_date: visit_date || 'Hari ini'
    });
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
   * Memperbarui banyak konfigurasi situs sekaligus (dengan validasi khusus key Google Maps)
   */
  updateConfigs: async (req: Request | any, updates: Record<string, any>) => {
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      throw new HomeServiceError('Payload konfigurasi tidak valid.', 400);
    }

    const sanitizedUpdates: Record<string, any> = { ...updates };

    // Validasi gmaps_rating (angka 0 s/d 5)
    if (Object.prototype.hasOwnProperty.call(updates, 'gmaps_rating')) {
      const rawRating = String(updates.gmaps_rating ?? '').trim();
      const parsedRating = Number(rawRating);
      if (rawRating === '' || !Number.isFinite(parsedRating) || parsedRating < 0 || parsedRating > 5) {
        throw new HomeServiceError('Nilai gmaps_rating harus berupa angka valid antara 0 sampai 5.', 400);
      }
      sanitizedUpdates.gmaps_rating = String(parsedRating);
    }

    // Validasi gmaps_total_reviews (angka bulat >= 0)
    if (Object.prototype.hasOwnProperty.call(updates, 'gmaps_total_reviews')) {
      const rawTotal = String(updates.gmaps_total_reviews ?? '').trim();
      const parsedTotal = Number(rawTotal);
      if (
        rawTotal === '' ||
        !Number.isFinite(parsedTotal) ||
        !Number.isInteger(parsedTotal) ||
        parsedTotal < 0
      ) {
        throw new HomeServiceError('Nilai gmaps_total_reviews harus berupa bilangan bulat >= 0.', 400);
      }
      sanitizedUpdates.gmaps_total_reviews = String(parsedTotal);
    }

    // Validasi gmaps_place_url (string URL http/https valid)
    if (Object.prototype.hasOwnProperty.call(updates, 'gmaps_place_url')) {
      const rawUrl = typeof updates.gmaps_place_url === 'string' ? updates.gmaps_place_url.trim() : '';
      if (!rawUrl) {
        throw new HomeServiceError('Nilai gmaps_place_url wajib berupa URL valid.', 400);
      }
      try {
        const parsedUrl = new URL(rawUrl);
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          throw new Error('Invalid protocol');
        }
      } catch {
        throw new HomeServiceError('Nilai gmaps_place_url harus berupa URL valid (diawali http:// atau https://).', 400);
      }
      sanitizedUpdates.gmaps_place_url = rawUrl;
    }

    const updatedConfigs = await ConfigModel.upsertMany(sanitizedUpdates);

    return formatSiteConfigs(req, updatedConfigs);
  },

  /**
   * Mengunggah gambar peta perkemahan atau evakuasi
   */
  uploadMapImage: async (req: Request | any, file: any, mapType?: string) => {
    if (!file) {
      throw new HomeServiceError('File gambar peta wajib diunggah!', 400);
    }

    const cloudRes = await uploadToCloudinary(file.buffer, 'bedengan/maps');
    const configKey = mapType === 'evacuation' ? 'evacuation_map_url' : 'overall_ground_map_url';

    await ConfigModel.upsert(configKey, cloudRes.secure_url);

    return {
      config_key: configKey,
      relative_path: cloudRes.secure_url,
      full_url: cloudRes.secure_url
    };
  }
};

export default homeService;

