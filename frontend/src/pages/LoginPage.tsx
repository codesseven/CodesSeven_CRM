import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Lock, Mail, ArrowRight, ShieldCheck, AlertCircle, Sparkles, Building, Briefcase, UserCheck } from 'lucide-react';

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
      const loggedInUser = await login(email, password);
      
      // Intelligent Role-Based Redirection: Single Login Gateway for all roles
      if (loggedInUser.role === 'CLIENT') {
        navigate('/portal');
      } else {
        navigate('/dashboard');
      }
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
                <span className="text-[10px] text-slate-500 font-mono">Password@123</span>
              </div>
              <div className="relative rounded-xl shadow-inner">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="h-4 w-4" />
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-950/80 border border-slate-700/80 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-accent-cyan focus:border-transparent transition"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1">
              <label className="flex items-center text-slate-400 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded bg-slate-950 border-slate-700 text-brand-500 focus:ring-0 mr-1.5" />
                <span>Remember this workstation</span>
              </label>
              <span className="text-slate-500 text-[10px]">Zero Trust RBAC</span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl shadow-lg shadow-brand-600/30 text-xs font-black text-white bg-gradient-to-r from-brand-600 via-accent-blue to-accent-cyan hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500 transition duration-200 disabled:opacity-50"
            >
              {isLoading ? 'Authenticating...' : 'Sign In to Workspace'}
              {!isLoading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Quick Demo Role Selector */}
          <div className="mt-6 pt-5 border-t border-slate-800">
            <p className="text-[10px] font-black text-slate-400 text-center uppercase tracking-wider mb-2.5 flex items-center justify-center gap-1.5">
              <Sparkles className="w-3 h-3 text-accent-cyan" />
              <span>Instant One-Click Role Selector</span>
            </p>
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <button
                type="button"
                onClick={() => setDemoCredentials('admin@codesseven.com')}
                className="p-2 text-left bg-slate-950/70 hover:bg-slate-800/90 border border-slate-800 hover:border-brand-500 rounded-xl text-slate-300 transition group"
              >
                <span className="font-extrabold text-brand-400 block group-hover:text-brand-300">👑 Super Admin</span>
                <span className="text-slate-400 text-[9px] block">Ganesh Gadhe</span>
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('operations@codesseven.com')}
                className="p-2 text-left bg-slate-950/70 hover:bg-slate-800/90 border border-slate-800 hover:border-accent-cyan rounded-xl text-slate-300 transition group"
              >
                <span className="font-extrabold text-accent-cyan block group-hover:text-cyan-300">⚡ Operations Admin</span>
                <span className="text-slate-400 text-[9px] block">Rahul Deshmukh</span>
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('sales@codesseven.com')}
                className="p-2 text-left bg-slate-950/70 hover:bg-slate-800/90 border border-slate-800 hover:border-emerald-500 rounded-xl text-slate-300 transition group"
              >
                <span className="font-extrabold text-emerald-400 block group-hover:text-emerald-300">📈 Sales Manager</span>
                <span className="text-slate-400 text-[9px] block">Pooja Sharma</span>
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('employee@codesseven.com')}
                className="p-2 text-left bg-slate-950/70 hover:bg-slate-800/90 border border-slate-800 hover:border-amber-500 rounded-xl text-slate-300 transition group"
              >
                <span className="font-extrabold text-amber-400 block group-hover:text-amber-300">💼 Sales Executive</span>
                <span className="text-slate-400 text-[9px] block">Amit Patil</span>
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('accounts@codesseven.com')}
                className="p-2 text-left bg-slate-950/70 hover:bg-slate-800/90 border border-slate-800 hover:border-purple-500 rounded-xl text-slate-300 transition group"
              >
                <span className="font-extrabold text-purple-400 block group-hover:text-purple-300">💰 Accounts & Finance</span>
                <span className="text-slate-400 text-[9px] block">Snehal Kulkarni</span>
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials('client.sayaji@codesseven.com')}
                className="p-2 text-left bg-slate-950/70 hover:bg-slate-800/90 border border-slate-800 hover:border-cyan-400 rounded-xl text-slate-300 transition group"
              >
                <span className="font-extrabold text-cyan-400 block group-hover:text-cyan-300">🏨 Client Portal</span>
                <span className="text-slate-400 text-[9px] block">Sayaji Hotels Ltd.</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
