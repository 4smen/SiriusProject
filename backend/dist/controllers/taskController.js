"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getStats = exports.updateTask = exports.createTask = exports.getTaskById = exports.getUserTasks = exports.getTasks = void 0;
const db_1 = require("../db");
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
const getTasks = async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 1;
        const limit = parseInt(req.query.limit, 10) || 10;
        const sortField = req.query.sortField || 'createdAt';
        const sortOrder = req.query.sortOrder || 'DESC';
        const offset = (page - 1) * limit;
        const sortMap = {
            title: 't.title',
            isCompleted: `(t.status = 'completed')`,
            createdAt: 't."createdAt"',
            completedAt: 't."completedAt"'
        };
        const orderByExpr = sortMap[sortField] || 't."createdAt"';
        const order = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        const totalResult = await db_1.db.get(`SELECT COUNT(*)::int AS count FROM tasks WHERE status IN ('in_progress', 'completed')`);
        const total = totalResult.count;
        const tasks = await db_1.db.all(`
            ${TASK_SELECT}
            WHERE t.status IN ('in_progress', 'completed')
            ORDER BY ${orderByExpr} ${order}
            LIMIT ? OFFSET ?
        `, [limit, offset]);
        res.json({
            data: tasks,
            pagination: { total, page, totalPages: Math.ceil(total / limit), limit }
        });
    }
    catch (error) {
        console.error('ошибка получения задач:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};
exports.getTasks = getTasks;
const getUserTasks = async (req, res) => {
    try {
        const userId = req.user.id;
        const tasks = await db_1.db.all(`
            ${TASK_SELECT}
            WHERE t."userId" = ?
            ORDER BY t."createdAt" DESC
        `, [userId]);
        res.json(tasks);
    }
    catch (error) {
        console.error('ошибка получения задач пользователя:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};
exports.getUserTasks = getUserTasks;
const getTaskById = async (req, res) => {
    try {
        const task = await db_1.db.get(`${TASK_SELECT} WHERE t.id = ?`, [parseInt(req.params.id, 10)]);
        if (!task)
            return res.status(404).json({ error: 'задача не найдена' });
        res.json(task);
    }
    catch (error) {
        console.error('ошибка получения задачи:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};
exports.getTaskById = getTaskById;
const createTask = async (req, res) => {
    try {
        const { userId, projectId, title, description } = req.body;
        if (!userId || !title || !description) {
            return res.status(400).json({ error: 'userId, title и description обязательны' });
        }
        const now = new Date().toISOString();
        const result = await db_1.db.run(`INSERT INTO tasks ("userId", "projectId", title, description, status, "createdAt", "updatedAt")
             VALUES (?, ?, ?, ?, 'in_progress', ?, ?)`, [userId, projectId || null, title, description, now, now]);
        const task = await db_1.db.get(`${TASK_SELECT} WHERE t.id = ?`, [result.lastID]);
        res.status(201).json(task);
    }
    catch (error) {
        console.error('ошибка создания задачи:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};
exports.createTask = createTask;
const updateTask = async (req, res) => {
    try {
        const taskId = parseInt(req.params.id, 10);
        const { isCompleted, description, text, deadline } = req.body;
        const task = await db_1.db.get(`SELECT * FROM tasks WHERE id = ?`, [taskId]);
        if (!task)
            return res.status(404).json({ error: 'задача не найдена' });
        const now = new Date().toISOString();
        const updates = [];
        const values = [];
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
        if (updates.length === 0)
            return res.status(400).json({ error: 'нет изменений' });
        updates.push('"updatedAt" = ?');
        values.push(now, taskId);
        await db_1.db.run(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`, values);
        const updatedTask = await db_1.db.get(`${TASK_SELECT} WHERE t.id = ?`, [taskId]);
        res.json(updatedTask);
    }
    catch (error) {
        console.error('ошибка обновления задачи:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};
exports.updateTask = updateTask;
const getStats = async (req, res) => {
    try {
        const stats = await db_1.db.get(`
            SELECT
                COUNT(*)::int AS total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END)::int AS completed,
                SUM(CASE WHEN "updatedAt" > "createdAt" THEN 1 ELSE 0 END)::int AS edited
            FROM tasks
        `);
        const projectsCount = await db_1.db.get(`SELECT COUNT(*)::int AS count FROM projects`);
        const usersCount = await db_1.db.get(`SELECT COUNT(*)::int AS count FROM users`);
        res.json({
            tasks: stats,
            projects: projectsCount.count,
            users: usersCount.count
        });
    }
    catch (error) {
        console.error('ошибка получения статистики:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
};
exports.getStats = getStats;
