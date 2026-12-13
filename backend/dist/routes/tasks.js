"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const taskController_1 = require("../controllers/taskController");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
// публичные роуты
router.get('/', auth_1.authenticate, taskController_1.getTasks);
router.get('/stats', auth_1.authenticate, taskController_1.getStats);
router.get('/my', auth_1.authenticate, taskController_1.getUserTasks);
router.get('/:id', auth_1.authenticate, taskController_1.getTaskById);
// роуты только для админа
router.post('/', auth_1.authenticate, auth_1.requireAdmin, taskController_1.createTask);
router.patch('/:id', auth_1.authenticate, auth_1.requireAdmin, taskController_1.updateTask);
exports.default = router;
