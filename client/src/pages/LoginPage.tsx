import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Mail } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { isFirebaseConfigured } from '../lib/firebase';

const TEAM_DEMO_ACCOUNTS = [
  { name: 'Rohan Shukla', role: 'Founder / Super Admin', email: 'rohan@techlifa.com' },
  { name: 'Atharv', role: 'Lead Gen & Cold Calling', email: 'atharv@techlifa.com' },
  { name: 'Ayaan', role: 'Lead Gen & Outreach', email: 'ayaan@techlifa.com' },
  { name: 'Ashwini Soni', role: 'Content & Client Comms', email: 'ashwini@techlifa.com' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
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
      setErrorMsg(err instanceof Error ? err.message : 'Invalid credentials');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8F7] lg:flex-row">
      {/* Brand Panel */}
      <div className="flex flex-col justify-between bg-[#0B3D2E] p-6 text-white sm:p-8 lg:w-[46%] lg:p-12">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#C9A86A] to-[#b08d4d] text-lg font-bold text-[#0B3D2E] shadow">
              TL
            </div>
            <div>
              <h1 className="text-base font-bold tracking-wide sm:text-lg">TECHLIFA TECHNOLOGIES</h1>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#C9A86A]">
                Sales & Lead Management System
              </p>
            </div>
          </div>

          <div className="mt-8 max-w-md lg:mt-14">
            <h2 className="text-2xl font-bold leading-tight text-white sm:text-3xl">
              Every lead, every call, every deal — tracked with clarity.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/75">
              Internal workspace for Techlifa Technologies across Website Development, Web Apps,
              E-commerce, and Mobile Applications.
            </p>

            <ul className="mt-6 hidden space-y-2.5 text-xs text-white/80 sm:block">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#C9A86A]" />
                Real-time Cloud Firestore & Firebase Authentication
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#C9A86A]" />
                Duplicate protection, immutable timelines & follow-up reminders
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#C9A86A]" />
                Bulk CSV / Excel import & Founder revenue analytics
              </li>
            </ul>
          </div>
        </div>

        <p className="mt-6 hidden text-xs text-white/55 lg:block">
          © {new Date().getFullYear()} Techlifa Technologies • Internal CRM
        </p>
      </div>

      {/* Login Form */}
      <div className="flex flex-1 items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md">
          <div className="card-surface p-6 sm:p-8">
            <h2 className="text-xl font-bold text-[#17231D] sm:text-2xl">
              Sign in to Techlifa CRM
            </h2>
            <p className="mt-1 text-sm text-[#718078]">
              Use your Techlifa team email and password.
            </p>

            {!isFirebaseConfigured && import.meta.env.VITE_USE_FIREBASE_EMULATOR !== 'true' && (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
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
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#17231D]">
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#718078]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@techlifa.com"
                    className="input-field pl-9"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#17231D]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#718078]" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input-field pl-9"
                  />
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="mt-6 border-t border-[#E3E8E5] pt-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718078]">
                Quick-Fill Team Member
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {TEAM_DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword('Techlifa@2026');
                    }}
                    className="rounded-lg border border-[#E3E8E5] bg-[#F7F8F7] px-3 py-2 text-left transition-colors hover:border-[#145C43] hover:bg-white"
                  >
                    <p className="text-xs font-bold text-[#17231D]">{acc.name}</p>
                    <p className="truncate text-[11px] text-[#718078]">{acc.role}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
