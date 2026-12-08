import { Request, Response, NextFunction } from 'express';
import { AuthService, TokenPayload } from '../services/authService';
import { prisma } from '../config/prisma';

export interface AuthenticatedRequest extends Request {
  user?: TokenPayload;
}

export async function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    let token: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.query && typeof req.query.token === 'string') {
      token = req.query.token;
    }

    if (!token) {
      res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
      return;
    }

    const decoded = AuthService.verifyAccessToken(token);
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true, role: true, isActive: true, deletedAt: true },
    });

    if (!dbUser || !dbUser.isActive || dbUser.deletedAt) {
      res.status(401).json({ success: false, message: 'Account inactive or access revoked.' });
      return;
    }

    req.user = {
      ...decoded,
      email: dbUser.email,
      role: dbUser.role,
    };
    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid or expired access token.' });
  }
}
