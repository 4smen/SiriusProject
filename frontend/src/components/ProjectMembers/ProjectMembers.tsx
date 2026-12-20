import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Avatar,
    Box,
    Button,
    Chip,
    CircularProgress,
    Paper,
    TextField,
    Typography
} from '@mui/material';
import { PersonAdd as AddIcon, Star as OwnerIcon } from '@mui/icons-material';
import api from '../../services/api';

interface Member {
    id: number;
    username: string;
    joinedAt: string;
    isOwner: boolean;
}

interface ProjectMembersProps {
    projectId: number;
    canManage: boolean;
}

const ProjectMembers: React.FC<ProjectMembersProps> = ({ projectId, canManage }) => {
    const [members, setMembers] = useState<Member[]>([]);
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [login, setLogin] = useState('');
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.get<Member[]>(`/projects/${projectId}/members`);
            setMembers(res.data);
        } catch (e: any) {
            setError(e.response?.data?.error || 'не удалось загрузить участников');
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        load();
    }, [load]);

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!login.trim()) return;
        setBusy(true);
        setError(null);
        try {
            const res = await api.post<Member[]>(`/projects/${projectId}/members`, { login: login.trim() });
            setMembers(res.data);
            setLogin('');
        } catch (e: any) {
            setError(e.response?.data?.error || 'не удалось добавить участника');
        } finally {
            setBusy(false);
        }
    };

    const handleRemove = async (userId: number) => {
        setBusy(true);
        setError(null);
        try {
            const res = await api.delete<Member[]>(`/projects/${projectId}/members/${userId}`);
            setMembers(res.data);
        } catch (e: any) {
            setError(e.response?.data?.error || 'не удалось удалить участника');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
            <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>
                участники проекта ({members.length})
            </Typography>

            {error && (
                <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}

            {loading ? (
                <CircularProgress size={20} />
            ) : (
                <Box display="flex" flexWrap="wrap" gap={1} mb={canManage ? 2 : 0}>
                    {members.map((m) => (
                        <Chip
                            key={m.id}
                            avatar={<Avatar>{m.username.charAt(0).toUpperCase()}</Avatar>}
                            icon={m.isOwner ? <OwnerIcon /> : undefined}
                            label={m.isOwner ? `${m.username} (админ)` : m.username}
                            variant={m.isOwner ? 'filled' : 'outlined'}
                            color={m.isOwner ? 'primary' : 'default'}
                            onDelete={canManage && !m.isOwner && !busy ? () => handleRemove(m.id) : undefined}
                        />
                    ))}
                </Box>
            )}

            {canManage && (
                <form onSubmit={handleAdd}>
                    <Box display="flex" gap={1} alignItems="flex-start" flexWrap="wrap">
                        <TextField
                            size="small"
                            label="логин или email участника"
                            value={login}
                            onChange={(e) => setLogin(e.target.value)}
                            disabled={busy}
                            sx={{ minWidth: 260 }}
                        />
                        <Button
                            type="submit"
                            variant="contained"
                            startIcon={busy ? <CircularProgress size={18} /> : <AddIcon />}
                            disabled={busy || !login.trim()}
                        >
                            добавить
                        </Button>
                    </Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                        участник должен сначала зарегистрироваться на сайте
                    </Typography>
                </form>
            )}
        </Paper>
    );
};

export default ProjectMembers;