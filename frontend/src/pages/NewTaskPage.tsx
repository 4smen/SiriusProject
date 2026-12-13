import React from 'react';
import { useSelector } from 'react-redux';
import { Navigate } from 'react-router-dom';
import { Container } from '@mui/material';
import { RootState } from '../store';
import TaskRequestForm from '../components/TaskRequestForm/TaskRequestForm';
import ProjectForm from '../components/ProjectForm/ProjectForm';

const NewTaskPage: React.FC = () => {
    const user = useSelector((state: RootState) => state.auth.user);
    if (!user) return <Navigate to="/" replace />;

    return (
        <Container maxWidth="lg" sx={{ py: 4 }}>
            {user.isAdmin && <ProjectForm />}
            <TaskRequestForm />
        </Container>
    );
};

export default NewTaskPage;