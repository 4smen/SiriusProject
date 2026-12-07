import { Request, Response } from 'express';
import { db } from '../db';
import { aiService } from '../services/aiService';

const TASK_SELECT = `
    SELECT
        t.*,
        (t.status = 'completed') AS "isCompleted",
        (t."updatedAt" > t."createdAt") AS "isEdited",
        u.username,
        u.email AS "userEmail",
        p.name AS "projectName"
    FROM tasks t
    JOIN users u ON t."userId" = u.id
    LEFT JOIN projects p ON t."projectId" = p.id
`;

export const getTasks = async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string, 10) || 1;
        const limit = parseInt(req.query.limit as string, 10) || 10;
        const sortField = (req.query.sortField as string) || 'createdAt';
        const sortOrder = (req.query.sortOrder as string) || 'DESC';
        const offset = (page - 1) * limit;

        const sortMap: Record<string, string> = {
            title: 't.title',
            isCompleted: `(t.status = 'completed')`,
            createdAt: 't."createdAt"',
            completedAt: 't."completedAt"'
        };
        const orderByExpr = sortMap[sortField] || 't."createdAt"';
        const order = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

        const totalResult = await db.get(
            `SELECT COUNT(*)::int AS count FROM tasks WHERE status IN ('in_progress', 'completed')`
        );
        const total = totalResult.count;

        const tasks = await db.all(`
            ${TASK_SELECT}
            WHERE t.status IN ('in_progress', 'completed')
            ORDER BY ${orderByExpr} ${order}
            LIMIT ? OFFSET ?
        `, [limit, offset]);

        res.json({
            data: tasks,
            pagination: { total, page, totalPages: Math.ceil(total / limit), limit }
        });
    } catch (error) {
        console.error('ошибка получения задач:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const getUserTasks = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user.id;
        const tasks = await db.all(`
            ${TASK_SELECT}
            WHERE t."userId" = ?
            ORDER BY t."createdAt" DESC
        `, [userId]);
        res.json(tasks);
    } catch (error) {
        console.error('ошибка получения задач пользователя:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const getTaskById = async (req: Request, res: Response) => {
    try {
        const task = await db.get(`${TASK_SELECT} WHERE t.id = ?`, [parseInt(req.params.id, 10)]);
        if (!task) return res.status(404).json({ error: 'задача не найдена' });
        res.json(task);
    } catch (error) {
        console.error('ошибка получения задачи:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const createTask = async (req: Request, res: Response) => {
    try {
        const { userId, projectId, title, description } = req.body;
        if (!userId || !title || !description) {
            return res.status(400).json({ error: 'userId, title и description обязательны' });
        }

        const now = new Date().toISOString();
        const result = await db.run(
            `INSERT INTO tasks ("userId", "projectId", title, description, status, "createdAt", "updatedAt")
             VALUES (?, ?, ?, ?, 'in_progress', ?, ?)`,
            [userId, projectId || null, title, description, now, now]
        );

        const task = await db.get(`${TASK_SELECT} WHERE t.id = ?`, [result.lastID]);
        res.status(201).json(task);
    } catch (error) {
        console.error('ошибка создания задачи:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const updateTask = async (req: Request, res: Response) => {
    try {
        const taskId = parseInt(req.params.id, 10);
        const { isCompleted, description, text, deadline } = req.body;

        const task = await db.get(`SELECT * FROM tasks WHERE id = ?`, [taskId]);
        if (!task) return res.status(404).json({ error: 'задача не найдена' });

        const now = new Date().toISOString();
        const updates: string[] = [];
        const values: any[] = [];

        const newDesc = description !== undefined ? description : text;
        if (newDesc !== undefined && newDesc !== task.description) {
            updates.push('description = ?');
            values.push(newDesc);
        }

        if (deadline !== undefined) {
            updates.push('deadline = ?');
            values.push(deadline);
        }

        if (isCompleted !== undefined) {
            const newStatus = isCompleted ? 'completed' : 'in_progress';
            updates.push('status = ?', '"completedAt" = ?');
            values.push(newStatus, isCompleted ? now : null);
        }

        if (updates.length === 0) return res.status(400).json({ error: 'нет изменений' });

        updates.push('"updatedAt" = ?');
        values.push(now, taskId);

        await db.run(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`, values);

        const updatedTask = await db.get(`${TASK_SELECT} WHERE t.id = ?`, [taskId]);

        if (isCompleted && task.status !== 'completed') {
            aiService.checkCompletedTask(taskId).catch(err => console.error('ошибка проверки аномалии:', err));
        }

        res.json(updatedTask);
    } catch (error) {
        console.error('ошибка обновления задачи:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const getStats = async (req: Request, res: Response) => {
    try {
        const stats = await db.get(`
            SELECT
                COUNT(*)::int AS total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END)::int AS completed,
                SUM(CASE WHEN "updatedAt" > "createdAt" THEN 1 ELSE 0 END)::int AS edited
            FROM tasks
        `);
        const projectsCount = await db.get(`SELECT COUNT(*)::int AS count FROM projects`);
        const usersCount = await db.get(`SELECT COUNT(*)::int AS count FROM users`);

        res.json({
            tasks: stats,
            projects: projectsCount.count,
            users: usersCount.count
        });
    } catch (error) {
        console.error('ошибка получения статистики:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};
