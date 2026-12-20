import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from '../db';
import { authenticate } from '../middleware/auth';
import { JWT_SECRET } from '../config';

const router = Router();

router.post('/register', async (req, res) => {
    try {
        const { username, password, email } = req.body;
        if (!username || !password || !email) return res.status(400).json({ error: 'все поля обязательны' });
        if (username.length < 3 || password.length < 3) return res.status(400).json({ error: 'минимум 3 символа' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'некорректный email' });

        const existing = await db.get('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
        if (existing) return res.status(400).json({ error: 'пользователь с таким логином или email уже существует' });

        // администратор группы: создаёт проекты, добавляет участников, принимает задачи только в своих проектах
        const role = req.body.role === 'admin' || req.body.isAdmin === true ? 'admin' : 'user';

        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await db.run(
            `INSERT INTO users (username, "passwordHash", email, role) VALUES (?, ?, ?, ?)`,
            [username, hashedPassword, email, role]
        );

        const token = jwt.sign({ userId: result.lastID, isAdmin: role === 'admin' }, JWT_SECRET, { expiresIn: '24h' });
        const user = await db.get(
            `SELECT id, username, email, role, "createdAt" FROM users WHERE id = ?`,
            [result.lastID]
        );

        res.status(201).json({
            token,
            user: { ...user, isAdmin: user.role === 'admin' }
        });
    } catch (error) {
        console.error('ошибка регистрации:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
});

router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) return res.status(400).json({ error: 'логин и пароль обязательны' });

        const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
            return res.status(401).json({ error: 'неверные учетные данные' });
        }

        const isAdmin = user.role === 'admin';
        const token = jwt.sign({ userId: user.id, isAdmin }, JWT_SECRET, { expiresIn: '24h' });

        res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                isAdmin,
                createdAt: user.createdAt
            }
        });
    } catch (error) {
        console.error('ошибка входа:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
});

router.get('/verify', authenticate, async (req, res) => {
    res.json({ isValid: true, user: (req as any).user });
});

router.post('/change-password', authenticate, async (req, res) => {
    try {
        const { oldPassword, newPassword } = req.body;
        const userId = (req as any).user.id;
        if (!oldPassword || !newPassword || newPassword.length < 3) {
            return res.status(400).json({ error: 'некорректные данные' });
        }

        const user = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
        if (!(await bcrypt.compare(oldPassword, user.passwordHash))) {
            return res.status(401).json({ error: 'неверный текущий пароль' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await db.run(`UPDATE users SET "passwordHash" = ? WHERE id = ?`, [hashedPassword, userId]);
        res.json({ message: 'пароль успешно изменён' });
    } catch (error) {
        console.error('ошибка смены пароля:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
});

router.get('/me', authenticate, (req, res) => res.json((req as any).user));

export default router;