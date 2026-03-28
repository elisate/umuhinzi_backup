import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthPayload } from './authMiddleware';
import { IUser } from '../types'; 

export const isAdmin = (req: Request, res: Response, next: NextFunction): Response | void => {
  try {
    let token: string | undefined;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({ message: 'Not authorized, no token' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as AuthPayload;

    if (decoded && decoded.role === 'admin') {
      req.user = {
        id: decoded.id,
        name: 'Admin User',
        email: decoded.email,
        role: decoded.role as 'user' | 'admin'
      } as IUser;
      return next(); 
    } else {
      return res.status(403).json({ message: 'Access denied: Requires admin role' });
    }
  } catch (error) {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};