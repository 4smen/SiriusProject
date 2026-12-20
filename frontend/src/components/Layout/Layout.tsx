import React, { useEffect, useState } from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { AppBar, Box, Button, CircularProgress, Toolbar, Typography } from '@mui/material';
import { Task as TaskIcon } from '@mui/icons-material';
import { AppDispatch, RootState } from '../../store';
import { verifyToken } from '../../store/slices/authSlice';
import { fetchProjects } from '../../store/slices/projectsSlice';
import LoginForm from '../LoginForm/LoginForm';

const Layout: React.FC = () => {
    const dispatch = useDispatch<AppDispatch>();
    const user = useSelector((state: RootState) => state.auth.user);

    const [checking, setChecking] = useState(() => !!localStorage.getItem('token'));

    useEffect(() => {
        if (!localStorage.getItem('token')) return;
        dispatch(verifyToken()).finally(() => setChecking(false));
    }, [dispatch]);

    useEffect(() => {
        if (user) dispatch(fetchProjects());
    }, [user, dispatch]);

    if (checking) {
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100vh', gap: 2 }}>
                <CircularProgress />
                <Typography color="text.secondary">загрузка приложения...</Typography>
            </Box>
        );
    }

    const navSx = {
        color: 'inherit',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        minWidth: 'auto',
        px: 1.5,
        '&.active': { borderBottom: '2px solid #fff', borderRadius: 0 }
    };

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5' }}>
            <AppBar position="static" elevation={1}>
                <Toolbar
                    sx={{
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        gap: 1,
                        py: { xs: 1, md: 0 }
                    }}
                >
                    {/* 1. Логотип и название (всегда слева сверху) */}
                    <Box sx={{ display: 'flex', alignItems: 'center', order: 1, mr: { md: 2 } }}>
                        <TaskIcon sx={{ mr: 1, flexShrink: 0 }} />
                        <Typography variant="h6" noWrap sx={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }}>
                            task manager
                        </Typography>
                    </Box>
                    
                    <Box
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.5,
                            order: { xs: 3, md: 2 },
                            width: { xs: '100%', md: 'auto' },
                            flexGrow: { md: 1 },
                            overflowX: 'auto',
                            borderTop: { xs: '1px solid rgba(255, 255, 255, 0.15)', md: 'none' },
                            pt: { xs: 0.5, md: 0 },
                            '&::-webkit-scrollbar': { display: 'none' },
                            scrollbarWidth: 'none'
                        }}
                    >
                        <Button component={NavLink} to="/" end sx={navSx}>задачи</Button>
                        {user && <Button component={NavLink} to="/board" sx={navSx}>доска</Button>}
                        {user && <Button component={NavLink} to="/new" sx={navSx}>новая задача</Button>}
                        {user?.isAdmin && <Button component={NavLink} to="/admin" sx={navSx}>модерация</Button>}
                    </Box>

                    <Box sx={{ order: { xs: 2, md: 3 }, flexShrink: 0 }}>
                        <LoginForm />
                    </Box>
                </Toolbar>
            </AppBar>
            <Outlet />
        </Box>
    );
};

export default Layout;
