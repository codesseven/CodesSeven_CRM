import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { ClientStatus, Role, User } from '@prisma/client';

const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'codesseven_crm_default_access_secret_2026';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'codesseven_crm_default_refresh_secret_2026';
const JWT_ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

export interface SessionMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface TokenPayload {
  userId: string;
  email: string;
  role: Role;
  employeeId?: string | null;
  name: string;
}

export class AuthService {
  static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 10);
  }

  static async verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  static generateAccessToken(payload: TokenPayload): string {
    return jwt.sign(payload, JWT_ACCESS_SECRET, {
      expiresIn: JWT_ACCESS_EXPIRES_IN as any,
      jwtid: crypto.randomUUID(),
    });
  }

  static generateRefreshToken(payload: TokenPayload): string {
    return jwt.sign(payload, JWT_REFRESH_SECRET, {
      expiresIn: JWT_REFRESH_EXPIRES_IN as any,
      jwtid: crypto.randomUUID(),
    });
  }

  static verifyAccessToken(token: string): TokenPayload {
    return jwt.verify(token, JWT_ACCESS_SECRET) as TokenPayload;
  }

  static verifyRefreshToken(token: string): TokenPayload {
    return jwt.verify(token, JWT_REFRESH_SECRET) as TokenPayload;
  }

  static generate2faChallengeToken(userId: string): string {
    return jwt.sign({ userId, purpose: '2FA_CHALLENGE' }, JWT_ACCESS_SECRET, {
      expiresIn: '5m',
      jwtid: crypto.randomUUID(),
    });
  }

  static verify2faChallengeToken(token: string): { userId: string } {
    const decoded = jwt.verify(token, JWT_ACCESS_SECRET) as { userId?: string; purpose?: string };
    if (!decoded || decoded.purpose !== '2FA_CHALLENGE' || !decoded.userId) {
      throw new Error('Invalid or expired 2FA challenge token');
    }
    return { userId: decoded.userId };
  }

  static async createSession(
    user: User,
    meta: SessionMeta = {}
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: TokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      employeeId: user.employeeId,
      name: user.name,
    };

    const accessToken = this.generateAccessToken(payload);
    const refreshToken = this.generateRefreshToken(payload);

    // Store refresh token in DB for rotation & revocation tracking
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        ipAddress: meta.ipAddress || null,
        userAgent: meta.userAgent ? meta.userAgent.slice(0, 500) : null,
        lastUsedAt: new Date(),
        expiresAt,
      },
    });

    return { accessToken, refreshToken };
  }

  static async rotateRefreshToken(
    oldRefreshToken: string,
    meta: SessionMeta = {}
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const decoded = this.verifyRefreshToken(oldRefreshToken);

    const storedToken = await prisma.refreshToken.findUnique({
      where: { token: oldRefreshToken },
      include: { user: { include: { clientProfile: true } } },
    });

    if (!storedToken || storedToken.revoked || storedToken.expiresAt < new Date()) {
      // Possible token reuse attempt: revoke all tokens for this user!
      if (storedToken) {
        await prisma.refreshToken.updateMany({
          where: { userId: storedToken.userId },
          data: { revoked: true },
        });
      }
      throw new Error('Invalid or revoked refresh token');
    }

    if (!storedToken.user.isActive) {
      throw new Error('Account has been deactivated');
    }

    if (
      storedToken.user.role === Role.CLIENT &&
      (!storedToken.user.clientProfile || storedToken.user.clientProfile.status === ClientStatus.INACTIVE)
    ) {
      throw new Error('Client portal account is inactive');
    }

    // Mark old token as revoked
    await prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revoked: true, lastUsedAt: new Date() },
    });

    // Create new session preserving metadata
    return this.createSession(storedToken.user, {
      ipAddress: meta.ipAddress || storedToken.ipAddress || undefined,
      userAgent: meta.userAgent || storedToken.userAgent || undefined,
    });
  }

  static async revokeSession(refreshToken: string): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: { token: refreshToken },
      data: { revoked: true },
    });
  }
}
