"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const config_1 = require("../config");
const router = (0, express_1.Router)();
router.post('/register', async (req, res) => {
    try {
        const { username, password, email } = req.body;
        if (!username || !password || !email)
            return res.status(400).json({ error: 'все поля обязательны' });
        if (username.length < 3 || password.length < 3)
            return res.status(400).json({ error: 'минимум 3 символа' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
            return res.status(400).json({ error: 'некорректный email' });
        const existing = await db_1.db.get('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
        if (existing)
            return res.status(400).json({ error: 'пользователь с таким логином или email уже существует' });
        const hashedPassword = await bcryptjs_1.default.hash(password, 10);
        const result = await db_1.db.run(`INSERT INTO users (username, "passwordHash", email, role) VALUES (?, ?, ?, 'user')`, [username, hashedPassword, email]);
        const token = jsonwebtoken_1.default.sign({ userId: result.lastID, isAdmin: false }, config_1.JWT_SECRET, { expiresIn: '24h' });
        const user = await db_1.db.get(`SELECT id, username, email, role, "createdAt" FROM users WHERE id = ?`, [result.lastID]);
        res.status(201).json({
            token,
            user: { ...user, isAdmin: user.role === 'admin' }
        });
    }
    catch (error) {
        console.error('ошибка регистрации:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
});
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password)
            return res.status(400).json({ error: 'логин и пароль обязательны' });
        const user = await db_1.db.get('SELECT * FROM users WHERE username = ?', [username]);
        if (!user || !(await bcryptjs_1.default.compare(password, user.passwordHash))) {
            return res.status(401).json({ error: 'неверные учетные данные' });
        }
        const isAdmin = user.role === 'admin';
        const token = jsonwebtoken_1.default.sign({ userId: user.id, isAdmin }, config_1.JWT_SECRET, { expiresIn: '24h' });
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
    }
    catch (error) {
        console.error('ошибка входа:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
});
router.get('/verify', auth_1.authenticate, async (req, res) => {
    res.json({ isValid: true, user: req.user });
});
router.post('/change-password', auth_1.authenticate, async (req, res) => {
    try {
        const { oldPassword, newPassword } = req.body;
        const userId = req.user.id;
        if (!oldPassword || !newPassword || newPassword.length < 3) {
            return res.status(400).json({ error: 'некорректные данные' });
        }
        const user = await db_1.db.get('SELECT * FROM users WHERE id = ?', [userId]);
        if (!(await bcryptjs_1.default.compare(oldPassword, user.passwordHash))) {
            return res.status(401).json({ error: 'неверный текущий пароль' });
        }
        const hashedPassword = await bcryptjs_1.default.hash(newPassword, 10);
        await db_1.db.run(`UPDATE users SET "passwordHash" = ? WHERE id = ?`, [hashedPassword, userId]);
        res.json({ message: 'пароль успешно изменён' });
    }
    catch (error) {
        console.error('ошибка смены пароля:', error);
        res.status(500).json({ error: 'внутренняя ошибка сервера' });
    }
});
router.get('/me', auth_1.authenticate, (req, res) => res.json(req.user));
exports.default = router;
