'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Copy, Download, Loader2, ShieldCheck } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import { mfaSetupVerifySchema } from '@jd/validators';
import {
  Badge,
  BrandLogo,
  Button,
  Card,
  CardContent,
  FormField,
  Input,
  LoadingState,
  useToast,
} from '@jd/ui';
import { useAdminAuth, type AdminUserProfile } from '@/lib/auth-context';

export default function MfaSetupPage() {
  const { user, loading, setUser } = useAdminAuth();
  const { pushToast } = useToast();
  const router = useRouter();

  const [setupData, setSetupData] = useState<{
    manualEntryKey: string;
    qrCodeDataUrl: string;
  } | null>(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }

    const api = createApiClient();
    api
      .request<{ manualEntryKey: string; qrCodeDataUrl: string }>('/auth/mfa/setup', {
        method: 'POST',
        body: '{}',
      })
      .then(setSetupData)
      .catch((err) => {
        setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to start MFA setup');
      });
  }, [loading, user, router]);

  async function handleVerifySetup(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = mfaSetupVerifySchema.safeParse({ code });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid 6-digit code');
      return;
    }

    setSubmitting(true);
    try {
      const api = createApiClient();
      const res = await api.request<{
        user: AdminUserProfile;
        recoveryCodes: string[];
      }>('/auth/mfa/verify-setup', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setUser(res.user);
      setRecoveryCodes(res.recoveryCodes);
      pushToast({ tone: 'success', title: 'TOTP MFA enabled successfully' });
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Verification failed');
    } finally {
      setSubmitting(false);
    }
  }

  function handleDownloadCodes() {
    if (!recoveryCodes) return;
    const blob = new Blob(
      [
        `JD Enterprises — MFA Recovery Codes (${user?.email ?? ''})\n`,
        'Each code can be used ONCE if you lose access to your authenticator app.\n\n',
        ...recoveryCodes.map((c) => `${c}\n`),
      ],
      { type: 'text/plain' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jd-enterprises-mfa-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-white via-jd-ice to-white p-6">
        <LoadingState label="Preparing MFA enrollment..." />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-white via-jd-ice to-jd-soft/45 px-4 py-12">
      <div className="mb-6">
        <BrandLogo tone="dark" size="lg" subtitle="Multi-Factor Enrollment" />
      </div>

      <Card surface="dimensional" className="w-full max-w-xl">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-jd-border pb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-jd-blue" />
              <h1 className="text-xl font-extrabold text-jd-deep">
                {recoveryCodes ? 'Save Your Recovery Codes' : 'Configure Authenticator App (TOTP)'}
              </h1>
            </div>
            <Badge tone="gold">{user.roleDisplayName}</Badge>
          </div>

          {recoveryCodes ? (
            <div className="space-y-5">
              <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  MFA is now active on your account. Store these 10 single-use recovery codes in a
                  secure password manager—they will not be shown again.
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 rounded-md border border-slate-200 bg-jd-bg p-4 font-mono text-xs text-jd-navy">
                {recoveryCodes.map((c) => (
                  <div key={c} className="rounded bg-white px-3 py-2 text-center font-semibold">
                    {c}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(recoveryCodes.join('\n'));
                    pushToast({ tone: 'info', title: 'Recovery codes copied' });
                  }}
                >
                  <Copy className="h-4 w-4" />
                  <span>Copy All</span>
                </Button>
                <Button variant="outline" onClick={handleDownloadCodes}>
                  <Download className="h-4 w-4" />
                  <span>Download .txt</span>
                </Button>
                <Button className="ml-auto" onClick={() => router.replace('/')}>
                  <span>Enter Admin Dashboard</span>
                </Button>
              </div>
            </div>
          ) : !setupData ? (
            errorMsg ? (
              <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {errorMsg}
              </div>
            ) : (
              <LoadingState label="Generating TOTP secret and QR code..." />
            )
          ) : (
            <div className="grid gap-6 sm:grid-cols-12 sm:items-center">
              <div className="flex flex-col items-center rounded-lg border border-slate-200 bg-jd-bg p-4 sm:col-span-5">
                <img
                  src={setupData.qrCodeDataUrl}
                  alt="TOTP Authenticator QR Code"
                  className="h-44 w-44 rounded bg-white p-1"
                />
                <span className="mt-2 text-[11px] text-jd-ink/70">
                  Scan with Google / Microsoft Authenticator
                </span>
              </div>

              <form onSubmit={handleVerifySetup} className="space-y-4 sm:col-span-7">
                <div>
                  <span className="block text-xs font-semibold text-jd-navy">Manual Setup Key</span>
                  <code className="mt-1 block break-all rounded bg-jd-bg px-2.5 py-1.5 font-mono text-xs text-jd-blue">
                    {setupData.manualEntryKey}
                  </code>
                </div>

                <FormField id="setup-totp" label="6-Digit Verification Code" required>
                  <Input
                    id="setup-totp"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="123456"
                    maxLength={6}
                  />
                </FormField>

                {errorMsg ? (
                  <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    {errorMsg}
                  </div>
                ) : null}

                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <span>Verify &amp; Enable MFA</span>
                  )}
                </Button>
              </form>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
