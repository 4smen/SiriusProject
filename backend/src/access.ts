import { db } from './db';

export interface AuthUser {
    id: number;
    isAdmin: boolean;
}

export const currentUser = (req: any): AuthUser => req.user as AuthUser;

export const projectScope = (user: AuthUser, alias = 'p') =>
    user.isAdmin
        ? { sql: `${alias}."createdBy" = ?`, params: [user.id] as any[] }
        : {
              sql: `EXISTS (SELECT 1 FROM project_members pmx WHERE pmx."projectId" = ${alias}.id AND pmx."userId" = ?)`,
              params: [user.id] as any[]
          };

export const taskScope = (user: AuthUser, alias = 't') => {
    const ps = projectScope(user, 'vp');
    return {
        sql:
            `((${alias}."projectId" IS NOT NULL AND EXISTS (SELECT 1 FROM projects vp WHERE vp.id = ${alias}."projectId" AND ${ps.sql}))` +
            ` OR (${alias}."projectId" IS NULL AND ${alias}."userId" = ?))`,
        params: [...ps.params, user.id] as any[]
    };
};

export const canViewProject = async (user: AuthUser, projectId: number): Promise<boolean> => {
    const scope = projectScope(user, 'p');
    const row = await db.get(`SELECT p.id FROM projects p WHERE p.id = ? AND ${scope.sql}`, [projectId, ...scope.params]);
    return !!row;
};

export const getOwnedProject = async (adminId: number, projectId: number) =>
    db.get(`SELECT id, name, description, "createdBy" FROM projects WHERE id = ? AND "createdBy" = ?`, [projectId, adminId]);

export const parseId = (value: any): number | null => {
    const n = parseInt(String(value), 10);
    return Number.isInteger(n) && n > 0 ? n : null;
};