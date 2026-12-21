import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import type { UserProfile } from '../types';
import { setAuthToken } from '../lib/api';

const HERO_RESIDENCE_URL = '/src/assets/images/acma_hero_residence_1797845264470.jpg';

interface AuthPageProps {
  hasAccounts: boolean;
  onAuthenticated: (user: UserProfile) => void;
}

function AcmaMarkLarge() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" fill="#142C32" stroke="#B89253" strokeOpacity="0.55" />
      <path d="M8 23L16 8.5L24 23" stroke="#E5C890" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11.6 18.2H20.4" stroke="#E5C890" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M16 18.2V23" stroke="#5EEAD4" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.9" />
    </svg>
  );
}

export function AuthPage({ hasAccounts, onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<'register' | 'login'>(hasAccounts ? 'login' : 'register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(
    hasAccounts ? '' : 'Welcome to ACMA Real Estate Company. Create your account first, then sign in to access the dashboard.'
  );

  function switchMode(next: 'register' | 'login') {
    setMode(next);
    setError('');
    setPassword('');
    setConfirmPassword('');
    if (next === 'register') {
      setNotice('');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not create account.');
        }
        // Prompt user to sign in after account creation
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        setNotice('Account created successfully. Please sign in with your password to continue.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Registration failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Login flow
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid email or password.');
      }
      setAuthToken(data.token);
      onAuthenticated(data.user as UserProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[#F4F3EF]">
      {/* Left Architectural Showcase Column */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between p-12 bg-[#0D1F23] text-[#FAF8F4] overflow-hidden">
        <img
          src={HERO_RESIDENCE_URL}
          alt="ACMA Real Estate Company luxury residence at twilight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#091518]/95 via-[#0B1B1F]/70 to-[#0B1B1F]/45"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-3.5">
          <AcmaMarkLarge />
          <div className="leading-tight">
            <span className="font-display text-2xl font-medium tracking-tight text-[#FAF8F4] block">
              ACMA
            </span>
            <span className="text-xs text-[#C7D4D6] tracking-wide block">
              Real Estate Company
            </span>
          </div>
        </div>

        <div className="relative max-w-xl space-y-6">
          <h1 className="font-display text-4xl xl:text-[2.75rem] font-medium leading-[1.12] tracking-tight text-[#FAF8F4] [text-wrap:balance]">
            Intelligent voice calling, grounded in your property portfolio.
          </h1>
          <p className="text-sm xl:text-[15px] leading-relaxed text-[#D2DCDF] max-w-lg">
            Automate buyer inquiries, retrieve accurate project details via RAG, qualify high-intent leads, and confirm verified site visits from a single executive workspace.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15 text-xs">
            <div>
              <p className="font-semibold text-[#DFBE82]">Voice Concierge</p>
              <p className="mt-1 text-[#C2CFD1] leading-relaxed">
                Inbound & outbound calling with consent safeguards.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#DFBE82]">RAG Knowledge</p>
              <p className="mt-1 text-[#C2CFD1] leading-relaxed">
                Answers strictly grounded in PDF, CSV & TXT docs.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#DFBE82]">Site Visits</p>
              <p className="mt-1 text-[#C2CFD1] leading-relaxed">
                Real slot verification before any confirmation.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-md mx-auto space-y-7">
          {/* Mobile Brand Mark */}
          <div className="flex lg:hidden items-center gap-3">
            <AcmaMarkLarge />
            <div className="leading-tight">
              <span className="font-display text-xl font-medium text-[#0D1F23] block">ACMA</span>
              <span className="text-[11px] text-slate-600 block">Real Estate Company</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display text-3xl font-medium tracking-tight text-[#0D1F23]">
              {mode === 'register' ? 'Create your account' : 'Sign in to workspace'}
            </h2>
            <p className="text-sm text-slate-600">
              {mode === 'register'
                ? 'Set up your ACMA Real Estate Company account to manage calls, leads, and properties.'
                : 'Enter your credentials to access the ACMA Real Estate Company dashboard.'}
            </p>
          </div>

          <div className="acma-card p-6 sm:p-7 space-y-5">
            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#EFECE5] p-1">
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`rounded-md py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-[#0D1F23] shadow-xs'
                    : 'text-slate-600 hover:text-[#0D1F23]'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-md py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-[#0D1F23] shadow-xs'
                    : 'text-slate-600 hover:text-[#0D1F23]'
                }`}
              >
                Sign In
              </button>
            </div>

            {notice && (
              <div className="rounded-lg border border-teal-200 bg-teal-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-teal-900">
                {notice}
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full rounded-lg border border-[#D8D4CA] bg-white pl-9 pr-3.5 py-2.5 text-sm text-[#0D1F23] placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-[#D8D4CA] bg-white pl-9 pr-3.5 py-2.5 text-sm text-[#0D1F23] placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                    className="w-full rounded-lg border border-[#D8D4CA] bg-white pl-9 pr-10 py-2.5 text-sm text-[#0D1F23] placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-confirm" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="auth-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full rounded-lg border border-[#D8D4CA] bg-white pl-9 pr-3.5 py-2.5 text-sm text-[#0D1F23] placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0D645D] disabled:opacity-60 shadow-xs"
              >
                {submitting
                  ? mode === 'register'
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : mode === 'register'
                    ? 'Create Account'
                    : 'Sign In'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <p className="text-center text-xs text-slate-600 pt-1">
              {mode === 'register' ? (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-teal-800 hover:underline"
                  >
                    Sign in
                  </button>
                </>
              ) : (
                <>
                  New to ACMA Real Estate Company?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-semibold text-teal-800 hover:underline"
                  >
                    Create an account
                  </button>
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
