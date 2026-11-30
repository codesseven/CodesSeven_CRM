import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, ShieldCheck, CheckCircle, AlertCircle, Sparkles } from 'lucide-react';
import api from '../services/api';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setSuccess(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Something went wrong. Please try again.');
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
          backgroundSize: '40px 40px',
        }}
      />
      {/* Ambient Orbs */}
      <div className="absolute top-1/4 left-1/3 w-[500px] h-[500px] bg-gradient-to-tr from-brand-600/20 to-accent-cyan/20 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute -bottom-20 right-1/4 w-[400px] h-[400px] bg-brand-500/10 rounded-full blur-[100px] pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 px-4">
        {/* Brand Header */}
        <div className="text-center">
          <div className="inline-block p-3.5 bg-slate-900/90 rounded-2xl shadow-2xl shadow-brand-500/20 border border-slate-700/80 mb-4 backdrop-blur-xl">
            <img src="/brand/codesseven-logo.jpg" alt="CodesSeven Technologies" className="h-14 w-auto object-contain mx-auto" />
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">CodesSeven Technologies</h2>
          <p className="mt-1 text-xs text-accent-cyan font-medium tracking-wide">
            We Engineer Scalable Software, Cloud &amp; AI Systems.
          </p>
          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700/80 text-[11px] font-semibold text-slate-300 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <ShieldCheck className="w-3.5 h-3.5 text-accent-cyan" />
            <span>256-Bit SSL Encrypted CRM Gateway</span>
          </div>
        </div>

        {/* Card */}
        <div className="mt-6 bg-slate-900/80 backdrop-blur-2xl py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-800/80 relative">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-brand-500 to-transparent" />

          {!success ? (
            <>
              <div className="mb-6 text-center">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-brand-500/10 border border-brand-500/30 mb-3">
                  <Sparkles className="w-5 h-5 text-brand-400" />
                </div>
                <h3 className="text-base font-bold text-white">Forgot Your Password?</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Enter your registered email and we'll send you a secure reset link.
                </p>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{error}</span>
                </div>
              )}

              <form className="space-y-4" onSubmit={handleSubmit}>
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
                      placeholder="admin@codesseven.com"
                      className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-950/80 border border-slate-700/80 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-accent-cyan focus:border-transparent transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl shadow-lg shadow-brand-600/30 text-xs font-black text-white bg-gradient-to-r from-brand-600 via-accent-blue to-accent-cyan hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500 transition duration-200 disabled:opacity-50"
                >
                  {isLoading ? 'Sending Reset Link...' : 'Send Reset Link'}
                </button>
              </form>
            </>
          ) : (
            /* Success State */
            <div className="text-center py-4">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 mb-4">
                <CheckCircle className="w-7 h-7 text-emerald-400" />
              </div>
              <h3 className="text-base font-bold text-white mb-2">Check Your Inbox</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                If <span className="text-white font-semibold">{email}</span> is registered,
                a password reset link has been sent. The link expires in <span className="text-accent-cyan font-semibold">1 hour</span>.
              </p>
              <div className="mt-5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] text-left">
                <p className="font-semibold mb-1">📌 Didn't receive it?</p>
                <ul className="list-disc list-inside space-y-0.5 text-amber-200/80">
                  <li>Check your spam / junk folder</li>
                  <li>Make sure the email is correct</li>
                  <li>Wait a few minutes and try again</li>
                </ul>
              </div>
            </div>
          )}

          {/* Back to Login */}
          <div className="mt-6 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-accent-cyan transition font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
