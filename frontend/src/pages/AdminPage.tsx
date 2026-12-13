import React from 'react';
import { useSelector } from 'react-redux';
import { Navigate } from 'react-router-dom';
import { Container } from '@mui/material';
import { RootState } from '../store';
import AdminModeration from '../components/AdminModeration/AdminModeration';

const AdminPage: React.FC = () => {
    const user = useSelector((state: RootState) => state.auth.user);
    if (!user?.isAdmin) return <Navigate to="/" replace />;

    return (
        <Container maxWidth="md" sx={{ py: 4 }}>
            <AdminModeration />
        </Container>
    );
};

export default AdminPage;