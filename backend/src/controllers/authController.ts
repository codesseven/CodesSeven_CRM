import { Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthService } from '../services/authService';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { logAudit } from '../middleware/auditMiddleware';
import { EmailService } from '../services/emailService';
import crypto from 'crypto';

export class AuthController {
  static async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        res.status(400).json({ success: false, message: 'Email and password are required' });
        return;
      }

      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase().trim() },
        include: {
          employeeProfile: true,
          clientProfile: true,
        },
      });

      if (!user) {
        await logAudit(req as AuthenticatedRequest, 'LOGIN_FAILED', 'AUTH', undefined, null, { email, reason: 'User not found' });
        res.status(401).json({ success: false, message: 'Invalid email or password' });
        return;
      }

      if (!user.isActive) {
        await logAudit(req as AuthenticatedRequest, 'LOGIN_BLOCKED', 'AUTH', user.id, null, { email, reason: 'Account deactivated' });
        res.status(403).json({ success: false, message: 'Your account has been deactivated. Please contact your Administrator.' });
        return;
      }

      const isMatch = await AuthService.verifyPassword(password, user.passwordHash);
      if (!isMatch) {
        await logAudit(req as AuthenticatedRequest, 'LOGIN_FAILED', 'AUTH', user.id, null, { email, reason: 'Incorrect password' });
        res.status(401).json({ success: false, message: 'Invalid email or password' });
        return;
      }

      const { accessToken, refreshToken } = await AuthService.createSession(user);

      // Audit log login
      await logAudit(req as AuthenticatedRequest, 'LOGIN', 'USER', user.id, null, { email: user.email, role: user.role });

      res.json({
        success: true,
        message: 'Authentication successful',
        data: {
          accessToken,
          refreshToken,
          user: {
            id: user.id,
            employeeId: user.employeeId,
            email: user.email,
            name: user.name,
            role: user.role,
            phone: user.phone,
            avatarUrl: user.avatarUrl,
            department: user.employeeProfile?.department || null,
            designation: user.employeeProfile?.designation || null,
            clientId: user.clientProfile?.id || null,
          },
        },
      });
    } catch (error: any) {
      console.error('Login error:', error);
      res.status(500).json({ success: false, message: 'Internal server error during authentication' });
    }
  }

  static async refreshToken(req: Request, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;
      if (!refreshToken) {
        res.status(400).json({ success: false, message: 'Refresh token is required' });
        return;
      }

      const tokens = await AuthService.rotateRefreshToken(refreshToken);
      res.json({
        success: true,
        message: 'Tokens rotated successfully',
        data: tokens,
      });
    } catch (error: any) {
      res.status(401).json({ success: false, message: error.message || 'Token refresh failed' });
    }
  }

  static async logout(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;
      if (refreshToken) {
        await AuthService.revokeSession(refreshToken);
      }
      res.json({ success: true, message: 'Logged out successfully' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Logout error' });
    }
  }

  static async getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        include: {
          employeeProfile: true,
          clientProfile: true,
        },
      });

      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      res.json({
        success: true,
        data: {
          id: user.id,
          employeeId: user.employeeId,
          email: user.email,
          name: user.name,
          role: user.role,
          phone: user.phone,
          avatarUrl: user.avatarUrl,
          department: user.employeeProfile?.department || null,
          designation: user.employeeProfile?.designation || null,
          clientId: user.clientProfile?.id || null,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to fetch user profile' });
    }
  }

  static async changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { oldPassword, newPassword } = req.body;
      if (!oldPassword || !newPassword || newPassword.length < 6) {
        res.status(400).json({ success: false, message: 'Valid old password and new password (min 6 chars) required' });
        return;
      }

      const user = await prisma.user.findUnique({ where: { id: req.user?.userId } });
      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      const isMatch = await AuthService.verifyPassword(oldPassword, user.passwordHash);
      if (!isMatch) {
        res.status(400).json({ success: false, message: 'Current password does not match' });
        return;
      }

      const newHash = await AuthService.hashPassword(newPassword);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      });

      res.json({ success: true, message: 'Password changed successfully' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to change password' });
    }
  }

  // ─── Forgot Password ──────────────────────────────────────────────────────────
  static async forgotPassword(req: Request, res: Response): Promise<void> {
    try {
      const { email } = req.body;
      if (!email) {
        res.status(400).json({ success: false, message: 'Email address is required' });
        return;
      }

      // Always return generic success to prevent user enumeration
      const genericSuccess = {
        success: true,
        message: 'If that email is registered, a password reset link has been sent.',
      };

      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase().trim() },
      });

      if (!user || !user.isActive) {
        res.json(genericSuccess);
        return;
      }

      // Invalidate any existing unused tokens for this user
      await (prisma as any).passwordResetToken.updateMany({
        where: { userId: user.id, used: false },
        data: { used: true },
      });

      // Generate a secure 32-byte random token
      const rawToken = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await (prisma as any).passwordResetToken.create({
        data: {
          token: rawToken,
          userId: user.id,
          expiresAt,
        },
      });

      // Build reset URL
      const appUrl = process.env.APP_URL || 'http://localhost:5173';
      const resetUrl = `${appUrl}/reset-password?token=${rawToken}`;

      // Log to console as development fallback
      console.log(`\n🔑 [DEV] Password Reset Link for ${user.email}:\n${resetUrl}\n`);

      // Send email (non-blocking — don't fail the request if email fails)
      const { subject, html } = EmailService.renderTemplate('PASSWORD_RESET', {
        name: user.name,
        resetUrl,
        expiresInHours: 1,
      });

      EmailService.sendEmail({
        to: user.email,
        subject,
        htmlContent: html,
        templateName: 'PASSWORD_RESET',
      }).catch((err: any) => console.error('Reset email send error:', err));

      res.json(genericSuccess);
    } catch (error: any) {
      console.error('Forgot password error:', error);
      res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  // ─── Reset Password ───────────────────────────────────────────────────────────
  static async resetPassword(req: Request, res: Response): Promise<void> {
    try {
      const { token, newPassword } = req.body;

      if (!token || !newPassword) {
        res.status(400).json({ success: false, message: 'Token and new password are required' });
        return;
      }

      if (newPassword.length < 8) {
        res.status(400).json({ success: false, message: 'Password must be at least 8 characters long' });
        return;
      }

      const resetToken = await (prisma as any).passwordResetToken.findUnique({
        where: { token },
        include: { user: true },
      });

      if (!resetToken) {
        res.status(400).json({ success: false, message: 'Invalid or expired reset link. Please request a new one.' });
        return;
      }

      if (resetToken.used) {
        res.status(400).json({ success: false, message: 'This reset link has already been used. Please request a new one.' });
        return;
      }

      if (resetToken.expiresAt < new Date()) {
        res.status(400).json({ success: false, message: 'This reset link has expired. Please request a new one.' });
        return;
      }

      if (!resetToken.user.isActive) {
        res.status(403).json({ success: false, message: 'Account is deactivated. Contact your administrator.' });
        return;
      }

      // Hash new password and update user
      const newHash = await AuthService.hashPassword(newPassword);

      await prisma.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash: newHash },
      });

      // Mark token as used
      await (prisma as any).passwordResetToken.update({
        where: { id: resetToken.id },
        data: { used: true },
      });

      // Revoke all active sessions for security
      await prisma.refreshToken.updateMany({
        where: { userId: resetToken.userId, revoked: false },
        data: { revoked: true },
      });

      await logAudit(req as AuthenticatedRequest, 'PASSWORD_RESET', 'USER', resetToken.userId, null, {
        email: resetToken.user.email,
      });

      res.json({ success: true, message: 'Password has been reset successfully. You can now log in with your new password.' });
    } catch (error: any) {
      console.error('Reset password error:', error);
      res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }
}
