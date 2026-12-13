"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAdmin = exports.authenticate = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = require("../db");
const config_1 = require("../config");
const authenticate = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'требуется авторизация' });
        }
        const token = authHeader.split(' ')[1];
        const decoded = jsonwebtoken_1.default.verify(token, config_1.JWT_SECRET);
        const user = await db_1.db.get('SELECT * FROM users WHERE id = ?', [decoded.userId]);
        if (!user) {
            return res.status(401).json({ error: 'пользователь не найден' });
        }
        req.user = {
            id: user.id,
            username: user.username,
            email: user.email,
            isAdmin: user.role === 'admin'
        };
        next();
    }
    catch (error) {
        return res.status(401).json({ error: 'недействительный токен' });
    }
};
exports.authenticate = authenticate;
const requireAdmin = (req, res, next) => {
    const user = req.user;
    if (!user || !user.isAdmin) {
        return res.status(403).json({ error: 'требуются права администратора' });
    }
    next();
};
exports.requireAdmin = requireAdmin;
