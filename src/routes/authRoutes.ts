import { Router } from 'express';
import authController from '../controllers/authController';
import authMiddleware from '../middlewares/authMiddleware';
import { authLoginLimiter } from '../middlewares/rateLimitMiddleware';

const router = Router();

// Public (dilindungi rate limiter anti brute-force)
router.post('/login', authLoginLimiter, authController.login);

// Protected (Admin)
router.get('/me', authMiddleware, authController.getMe);
router.put('/profile', authMiddleware, authController.updateProfile);

export default router;
