'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import { resetPasswordSchema } from '@jd/validators';
import { BrandLogo, Button, Card, CardContent, FormField, Input, LoadingState } from '@jd/ui';

function ResetPasswordInner() {
  const params = useSearchParams();
  const initialToken = params.get('token') ?? '';

  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match');
      return;
    }

    const parsed = resetPasswordSchema.safeParse({ token, newPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid reset token or password');
      return;
    }

    setSubmitting(true);
    try {
      const api = createApiClient();
      await api.request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setDone(true);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to reset password');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="w-full max-w-md bg-white shadow-elevated">
      <CardContent className="p-6 sm:p-8">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-jd-blue" />
          <h1 className="text-xl font-bold text-jd-navy">Set New Password</h1>
        </div>

        {done ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>Your password has been updated and all prior sessions were revoked.</span>
            </div>
            <Link
              href="/login"
              className="block w-full rounded-md bg-jd-blue px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-jd-navy"
            >
              Sign In With New Password
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {!initialToken ? (
              <FormField id="reset-token" label="Reset Token" required>
                <Input
                  id="reset-token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste reset token"
                />
              </FormField>
            ) : null}

            <FormField
              id="reset-password"
              label="New Password"
              required
              hint="Min 10 characters with uppercase, lowercase, digit, and special character."
            >
              <Input
                id="reset-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </FormField>

            <FormField id="reset-confirm" label="Confirm New Password" required>
              <Input
                id="reset-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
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
                  <span>Resetting...</span>
                </>
              ) : (
                <span>Update Password</span>
              )}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-white via-jd-ice to-jd-soft/45 px-4 py-12">
      <div className="mb-8">
        <BrandLogo tone="dark" size="lg" subtitle="Password Recovery" />
      </div>
      <Suspense fallback={<LoadingState label="Loading reset form..." />}>
        <ResetPasswordInner />
      </Suspense>
    </div>
  );
}
