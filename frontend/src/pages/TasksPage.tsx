import React from 'react';
import { useSelector } from 'react-redux';
import { Container, Paper, Typography } from '@mui/material';
import { RootState } from '../store';
import TaskList from '../components/TaskList/TaskList';

// GET /api/tasks на бэкенде требует авторизации, поэтому гостю список не грузим
const TasksPage: React.FC = () => {
    const user = useSelector((state: RootState) => state.auth.user);

    if (!user) {
        return (
            <Container maxWidth="lg" sx={{ py: 4 }}>
                <Paper sx={{ p: 4, textAlign: 'center' }}>
                    <Typography variant="h5" gutterBottom>добро пожаловать!</Typography>
                    <Typography color="text.secondary">
                        войдите или зарегистрируйтесь, чтобы видеть задачи и создавать новые
                    </Typography>
                </Paper>
            </Container>
        );
    }

    return (
        <Container maxWidth="lg" sx={{ py: 2 }}>
            <TaskList />
        </Container>
    );
};

export default TasksPage;