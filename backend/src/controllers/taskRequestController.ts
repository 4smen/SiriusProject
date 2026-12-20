import { Request, Response } from 'express';
import { db } from '../db';
import { canViewProject, currentUser, parseId } from '../access';

const REQUEST_SELECT = `
    SELECT t.*, u.username, u.email AS "userEmail", p.name AS "projectName"
    FROM tasks t
    JOIN users u ON t."userId" = u.id
    LEFT JOIN projects p ON t."projectId" = p.id
`;

export const createTaskRequest = async (req: Request, res: Response) => {
    try {
        const user = currentUser(req);
        const { projectId, title, description, deadline } = req.body;

        if (!title || !description) {
            return res.status(400).json({ error: 'название и описание обязательны' });
        }

        const parsedProjectId = parseId(projectId);
        if (!parsedProjectId) {
            return res.status(400).json({ error: 'выберите проект' });
        }
        if (!(await canViewProject(user, parsedProjectId))) {
            return res.status(403).json({ error: 'вы не состоите в этом проекте' });
        }
        if (deadline && isNaN(Date.parse(deadline))) {
            return res.status(400).json({ error: 'некорректная дата' });
        }

        const result = await db.run(
            `INSERT INTO tasks ("userId", "projectId", title, description, deadline, status)
             VALUES (?, ?, ?, ?, ?, 'pending')`,
            [user.id, parsedProjectId, title, description, deadline || null]
        );

        const request = await db.get(`${REQUEST_SELECT} WHERE t.id = ?`, [result.lastID]);
        res.status(201).json(request);
    } catch (error) {
        console.error('ошибка создания запроса:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const getPendingRequests = async (req: Request, res: Response) => {
    try {
        const admin = currentUser(req);
        const requests = await db.all(`
            SELECT t.*, u.username, u.email AS "userEmail", p.name AS "projectName"
            FROM tasks t
            JOIN users u    ON t."userId" = u.id
            JOIN projects p ON t."projectId" = p.id
            WHERE t.status = 'pending' AND p."createdBy" = ?
            ORDER BY t."createdAt" DESC
        `, [admin.id]);
        res.json(requests);
    } catch (error) {
        console.error('ошибка получения запросов:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

const findReviewable = async (adminId: number, taskId: number) => {
    const task = await db.get(
        `SELECT t.*, p."createdBy" AS "projectOwner"
         FROM tasks t
         LEFT JOIN projects p ON p.id = t."projectId"
         WHERE t.id = ?`,
        [taskId]
    );
    if (!task || task.projectOwner !== adminId) return { error: { code: 404, message: 'запрос не найден' } };
    if (task.status !== 'pending') return { error: { code: 409, message: 'запрос уже рассмотрен' } };
    return { task };
};

export const approveRequest = async (req: Request, res: Response) => {
    try {
        const admin = currentUser(req);
        const taskId = parseId(req.params.id);
        if (!taskId) return res.status(400).json({ error: 'некорректный id' });
        const { deadline } = req.body;

        const found = await findReviewable(admin.id, taskId);
        if (found.error) return res.status(found.error.code).json({ error: found.error.message });
        const task = found.task;

        if (deadline && isNaN(Date.parse(deadline))) {
            return res.status(400).json({ error: 'некорректная дата' });
        }

        const now = new Date().toISOString();
        const taskDeadline = deadline || task.deadline;

        await db.run(
            `UPDATE tasks
             SET status = 'in_progress', deadline = ?, "reviewedAt" = ?, "reviewedBy" = ?, "updatedAt" = ?
             WHERE id = ?`,
            [taskDeadline, now, admin.id, now, taskId]
        );

        const updatedTask = await db.get(`${REQUEST_SELECT} WHERE t.id = ?`, [taskId]);
        res.json({ message: 'запрос утверждён', task: updatedTask });
    } catch (error) {
        console.error('ошибка утверждения запроса:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const rejectRequest = async (req: Request, res: Response) => {
    try {
        const admin = currentUser(req);
        const taskId = parseId(req.params.id);
        if (!taskId) return res.status(400).json({ error: 'некорректный id' });

        const found = await findReviewable(admin.id, taskId);
        if (found.error) return res.status(found.error.code).json({ error: found.error.message });

        const now = new Date().toISOString();
        await db.run(
            `UPDATE tasks
             SET status = 'rejected', "reviewedAt" = ?, "reviewedBy" = ?, "updatedAt" = ?
             WHERE id = ?`,
            [now, admin.id, now, taskId]
        );

        res.json({ message: 'запрос отклонён' });
    } catch (error) {
        console.error('ошибка отклонения запроса:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};