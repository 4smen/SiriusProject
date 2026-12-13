import { Request, Response } from 'express';
import { db } from '../db';

export const getProjects = async (req: Request, res: Response) => {
    try {
        const projects = await db.all(`
            SELECT 
                p.id,
                p.name,
                p.description,
                p."createdBy",
                p."createdAt",
                u.username AS "creatorName"
            FROM projects p
            LEFT JOIN users u ON p."createdBy" = u.id
            ORDER BY p."createdAt" DESC
        `);

        res.json(projects);
    } catch (error) {
        console.error('ошибка получения проектов:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const createProject = async (req: Request, res: Response) => {
    try {
        const { name, description } = req.body;
        const userId = (req as any).user.id;

        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'название проекта обязательно' });
        }

        const result = await db.run(
            `INSERT INTO projects (name, description, "createdBy") VALUES (?, ?, ?)`,
            [name.trim(), description || '', userId]
        );

        const projectId = result.lastID;

        await db.run(
            `INSERT INTO project_members ("projectId", "userId") VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING "projectId"`,
            [projectId, userId]
        );

        const project = await db.get(`
            SELECT 
                p.id,
                p.name,
                p.description,
                p."createdBy",
                p."createdAt",
                u.username AS "creatorName"
            FROM projects p
            LEFT JOIN users u ON p."createdBy" = u.id
            WHERE p.id = ?
        `, [projectId]);

        res.status(201).json(project);
    } catch (error) {
        console.error('ошибка создания проекта:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const getProjectBoard = async (req: Request, res: Response) => {
    try {
        const projectId = parseInt(req.params.id, 10);
        if (!Number.isInteger(projectId) || projectId <= 0) {
            return res.status(400).json({ error: 'некорректный id проекта' });
        }

        const project = await db.get(
            `SELECT id, name, description FROM projects WHERE id = ?`,
            [projectId]
        );
        if (!project) {
            return res.status(404).json({ error: 'проект не найден' });
        }

        const rows = await db.all(`
            SELECT
                t.id,
                t."userId",
                t.title,
                t.description,
                t.status,
                t.deadline,
                t."createdAt",
                t."completedAt",
                u.username
            FROM tasks t
            JOIN users u ON u.id = t."userId"
            WHERE t."projectId" = ?
              AND t.status IN ('in_progress', 'completed')
        `, [projectId]);

        const time = (v: any, empty: number) => (v ? new Date(v).getTime() : empty);

        const byUser = new Map<number, { user: { id: number; username: string }; tasks: any[] }>();
        for (const row of rows) {
            const { username, ...task } = row;
            if (!byUser.has(row.userId)) {
                byUser.set(row.userId, { user: { id: row.userId, username }, tasks: [] });
            }
            byUser.get(row.userId)!.tasks.push(task);
        }

        const columns = Array.from(byUser.values());
        for (const col of columns) {
            col.tasks.sort((a, b) => {
                if (a.status !== b.status) return a.status === 'in_progress' ? -1 : 1;
                if (a.status === 'in_progress') {
                    return time(a.deadline, Infinity) - time(b.deadline, Infinity);
                }
                return time(b.completedAt, 0) - time(a.completedAt, 0);
            });
        }
        columns.sort((a, b) => a.user.username.localeCompare(b.user.username, 'ru'));

        res.json({ project, columns });
    } catch (error) {
        console.error('ошибка получения доски проекта:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};