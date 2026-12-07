const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

const run = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) reject(err);
            else resolve(this);
        });
    });

const get = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });

const all = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });

const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[randInt(0, arr.length - 1)];

// 1. Простые пользователи (12 штук)
const seedUsers = [
    { username: 'admin_alex', email: 'alex@mail.ru', role: 'admin' },
    { username: 'admin_olga', email: 'olga@mail.ru', role: 'admin' },
    { username: 'maxim', email: 'maxim@mail.ru', role: 'user' },
    { username: 'anna_k', email: 'anna@mail.ru', role: 'user' },
    { username: 'dmitry', email: 'dmitry@mail.ru', role: 'user' },
    { username: 'elena_s', email: 'elena@mail.ru', role: 'user' },
    { username: 'ivan_p', email: 'ivan@mail.ru', role: 'user' },
    { username: 'maria_v', email: 'maria@mail.ru', role: 'user' },
    { username: 'sergey', email: 'sergey@mail.ru', role: 'user' },
    { username: 'dasha', email: 'dasha@mail.ru', role: 'user' },
    { username: 'artem', email: 'artem@mail.ru', role: 'user' },
    { username: 'katya', email: 'katya@mail.ru', role: 'user' }
];

// 2. Банальные жизненные проекты (10 штук)
const seedProjects = [
    { name: 'Дом и быт', description: 'Повседневные дела по квартире, уборка и мелкий ремонт.' },
    { name: 'Покупки', description: 'Список продуктов, одежды и вещей для дома.' },
    { name: 'Учёба', description: 'Лекции, домашние задания, конспекты и подготовка к экзаменам.' },
    { name: 'Отпуск и поездки', description: 'Планирование выходных, покупка билетов и сбор чемодана.' },
    { name: 'Здоровье и спорт', description: 'Запись к врачам, тренировки, витамины и режим сна.' },
    { name: 'Финансы и счета', description: 'Оплата коммуналки, интернета, налогов и учёт расходов.' },
    { name: 'Автомобиль', description: 'Мойка, заправка, страховка и плановое обслуживание машины.' },
    { name: 'Праздники и подарки', description: 'Идеи подарков на дни рождения и организация встреч с друзьями.' },
    { name: 'Книги и фильмы', description: 'Что почитать на выходных и какие фильмы посмотреть вечером.' },
    { name: 'Работа и офис', description: 'Текущие рабочие поручения, встречи и документы.' }
];

// 3. Простые и разные задачи (30 штук)
const seedTasks = [
    { title: 'Купить продукты на неделю', desc: 'Молоко, яйца, курица, овощи, фрукты и хлеб.' },
    { title: 'Оплатить интернет и телефон', desc: 'Пополнить баланс до 1 числа, чтобы не отключили связь.' },
    { title: 'Записаться к стоматологу', desc: 'Позвонить в клинику и выбрать время на вторник или среду.' },
    { title: 'Полить комнатные цветы', desc: 'Полить фикус на подоконнике и протереть листья.' },
    { title: 'Помыть машину', desc: 'Заехать на мойку самообслуживания и пропылесосить салон.' },
    { title: 'Выбрать подарок маме на день рождения', desc: 'Посмотреть варианты шарфов или сертификат в спа.' },
    { title: 'Сдать книги в библиотеку', desc: 'Вернуть два учебника до конца недели.' },
    { title: 'Собрать сумку в спортзал', desc: 'Положить кроссовки, форму, полотенце и бутылку для воды.' },
    { title: 'Купить билеты на поезд', desc: 'Взять билеты туда и обратно на следующие выходные.' },
    { title: 'Разобрать шкаф с одеждой', desc: 'Убрать тёплые куртки и отложить вещи, которые не ношу.' },
    { title: 'Приготовить ужин', desc: 'Сделать пасту с курицей и овощной салат.' },
    { title: 'Поменять лампочку в прихожей', desc: 'Купить светодиодную лампу тёплого света и вкрутить.' },
    { title: 'Забрать посылку с почты', desc: 'Взять паспорт и зайти в отделение после 18:00.' },
    { title: 'Позвонить бабушке', desc: 'Узнать как дела и договориться заехать в гости в воскресенье.' },
    { title: 'Повторить английские слова', desc: 'Пройти один урок в приложении перед сном.' },
    { title: 'Заказать корм для кота', desc: 'Взять большую упаковку сухого корма и наполнитель.' },
    { title: 'Сделать генеральную уборку', desc: 'Пропылесосить ковры, помыть полы и протереть пыль.' },
    { title: 'Оформить страховку на авто', desc: 'Продлить полис онлайн и распечатать копию в бардачок.' },
    { title: 'Найти рецепт чизкейка', desc: 'Сохранить простой рецепт без выпечки на выходные.' },
    { title: 'Почистить память на телефоне', desc: 'Удалить дубликаты фотографий и старые видео.' },
    { title: 'Заказать воду в офис', desc: 'Оформить доставку трёх бутылей на четверг.' },
    { title: 'Подготовить конспект к семинару', desc: 'Выписать основные определения из третьей главы.' },
    { title: 'Забронировать столик в кафе', desc: 'Заказать столик на четверых на пятницу в 19:00.' },
    { title: 'Купить новую зубную щётку и пасту', desc: 'Зайти в аптеку или магазин по дороге домой.' },
    { title: 'Посмотреть новый фильм', desc: 'Выбрать комедию на вечер пятницы.' },
    { title: 'Передать показания счётчиков', desc: 'Отправить данные по холодной и горячей воде через приложение.' },
    { title: 'Погладить рубашки на неделю', desc: 'Подготовить одежду на первые три рабочих дня.' },
    { title: 'Записаться на стрижку', desc: 'Написать мастеру и выбрать свободное окошко в субботу.' },
    { title: 'Распечатать документы', desc: 'Распечатать договор в двух экземплярах и подписать.' },
    { title: 'Прогуляться в парке перед сном', desc: 'Пройти минимум 5 тысяч шагов на свежем воздухе.' }
];

async function seed() {
    try 
    {
        console.log('🚀 Запуск заполнения базы...');
        await run('PRAGMA foreign_keys = ON');
        await run('BEGIN TRANSACTION');

        const passwordHash = await bcrypt.hash('123456', 10);
        for (const u of seedUsers) {
            await run(
                `INSERT OR IGNORE INTO users (username, email, passwordHash, role) VALUES (?, ?, ?, ?)`,
                [u.username, u.email, passwordHash, u.role]
            );
        }

        const users = await all(`SELECT id, role FROM users`);
        const adminIds = users.filter((u) => u.role === 'admin').map((u) => u.id);
        const allUserIds = users.map((u) => u.id);

        // 2. Добавляем проекты
        for (const p of seedProjects) {
            const existing = await get(`SELECT id FROM projects WHERE name = ?`, [p.name]);
            if (!existing) {
                const createdBy = pick(adminIds.length ? adminIds : allUserIds);
                await run(
                    `INSERT INTO projects (name, description, createdBy) VALUES (?, ?, ?)`,
                    [p.name, p.description, createdBy]
                );
            }
        }

        const projects = await all(`SELECT id, createdBy FROM projects`);

        for (const project of projects) {
            await run(
                `INSERT OR IGNORE INTO project_members (projectId, userId) VALUES (?, ?)`,
                [project.id, project.createdBy]
            );
            const count = randInt(1, 2);
            for (let i = 0; i < count; i++) {
                await run(
                    `INSERT OR IGNORE INTO project_members (projectId, userId) VALUES (?, ?)`,
                    [project.id, pick(allUserIds)]
                );
            }
        }

        const statuses = ['pending', 'rejected', 'in_progress', 'completed'];
        const now = Date.now();
        const dayMs = 24 * 60 * 60 * 1000;

        for (let i = 0; i < seedTasks.length; i++) {
            const task = seedTasks[i];
            const hasProject = i % 2 === 0; // Половина в проектах, половина без проекта
            let projectId = null;
            let userId = pick(allUserIds);

            if (hasProject && projects.length > 0) {
                const project = projects[i % projects.length];
                projectId = project.id;
                const members = await all(`SELECT userId FROM project_members WHERE projectId = ?`, [projectId]);
                if (members.length > 0) {
                    userId = pick(members).userId;
                }
            }

            const status = statuses[i % statuses.length];
            const createdOffset = randInt(1, 14) * dayMs;
            const createdAt = new Date(now - createdOffset).toISOString();
            const startDateObj = new Date(now - createdOffset + 3600 * 1000);
            const startDate = startDateObj.toISOString();
            const deadline = i % 3 !== 0
                ? new Date(startDateObj.getTime() + randInt(1, 7) * dayMs).toISOString()
                : null;

            const isReviewed = status !== 'pending';
            const reviewedAt = isReviewed ? new Date(startDateObj.getTime() + 1800 * 1000).toISOString() : null;
            const reviewedBy = isReviewed && adminIds.length ? pick(adminIds) : null;
            const completedAt = status === 'completed'
                ? new Date(startDateObj.getTime() + randInt(1, 3) * dayMs).toISOString()
                : null;

            await run(
                `INSERT INTO tasks (
                    projectId, userId, title, description, startDate, deadline,
                    status, createdAt, updatedAt, reviewedAt, reviewedBy, completedAt
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    projectId, userId, task.title, task.desc, startDate, deadline,
                    status, createdAt, reviewedAt || createdAt, reviewedAt, reviewedBy, completedAt
                ]
            );
        }
        const uCount = (await get(`SELECT COUNT(*) as c FROM users`)).c;
        const pCount = (await get(`SELECT COUNT(*) as c FROM projects`)).c;
        const pmCount = (await get(`SELECT COUNT(*) as c FROM project_members`)).c;
        const tCount = (await get(`SELECT COUNT(*) as c FROM tasks`)).c;

        await run('COMMIT');

        console.log('📊 Итоговая статистика по таблицам:');
        console.log(`   - users:           ${uCount}`);
        console.log(`   - projects:        ${pCount}`);
        console.log(`   - project_members: ${pmCount}`);
        console.log(`   - tasks:           ${tCount}`);
        console.log(`   - ВСЕГО СТРОК:     ${uCount + pCount + pmCount + tCount}`);
        console.log('✅ Готово! Пароль для всех тестовых пользователей: 123456');
    } catch (err) {
        await run('ROLLBACK');
        console.error('❌ Ошибка:', err.message);
    } finally {
        db.close();
    }
}
