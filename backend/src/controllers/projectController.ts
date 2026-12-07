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
            `INSERT INTO project_members ("projectId", "userId") VALUES (?, ?) ON CONFLICT DO NOTHING`,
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