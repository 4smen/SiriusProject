import React, { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
    Alert,
    Avatar,
    Box,
    Card,
    CardContent,
    Chip,
    CircularProgress,
    Container,
    FormControl,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    SelectChangeEvent,
    Typography
} from '@mui/material';
import {
    CalendarToday as CalendarIcon,
    Warning as WarningIcon
} from '@mui/icons-material';
import { RootState } from '../store';
import api from '../services/api';
import ProjectMembers from '../components/ProjectMembers/ProjectMembers';
import { BoardColumn, BoardTask, ProjectBoard } from '../types/board';

const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'numeric', year: 'numeric' });

const TaskCard: React.FC<{ task: BoardTask }> = ({ task }) => {
    const [expanded, setExpanded] = useState(false);
    const done = task.status === 'completed';
    const overdue = !done && !!task.deadline && new Date(task.deadline) < new Date();

    return (
        <Card
            variant="outlined"
            onClick={() => setExpanded((e) => !e)}
            sx={{
                mb: 1.5,
                cursor: 'pointer',
                opacity: done ? 0.7 : 1,
                borderLeft: overdue ? '4px solid' : undefined,
                borderLeftColor: 'error.main'
            }}
        >
            <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5, wordBreak: 'break-word' }}>
                    {task.title}
                </Typography>

                <Box display="flex" alignItems="center" gap={1} flexWrap="wrap" mb={0.5}>
                    <Chip
                        label={done ? 'выполнено' : 'в работе'}
                        size="small"
                        color={done ? 'success' : 'primary'}
                        variant="outlined"
                        sx={{ height: 20, fontSize: '0.7rem' }}
                    />
                    {overdue && (
                        <Chip
                            icon={<WarningIcon />}
                            label="просрочено"
                            size="small"
                            color="error"
                            sx={{ height: 20, fontSize: '0.7rem' }}
                        />
                    )}
                    {task.deadline && (
                        <Box display="flex" alignItems="center" gap={0.5}>
                            <CalendarIcon fontSize="small" color="action" />
                            <Typography
                                variant="body2"
                                color={overdue ? 'error' : 'text.secondary'}
                                fontWeight={overdue ? 'bold' : 'normal'}
                            >
                                {formatDate(task.deadline)}
                            </Typography>
                        </Box>
                    )}
                </Box>

                {task.description && (
                    <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={
                            expanded
                                ? { whiteSpace: 'pre-wrap', wordBreak: 'break-word' }
                                : {
                                      display: '-webkit-box',
                                      WebkitLineClamp: 2,
                                      WebkitBoxOrient: 'vertical',
                                      overflow: 'hidden',
                                      wordBreak: 'break-word'
                                  }
                        }
                    >
                        {task.description}
                    </Typography>
                )}
            </CardContent>
        </Card>
    );
};

const Column: React.FC<{ column: BoardColumn }> = ({ column }) => {
    const inProgress = column.tasks.filter((t) => t.status === 'in_progress').length;
    const completed = column.tasks.length - inProgress;

    return (
        <Paper variant="outlined" sx={{ width: 300, minWidth: 300, flexShrink: 0, p: 1.5, bgcolor: 'grey.50' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1.5}>
                <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: '0.9rem' }}>
                    {column.user.username.charAt(0).toUpperCase()}
                </Avatar>
                <Box minWidth={0}>
                    <Typography variant="h6" noWrap sx={{ fontSize: '1rem', lineHeight: 1.2 }}>
                        {column.user.username}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                        в работе: {inProgress} · выполнено: {completed}
                    </Typography>
                </Box>
            </Box>

            {column.tasks.map((task) => (
                <TaskCard key={task.id} task={task} />
            ))}
        </Paper>
    );
};

const BoardPage: React.FC = () => {
    const user = useSelector((state: RootState) => state.auth.user);
    const projects = useSelector((state: RootState) => state.projects.projects);

    const [params, setParams] = useSearchParams();
    const projectId = Number(params.get('project')) || null;

    const [board, setBoard] = useState<ProjectBoard | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!projectId) {
            setBoard(null);
            setError(null);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setError(null);
        api.get<ProjectBoard>(`/projects/${projectId}/board`)
            .then((res) => {
                if (!cancelled) setBoard(res.data);
            })
            .catch((e) => {
                if (!cancelled) {
                    setBoard(null);
                    setError(e.response?.data?.error || 'не удалось загрузить доску');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [projectId]);

    // верхний ползунок горизонтальной прокрутки, синхронизированный с доской
    const topScrollRef = useRef<HTMLDivElement>(null);
    const boardRef = useRef<HTMLDivElement>(null);
    const [contentWidth, setContentWidth] = useState(0);

    useEffect(() => {
        const el = boardRef.current;
        if (!el) return;
        const update = () => setContentWidth(el.scrollWidth);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(el);
        Array.from(el.children).forEach((child) => observer.observe(child));
        return () => observer.disconnect();
    }, [board]);

    const handleTopScroll = () => {
        const top = topScrollRef.current;
        const bottom = boardRef.current;
        if (top && bottom && bottom.scrollLeft !== top.scrollLeft) bottom.scrollLeft = top.scrollLeft;
    };

    const handleBoardScroll = () => {
        const top = topScrollRef.current;
        const bottom = boardRef.current;
        if (top && bottom && top.scrollLeft !== bottom.scrollLeft) top.scrollLeft = bottom.scrollLeft;
    };

    if (!user) return <Navigate to="/" replace />;

    const handleChange = (e: SelectChangeEvent<number | string>) => {
        const value = Number(e.target.value);
        setParams(value ? { project: String(value) } : {});
    };

    const selectedValue = projects.some((p) => p.id === projectId) ? projectId! : '';

    return (
        <Container maxWidth="xl" sx={{ py: 3 }}>
            <Box display="flex" alignItems="center" gap={2} mb={3} flexWrap="wrap">
                <Typography variant="h5">канбан-доска</Typography>
                <FormControl size="small" sx={{ minWidth: 280 }}>
                    <InputLabel id="board-project-label">проект</InputLabel>
                    <Select
                        labelId="board-project-label"
                        label="проект"
                        value={selectedValue}
                        onChange={handleChange}
                    >
                        {projects.map((p) => (
                            <MenuItem key={p.id} value={p.id}>
                                {p.name}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
            </Box>

            {projects.length === 0 && (
                <Paper sx={{ p: 4, textAlign: 'center', mb: 2 }}>
                    <Typography color="text.secondary">
                        {user.isAdmin
                            ? 'у вас пока нет проектов: создайте первый на странице «новая задача»'
                            : 'вас пока не добавили ни в один проект: попросите администратора группы добавить вас по логину'}
                    </Typography>
                </Paper>
            )}

            {!projectId && projects.length > 0 && (
                <Paper sx={{ p: 4, textAlign: 'center' }}>
                    <Typography color="text.secondary">
                        выберите проект, чтобы увидеть доску: колонки — участники, под каждым его задачи
                    </Typography>
                </Paper>
            )}

            {loading && (
                <Box display="flex" justifyContent="center" py={6}>
                    <CircularProgress />
                </Box>
            )}

            {error && !loading && <Alert severity="error">{error}</Alert>}

            {board && !loading && (
                <>
                    {board.project.description && (
                        <Typography color="text.secondary" sx={{ mb: 2 }}>
                            {board.project.description}
                        </Typography>
                    )}

                    <ProjectMembers
                        projectId={board.project.id}
                        canManage={user.isAdmin && board.project.createdBy === user.id}
                    />

                    {board.columns.length === 0 ? (
                        <Paper sx={{ p: 4, textAlign: 'center' }}>
                            <Typography color="text.secondary">в проекте пока нет задач в работе или выполненных</Typography>
                        </Paper>
                    ) : (
                        <>
                            <Box
                                ref={topScrollRef}
                                onScroll={handleTopScroll}
                                sx={{
                                    overflowX: 'auto',
                                    overflowY: 'hidden',
                                    mb: 1.5,
                                    height: 16,
                                    '&::-webkit-scrollbar': {
                                        height: 10
                                    },
                                    '&::-webkit-scrollbar-track': {
                                        bgcolor: 'grey.200',
                                        borderRadius: 5
                                    },
                                    '&::-webkit-scrollbar-thumb': {
                                        bgcolor: 'grey.400',
                                        borderRadius: 5,
                                        '&:hover': {
                                            bgcolor: 'grey.500'
                                        }
                                    }
                                }}
                            >
                                <Box sx={{ width: contentWidth, height: 1 }} />
                            </Box>
                            <Box
                                ref={boardRef}
                                onScroll={handleBoardScroll}
                                sx={{ display: 'flex', gap: 2, overflowX: 'auto', alignItems: 'flex-start', pb: 2 }}
                            >
                                {board.columns.map((col) => (
                                    <Column key={col.user.id} column={col} />
                                ))}
                            </Box>
                        </>
                    )}
                </>
            )}
        </Container>
    );
};

export default BoardPage;