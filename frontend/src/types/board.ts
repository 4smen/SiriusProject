export interface BoardTask {
    id: number;
    userId: number;
    title: string;
    description: string;
    status: 'in_progress' | 'completed';
    deadline: string | null;
    createdAt: string;
    completedAt: string | null;
}

export interface BoardColumn {
    user: { id: number; username: string };
    tasks: BoardTask[];
}

export interface ProjectBoard {
    project: { id: number; name: string; description: string; createdBy: number };
    columns: BoardColumn[];
}