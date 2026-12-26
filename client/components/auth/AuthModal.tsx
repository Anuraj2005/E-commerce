'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Sparkles, Lock, Eye, EyeOff } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import GoogleSignInButton from './GoogleSignInButton';

export default function AuthModal() {
  const isOpen = useAuthStore((s) => s.isAuthModalOpen);
  const closeAuthModal = useAuthStore((s) => s.closeAuthModal);
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const isLoading = useAuthStore((s) => s.isLoading);

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (tab === 'login') {
        await login(email, password);
      } else {
        await register({ name, email, phone, password });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={closeAuthModal}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-sm shadow-2xl border border-brand-border"
          >
        {/* Header */}
        <div className="relative bg-brand-blush px-6 py-5 text-center border-b border-brand-border">
          <div className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white border border-brand-gold/50 text-brand-gold mb-2">
            <Sparkles className="w-4 h-4" />
          </div>
          <h3 className="font-serif uppercase tracking-widest text-lg text-brand-charcoal">
            Welcome to Artistic Fusion
          </h3>
          <p className="font-serif italic text-xs text-brand-gold mt-0.5">
            something handmade is so much more beautiful
          </p>
          <button
            type="button"
            onClick={closeAuthModal}
            className="absolute right-4 top-4 p-1 text-brand-muted hover:text-brand-charcoal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-2 border-b border-brand-border text-xs font-semibold uppercase tracking-widest">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`py-3.5 transition-colors ${
              tab === 'login'
                ? 'bg-white text-brand-crimson border-b-2 border-brand-crimson'
                : 'bg-brand-surface text-brand-muted hover:text-brand-charcoal'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`py-3.5 transition-colors ${
              tab === 'register'
                ? 'bg-white text-brand-crimson border-b-2 border-brand-crimson'
                : 'bg-brand-surface text-brand-muted hover:text-brand-charcoal'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-brand-crimson">
              {error}
            </div>
          )}

          {tab === 'register' && (
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-charcoal mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ananya Sharma"
                className="w-full text-sm border-brand-border focus:border-brand-gold focus:ring-brand-gold"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-charcoal mb-1">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full text-sm border-brand-border focus:border-brand-gold focus:ring-brand-gold"
            />
          </div>

          {tab === 'register' && (
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-charcoal mb-1">
                Mobile Number (for Delivery Updates)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full text-sm border-brand-border focus:border-brand-gold focus:ring-brand-gold"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-charcoal mb-1">
              Password *
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={tab === 'register' ? 8 : 6}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tab === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full pr-10 text-sm border-brand-border focus:border-brand-gold focus:ring-brand-gold"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 px-3 flex items-center text-brand-muted hover:text-brand-charcoal transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="btn-luxury w-full py-3.5 bg-brand-charcoal text-white hover:bg-brand-gold text-xs font-semibold uppercase tracking-widest disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {isLoading
                ? 'Please wait...'
                : tab === 'login'
                ? 'Sign In to Continue'
                : 'Create Account'}
            </span>
          </button>

          <GoogleSignInButton
            text={tab === 'register' ? 'signup_with' : 'continue_with'}
            onError={(msg) => setError(msg)}
          />
        </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
