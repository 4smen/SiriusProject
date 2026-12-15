import { Pool, Client } from 'pg';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

export interface DBAdapter {
    get: (sql: string, params?: any[]) => Promise<any>;
    all: (sql: string, params?: any[]) => Promise<any[]>;
    run: (sql: string, params?: any[]) => Promise<{ lastID: number; changes: number }>;
    exec: (sql: string) => Promise<void>;
}

export let db: DBAdapter;
let pool: Pool;

const convertPlaceholders = (sql: string): string => {
    let idx = 0;
    return sql.replace(/\?/g, () => `$${++idx}`);
};

export const initDB = async () => {
    if (!process.env.DATABASE_URL) throw new Error('Не задан DATABASE_URL');

    if (process.env.AUTO_CREATE_DB !== 'false') {
        try {
            const dbUrl = new URL(process.env.DATABASE_URL);
            const dbName = dbUrl.pathname.slice(1);
            dbUrl.pathname = '/postgres';
            const adminClient = new Client({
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
        } catch (e) {
            console.warn('Пропускаю автосоздание базы:', (e as Error).message);
        }
    }

    pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
        max: 3,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 15000,
        keepAlive: true
    });

    db = {
        get: async (sql: string, params: any[] = []) => {
            const res = await pool.query(convertPlaceholders(sql), params);
            return res.rows[0];
        },
        all: async (sql: string, params: any[] = []) => {
            const res = await pool.query(convertPlaceholders(sql), params);
            return res.rows;
        },
        run: async (sql: string, params: any[] = []) => {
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
        exec: async (sql: string) => {
            await pool.query(sql);
        }
    };

    console.log('Подключение к PostgreSQL установлено');

    await db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            username TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL UNIQUE,
            "passwordHash" TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
            "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await db.exec(`
        CREATE TABLE IF NOT EXISTS projects (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            "createdBy" INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
            "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await db.exec(`
        CREATE TABLE IF NOT EXISTS project_members (
            "projectId" INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            "userId" INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            "joinedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY ("projectId", "userId")
        )
    `);

    await db.exec(`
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

    await db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON tasks("userId", status)`);
    await db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_project_status ON tasks("projectId", status)`);
    await db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON tasks(deadline) WHERE deadline IS NOT NULL`);
    await db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_pending ON tasks("createdAt") WHERE status = 'pending'`);

    const admin = await db.get(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
    if (!admin) {
        const password = process.env.ADMIN_PASSWORD;
        if (!password) throw new Error('Задай ADMIN_PASSWORD в .env');
        await db.run(
            `INSERT INTO users (username, email, "passwordHash", role) VALUES (?, ?, ?, 'admin')`,
            ['admin', 'admin@local', await bcrypt.hash(password, 10)]
        );
        console.log('Создан первый администратор');
    }
};