import { Router } from 'express';
import homeController from '../controllers/homeController';
import authMiddleware, { authorizeRoles } from '../middlewares/authMiddleware';
import { handleUpload } from '../middlewares/uploadMiddleware';

const router = Router();

// Public route: GET /api/configs
router.get('/', homeController.getConfigs);

// Protected routes (Admin only): PUT/PATCH /api/configs & POST /api/configs/upload-map
router.put('/', authMiddleware, authorizeRoles('admin'), homeController.updateConfigs);
router.patch('/', authMiddleware, authorizeRoles('admin'), homeController.updateConfigs);
router.post('/upload-map', authMiddleware, handleUpload('map_image'), homeController.uploadMapImage);

export default router;
