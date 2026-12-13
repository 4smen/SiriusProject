import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';
const secret = process.env.JWT_SECRET;

if (isProd && (!secret || secret.length < 32)) {
    throw new Error('Задайте JWT_SECRET (не короче 32 символов) в переменных окружения хостинга');
}

export const JWT_SECRET: string = secret || 'dev-only-secret-change-me';

export const PORT = Number(process.env.PORT) || 5001;

export const ALLOWED_ORIGINS: string[] = [
    'http://localhost:3000',
    'http://localhost:5173',
    ...(process.env.FRONTEND_URL || '')
        .split(',')
        .map((s) => s.trim().replace(/\/$/, ''))
        .filter(Boolean)
];