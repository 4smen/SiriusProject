import { Request, Response } from 'express';
import { db } from '../db';
import { canViewProject, currentUser, getOwnedProject, parseId, projectScope } from '../access';

const PROJECT_SELECT = `
    SELECT
        p.id,
        p.name,
        p.description,
        p."createdBy",
        p."createdAt",
        u.username AS "creatorName"
    FROM projects p
    LEFT JOIN users u ON p."createdBy" = u.id
`;

export const getProjects = async (req: Request, res: Response) => {
    try {
        const scope = projectScope(currentUser(req), 'p');
        const projects = await db.all(
            `${PROJECT_SELECT} WHERE ${scope.sql} ORDER BY p."createdAt" DESC`,
            scope.params
        );
        res.json(projects);
    } catch (error) {
        console.error('ошибка получения проектов:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const createProject = async (req: Request, res: Response) => {
    try {
        const { name, description } = req.body;
        const userId = currentUser(req).id;

        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: 'название проекта обязательно' });
        }

        const result = await db.run(
            `INSERT INTO projects (name, description, "createdBy") VALUES (?, ?, ?)`,
            [String(name).trim(), description || '', userId]
        );
        const projectId = result.lastID;

        await db.run(
            `INSERT INTO project_members ("projectId", "userId") VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING "projectId"`,
            [projectId, userId]
        );

        const project = await db.get(`${PROJECT_SELECT} WHERE p.id = ?`, [projectId]);
        res.status(201).json(project);
    } catch (error) {
        console.error('ошибка создания проекта:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const getProjectBoard = async (req: Request, res: Response) => {
    try {
        const projectId = parseId(req.params.id);
        if (!projectId) {
            return res.status(400).json({ error: 'некорректный id проекта' });
        }

        if (!(await canViewProject(currentUser(req), projectId))) {
            return res.status(404).json({ error: 'проект не найден' });
        }

        const project = await db.get(
            `SELECT id, name, description, "createdBy" FROM projects WHERE id = ?`,
            [projectId]
        );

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

const listMembers = (projectId: number) =>
    db.all(`
        SELECT u.id,
               u.username,
               pm."joinedAt",
               (u.id = p."createdBy") AS "isOwner"
        FROM project_members pm
        JOIN users u    ON u.id = pm."userId"
        JOIN projects p ON p.id = pm."projectId"
        WHERE pm."projectId" = ?
        ORDER BY "isOwner" DESC, u.username
    `, [projectId]);

export const getMembers = async (req: Request, res: Response) => {
    try {
        const projectId = parseId(req.params.id);
        if (!projectId) return res.status(400).json({ error: 'некорректный id проекта' });
        if (!(await canViewProject(currentUser(req), projectId))) {
            return res.status(404).json({ error: 'проект не найден' });
        }
        res.json(await listMembers(projectId));
    } catch (error) {
        console.error('ошибка получения участников:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const addMember = async (req: Request, res: Response) => {
    try {
        const projectId = parseId(req.params.id);
        if (!projectId) return res.status(400).json({ error: 'некорректный id проекта' });

        const project = await getOwnedProject(currentUser(req).id, projectId);
        if (!project) return res.status(404).json({ error: 'проект не найден' });

        const login = String(req.body.login ?? req.body.username ?? '').trim();
        if (!login) return res.status(400).json({ error: 'укажите логин или email участника' });

        const target = await db.get(
            `SELECT id, username, role FROM users WHERE username = ? OR LOWER(email) = LOWER(?)`,
            [login, login]
        );
        if (!target) return res.status(404).json({ error: 'пользователь не найден' });
        if (target.role === 'admin') {
            return res.status(400).json({ error: 'администратора нельзя добавить участником: у каждого администратора свои проекты' });
        }

        await db.run(
            `INSERT INTO project_members ("projectId", "userId") VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING "projectId"`,
            [projectId, target.id]
        );

        res.status(201).json(await listMembers(projectId));
    } catch (error) {
        console.error('ошибка добавления участника:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};

export const removeMember = async (req: Request, res: Response) => {
    try {
        const projectId = parseId(req.params.id);
        const userId = parseId(req.params.userId);
        if (!projectId || !userId) return res.status(400).json({ error: 'некорректные данные' });

        const project = await getOwnedProject(currentUser(req).id, projectId);
        if (!project) return res.status(404).json({ error: 'проект не найден' });

        if (userId === project.createdBy) {
            return res.status(400).json({ error: 'владельца проекта удалить нельзя' });
        }

        const result = await db.run(
            `DELETE FROM project_members WHERE "projectId" = ? AND "userId" = ?`,
            [projectId, userId]
        );
        if (result.changes === 0) return res.status(404).json({ error: 'участник не найден' });

        res.json(await listMembers(projectId));
    } catch (error) {
        console.error('ошибка удаления участника:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};