import { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { isFirebaseConfigured } from '../lib/firebase';

export function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      await login(email, password);
      showToast('Welcome back to Techlifa CRM');
      navigate('/');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid email or password');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setGoogleSubmitting(true);
    try {
      await loginWithGoogle();
      showToast('Signed in with Google');
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed';
      setErrorMsg(
        msg.includes('popup-closed-by-user')
          ? 'Google sign-in popup was closed before completing.'
          : msg
      );
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8F7] lg:flex-row">
      {/* Left Brand Showcase */}
      <div className="relative flex flex-col justify-between overflow-hidden bg-[#0B3D2E] p-6 text-white sm:p-10 lg:w-[46%] lg:p-12">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-20 blur-3xl"
          style={{ background: '#C9A86A' }}
        />
        <div
          className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full opacity-25 blur-3xl"
          style={{ background: '#145C43' }}
        />

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#C9A86A] to-[#b08d4d] text-lg font-bold text-[#0B3D2E] shadow-md">
              TL
            </div>
            <div>
              <h1 className="text-base font-bold tracking-wide sm:text-lg">
                TECHLIFA TECHNOLOGIES
              </h1>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#C9A86A]">
                Internal Sales & Lead CRM
              </p>
            </div>
          </div>

          <div className="mt-10 max-w-md lg:mt-16">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A86A]/40 bg-[#C9A86A]/10 px-3 py-1 text-[11px] font-semibold text-[#C9A86A]">
              <Sparkles className="h-3.5 w-3.5" />
              Authorized Team Workspace
            </span>
            <h2 className="mt-4 text-2xl font-bold leading-snug text-white sm:text-3xl lg:text-4xl">
              Turn every prospect into a tracked, closed deal.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/75">
              Unified workspace for lead generation, cold calling, WhatsApp outreach, proposals,
              and revenue analytics across Techlifa Technologies.
            </p>
          </div>

          <div className="mt-8 hidden grid-cols-1 gap-3 sm:grid sm:grid-cols-2 lg:mt-10 lg:grid-cols-1">
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C9A86A]" />
              <div>
                <p className="text-xs font-bold text-white">Verified Team Access Only</p>
                <p className="mt-0.5 text-[11px] text-white/70">
                  Protected by Google SSO, Firebase ID tokens, and strict backend RBAC.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
              <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-[#C9A86A]" />
              <div>
                <p className="text-xs font-bold text-white">Live Pipeline & IST Analytics</p>
                <p className="mt-0.5 text-[11px] text-white/70">
                  Duplicate prevention, immutable timelines, and Excel/CSV bulk import.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 mt-8 hidden text-xs text-white/55 lg:block">
          © {new Date().getFullYear()} Techlifa Technologies • Internal Operations
        </p>
      </div>

      {/* Right Login Card */}
      <div className="flex flex-1 items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-[#E3E8E5] bg-white p-6 shadow-[0_8px_30px_rgba(11,61,46,0.06)] sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-[#17231D]">
                Welcome back
              </h2>
              <p className="mt-1 text-sm text-[#718078]">
                Sign in with your authorized Techlifa Google account or email.
              </p>
            </div>

            {!isFirebaseConfigured && import.meta.env.VITE_USE_FIREBASE_EMULATOR !== 'true' && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-semibold">Firebase Web Config Required</p>
                  <p className="mt-0.5">
                    Add your Firebase Web App keys in <code className="font-mono">client/.env.local</code>.
                  </p>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            {/* Google Sign-In Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleSubmitting || submitting}
              className="flex w-full min-h-[44px] items-center justify-center gap-3 rounded-xl border border-[#E3E8E5] bg-white px-4 py-2.5 text-sm font-semibold text-[#17231D] shadow-sm transition-all hover:border-[#145C43]/40 hover:bg-[#F7F8F7] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <GoogleLogo />
              <span>{googleSubmitting ? 'Connecting to Google...' : 'Sign in with Google'}</span>
            </button>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E3E8E5]" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#718078]">
                or email & password
              </span>
              <div className="h-px flex-1 bg-[#E3E8E5]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#17231D]">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#718078]" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gmail.com or name@techlifa.com"
                    className="input-field min-h-[42px] pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#17231D]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#718078]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="input-field min-h-[42px] pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 rounded p-1 text-[#718078] hover:text-[#17231D]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || googleSubmitting}
                className="btn-primary min-h-[44px] w-full rounded-xl py-2.5 text-sm"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <p className="mt-5 text-center text-[11px] text-[#718078]">
              Only approved Techlifa Technologies team members can access this workspace.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.21-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.19 7.19 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
