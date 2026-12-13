"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initDB = exports.db = void 0;
const pg_1 = require("pg");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
require("dotenv/config");
let pool;
const convertPlaceholders = (sql) => {
    let idx = 0;
    return sql.replace(/\?/g, () => `$${++idx}`);
};
const initDB = async () => {
    if (!process.env.DATABASE_URL)
        throw new Error('Не задан DATABASE_URL');
    if (process.env.AUTO_CREATE_DB !== 'false') {
        try {
            const dbUrl = new URL(process.env.DATABASE_URL);
            const dbName = dbUrl.pathname.slice(1);
            dbUrl.pathname = '/postgres';
            const adminClient = new pg_1.Client({
                connectionString: dbUrl.toString(),
                ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined
            });
            await adminClient.connect();
            const res = await adminClient.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
            if (res.rowCount === 0) {
                await adminClient.query(`CREATE DATABASE "${dbName}"`);
                console.log(`База данных "${dbName}" создана`);
            }
            await adminClient.end();
        }
        catch (e) {
            console.warn('Пропускаю автосоздание базы:', e.message);
        }
    }
    pool = new pg_1.Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined
    });
    exports.db = {
        get: async (sql, params = []) => {
            const res = await pool.query(convertPlaceholders(sql), params);
            return res.rows[0];
        },
        all: async (sql, params = []) => {
            const res = await pool.query(convertPlaceholders(sql), params);
            return res.rows;
        },
        run: async (sql, params = []) => {
            let pgSql = convertPlaceholders(sql).trim();
            if (/^INSERT\s+INTO/i.test(pgSql) && !/RETURNING/i.test(pgSql)) {
                pgSql += ' RETURNING id';
            }
            const res = await pool.query(pgSql, params);
            return {
                lastID: res.rows[0]?.id ?? 0,
                changes: res.rowCount ?? 0
            };
        },
        exec: async (sql) => {
            await pool.query(sql);
        }
    };
    console.log('Подключение к PostgreSQL установлено');
    await exports.db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            username TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL UNIQUE,
            "passwordHash" TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
            "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await exports.db.exec(`
        CREATE TABLE IF NOT EXISTS projects (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            "createdBy" INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
            "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await exports.db.exec(`
        CREATE TABLE IF NOT EXISTS project_members (
            "projectId" INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            "userId" INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            "joinedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY ("projectId", "userId")
        )
    `);
    await exports.db.exec(`
        CREATE TABLE IF NOT EXISTS tasks (
            id SERIAL PRIMARY KEY,
            "projectId" INTEGER REFERENCES projects(id) ON DELETE SET NULL,
            "userId" INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            "startDate" TIMESTAMPTZ,
            deadline TIMESTAMPTZ,
            status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'rejected', 'in_progress', 'completed')),
            "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            "reviewedAt" TIMESTAMPTZ,
            "reviewedBy" INTEGER REFERENCES users(id) ON DELETE SET NULL,
            "completedAt" TIMESTAMPTZ,
            CHECK (deadline IS NULL OR "startDate" IS NULL OR deadline >= "startDate"),
            CHECK ((status = 'completed') = ("completedAt" IS NOT NULL))
        )
    `);
    await exports.db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON tasks("userId", status)`);
    await exports.db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_project_status ON tasks("projectId", status)`);
    await exports.db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON tasks(deadline) WHERE deadline IS NOT NULL`);
    await exports.db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_pending ON tasks("createdAt") WHERE status = 'pending'`);
    const admin = await exports.db.get(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
    if (!admin) {
        const password = process.env.ADMIN_PASSWORD;
        if (!password)
            throw new Error('Задай ADMIN_PASSWORD в .env');
        await exports.db.run(`INSERT INTO users (username, email, "passwordHash", role) VALUES (?, ?, ?, 'admin')`, ['admin', 'admin@local', await bcryptjs_1.default.hash(password, 10)]);
        console.log('Создан первый администратор');
    }
};
exports.initDB = initDB;
