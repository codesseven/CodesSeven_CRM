import { Request, Response } from 'express';
import { ClientStatus, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AuthService } from '../services/authService';
import { ClientRbacService } from '../services/clientRbacService';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { extractClientIp, logAudit } from '../middleware/auditMiddleware';
import { EmailService } from '../services/emailService';
import { decryptSecret, hashBackupCode, verifyTotpToken } from '../utils/cryptoUtil';
import crypto from 'crypto';

export class AuthController {
  static async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        res.status(400).json({ success: false, message: 'Email and password are required' });
        return;
      }

      const normalizedEmail = String(email).toLowerCase().trim();

      const user = await prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
        include: {
          employeeProfile: true,
          clientProfile: true,
        },
      });

      if (!user) {
        await logAudit(req as AuthenticatedRequest, 'LOGIN_FAILED', 'AUTH', undefined, null, { email: normalizedEmail, reason: 'User not found' });
        res.status(401).json({ success: false, message: 'Invalid email or password' });
        return;
      }

      if (!user.isActive) {
        await logAudit(req as AuthenticatedRequest, 'LOGIN_BLOCKED', 'AUTH', user.id, null, { email: normalizedEmail, reason: 'Account deactivated' });
        res.status(403).json({ success: false, message: 'Your account has been deactivated. Please contact your Administrator.' });
        return;
      }

      if (user.role === Role.CLIENT) {
        if (!user.clientProfile) {
          await logAudit(req as AuthenticatedRequest, 'LOGIN_BLOCKED', 'AUTH', user.id, null, { email: normalizedEmail, reason: 'Unlinked client profile' });
          res.status(403).json({ success: false, message: 'No active client profile is linked to this portal account. Please contact your Administrator.' });
          return;
        }
        if (user.clientProfile.status === ClientStatus.INACTIVE) {
          await logAudit(req as AuthenticatedRequest, 'LOGIN_BLOCKED', 'AUTH', user.id, null, { email: normalizedEmail, reason: 'Client account inactive' });
          res.status(403).json({ success: false, message: 'Your client account is currently inactive. Please contact your Administrator.' });
          return;
        }
      }

      const isMatch = await AuthService.verifyPassword(password, user.passwordHash);
      if (!isMatch) {
        await logAudit(req as AuthenticatedRequest, 'LOGIN_FAILED', 'AUTH', user.id, null, { email, reason: 'Incorrect password' });
        res.status(401).json({ success: false, message: 'Invalid email or password' });
        return;
      }

      // Enforce 2FA verification when enabled for the user
      if (user.twoFactorEnabled && user.twoFactorSecret) {
        const otpCode = String(req.body.otpCode || '').trim();
        if (!otpCode) {
          const tempToken = AuthService.generate2faChallengeToken(user.id);
          res.json({
            success: true,
            requiresTwoFactor: true,
            tempToken,
            twoFactorMethod: user.twoFactorMethod || 'TOTP',
            message: 'Two-factor authentication code required.',
          });
          return;
        }

        const verified = await AuthController.verifyUser2faCode(user, otpCode);
        if (!verified) {
          await logAudit(req as AuthenticatedRequest, 'LOGIN_FAILED', 'AUTH', user.id, null, {
            email: user.email,
            reason: 'Invalid 2FA verification code',
          });
          res.status(401).json({ success: false, message: 'Invalid two-factor authentication code.' });
          return;
        }
      }

      const { accessToken, refreshToken } = await AuthService.createSession(user, {
        ipAddress: extractClientIp(req),
        userAgent: String(req.headers['user-agent'] || 'Unknown'),
      });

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

  private static async verifyUser2faCode(user: any, code: string): Promise<boolean> {
    const clean = String(code || '').trim();
    if (!clean) return false;
    const plainSecret = decryptSecret(user.twoFactorSecret);
    if (plainSecret && verifyTotpToken(plainSecret, clean)) {
      return true;
    }

    // Check one-time backup recovery codes
    if (user.twoFactorBackupCodes) {
      try {
        const hashedCodes: string[] = JSON.parse(user.twoFactorBackupCodes);
        const candidateHash = hashBackupCode(clean);
        const idx = hashedCodes.indexOf(candidateHash);
        if (idx !== -1) {
          hashedCodes.splice(idx, 1);
          await prisma.user.update({
            where: { id: user.id },
            data: { twoFactorBackupCodes: JSON.stringify(hashedCodes) },
          });
          return true;
        }
      } catch {
        // ignore malformed backup codes
      }
    }

    return false;
  }

  static async verifyTwoFactorLogin(req: Request, res: Response): Promise<void> {
    try {
      const { tempToken, otpCode } = req.body;
      if (!tempToken || !otpCode) {
        res.status(400).json({ success: false, message: 'Challenge token and 2FA code are required.' });
        return;
      }

      const { userId } = AuthService.verify2faChallengeToken(String(tempToken));
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { employeeProfile: true, clientProfile: true },
      });

      if (!user || !user.isActive || !user.twoFactorEnabled) {
        res.status(401).json({ success: false, message: 'Two-factor verification is not active for this user.' });
        return;
      }

      const ok = await AuthController.verifyUser2faCode(user, String(otpCode));
      if (!ok) {
        await logAudit(req as AuthenticatedRequest, 'LOGIN_FAILED', 'AUTH', user.id, null, {
          email: user.email,
          reason: 'Invalid 2FA verification code',
        });
        res.status(401).json({ success: false, message: 'Invalid verification or backup code.' });
        return;
      }

      const { accessToken, refreshToken } = await AuthService.createSession(user, {
        ipAddress: extractClientIp(req),
        userAgent: String(req.headers['user-agent'] || 'Unknown'),
      });

      await logAudit(req as AuthenticatedRequest, 'LOGIN', 'USER', user.id, null, {
        email: user.email,
        role: user.role,
        twoFactorVerified: true,
      });

      res.json({
        success: true,
        message: 'Two-factor authentication verified',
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
            twoFactorEnabled: user.twoFactorEnabled,
            department: user.employeeProfile?.department || null,
            designation: user.employeeProfile?.designation || null,
            clientId: user.clientProfile?.id || null,
          },
        },
      });
    } catch (error: any) {
      res.status(401).json({ success: false, message: error?.message || '2FA verification failed' });
    }
  }

  static async refreshToken(req: Request, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;
      if (!refreshToken) {
        res.status(400).json({ success: false, message: 'Refresh token is required' });
        return;
      }

      const tokens = await AuthService.rotateRefreshToken(refreshToken, {
        ipAddress: extractClientIp(req),
        userAgent: String(req.headers['user-agent'] || 'Unknown'),
      });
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

      if (user.role === Role.CLIENT) {
        const canChangePwd = await ClientRbacService.hasClientPermission(
          user.id,
          user.role,
          'PORTAL_PROFILE',
          'changePassword'
        );
        if (!canChangePwd) {
          res.status(403).json({
            success: false,
            message: 'Forbidden: Password changes are currently disabled for your Client Portal account.',
          });
          return;
        }
      }

      const isMatch = await AuthService.verifyPassword(oldPassword, user.passwordHash);
      if (!isMatch) {
        await logAudit(req, 'CHANGE_PASSWORD_FAILED', 'USER', user.id, null, {
          email: user.email,
          reason: 'Current password mismatch',
        });
        res.status(400).json({ success: false, message: 'Current password does not match' });
        return;
      }

      const newHash = await AuthService.hashPassword(newPassword);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      });

      await logAudit(req, 'CHANGE_PASSWORD', 'USER', user.id, null, {
        email: user.email,
        status: 'SUCCESS',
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

      const normalizedEmail = String(email).toLowerCase().trim();

      const user = await prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
        include: { clientProfile: true },
      });

      if (
        !user ||
        !user.isActive ||
        (user.role === Role.CLIENT &&
          (!user.clientProfile || user.clientProfile.status === ClientStatus.INACTIVE))
      ) {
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
