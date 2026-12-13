try { require('dotenv').config(); } catch (_) { }

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n, def) => {
    const i = argv.indexOf(n);
    return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};

const DRY = flag('--dry');
const RESET = flag('--reset');
const ANY_LANG = flag('--any-language');
const LIMIT = Math.max(1, parseInt(opt('--limit', '20'), 10) || 20);
const REPOS = opt('--repos', '').split(',').map((s) => s.trim()).filter(Boolean);
const GH_TOKEN = process.env.GITHUB_TOKEN;
const PASSWORD = process.env.IMPORT_PASSWORD || 'password123';

if (!REPOS.length || REPOS.some((r) => !/^[\w.-]+\/[\w.-]+$/.test(r))) {
    console.error('Укажите репозитории в формате owner/name: node import-github.js --repos owner/name,owner2/name2');
    process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY_MS = 24 * 60 * 60 * 1000;

async function gh(path) {
    const res = await fetch(`https://api.github.com${path}`, {
        headers: {
            'User-Agent': 'SiriusProjectImport',
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {})
        }
    });
    if (!res.ok) {
        const body = (await res.text().catch(() => '')).slice(0, 200);
        const hint = res.status === 403 || res.status === 429 ? ' (лимит запросов? задайте GITHUB_TOKEN)' : '';
        throw new Error(`GitHub ${res.status} на ${path}${hint}: ${body}`);
    }
    return res.json();
}

function sanitize(text) {
    return (text || '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
        .replace(/\s+/g, ' ')
        .trim();
}

function shorten(s, max) {
    if (s.length <= max) return s;
    const cut = s.slice(0, max);
    const sp = cut.lastIndexOf(' ');
    return cut.slice(0, sp > max * 0.6 ? sp : max).trim() + '…';
}

const hasCyrillic = (s) => /[а-яё]/i.test(s || '');

async function collectRepo(repo) {
    const meta = await gh(`/repos/${repo}`);
    const issues = [];
    for (let page = 1; page <= 5 && issues.length < LIMIT; page++) {
        const batch = await gh(`/repos/${repo}/issues?state=all&per_page=100&sort=created&direction=desc&page=${page}`);
        if (!batch.length) break;
        for (const i of batch) {
            if (i.pull_request) continue;
            if (!i.title || !i.created_at) continue;
            if (!ANY_LANG && !hasCyrillic(i.title) && !hasCyrillic(i.body)) continue;
            issues.push(i);
            if (issues.length >= LIMIT) break;
        }
        await sleep(300);
    }
    return { repo, meta, issues };
}

function toTask(issue, repoMeta, authorLogin, nowMs) {
    const created = Date.parse(issue.created_at);
    const updatedRaw = issue.updated_at ? Date.parse(issue.updated_at) : created;
    const closed = issue.closed_at ? Date.parse(issue.closed_at) : null;

    let status;
    let completedAt = null;
    if (issue.state === 'open') status = 'in_progress';
    else if (issue.state_reason === 'not_planned') status = 'rejected';
    else { status = 'completed'; completedAt = closed ?? updatedRaw; }

    const active = status !== 'rejected';
    const startDate = active ? created : null;
    let deadline = null;

    if (active) {
        if (issue.milestone?.due_on) {
            const d = Date.parse(issue.milestone.due_on);
            if (d >= created) deadline = d;
        }

        if (deadline === null) {
            const makeOverdue = status === 'in_progress' && (created + DAY_MS < nowMs) && (Math.random() < 0.6);
            if (makeOverdue) {
                const maxDays = Math.min(14, Math.max(1, Math.floor((nowMs - created) / DAY_MS)));
                const offsetDays = Math.floor(Math.random() * maxDays) + 1;
                deadline = created + offsetDays * DAY_MS;
            } else {
                const offsetDays = Math.floor(Math.random() * 14) + 1;
                deadline = created + offsetDays * DAY_MS;
            }
        }
    }

    const reviewedAt = status === 'rejected' ? (closed ?? created) : created;
    const updatedAt = Math.max(updatedRaw, completedAt ?? 0, reviewedAt, created);

    const body = shorten(sanitize(issue.body), 1000);
    const description = body.length >= 10
        ? body
        : 'Описание задачи отсутствует.';

    return {
        title: shorten(sanitize(issue.title), 200),
        description,
        status, startDate, deadline, completedAt,
        createdAt: created, updatedAt, reviewedAt,
        authorLogin
    };
}

function assertValid(t) {
    if ((t.status === 'completed') !== (t.completedAt !== null)) throw new Error(`нарушен CHECK по completedAt: ${t.title}`);
    if (t.deadline !== null && t.startDate !== null && t.deadline < t.startDate) throw new Error(`дедлайн раньше startDate: ${t.title}`);
    if (t.completedAt !== null && t.startDate !== null && t.completedAt < t.startDate) throw new Error(`completedAt раньше startDate: ${t.title}`);
    if (t.title.length === 0) throw new Error('пустое название');
}

const D = (ms) => (ms === null || ms === undefined ? null : new Date(ms));

async function main() {
    console.log(`Загружаю данные из GitHub: ${REPOS.join(', ')}`);
    const collected = [];
    for (const repo of REPOS) {
        try {
            const c = await collectRepo(repo);
            console.log(`  ${repo}: ${c.issues.length} задач`);
            if (c.issues.length) collected.push(c);
            else console.warn(`  ${repo}: подходящих issue не найдено (попробуйте --any-language)`);
        } catch (e) {
            console.warn(`  ${repo}: пропуск (${e.message})`);
        }
    }
    if (!collected.length) throw new Error('Не удалось получить ни одной задачи. Проверьте названия репозиториев и сеть.');

    const nowMs = Date.now();
    const authorLogins = new Set();
    const projects = collected.map(({ repo, meta, issues }) => {
        const tasks = issues.map((i) => {
            const login = i.user?.login || 'unknown';
            authorLogins.add(login);
            const t = toTask(i, meta, login, nowMs);
            assertValid(t);
            return t;
        });
        const desc = sanitize(meta.description) || `Рабочее пространство проекта «${meta.name || repo}».`;
        return {
            name: shorten(meta.name || repo, 100),
            description: shorten(desc, 300),
            tasks
        };
    });

    const all = projects.flatMap((p) => p.tasks);
    const byStatus = all.reduce((a, t) => ((a[t.status] = (a[t.status] || 0) + 1), a), {});
    const overdueCount = all.filter((t) => t.status === 'in_progress' && t.deadline !== null && t.deadline < nowMs).length;
    console.log(`\nИтого: ${projects.length} проектов, ${all.length} задач, ${authorLogins.size} участников, просрочено в работе: ${overdueCount}`, byStatus);

    if (DRY) {
        console.log('\n--dry: в БД ничего не пишу. Примеры:');
        for (const t of all.slice(0, 5)) {
            const dl = t.deadline ? new Date(t.deadline).toISOString().slice(0, 10) : 'нет';
            console.log(`- (${t.status}, дедлайн: ${dl}) [${t.authorLogin}] ${t.title}`);
        }
        return;
    }

    if (!process.env.DATABASE_URL) throw new Error('Не задан DATABASE_URL (.env в папке backend)');
    const { Client } = require('pg');
    const bcrypt = require('bcryptjs');
    const client = new Client({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined
    });
    await client.connect();

    try {
        await client.query('BEGIN');

        if (RESET) {
            await client.query('DELETE FROM tasks');
            await client.query('DELETE FROM project_members');
            await client.query('DELETE FROM projects');
            await client.query(`DELETE FROM users WHERE email LIKE '%@seed.local' OR email LIKE '%@import.local'`);
            console.log('Старые данные очищены (--reset)');
        } else {
            const { rows } = await client.query('SELECT COUNT(*)::int AS n FROM tasks');
            if (rows[0].n > 0) throw new Error('В tasks уже есть данные. Запустите с --reset.');
        }

        const adminRow = await client.query(`SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`);
        if (!adminRow.rows.length) throw new Error('В БД нет администратора: сначала один раз запустите бэкенд (он создаст admin).');
        const adminId = adminRow.rows[0].id;

        const hash = await bcrypt.hash(PASSWORD, 10);
        const userIdByLogin = new Map();
        for (const login of authorLogins) {
            const safeEmailLogin = login.toLowerCase().replace(/[^a-z0-9._-]/g, '_');
            const email = `${safeEmailLogin}@import.local`;
            const r = await client.query(
                `INSERT INTO users (username, email, "passwordHash", role) VALUES ($1, $2, $3, 'user')
                 ON CONFLICT (username) DO UPDATE SET email = EXCLUDED.email RETURNING id`,
                [login, email, hash]
            );
            userIdByLogin.set(login, r.rows[0].id);
        }

        for (const p of projects) {
            const pr = await client.query(
                `INSERT INTO projects (name, description, "createdBy") VALUES ($1, $2, $3) RETURNING id`,
                [p.name, p.description, adminId]
            );
            const projectId = pr.rows[0].id;
            await client.query(
                `INSERT INTO project_members ("projectId", "userId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [projectId, adminId]
            );

            for (const t of p.tasks) {
                const userId = userIdByLogin.get(t.authorLogin);
                await client.query(
                    `INSERT INTO tasks ("projectId", "userId", title, description, "startDate", deadline, status,
                                        "createdAt", "updatedAt", "reviewedAt", "reviewedBy", "completedAt")
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
                    [projectId, userId, t.title, t.description, D(t.startDate), D(t.deadline), t.status,
                     D(t.createdAt), D(t.updatedAt), D(t.reviewedAt), adminId, D(t.completedAt)]
                );
                await client.query(
                    `INSERT INTO project_members ("projectId", "userId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                    [projectId, userId]
                );
            }
        }

        await client.query('COMMIT');
        console.log(`\nГотово. Импортировано участников: ${authorLogins.size} (почта вида <login>@import.local), пароль: ${PASSWORD}`);
    } catch (e) {
        await client.query('ROLLBACK');
        throw e;
    } finally {
        await client.end();
    }
}

main().catch((e) => {
    console.error('\nОшибка импорта:', e.message);
    process.exit(1);
});