import { Router } from 'express';
import { getProjects, createProject, getProjectBoard } from '../controllers/projectController';
import { authenticate, requireAdmin } from '../middleware/auth';

const router = Router();

router.get('/', authenticate, getProjects);
router.get('/:id/board', authenticate, getProjectBoard);
router.post('/', authenticate, requireAdmin, createProject);

export default router;