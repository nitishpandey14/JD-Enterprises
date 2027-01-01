'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import { loginSchema, mfaChallengeVerifySchema } from '@jd/validators';
import { BrandLogo, Button, Card, CardContent, FormField, Input, useToast } from '@jd/ui';
import { useAdminAuth, type AdminUserProfile } from '@/lib/auth-context';

type LoginApiResponse =
  | {
      mfaRequired: true;
      challengeToken: string;
    }
  | {
      mfaRequired: false;
      mfaEnrollmentRequired: boolean;
      user: AdminUserProfile;
      csrfToken?: string;
    };

export default function AdminLoginPage() {
  const router = useRouter();
  const { setUser } = useAdminAuth();
  const { pushToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleCredentialSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please enter valid credentials');
      return;
    }

    setLoading(true);
    try {
      const api = createApiClient();
      const result = await api.request<LoginApiResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });

      if ('mfaRequired' in result && result.mfaRequired) {
        setChallengeToken(result.challengeToken);
        setLoading(false);
        return;
      }

      if ('user' in result) {
        if (result.user.role === 'buyer') {
          setErrorMsg('Buyer accounts must sign in via the Buyer Portal.');
          setLoading(false);
          return;
        }
        setUser(result.user);
        pushToast({ tone: 'success', title: 'Signed in successfully' });
        router.replace(result.mfaEnrollmentRequired ? '/mfa-setup' : '/');
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e: FormEvent) {
    e.preventDefault();
    if (!challengeToken) return;
    setErrorMsg(null);

    const parsed = mfaChallengeVerifySchema.safeParse({
      challengeToken,
      code: mfaCode,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter your 6-digit code or recovery code');
      return;
    }

    setLoading(true);
    try {
      const api = createApiClient();
      const result = await api.request<{
        user: AdminUserProfile;
        mfaEnrollmentRequired: boolean;
      }>('/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setUser(result.user);
      pushToast({ tone: 'success', title: 'MFA verified' });
      router.replace('/');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'MFA verification failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-white via-jd-ice to-jd-soft/45 px-4 py-12">
      <div className="mb-8 text-center">
        <BrandLogo tone="dark" size="lg" subtitle="Admin Operations Console" />
      </div>

      <Card surface="dimensional" className="w-full max-w-md">
        <CardContent className="p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-2.5 border-b border-jd-border pb-4">
            {challengeToken ? (
              <KeyRound className="h-5 w-5 text-jd-blue" aria-hidden="true" />
            ) : (
              <Lock className="h-5 w-5 text-jd-blue" aria-hidden="true" />
            )}
            <div>
              <h1 className="text-xl font-extrabold text-jd-deep">
                {challengeToken ? 'Two-Factor Verification' : 'Staff Sign In'}
              </h1>
              <p className="text-xs text-jd-muted">
                {challengeToken
                  ? 'Enter your 6-digit authenticator code or a single-use recovery code.'
                  : 'Authorized JD Enterprises personnel only.'}
              </p>
            </div>
          </div>

          {!challengeToken ? (
            <form onSubmit={handleCredentialSubmit} noValidate className="space-y-4">
              <FormField id="login-email" label="Work Email" required>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@jdenterprises.com"
                />
              </FormField>

              <FormField id="login-password" label="Password" required>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                />
              </FormField>

              {errorMsg ? (
                <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                  {errorMsg}
                </div>
              ) : null}

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>

              <div className="flex items-center justify-between pt-2 text-xs">
                <Link href="/forgot-password" className="font-semibold text-jd-blue hover:underline">
                  Forgot password?
                </Link>
                <span className="inline-flex items-center gap-1 text-jd-ink/60">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  MFA Protected
                </span>
              </div>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} noValidate className="space-y-4">
              <FormField
                id="mfa-code"
                label="Authenticator or Recovery Code"
                required
                hint="Example: 123456 or A1B2-C3D4-E5F6"
              >
                <Input
                  id="mfa-code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="000000"
                  autoFocus
                />
              </FormField>

              {errorMsg ? (
                <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                  {errorMsg}
                </div>
              ) : null}

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <span>Verify &amp; Continue</span>
                )}
              </Button>

              <button
                type="button"
                onClick={() => {
                  setChallengeToken(null);
                  setMfaCode('');
                  setErrorMsg(null);
                }}
                className="w-full text-center text-xs font-semibold text-jd-blue hover:underline"
              >
                Back to email &amp; password
              </button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
