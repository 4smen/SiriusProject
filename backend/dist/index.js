"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const config_1 = require("./config");
const db_1 = require("./db");
const routes_1 = __importDefault(require("./routes"));
const app = (0, express_1.default)();
app.set('trust proxy', 1);
app.use((0, cors_1.default)({
    origin: config_1.ALLOWED_ORIGINS,
    credentials: true
}));
app.use(express_1.default.json());
app.use(express_1.default.urlencoded({ extended: true }));
app.use('/api', routes_1.default);
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
app.use('*', (req, res) => {
    res.status(404).json({ error: 'маршрут не найден' });
});
app.use((err, req, res, next) => {
    console.error('ошибка сервера:', err);
    res.status(500).json({ error: 'внутренняя ошибка сервера' });
});
(0, db_1.initDB)()
    .then(() => {
    app.listen(config_1.PORT, () => {
        console.log(`сервер запущен на порту ${config_1.PORT}`);
    });
})
    .catch((error) => {
    console.error('ошибка инициализации БД:', error);
    process.exit(1);
});
