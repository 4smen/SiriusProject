import { Router } from 'express';
import {
    getProjects,
    createProject,
    getProjectBoard,
    getMembers,
    addMember,
    removeMember
} from '../controllers/projectController';
import { authenticate, requireAdmin } from '../middleware/auth';

const router = Router();

router.get('/', authenticate, getProjects);
router.post('/', authenticate, requireAdmin, createProject);

router.get('/:id/board', authenticate, getProjectBoard);
router.get('/:id/members', authenticate, getMembers);
router.post('/:id/members', authenticate, requireAdmin, addMember);
router.delete('/:id/members/:userId', authenticate, requireAdmin, removeMember);

export default router;