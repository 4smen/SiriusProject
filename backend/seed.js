// backend/seed.js — наполнение PostgreSQL тестовыми данными на русском.
//
// Источники текстов задач:
//   1) api.hh.ru      — обязанности и требования из вакансий (проект = профессия)
//   2) GitHub Issues  — заголовки русскоязычных issue (проект «Open source»)
//   3) встроенный запасной набор, если сеть/API недоступны
//
// Запуск (из папки backend):
//   node seed.js            — наполнить пустую БД
//   node seed.js --reset    — очистить tasks/projects/project_members и seed-пользователей, затем наполнить
//   node seed.js --dry      — только сгенерировать и показать, в БД ничего не писать
//   node seed.js --offline  — не ходить в интернет, взять запасной набор
//   node seed.js --no-github — не использовать GitHub
//
// Переменные окружения (необязательные, кроме DATABASE_URL):
//   DATABASE_URL, SEED_PASSWORD (по умолчанию password123), HH_TOKEN,
//   HH_USER_AGENT (формат "Имя/1.0 (ваш@email)"), GITHUB_TOKEN

try { require('dotenv').config(); } catch (_) { /* dotenv не обязателен для --dry */ }

const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry');
const RESET = args.has('--reset');
const OFFLINE = args.has('--offline');
const USE_GITHUB = !args.has('--no-github');

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'password123';
const HH_TOKEN = process.env.HH_TOKEN;
const GH_TOKEN = process.env.GITHUB_TOKEN;
const HH_UA = process.env.HH_USER_AGENT || 'SiriusProjectSeed/1.0 (set-your-email@example.com)';

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (arr) => arr[rnd(0, arr.length - 1)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- пользователи (вымышленные; домен .local, чтобы не задеть реальные адреса)
const SEED_USERS = [
    { username: 'admin_alex', email: 'alex@seed.local', role: 'admin' },
    { username: 'admin_olga', email: 'olga@seed.local', role: 'admin' },
    { username: 'maxim', email: 'maxim@seed.local', role: 'user' },
    { username: 'anna_k', email: 'anna@seed.local', role: 'user' },
    { username: 'dmitry', email: 'dmitry@seed.local', role: 'user' },
    { username: 'elena_s', email: 'elena@seed.local', role: 'user' },
    { username: 'ivan_p', email: 'ivan@seed.local', role: 'user' },
    { username: 'maria_v', email: 'maria@seed.local', role: 'user' },
    { username: 'sergey', email: 'sergey@seed.local', role: 'user' },
    { username: 'dasha', email: 'dasha@seed.local', role: 'user' },
    { username: 'artem', email: 'artem@seed.local', role: 'user' },
    { username: 'katya', email: 'katya@seed.local', role: 'user' }
];

// ---------- текстовые утилиты
const clean = (s) =>
    (s || '')
        .replace(/<[^>]+>/g, '')
        .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();

const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function shorten(s, max) {
    if (s.length <= max) return s;
    const cut = s.slice(0, max);
    return cut.slice(0, cut.lastIndexOf(' ') > 20 ? cut.lastIndexOf(' ') : max).trim() + '…';
}

// режем на предложения; обрезанные «...» (hh режет сниппеты) выбрасываем
function sentences(text) {
    return clean(text)
        .split(/(?<=[.;!?])\s+/)
        .filter((s) => !/(\.\.\.|…)$/.test(s))
        .map((s) => s.replace(/[.;]+$/, '').trim())
        .filter((s) => s.length >= 15 && s.length <= 220);
}

// ---------- источник 1: hh.ru
const HH_TOPICS = [
    ['Управление проектами', 'менеджер проектов'],
    ['Маркетинг', 'маркетолог'],
    ['Бухгалтерия и финансы', 'бухгалтер'],
    ['Веб-разработка', 'frontend разработчик'],
    ['Офис и администрирование', 'офис-менеджер'],
    ['Дизайн', 'дизайнер'],
    ['Склад и логистика', 'логист']
];

async function hhRequest(params) {
    const url = new URL('https://api.hh.ru/vacancies');
    url.search = new URLSearchParams(params).toString();
    const res = await fetch(url, {
        headers: {
            'User-Agent': HH_UA,
            'HH-User-Agent': HH_UA,
            Accept: 'application/json',
            ...(HH_TOKEN ? { Authorization: `Bearer ${HH_TOKEN}` } : {})
        }
    });
    if (!res.ok) {
        const body = (await res.text().catch(() => '')).slice(0, 300);
        const err = new Error(`hh.ru ответил ${res.status}: ${body}`);
        err.status = res.status;
        throw err;
    }
    return res;
}

async function fetchHH(topicName, text) {
    let res;
    try {
        res = await hhRequest({ text, area: '113', per_page: '40', search_field: 'name' });
    } catch (e) {
        if (e.status !== 400) throw e;
        // повторяем один раз с минимальным набором параметров
        res = await hhRequest({ text, per_page: '20' });
    }
    const data = await res.json();

    const seen = new Set();
    const items = [];
    for (const v of data.items || []) {
        const requirement = shorten(clean(v.snippet?.requirement), 200);
        const pool = sentences(v.snippet?.responsibility);
        for (let i = 0; i < Math.min(2, pool.length); i++) {
            const s = pool.splice(rnd(0, pool.length - 1), 1)[0];
            const key = s.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            items.push({
                title: capitalize(shorten(s, 70)),
                description: capitalize(s) + '.' + (requirement ? `\n\nЧто важно для исполнителя: ${requirement}` : '')
            });
        }
        if (items.length >= 14) break;
    }
    return {
        name: topicName,
        description: `Рабочие задачи по направлению «${topicName.toLowerCase()}».`,
        items
    };
}

// ---------- источник 2: GitHub Issues на русском
async function fetchGitHub() {
    const items = [];
    const seen = new Set();
    for (const kw of ['исправить', 'добавить', 'доработать']) {
        const url = new URL('https://api.github.com/search/issues');
        url.search = new URLSearchParams({
            q: `${kw} type:issue is:public`, per_page: '30', sort: 'created', order: 'desc'
        }).toString();
        const res = await fetch(url, {
            headers: {
                'User-Agent': 'SiriusProjectSeed',
                Accept: 'application/vnd.github+json',
                ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {})
            }
        });
        if (!res.ok) throw new Error(`GitHub ответил ${res.status}`);
        const data = await res.json();
        for (const it of data.items || []) {
            const title = clean(it.title);
            if (!/[а-яё]/i.test(title) || title.length < 8 || seen.has(title.toLowerCase())) continue;
            seen.add(title.toLowerCase());
            const body = shorten(clean(it.body).replace(/[#>*`_\[\]]/g, ''), 300);
            const repo = (it.repository_url || '').split('/').slice(-2).join('/');
            items.push({
                title: capitalize(shorten(title, 80)),
                description: body.length >= 10 ? body : `${capitalize(title)} (по мотивам issue из репозитория ${repo}).`
            });
        }
        await sleep(1500);
    }
    return {
        name: 'Open source',
        description: 'Задачи из открытых репозиториев: доработки, исправления, документация.',
        items: items.slice(0, 14)
    };
}

// ---------- источник 3: запасной набор
const t = (title, description) => ({ title, description });
const FALLBACK = [
    { name: 'Дом и быт', description: 'Повседневные дела по квартире, уборка и мелкий ремонт.', items: [
        t('Заменить лампочки в коридоре', 'Купить светодиодные лампы с цоколем E27 и заменить все перегоревшие в коридоре и на кухне.'),
        t('Разобрать антресоли', 'Пересмотреть содержимое антресолей, выбросить ненужное и сложить сезонные вещи в контейнеры.'),
        t('Починить капающий кран', 'Заменить прокладку в смесителе на кухне или вызвать сантехника, если не получится.'),
        t('Помыть окна перед зимой', 'Вымыть окна с обеих сторон и убрать пыль с подоконников и рам.'),
        t('Заказать новые шторы', 'Измерить окна в спальне и заказать плотные шторы с подходящим карнизом.') ] },
    { name: 'Учёба', description: 'Лекции, домашние задания, конспекты и подготовка к экзаменам.', items: [
        t('Подготовить доклад по базам данных', 'Собрать материал, сделать пять слайдов и отрепетировать выступление на семь минут.'),
        t('Дописать конспект по алгоритмам', 'Оформить конспекты последних трёх лекций и добавить примеры кода.'),
        t('Сдать лабораторную по сетям', 'Закончить отчёт, приложить схемы и отправить преподавателю до дедлайна.'),
        t('Повторить английские неправильные глаголы', 'Выучить список из пятидесяти глаголов и пройти тест на платформе курса.'),
        t('Записаться на пересдачу', 'Узнать у деканата даты пересдачи и подать заявление заранее.') ] },
    { name: 'Здоровье и спорт', description: 'Запись к врачам, тренировки, витамины и режим сна.', items: [
        t('Записаться к стоматологу', 'Выбрать клинику по отзывам и записаться на профилактический осмотр на следующей неделе.'),
        t('Составить план тренировок на месяц', 'Расписать три тренировки в неделю: силовая, кардио и растяжка, с учётом выходных.'),
        t('Купить витамины на осень', 'Сдать анализ на витамин D и по результатам подобрать добавки вместе с врачом.'),
        t('Наладить режим сна', 'Ложиться до полуночи и вставать в одно и то же время, отмечая успехи в календаре.'),
        t('Пройти диспансеризацию', 'Узнать список обследований в поликлинике и пройти их в течение месяца.') ] },
    { name: 'Финансы и счета', description: 'Оплата коммуналки, интернета, налогов и учёт расходов.', items: [
        t('Оплатить коммунальные платежи', 'Передать показания счётчиков и оплатить квитанции за свет, воду и отопление до двадцатого числа.'),
        t('Подать декларацию на вычет', 'Собрать справки и чеки, заполнить декларацию и отправить через личный кабинет налоговой.'),
        t('Свести расходы за месяц', 'Выгрузить траты из банковских приложений и разложить по категориям в таблице.'),
        t('Перейти на выгодный тариф интернета', 'Сравнить предложения провайдеров и сменить тариф без потери скорости.'),
        t('Завести накопительный счёт', 'Выбрать банк с лучшей ставкой и настроить автоматический перевод в день зарплаты.') ] },
    { name: 'Автомобиль', description: 'Мойка, заправка, страховка и плановое обслуживание машины.', items: [
        t('Пройти плановое ТО', 'Записаться в сервис, заменить масло и фильтры, проверить тормозные колодки.'),
        t('Переобуть машину на зимнюю резину', 'Проверить остаточную глубину протектора и записаться на шиномонтаж до первых заморозков.'),
        t('Продлить страховку', 'Сравнить предложения страховых компаний и оформить полис до окончания текущего.'),
        t('Заменить щётки стеклоочистителя', 'Купить подходящие по размеру щётки и установить их перед сезоном дождей.'),
        t('Вымыть салон и обработать пластик', 'Пропылесосить, протереть панели и обработать кожу кондиционером.') ] }
];

async function collectProjects() {
    const projects = [];
    if (!OFFLINE) {
        if (!process.env.HH_USER_AGENT) {
            console.warn('  Внимание: HH_USER_AGENT не задан, hh.ru может отклонить заглушку. Пример: HH_USER_AGENT="SiriusProject/1.0 (you@gmail.com)"');
        }
        for (const [name, text] of HH_TOPICS) {
            try {
                const p = await fetchHH(name, text);
                console.log(`  hh.ru «${text}»: ${p.items.length} задач`);
                if (p.items.length >= 3) projects.push(p);
            } catch (e) {
                console.warn(`  hh.ru «${text}»: пропуск (${e.message})`);
                if ([400, 401, 403].includes(e.status)) {
                    console.warn('  → дальше по hh.ru не иду (повторы при 400/403 бессмысленны). Проверьте HH_USER_AGENT (формат "Имя/1.0 (ваш@email)") и при необходимости HH_TOKEN (dev.hh.ru)');
                    break;
                }
            }
            await sleep(400);
        }
        if (USE_GITHUB) {
            try {
                const p = await fetchGitHub();
                console.log(`  GitHub Issues: ${p.items.length} задач`);
                if (p.items.length >= 3) projects.push(p);
            } catch (e) {
                console.warn(`  GitHub: пропуск (${e.message})`);
            }
        }
    }
    if (projects.length < 3) {
        console.warn('  Мало данных из сети — добавляю встроенный запасной набор');
        projects.push(...FALLBACK);
    }
    return projects;
}

// ---------- генерация задач с учётом CHECK-ограничений таблицы tasks
function makeTask(item, project, user, admin, now) {
    const roll = Math.random();
    const status = roll < 0.15 ? 'pending' : roll < 0.25 ? 'rejected' : roll < 0.6 ? 'in_progress' : 'completed';
    const reviewed = status !== 'pending';
    const active = status === 'in_progress' || status === 'completed';

    const createdAt = active ? now - rnd(15 * 24, 60 * 24) * HOUR : now - rnd(1, 20 * 24) * HOUR;
    const reviewedAt = reviewed ? Math.min(now, createdAt + rnd(1, 24) * HOUR) : null;
    const startDate = active ? reviewedAt : null;
    let deadline = null;
    if (active) deadline = startDate + rnd(2, 14) * DAY;
    else if (Math.random() < 0.5) deadline = createdAt + rnd(3, 14) * DAY;

    let completedAt = null;
    if (status === 'completed') {
        // ~12% выполняются аномально долго — пригодится для AI-проверки
        const hours = Math.random() < 0.12 ? rnd(120, 240) : rnd(2, 72);
        completedAt = startDate + hours * HOUR;
    }
    const updatedAt = completedAt ?? reviewedAt ?? createdAt;

    return {
        project, userId: user.id, title: item.title, description: item.description, status,
        startDate, deadline, createdAt, updatedAt, reviewedAt,
        reviewedBy: reviewed ? admin.id : null, completedAt
    };
}

function assertValid(tk, now) {
    if ((tk.status === 'completed') !== (tk.completedAt !== null)) throw new Error('нарушен CHECK по completedAt');
    if (tk.deadline !== null && tk.startDate !== null && tk.deadline < tk.startDate) throw new Error('дедлайн раньше startDate');
    if (tk.description.length < 10) throw new Error('слишком короткое описание');
    for (const k of ['createdAt', 'updatedAt', 'reviewedAt', 'completedAt']) {
        if (tk[k] !== null && tk[k] > now) throw new Error(`${k} в будущем`);
    }
}

const D = (ms) => (ms === null ? null : new Date(ms));

async function main() {
    console.log('Собираю тексты…');
    const projects = await collectProjects();

    const now = Date.now();
    const users = SEED_USERS.map((u, i) => ({ ...u, id: i + 1 })); // реальные id в БД подставим при вставке
    const admins = users.filter((u) => u.role === 'admin');
    const plainUsers = users.filter((u) => u.role === 'user');

    const tasks = [];
    for (const p of projects) {
        for (const item of p.items) {
            const tk = makeTask(item, p, pick(plainUsers), pick(admins), now);
            assertValid(tk, now);
            tasks.push(tk);
        }
    }

    const byStatus = tasks.reduce((a, x) => ((a[x.status] = (a[x.status] || 0) + 1), a), {});
    console.log(`\nИтого: ${users.length} пользователей, ${projects.length} проектов, ${tasks.length} задач`, byStatus);

    if (DRY) {
        console.log('\n--dry: в БД ничего не пишу. Примеры:');
        for (const tk of tasks.slice(0, 4)) console.log(`- [${tk.project.name}] (${tk.status}) ${tk.title}`);
        return;
    }

    if (!process.env.DATABASE_URL) throw new Error('Не задан DATABASE_URL (.env в папке backend)');
    const { Client } = require('pg');
    const bcrypt = require('bcryptjs');
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();

    try {
        await client.query('BEGIN');

        if (RESET) {
            await client.query('DELETE FROM tasks');
            await client.query('DELETE FROM project_members');
            await client.query('DELETE FROM projects');
            await client.query(`DELETE FROM users WHERE email LIKE '%@seed.local'`);
            console.log('Старые данные очищены (--reset)');
        } else {
            const { rows } = await client.query('SELECT COUNT(*)::int AS n FROM tasks');
            if (rows[0].n > 0) {
                throw new Error('В таблице tasks уже есть данные. Запустите с --reset или очистите БД вручную.');
            }
        }

        const hash = await bcrypt.hash(SEED_PASSWORD, 10);
        const ids = {};
        for (const u of users) {
            const r = await client.query(
                `INSERT INTO users (username, email, "passwordHash", role) VALUES ($1, $2, $3, $4)
                 ON CONFLICT (username) DO UPDATE SET username = EXCLUDED.username RETURNING id`,
                [u.username, u.email, hash, u.role]
            );
            ids[u.username] = r.rows[0].id;
        }

        const projectIds = new Map();
        for (const p of projects) {
            const creator = ids[pick(admins).username];
            const r = await client.query(
                `INSERT INTO projects (name, description, "createdBy") VALUES ($1, $2, $3) RETURNING id`,
                [p.name, p.description, creator]
            );
            projectIds.set(p, { id: r.rows[0].id, creator });
            await client.query(
                `INSERT INTO project_members ("projectId", "userId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [r.rows[0].id, creator]
            );
        }

        const userById = new Map(users.map((u) => [u.id, u.username]));
        for (const tk of tasks) {
            const projectId = projectIds.get(tk.project).id;
            const userId = ids[userById.get(tk.userId)];
            const reviewer = tk.reviewedBy ? ids[userById.get(tk.reviewedBy)] : null;
            await client.query(
                `INSERT INTO tasks ("projectId", "userId", title, description, "startDate", deadline, status,
                                    "createdAt", "updatedAt", "reviewedAt", "reviewedBy", "completedAt")
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
                [projectId, userId, tk.title, tk.description, D(tk.startDate), D(tk.deadline), tk.status,
                 D(tk.createdAt), D(tk.updatedAt), D(tk.reviewedAt), reviewer, D(tk.completedAt)]
            );
            await client.query(
                `INSERT INTO project_members ("projectId", "userId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [projectId, userId]
            );
        }

        await client.query('COMMIT');
        console.log(`\nГотово. Пароль всех seed-пользователей: ${SEED_PASSWORD}`);
        console.log('Админы: admin_alex, admin_olga');
    } catch (e) {
        await client.query('ROLLBACK');
        throw e;
    } finally {
        await client.end();
    }
}

main().catch((e) => {
    console.error('\nОшибка seed:', e.message);
    process.exit(1);
});