import express from 'express';
import cors from 'cors';
import { PORT, ALLOWED_ORIGINS } from './config';
import { initDB } from './db';
import routes from './routes';

const app = express();

app.set('trust proxy', 1);

app.use(cors({
    origin: ALLOWED_ORIGINS,
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api', routes);

app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('*', (req, res) => {
    res.status(404).json({ error: 'маршрут не найден' });
});

app.use((err: any, req: any, res: any, next: any) => {
    console.error('ошибка сервера:', err);
    res.status(500).json({ error: 'внутренняя ошибка сервера' });
});

initDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`сервер запущен на порту ${PORT}`);
        });
    })
    .catch((error) => {
        console.error('ошибка инициализации БД:', error);
        process.exit(1);
    });