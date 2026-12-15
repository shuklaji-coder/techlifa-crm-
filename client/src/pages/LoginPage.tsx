import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { isFirebaseConfigured } from '../lib/firebase';

const WORKFLOW_PILLARS = [
  {
    code: '01',
    title: 'Lead Capture & Deduplication',
    desc: 'Sequential TL-00001 IDs, Excel/CSV auto-mapping, and normalized phone/email protection.',
  },
  {
    code: '02',
    title: 'Outreach & Follow-up Discipline',
    desc: 'Immutable call, WhatsApp, email & meeting timeline with overdue follow-up alerts.',
  },
  {
    code: '03',
    title: 'Founder Revenue & RBAC Control',
    desc: 'Real-time pipeline visibility, Excel reports, and role-enforced team accountability.',
  },
];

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
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0B3D2E] p-10 text-white lg:flex lg:w-[48%] xl:p-14">
        {/* Subtle Dot Grid & Ambient Glow */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'radial-gradient(#FFFFFF 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-20 blur-3xl"
          style={{ background: '#C9A86A' }}
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full opacity-30 blur-3xl"
          style={{ background: '#145C43' }}
        />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#C9A86A] to-[#a88443] text-base font-extrabold tracking-tight text-[#0B3D2E] shadow-lg ring-1 ring-white/20">
              TL
            </div>
            <div>
              <p className="text-sm font-bold tracking-wider text-white">TECHLIFA TECHNOLOGIES</p>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C9A86A]">
                Sales & Lead CRM
              </p>
            </div>
          </div>

          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-white/80">
            IST • Asia/Kolkata
          </span>
        </div>

        {/* Hero Copy + Architectural Pillar Cards */}
        <div className="relative z-10 my-auto max-w-lg py-10">
          <h1 className="text-3xl font-bold leading-[1.18] tracking-tight text-white xl:text-4xl">
            Every prospect, call, and deal — unified in one command center.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-white/75">
            Built specifically for Techlifa Technologies’ web, e-commerce, and mobile app sales
            pipeline.
          </p>

          <div className="mt-8 space-y-3">
            {WORKFLOW_PILLARS.map((item) => (
              <div
                key={item.code}
                className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur-sm"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#C9A86A]/15 font-mono text-xs font-bold text-[#C9A86A]">
                  {item.code}
                </span>
                <div>
                  <p className="text-xs font-bold text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-white/70">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Trust Row */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-white/65">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#C9A86A]" />
            Google SSO & Cloud Firestore Security
          </span>
          <span>© {new Date().getFullYear()} Techlifa Technologies</span>
        </div>
      </div>

      {/* Right Auth Container */}
      <div className="flex flex-1 flex-col justify-center px-4 py-8 sm:px-8 lg:px-12">
        {/* Compact Mobile Brand Banner */}
        <div className="mx-auto mb-6 flex w-full max-w-md items-center justify-between rounded-2xl bg-[#0B3D2E] px-4 py-3.5 text-white shadow-md lg:hidden">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#C9A86A] to-[#a88443] text-sm font-extrabold text-[#0B3D2E]">
              TL
            </div>
            <div>
              <p className="text-xs font-bold tracking-wide text-white">TECHLIFA TECHNOLOGIES</p>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#C9A86A]">
                Sales & Lead CRM
              </p>
            </div>
          </div>
          <ShieldCheck className="h-5 w-5 text-[#C9A86A]" />
        </div>

        <div className="mx-auto w-full max-w-md">
          <div className="overflow-hidden rounded-2xl border border-[#E3E8E5] bg-white shadow-[0_14px_40px_rgba(11,61,46,0.08)]">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#0B3D2E] via-[#145C43] to-[#C9A86A]" />

            <div className="p-6 sm:p-8">
              <div className="mb-6">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B3D2E]/8 px-2.5 py-1 text-[11px] font-bold text-[#0B3D2E]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#145C43]" />
                  Authorized Team Portal
                </span>
                <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#17231D]">
                  Sign in to your workspace
                </h2>
                <p className="mt-1 text-sm text-[#718078]">
                  Use your verified Techlifa Google account or email credentials.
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

              {/* Primary Google SSO */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleSubmitting || submitting}
                className="flex min-h-[46px] w-full items-center justify-center gap-3 rounded-xl border border-[#d6ded9] bg-white px-4 py-2.5 text-sm font-semibold text-[#17231D] shadow-sm transition-all hover:border-[#0B3D2E]/40 hover:bg-[#F7F8F7] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <GoogleLogo />
                <span>{googleSubmitting ? 'Connecting to Google...' : 'Continue with Google'}</span>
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
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718078]" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="input-field min-h-[44px] rounded-xl pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#17231D]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718078]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="input-field min-h-[44px] rounded-xl pl-10 pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#718078] hover:bg-[#F7F8F7] hover:text-[#17231D]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || googleSubmitting}
                  className="btn-primary min-h-[46px] w-full rounded-xl py-2.5 text-sm shadow-sm"
                >
                  <span>{submitting ? 'Signing in...' : 'Sign In to CRM'}</span>
                  {!submitting && <ArrowRight className="h-4 w-4" />}
                </button>
              </form>

              <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-[#F0F3F1] pt-4 text-center text-[11px] text-[#718078]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#145C43]" />
                <span>Access restricted to authorized Techlifa team accounts</span>
              </div>
            </div>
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
