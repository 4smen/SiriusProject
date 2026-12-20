import { Request, Response } from 'express';
import { db } from '../db';
import { canViewProject, currentUser, getOwnedProject, parseId, projectScope, taskScope } from '../access';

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
        const user = currentUser(req);
        const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 10));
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

        const scope = taskScope(user, 't');

        const totalResult = await db.get(
            `SELECT COUNT(*)::int AS count FROM tasks t
             WHERE t.status IN ('in_progress', 'completed') AND ${scope.sql}`,
            scope.params
        );
        const total = totalResult.count;

        const tasks = await db.all(`
            ${TASK_SELECT}
            WHERE t.status IN ('in_progress', 'completed') AND ${scope.sql}
            ORDER BY ${orderByExpr} ${order}, t.id DESC
            LIMIT ? OFFSET ?
        `, [...scope.params, limit, offset]);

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
        const userId = currentUser(req).id;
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
        const user = currentUser(req);
        const taskId = parseId(req.params.id);
        if (!taskId) return res.status(400).json({ error: 'некорректный id задачи' });

        const task = await db.get(`${TASK_SELECT} WHERE t.id = ?`, [taskId]);
        if (!task) return res.status(404).json({ error: 'задача не найдена' });

        const allowed =
            task.userId === user.id || (task.projectId && (await canViewProject(user, task.projectId)));
        if (!allowed) return res.status(404).json({ error: 'задача не найдена' });

        res.json(task);
    } catch (error) {
        console.error('ошибка получения задачи:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const createTask = async (req: Request, res: Response) => {
    try {
        const admin = currentUser(req);
        const { userId, projectId, title, description } = req.body;
        if (!userId || !projectId || !title || !description) {
            return res.status(400).json({ error: 'userId, projectId, title и description обязательны' });
        }

        const project = await getOwnedProject(admin.id, Number(projectId));
        if (!project) return res.status(404).json({ error: 'проект не найден' });

        const member = await db.get(
            `SELECT 1 AS ok FROM project_members WHERE "projectId" = ? AND "userId" = ?`,
            [project.id, Number(userId)]
        );
        if (!member) return res.status(400).json({ error: 'пользователь не состоит в этом проекте' });

        const now = new Date().toISOString();
        const result = await db.run(
            `INSERT INTO tasks ("userId", "projectId", title, description, status, "createdAt", "updatedAt")
             VALUES (?, ?, ?, ?, 'in_progress', ?, ?)`,
            [Number(userId), project.id, title, description, now, now]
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
        const admin = currentUser(req);
        const taskId = parseId(req.params.id);
        if (!taskId) return res.status(400).json({ error: 'некорректный id задачи' });
        const { isCompleted, description, text, deadline } = req.body;

        const task = await db.get(
            `SELECT t.*, p."createdBy" AS "projectOwner"
             FROM tasks t
             LEFT JOIN projects p ON p.id = t."projectId"
             WHERE t.id = ?`,
            [taskId]
        );
        if (!task || task.projectOwner !== admin.id) {
            return res.status(404).json({ error: 'задача не найдена' });
        }
        if (task.status !== 'in_progress' && task.status !== 'completed') {
            return res.status(400).json({ error: 'задача ещё не принята в работу' });
        }

        if (deadline !== undefined && deadline !== null) {
            if (isNaN(Date.parse(deadline))) return res.status(400).json({ error: 'некорректная дата' });
            if (task.startDate && new Date(deadline) < new Date(task.startDate)) {
                return res.status(400).json({ error: 'дедлайн не может быть раньше начала работы' });
            }
        }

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
        res.json(updatedTask);
    } catch (error) {
        console.error('ошибка обновления задачи:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const deleteTask = async (req: Request, res: Response) => {
    try {
        const admin = currentUser(req);
        const taskId = parseId(req.params.id);
        if (!taskId) return res.status(400).json({ error: 'некорректный id задачи' });

        const task = await db.get(
            `SELECT t.id, p."createdBy" AS "projectOwner"
             FROM tasks t
             LEFT JOIN projects p ON p.id = t."projectId"
             WHERE t.id = ?`,
            [taskId]
        );

        if (!task || task.projectOwner !== admin.id) {
            return res.status(404).json({ error: 'задача не найдена' });
        }

        await db.run(`DELETE FROM tasks WHERE id = ?`, [taskId]);
        res.json({ message: 'задача удалена', id: taskId });
    } catch (error) {
        console.error('ошибка удаления задачи:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const getStats = async (req: Request, res: Response) => {
    try {
        const user = currentUser(req);
        const tScope = taskScope(user, 't');
        const pScope = projectScope(user, 'p');

        const stats = await db.get(`
            SELECT
                COUNT(*)::int AS total,
                COALESCE(SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END), 0)::int AS completed,
                COALESCE(SUM(CASE WHEN t."updatedAt" > t."createdAt" THEN 1 ELSE 0 END), 0)::int AS edited
            FROM tasks t
            WHERE ${tScope.sql}
        `, tScope.params);

        const projectsCount = await db.get(
            `SELECT COUNT(*)::int AS count FROM projects p WHERE ${pScope.sql}`,
            pScope.params
        );
        const usersCount = await db.get(`
            SELECT COUNT(DISTINCT pm."userId")::int AS count
            FROM project_members pm
            JOIN projects p ON p.id = pm."projectId"
            WHERE ${pScope.sql}
        `, pScope.params);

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