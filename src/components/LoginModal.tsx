import React, { useEffect, useState } from 'react';
import {
  X,
  Shield,
  PenTool,
  Edit3,
  Lock,
  ArrowRight,
  Check,
  User,
  AlertTriangle,
  Loader2,
  Database,
  CheckCircle2,
  UserPlus,
  LogIn,
} from 'lucide-react';
import { AuthUser, UserRole } from '../types/news';
import { ROLE_DEFAULT_TITLES } from '../data/editorialConfig';
import { initSupabaseRuntime, isSupabaseActive } from '../lib/supabase';
import { cmsService } from '../services/cmsService';
import { BrandLogo } from './BrandLogo';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: (user: AuthUser, syncedToSupabase: boolean) => void;
}

const ROLE_DESCRIPTIONS: {
  role: UserRole;
  label: string;
  subtitle: string;
  permissions: string[];
  icon: React.ReactNode;
}[] = [
  {
    role: 'wartawan',
    label: 'Wartawan',
    subtitle: 'Menulis & mengirim draft liputan',
    permissions: [
      'Akses Editor Artikel & Ringkasan Swipe',
      'Kirim naskah ke antrean review redaktur',
      'Kelola revisi naskah milik sendiri',
    ],
    icon: <PenTool className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
  },
  {
    role: 'redaktur',
    label: 'Redaktur / Editor',
    subtitle: 'Review, terbitkan & kelola konten',
    permissions: [
      'Setujui, tolak, edit, & jadwalkan naskah',
      'Atur urutan & status aktif Swipe Berita',
      'Akses Generator Artikel ke IG Post',
    ],
    icon: <Edit3 className="h-4 w-4 text-orange-600 dark:text-orange-400" />,
  },
  {
    role: 'super_admin',
    label: 'Super Admin',
    subtitle: 'Akses penuh redaksi & monetisasi',
    permissions: [
      'Seluruh hak akses Redaktur & Editor',
      'Kelola skrip Google AdSense & frekuensi Swipe Ad',
      'Pasang & jadwalkan Banner Sponsor Mandiri',
    ],
    icon: <Shield className="h-4 w-4 text-[#C81E1E]" />,
  },
];

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLogin,
}) => {
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [selectedRole, setSelectedRole] = useState<UserRole>('super_admin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [supabaseReady, setSupabaseReady] = useState<boolean>(() =>
    isSupabaseActive()
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setInfoMsg(null);
    initSupabaseRuntime().then((ready) => {
      setSupabaseReady(ready);
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Masukkan alamat email redaksi yang valid.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Kata sandi minimal 6 karakter.');
      return;
    }
    if (authMode === 'register' && fullName.trim().length < 3) {
      setErrorMsg('Nama lengkap wajib diisi (minimal 3 karakter).');
      return;
    }

    setIsSubmitting(true);
    try {
      const ready = await initSupabaseRuntime();
      setSupabaseReady(ready);

      if (!ready) {
        // Supabase key belum terpasang: tolak klaim tersimpan ke Supabase atau izinkan mode lokal secara eksplisit
        const localUser: AuthUser = {
          id: `usr-${Date.now().toString(36)}`,
          name:
            fullName.trim() ||
            cleanEmail.split('@')[0] ||
            ROLE_DEFAULT_TITLES[selectedRole],
          email: cleanEmail,
          role: selectedRole,
          title: jobTitle.trim() || ROLE_DEFAULT_TITLES[selectedRole],
        };
        setPassword('');
        onLogin(localUser, false);
        return;
      }

      if (authMode === 'register') {
        const res = await cmsService.registerEditorialAccount({
          fullName: fullName.trim(),
          email: cleanEmail,
          password,
          role: selectedRole,
          title: jobTitle.trim() || ROLE_DEFAULT_TITLES[selectedRole],
        });

        setPassword('');
        if (res.requiresEmailConfirmation || !res.user) {
          setInfoMsg(
            res.message ||
              'Pendaftaran berhasil di Supabase Auth. Cek email Anda untuk verifikasi sebelum masuk.'
          );
          setAuthMode('login');
          return;
        }

        onLogin(res.user, true);
      } else {
        const res = await cmsService.signInEditorialAccount({
          email: cleanEmail,
          password,
        });
        setPassword('');
        onLogin(res.user, true);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memproses autentikasi Ruang Redaksi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] text-neutral-900 dark:text-neutral-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <h2 className="font-editorial text-lg font-bold leading-tight">
                Ruang Redaksi — Autentikasi CMS
              </h2>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                <Database className="h-3.5 w-3.5 text-neutral-400" />
                {supabaseReady ? (
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Terhubung ke Supabase Auth & Database
                  </span>
                ) : (
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    Mode Lokal Browser (Anon Key Supabase belum terpasang)
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup Login"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[85vh] overflow-y-auto">
          {!supabaseReady && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                Koneksi Supabase Belum Aktif di Deploy Ini
              </p>
              <p className="leading-relaxed">
                Environment variable{' '}
                <code className="rounded bg-amber-200/70 dark:bg-amber-900 px-1 font-mono">
                  VITE_SUPABASE_ANON_KEY
                </code>{' '}
                (atau{' '}
                <code className="rounded bg-amber-200/70 dark:bg-amber-900 px-1 font-mono">
                  SUPABASE_ANON_KEY
                </code>
                ) belum terdeteksi pada Vercel / Secrets AI Studio / <code className="font-mono">.env</code>.
                Jika Anda baru menambahkannya di Vercel, lakukan <strong>Redeploy</strong> agar aktif.
                Selama belum terpasang, data hanya tersimpan di browser dan <strong>tidak masuk ke tabel Supabase</strong>.
              </p>
            </div>
          )}

          {/* Switch Daftar vs Masuk */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                authMode === 'register'
                  ? 'bg-white dark:bg-[#111827] text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Daftar Akun Baru</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                authMode === 'login'
                  ? 'bg-white dark:bg-[#111827] text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Masuk Redaksi</span>
            </button>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {(authMode === 'register' || !supabaseReady) && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-3">
                Pilih Peran Akses (Role Access Control)
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {ROLE_DESCRIPTIONS.map((item) => {
                  const active = selectedRole === item.role;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => setSelectedRole(item.role)}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#C81E1E] bg-[#C81E1E]/5 dark:bg-[#C81E1E]/15 ring-1 ring-[#C81E1E]'
                          : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          {item.icon}
                          {active && (
                            <span className="rounded bg-[#C81E1E] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Dipilih
                            </span>
                          )}
                        </div>
                        <p className="mt-2.5 text-sm font-bold text-neutral-900 dark:text-white">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                          {item.subtitle}
                        </p>
                      </div>
                      <ul className="mt-3 space-y-1 border-t border-neutral-200/70 dark:border-neutral-800 pt-2.5 text-[11px] text-neutral-600 dark:text-neutral-300">
                        {item.permissions.map((perm, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#F97316]" />
                            <span>{perm}</span>
                          </li>
                        ))}
                      </ul>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-neutral-200 dark:border-neutral-800 pt-4">
            {authMode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                    Nama Lengkap *
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Masukkan nama Anda"
                      className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 pl-8 pr-3 py-2 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                    Jabatan / Biro (Opsional)
                  </label>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder={`Default: ${ROLE_DEFAULT_TITLES[selectedRole]}`}
                    className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Email Redaksi *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@domain.co.id"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Kata Sandi *
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 pl-8 pr-3 py-2 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {supabaseReady
                ? authMode === 'register'
                  ? 'Akun akan didaftarkan ke Supabase Auth & tabel profiles.'
                  : 'Masuk menggunakan akun yang terdaftar di Supabase Auth.'
                : 'Peringatan: Mode Offline Browser (tidak tersimpan ke Supabase).'}
            </p>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-60 transition-colors cursor-pointer ${
                supabaseReady
                  ? 'bg-[#C81E1E] hover:bg-[#991B1B]'
                  : 'bg-amber-700 hover:bg-amber-800'
              }`}
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {!supabaseReady
                  ? `Masuk Mode Offline Browser (${ROLE_DESCRIPTIONS.find((r) => r.role === selectedRole)?.label})`
                  : authMode === 'register'
                  ? `Daftar ${ROLE_DESCRIPTIONS.find((r) => r.role === selectedRole)?.label} ke Supabase`
                  : 'Masuk ke Ruang Redaksi'}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
