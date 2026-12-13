// frontend/src/App.tsx
import React from 'react';
import { Provider } from 'react-redux';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { CssBaseline } from '@mui/material';
import { store } from './store';
import Layout from './components/Layout/Layout';
import TasksPage from './pages/TasksPage';
import NewTaskPage from './pages/NewTaskPage';
import BoardPage from './pages/BoardPage';
import AdminPage from './pages/AdminPage';

const App: React.FC = () => (
    <Provider store={store}>
        <CssBaseline />
        <BrowserRouter>
            <Routes>
                <Route element={<Layout />}>
                    <Route index element={<TasksPage />} />
                    <Route path="new" element={<NewTaskPage />} />
                    <Route path="board" element={<BoardPage />} />
                    <Route path="admin" element={<AdminPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
            </Routes>
        </BrowserRouter>
    </Provider>
);

export default App;