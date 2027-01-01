'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, Mail } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { forgotPasswordSchema } from '@jd/validators';
import { BrandLogo, Button, Card, CardContent, FormField, Input } from '@jd/ui';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Valid email is required');
      return;
    }

    setSubmitting(true);
    try {
      const api = createApiClient();
      const res = await api.request<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSubmittedMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to process request');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-white via-jd-ice to-jd-soft/45 px-4 py-12">
      <div className="mb-8">
        <BrandLogo tone="dark" size="lg" subtitle="Password Recovery" />
      </div>

      <Card surface="dimensional" className="w-full max-w-md">
        <CardContent className="p-6 sm:p-8">
          <h1 className="text-xl font-extrabold text-jd-deep">Reset Admin Password</h1>
          <p className="mt-1 text-xs text-jd-muted">
            Enter your registered email to receive a time-limited password reset link.
          </p>

          {submittedMsg ? (
            <div className="mt-5 space-y-4">
              <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>{submittedMsg}</span>
              </div>
              <Link
                href="/login"
                className="block w-full rounded-md bg-jd-blue px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-jd-navy"
              >
                Return to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              <FormField id="forgot-email" label="Account Email" required>
                <Input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@jdenterprises.com"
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
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" />
                    <span>Send Reset Link</span>
                  </>
                )}
              </Button>

              <div className="text-center">
                <Link href="/login" className="text-xs font-semibold text-jd-blue hover:underline">
                  Back to Sign In
                </Link>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
