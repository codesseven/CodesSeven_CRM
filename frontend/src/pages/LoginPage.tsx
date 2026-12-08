import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { Lock, Mail, ArrowRight, ShieldCheck, AlertCircle, Eye, EyeOff } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorChallenge, setTwoFactorChallenge] = useState<{ tempToken: string } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { login, verifyTwoFactor } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      if (twoFactorChallenge) {
        const loggedInUser = await verifyTwoFactor(twoFactorChallenge.tempToken, otpCode);
        if (loggedInUser.role === 'CLIENT') {
          navigate('/portal');
        } else {
          navigate('/');
        }
        return;
      }

      const result = await login(email, password);
      if (result.requiresTwoFactor && result.tempToken) {
        setTwoFactorChallenge({ tempToken: result.tempToken });
        setOtpCode('');
        return;
      }

      const loggedInUser = result.user!;
      // Intelligent Role-Based Redirection: Single Login Gateway for all roles
      if (loggedInUser.role === 'CLIENT') {
        navigate('/portal');
      } else {
        navigate('/');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Invalid credentials or connection error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070b14] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden font-sans">
      {/* Cyber Grid Background */}
      <div 
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: 'linear-gradient(#00d2ff 1px, transparent 1px), linear-gradient(90deg, #00d2ff 1px, transparent 1px)',
          backgroundSize: '40px 40px'
        }}
      ></div>

      {/* Futuristic Glowing Ambient Orbs */}
      <div className="absolute top-1/4 left-1/3 w-[500px] h-[500px] bg-gradient-to-tr from-brand-600/20 to-accent-cyan/20 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute -bottom-20 right-1/4 w-[400px] h-[400px] bg-brand-500/10 rounded-full blur-[100px] pointer-events-none"></div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 px-4">
        {/* Brand Header */}
        <div className="text-center">
          <div className="inline-block p-3.5 bg-slate-900/90 rounded-2xl shadow-2xl shadow-brand-500/20 border border-slate-700/80 mb-4 backdrop-blur-xl">
            <img
              src="/brand/codesseven-logo.jpg"
              alt="CodesSeven Technologies"
              className="h-14 w-auto object-contain mx-auto"
            />
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight flex items-center justify-center gap-2">
            CodesSeven Technologies
          </h2>
          <p className="mt-1 text-xs text-accent-cyan font-medium tracking-wide">
            We Engineer Scalable Software, Cloud & AI Systems.
          </p>
          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700/80 text-[11px] font-semibold text-slate-300 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <ShieldCheck className="w-3.5 h-3.5 text-accent-cyan" />
            <span>256-Bit SSL Encrypted CRM Gateway</span>
          </div>
        </div>

        {/* Unified Login Card */}
        <div className="mt-6 bg-slate-900/80 backdrop-blur-2xl py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-800/80 relative">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-brand-500 to-transparent"></div>

          {error && (
            <div className="mb-5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5 animate-shake">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleLogin}>
            {twoFactorChallenge ? (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/30 text-cyan-200 text-xs">
                  <p className="font-bold">Two-Factor Authentication Required</p>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Enter the 6-digit code from your authenticator app or a one-time recovery code.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Verification Code
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456 or ABCD-1234"
                    className="block w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-700/80 rounded-xl text-white text-sm font-mono tracking-widest text-center placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-accent-cyan focus:border-transparent transition"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTwoFactorChallenge(null);
                    setOtpCode('');
                    setError('');
                  }}
                  className="text-[11px] text-slate-400 hover:text-white transition"
                >
                  ← Back to Email & Password
                </button>
              </div>
            ) : (
              <>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Corporate or Client Email
              </label>
              <div className="relative rounded-xl shadow-inner">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@codesseven.com or client email"
                  className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-950/80 border border-slate-700/80 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-accent-cyan focus:border-transparent transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-300">
                  Secure Password
                </label>
              </div>
              <div className="relative rounded-xl shadow-inner">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="h-4 w-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="block w-full pl-10 pr-10 py-2.5 bg-slate-950/80 border border-slate-700/80 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-accent-cyan focus:border-transparent transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-cyan-400 focus:outline-none transition cursor-pointer"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4 text-accent-cyan" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1">
              <label className="flex items-center text-slate-400 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded bg-slate-950 border-slate-700 text-brand-500 focus:ring-0 mr-1.5" />
                <span>Remember this workstation</span>
              </label>
              <Link
                to="/forgot-password"
                className="text-accent-cyan hover:text-cyan-300 font-semibold transition text-[10px]"
              >
                Forgot Password?
              </Link>
            </div>
              </>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl shadow-lg shadow-brand-600/30 text-xs font-black text-white bg-gradient-to-r from-brand-600 via-accent-blue to-accent-cyan hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500 transition duration-200 disabled:opacity-50"
            >
              {isLoading ? 'Authenticating...' : 'Sign In to Workspace'}
              {!isLoading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
