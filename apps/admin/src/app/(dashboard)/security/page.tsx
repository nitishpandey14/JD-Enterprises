'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import { changePasswordSchema } from '@jd/validators';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  ConfirmDialog,
  FormField,
  Input,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';

export default function AccountSecurityPage() {
  const { user, setUser } = useAdminAuth();
  const { pushToast } = useToast();
  const router = useRouter();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword !== confirmPassword) {
      setErrorMsg('New passwords do not match');
      return;
    }

    const parsed = changePasswordSchema.safeParse({ currentPassword, newPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid password input');
      return;
    }

    setSaving(true);
    try {
      const api = createApiClient();
      await api.request('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      pushToast({
        tone: 'success',
        title: 'Password changed',
        message: 'Please sign in again with your new password.',
      });
      setUser(null);
      router.replace('/login');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to change password');
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoutAll() {
    const api = createApiClient();
    await api.request('/auth/logout-all', { method: 'POST', body: '{}' });
    setUser(null);
    router.replace('/login');
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-jd-navy">Account Security &amp; Sessions</h1>
        <p className="mt-1 text-sm text-jd-ink/75">
          Manage your password, TOTP authenticator status, and active session tokens.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="text-base font-bold text-jd-navy">Change Password</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <FormField id="cur-pass" label="Current Password" required>
                <Input
                  id="cur-pass"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </FormField>
              <FormField
                id="new-pass"
                label="New Password"
                required
                hint="Min 10 characters with uppercase, lowercase, digit, and special character."
              >
                <Input
                  id="new-pass"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </FormField>
              <FormField id="conf-pass" label="Confirm New Password" required>
                <Input
                  id="conf-pass"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </FormField>

              {errorMsg ? (
                <div role="alert" className="rounded bg-red-50 p-3 text-xs text-red-800">
                  {errorMsg}
                </div>
              ) : null}

              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>Update Password &amp; Re-Authenticate</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <ShieldCheck className="h-4 w-4 text-jd-blue" />
                Multi-Factor Authentication (TOTP)
              </span>
              <Badge tone={user?.mfaEnabled ? 'success' : 'warning'}>
                {user?.mfaEnabled ? 'Active' : 'Not Configured'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-ink/80">
              <p>
                {user?.mfaEnabled
                  ? 'Your account is protected with TOTP verification and hashed recovery codes.'
                  : 'Protect your account by pairing an authenticator app now.'}
              </p>
              <Link
                href="/mfa-setup"
                className="inline-flex items-center gap-2 rounded-md border border-jd-navy/20 px-4 py-2 text-xs font-semibold text-jd-navy hover:bg-jd-bg"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{user?.mfaEnabled ? 'Reconfigure / Rotate MFA' : 'Enable TOTP MFA'}</span>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-base font-bold text-jd-navy">Session Controls</h2>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-ink/80">
              <p>
                Active sessions tracked for your account:{' '}
                <strong className="text-jd-navy">{user?.activeSessionsCount ?? 1}</strong>
              </p>
              <Button variant="danger" onClick={() => setConfirmLogoutAll(true)}>
                <LogOut className="h-4 w-4" />
                <span>Revoke All My Sessions</span>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLogoutAll}
        title="Revoke All Active Sessions"
        message="This will immediately revoke all refresh tokens across all devices and sign you out."
        variant="danger"
        onConfirm={() => void handleLogoutAll()}
        onCancel={() => setConfirmLogoutAll(false)}
      />
    </div>
  );
}
