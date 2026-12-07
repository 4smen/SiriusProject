import { Request, Response } from 'express';
import { db } from '../db';

export const createTaskRequest = async (req: Request, res: Response) => {
    try {
        const { projectId, title, description, deadline } = req.body;
        const userId = (req as any).user.id;

        if (!title || !description) {
            return res.status(400).json({ error: 'название и описание обязательны' });
        }

        const parsedProjectId = projectId ? Number(projectId) : null;

        const result = await db.run(
            `INSERT INTO tasks ("userId", "projectId", title, description, deadline, status)
             VALUES (?, ?, ?, ?, ?, 'pending')`,
            [userId, parsedProjectId, title, description, deadline || null]
        );

        const request = await db.get(`
            SELECT t.*, u.username, u.email AS "userEmail", p.name AS "projectName"
            FROM tasks t
            JOIN users u ON t."userId" = u.id
            LEFT JOIN projects p ON t."projectId" = p.id
            WHERE t.id = ?
        `, [result.lastID]);

        res.status(201).json(request);
    } catch (error) {
        console.error('ошибка создания запроса:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const getPendingRequests = async (req: Request, res: Response) => {
    try {
        const requests = await db.all(`
            SELECT t.*, u.username, u.email AS "userEmail", p.name AS "projectName"
            FROM tasks t
            JOIN users u ON t."userId" = u.id
            LEFT JOIN projects p ON t."projectId" = p.id
            WHERE t.status = 'pending'
            ORDER BY t."createdAt" DESC
        `);
        res.json(requests);
    } catch (error) {
        console.error('ошибка получения запросов:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const approveRequest = async (req: Request, res: Response) => {
    try {
        const taskId = parseInt(req.params.id, 10);
        const { deadline } = req.body;
        const adminId = (req as any).user.id;

        const task = await db.get(`SELECT * FROM tasks WHERE id = ?`, [taskId]);
        if (!task) return res.status(404).json({ error: 'запрос не найден' });

        const now = new Date().toISOString();
        const taskDeadline = deadline || task.deadline;

        await db.run(
            `UPDATE tasks
             SET status = 'in_progress', deadline = ?, "reviewedAt" = ?, "reviewedBy" = ?, "updatedAt" = ?
             WHERE id = ?`,
            [taskDeadline, now, adminId, now, taskId]
        );

        const updatedTask = await db.get(`
            SELECT t.*, u.username, p.name AS "projectName"
            FROM tasks t
            JOIN users u ON t."userId" = u.id
            LEFT JOIN projects p ON t."projectId" = p.id
            WHERE t.id = ?
        `, [taskId]);

        res.json({ message: 'запрос утверждён', task: updatedTask });
    } catch (error) {
        console.error('ошибка утверждения запроса:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const rejectRequest = async (req: Request, res: Response) => {
    try {
        const taskId = parseInt(req.params.id, 10);
        const adminId = (req as any).user.id;
        const now = new Date().toISOString();

        await db.run(
            `UPDATE tasks
             SET status = 'rejected', "reviewedAt" = ?, "reviewedBy" = ?, "updatedAt" = ?
             WHERE id = ?`,
            [now, adminId, now, taskId]
        );

        res.json({ message: 'запрос отклонён' });
    } catch (error) {
        console.error('ошибка отклонения запроса:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};
