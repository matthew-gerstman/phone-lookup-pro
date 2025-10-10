import { Request, Response, NextFunction } from 'express';
import { DB } from '../database';

export const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const user = req.user as any;
  if (!DB.isUserAdmin(user.id)) {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }

  next();
};
