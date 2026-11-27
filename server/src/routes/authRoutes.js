import { Router } from 'express';
import { register, login, getMe, setLang } from '../controllers/authController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticateToken, getMe);
router.patch('/lang', authenticateToken, setLang);

export default router;
