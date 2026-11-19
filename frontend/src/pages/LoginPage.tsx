import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Lock, Mail, ArrowRight, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Invalid credentials or connection error');
    } finally {
      setIsLoading(false);
    }
  };

  const setDemoCredentials = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Password@123');
    setError('');
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Gradient Orbs */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-brand-600/20 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-accent-cyan/15 rounded-full blur-3xl pointer-events-none"></div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        {/* Brand Logo & Presentation */}
        <div className="text-center">
          <div className="inline-block p-3 bg-white rounded-2xl shadow-xl shadow-brand-900/30 border border-slate-700/40 mb-4">
            <img
              src="/brand/codesseven-logo.jpg"
              alt="CodesSeven Technologies"
              className="h-16 w-auto object-contain mx-auto"
            />
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight">CodesSeven Technologies</h2>
          <p className="mt-1 text-xs text-accent-cyan font-medium tracking-wide">
            We Engineer Scalable Software, Cloud & AI Systems.
          </p>
          <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-[11px] font-semibold text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-400" />
            <span>Production CRM Portal</span>
          </div>
        </div>

        {/* Login Card */}
        <div className="mt-6 bg-slate-800/90 backdrop-blur-md py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-700/60">
          {error && (
            <div className="mb-5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleLogin}>
            <div>
              <label className="block text-xs font-semibold text-slate-300">Company Email Address</label>
              <div className="mt-1 relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Mail className="h-4 w-4 text-slate-400" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@codesseven.com"
                  className="block w-full pl-9 pr-3 py-2 bg-slate-900/80 border border-slate-700 rounded-lg text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">Password</label>
              <div className="mt-1 relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="h-4 w-4 text-slate-400" />
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="block w-full pl-9 pr-3 py-2 bg-slate-900/80 border border-slate-700 rounded-lg text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <label className="flex items-center text-slate-400 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded bg-slate-900 border-slate-700 text-brand-500 focus:ring-0 mr-1.5" />
                Remember this workstation
              </label>
              <span className="text-slate-500 text-[10px]">Secure SSL Encrypted</span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-lg shadow-lg text-xs font-bold text-white bg-gradient-to-r from-brand-600 to-accent-blue hover:from-brand-500 hover:to-brand-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500 transition duration-150 disabled:opacity-50"
            >
              {isLoading ? 'Verifying Credentials...' : 'Sign In to CRM'}
              {!isLoading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Quick Demo Role Selector */}
          <div className="mt-6 pt-5 border-t border-slate-700/60">
            <p className="text-[11px] font-bold text-slate-400 text-center uppercase tracking-wider mb-2.5">
              Select Role for Instant Testing:
            </p>
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <button
                type="button"
                onClick={() => setDemoCredentials('admin@codesseven.com')}
                className="p-2 text-left bg-slate-900/80 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-300 font-medium transition"
              >
                <span className="font-bold text-brand-400 block">👑 Super Admin</span>
                admin@codesseven.com
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('operations@codesseven.com')}
                className="p-2 text-left bg-slate-900/80 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-300 font-medium transition"
              >
                <span className="font-bold text-accent-cyan block">⚡ Operations Admin</span>
                operations@codesseven.com
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('sales@codesseven.com')}
                className="p-2 text-left bg-slate-900/80 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-300 font-medium transition"
              >
                <span className="font-bold text-emerald-400 block">📈 Sales Manager</span>
                sales@codesseven.com
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('employee@codesseven.com')}
                className="p-2 text-left bg-slate-900/80 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-300 font-medium transition"
              >
                <span className="font-bold text-amber-400 block">💼 Employee / BDE</span>
                employee@codesseven.com
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('accounts@codesseven.com')}
                className="p-2 text-left bg-slate-900/80 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-300 font-medium transition"
              >
                <span className="font-bold text-purple-400 block">💰 Accounts / Finance</span>
                accounts@codesseven.com
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('client@hotelakshaypalace.com')}
                className="p-2 text-left bg-slate-900/80 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-300 font-medium transition"
              >
                <span className="font-bold text-cyan-400 block">🏨 Client Portal</span>
                client@hotelakshaypalace.com
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
