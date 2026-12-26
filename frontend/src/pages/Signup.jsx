import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, AlertCircle } from 'lucide-react';
import { authApi } from '../services/api';

export default function Signup({ onAuth }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await authApi.signup({ name, email, password });
      localStorage.setItem('krikbuzz_token', res.token);
      onAuth(res.user);
      navigate('/predictions');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not create account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-md flex-col px-4 py-12 sm:py-16">
      <div className="oled-card rounded-3xl p-6 sm:p-8">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#22c55e]/15 text-[#4ade80]">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-[#F8FAFC]">Create Fan Account</h1>
            <p className="text-xs text-[#94a3b8]">Join live predictions &amp; AI match Q&amp;A</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-4 flex items-center gap-2 rounded-xl border border-[#ef4444]/40 bg-[#ef4444]/10 px-3.5 py-2.5 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#ef4444]" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="signup-name" className="block text-xs font-semibold text-[#cbd5e1] mb-1.5">
              Display Name
            </label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cricket Fan"
              className="min-h-[44px] w-full rounded-xl border border-[#2c3b57] bg-[#090f1d] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748b] focus:border-[#22c55e] transition-colors"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-xs font-semibold text-[#cbd5e1] mb-1.5">
              Email Address
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@example.com"
              className="min-h-[44px] w-full rounded-xl border border-[#2c3b57] bg-[#090f1d] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748b] focus:border-[#22c55e] transition-colors"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-xs font-semibold text-[#cbd5e1] mb-1.5">
              Password
            </label>
            <input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="min-h-[44px] w-full rounded-xl border border-[#2c3b57] bg-[#090f1d] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748b] focus:border-[#22c55e] transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-xl bg-[#22c55e] text-sm font-bold text-[#052e16] hover:bg-[#4ade80] disabled:opacity-50 transition-colors duration-200 cursor-pointer shadow-md shadow-[#22c55e]/20"
          >
            {loading ? 'Creating account...' : 'Sign Up'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#94a3b8]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#4ade80] hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </main>
  );
}
