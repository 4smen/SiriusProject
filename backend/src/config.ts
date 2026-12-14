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

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const originPatterns = ALLOWED_ORIGINS.map(
    (o) => new RegExp('^' + o.split('*').map(escapeRegex).join('[a-z0-9-]+') + '$', 'i')
);

export const isOriginAllowed = (origin: string): boolean =>
    originPatterns.some((re) => re.test(origin));