import { Router } from 'express';
import homeController from '../controllers/homeController';
import authMiddleware, { authorizeRoles } from '../middlewares/authMiddleware';
import { handleUpload } from '../middlewares/uploadMiddleware';
import { publicSubmissionLimiter } from '../middlewares/rateLimitMiddleware';

const router = Router();

// Public routes
router.get('/', homeController.getHomeData);
router.get('/configs', homeController.getConfigs);
router.post('/reviews', publicSubmissionLimiter, homeController.createReview);

// Protected routes (Admin only)
router.get('/dashboard', authMiddleware, homeController.getDashboardStats);
router.get('/analytics', authMiddleware, authorizeRoles('admin'), homeController.getAnalytics);
router.delete('/reviews/:id', authMiddleware, authorizeRoles('admin'), homeController.deleteReview);
router.put('/configs', authMiddleware, authorizeRoles('admin'), homeController.updateConfigs);
router.patch('/configs', authMiddleware, authorizeRoles('admin'), homeController.updateConfigs);
router.post('/configs/upload-map', authMiddleware, handleUpload('map_image'), homeController.uploadMapImage);

export default router;

