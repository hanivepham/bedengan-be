import { Router } from 'express';
import catalogController from '../controllers/catalogController';
import authMiddleware, { authorizeRoles } from '../middlewares/authMiddleware';
import { handleUploadFields } from '../middlewares/uploadMiddleware';
import { publicSubmissionLimiter } from '../middlewares/rateLimitMiddleware';

const router = Router();

// Konfigurasi upload multiple fields untuk banner utama & item_images
const catalogUpload = handleUploadFields([
  { name: 'image', maxCount: 1 },
  { name: 'item_images', maxCount: 20 }
]);

// Public routes
router.get('/', catalogController.getAllCatalogs);
router.get('/:id', catalogController.getCatalogDetail);

// Pengajuan publik (dilindungi rate limiter anti spam)
router.post('/apply', publicSubmissionLimiter, catalogUpload, catalogController.createCatalog);

// Protected routes (Admin only)
router.post('/', authMiddleware, catalogUpload, catalogController.createCatalog);
router.put('/:id', authMiddleware, catalogUpload, catalogController.updateCatalog);
router.delete(
  '/registrations/:id',
  authMiddleware,
  authorizeRoles('admin'),
  catalogController.deleteRegistration
);
router.delete(
  '/apply/:id',
  authMiddleware,
  authorizeRoles('admin'),
  catalogController.deleteRegistration
);
router.delete('/:id', authMiddleware, authorizeRoles('admin'), catalogController.deleteCatalog);

export default router;
