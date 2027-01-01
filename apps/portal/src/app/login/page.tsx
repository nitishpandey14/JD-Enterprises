'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, Shield } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import { loginSchema, mfaChallengeVerifySchema } from '@jd/validators';
import { BrandLogo, Button, Card, CardContent, FormField, Input, useToast } from '@jd/ui';
import { usePortalAuth, type PortalUserProfile } from '@/lib/portal-auth-context';

type LoginResp =
  | { mfaRequired: true; challengeToken: string }
  | { mfaRequired: false; user: PortalUserProfile };

export default function BuyerPortalLoginPage() {
  const router = useRouter();
  const { setUser } = usePortalAuth();
  const { pushToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter valid credentials');
      return;
    }

    setLoading(true);
    try {
      const api = createApiClient();
      const result = await api.request<LoginResp>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });

      if ('mfaRequired' in result && result.mfaRequired) {
        setChallengeToken(result.challengeToken);
        return;
      }

      if ('user' in result) {
        if (result.user.role !== 'buyer' || !result.user.buyerId) {
          setErrorMsg('Admin and internal staff accounts must sign in on the Admin Console.');
          return;
        }
        setUser(result.user);
        pushToast({ title: 'Welcome to JD Enterprises Buyer Portal', tone: 'success' });
        router.replace('/');
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  async function handleMfa(e: FormEvent) {
    e.preventDefault();
    if (!challengeToken) return;
    setErrorMsg(null);
    const parsed = mfaChallengeVerifySchema.safeParse({ challengeToken, code: mfaCode });
    if (!parsed.success) {
      setErrorMsg('Enter valid authenticator code');
      return;
    }

    setLoading(true);
    try {
      const api = createApiClient();
      const res = await api.request<{ user: PortalUserProfile }>('/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      if (res.user.role !== 'buyer' || !res.user.buyerId) {
        setErrorMsg('Not a registered buyer portal account.');
        return;
      }
      setUser(res.user);
      router.replace('/');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Invalid verification code');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-white via-jd-ice to-jd-soft/45 px-4 py-12">
      <Card surface="dimensional" className="w-full max-w-md">
        <CardContent className="space-y-6 p-7 sm:p-8">
          <div className="space-y-2 border-b border-jd-border pb-5">
            <BrandLogo size="lg" subtitle="B2B Buyer Trade Portal" />
            <div className="flex items-center gap-2 pt-2 text-xs font-bold text-jd-blue">
              <Shield className="h-4 w-4 text-jd-blue" />
              <span>Isolated International Buyer Workspace</span>
            </div>
          </div>

          {!challengeToken ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <FormField id="portal-login-email" label="Buyer Account Email" required>
                <Input
                  id="portal-login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="buyer@company.com"
                />
              </FormField>

              <FormField id="portal-login-password" label="Password" required>
                <Input
                  id="portal-login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </FormField>

              {errorMsg ? (
                <div role="alert" className="rounded bg-red-50 p-3 text-xs text-red-800">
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
                    <span>Sign In to Buyer Portal</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleMfa} className="space-y-4">
              <FormField id="portal-mfa-code" label="Authenticator Code" required>
                <Input
                  id="portal-mfa-code"
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456"
                />
              </FormField>
              {errorMsg ? (
                <div role="alert" className="rounded bg-red-50 p-3 text-xs text-red-800">
                  {errorMsg}
                </div>
              ) : null}
              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? 'Verifying...' : 'Verify MFA Code'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
