'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Loader2, LogOut, Plus, ShieldAlert, UserCheck, UserX } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import { PERMISSIONS } from '@jd/shared';
import { createStaffUserSchema } from '@jd/validators';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  ConfirmDialog,
  DataTable,
  ErrorState,
  FormField,
  Input,
  LoadingState,
  Modal,
  Select,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';

interface StaffRow {
  id: string;
  email: string;
  fullName: string;
  status: 'active' | 'invited' | 'suspended';
  mfaEnabled: boolean;
  failedLoginAttempts: number;
  lastLoginAt: string | null;
  role: { id: string; name: string; displayName: string } | null;
}

interface RoleRow {
  id: string;
  name: string;
  displayName: string;
  description: string;
  permissions: string[];
}

export default function StaffManagementPage() {
  const { user, hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('content_editor');
  const [newPassword, setNewPassword] = useState('');

  const [confirmAction, setConfirmAction] = useState<
    | null
    | { type: 'status'; target: StaffRow; nextStatus: 'active' | 'suspended' }
    | { type: 'revoke_sessions'; target: StaffRow }
    | { type: 'reset_mfa'; target: StaffRow }
  >(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const api = createApiClient();
      const [usersData, rolesData] = await Promise.all([
        api.request<StaffRow[]>('/admin/users'),
        api.request<RoleRow[]>('/admin/roles'),
      ]);
      setStaff(usersData);
      setRoles(rolesData);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to load staff accounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = createStaffUserSchema.safeParse({
      email: newEmail,
      fullName: newName,
      roleName: newRole,
      password: newPassword,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid staff details');
      return;
    }

    setCreating(true);
    try {
      const api = createApiClient();
      await api.request('/admin/users', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      pushToast({ tone: 'success', title: 'Staff account created' });
      setCreateOpen(false);
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      await loadData();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Failed to create staff user');
    } finally {
      setCreating(false);
    }
  }

  async function handleRoleChange(targetId: string, roleName: string) {
    try {
      const api = createApiClient();
      await api.request(`/admin/users/${targetId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ roleName }),
      });
      pushToast({ tone: 'success', title: 'Staff role updated & active sessions refreshed' });
      await loadData();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Role update failed',
        message: err instanceof ApiClientError ? err.message : undefined,
      });
    }
  }

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    const api = createApiClient();
    try {
      if (confirmAction.type === 'status') {
        await api.request(`/admin/users/${confirmAction.target.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: confirmAction.nextStatus }),
        });
        pushToast({ tone: 'success', title: `Account marked ${confirmAction.nextStatus}` });
      } else if (confirmAction.type === 'revoke_sessions') {
        const res = await api.request<{ revokedCount: number }>(
          `/admin/users/${confirmAction.target.id}/sessions`,
          { method: 'DELETE' },
        );
        pushToast({
          tone: 'success',
          title: `Revoked ${res.revokedCount} active session(s)`,
        });
      } else if (confirmAction.type === 'reset_mfa') {
        await api.request(`/admin/users/${confirmAction.target.id}/mfa/reset`, {
          method: 'POST',
          body: '{}',
        });
        pushToast({ tone: 'success', title: 'User MFA reset successfully' });
      }
      setConfirmAction(null);
      await loadData();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Action failed',
        message: err instanceof ApiClientError ? err.message : undefined,
      });
      setConfirmAction(null);
    }
  }

  if (loading) return <LoadingState label="Loading staff and roles..." />;
  if (errorMsg) return <ErrorState message={errorMsg} />;

  const canManageUsers = hasPermission(PERMISSIONS.USERS_MANAGE);
  const canManageRoles = hasPermission(PERMISSIONS.ROLES_MANAGE);
  const canRevoke = hasPermission(PERMISSIONS.SESSIONS_REVOKE);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">Staff Accounts &amp; RBAC</h1>
          <p className="mt-1 text-sm text-jd-ink/75">
            Manage staff privileges, account activation, active sessions, and MFA recovery.
          </p>
        </div>
        {canManageUsers ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>Add Staff Account</span>
          </Button>
        ) : null}
      </div>

      <DataTable
        columns={[
          {
            key: 'name',
            header: 'Staff Member',
            render: (r) => (
              <div>
                <div className="font-semibold text-jd-navy">{r.fullName}</div>
                <div className="text-xs text-jd-ink/70">{r.email}</div>
              </div>
            ),
          },
          {
            key: 'role',
            header: 'Role',
            render: (r) =>
              canManageRoles && r.id !== user?.id ? (
                <Select
                  aria-label={`Role for ${r.email}`}
                  value={r.role?.name ?? 'viewer'}
                  onChange={(e) => void handleRoleChange(r.id, e.target.value)}
                  className="max-w-[190px] py-1.5 text-xs"
                >
                  {roles
                    .filter((role) => role.name !== 'buyer')
                    .map((role) => (
                      <option key={role.id} value={role.name}>
                        {role.displayName}
                      </option>
                    ))}
                </Select>
              ) : (
                <Badge tone="navy">{r.role?.displayName ?? 'Unassigned'}</Badge>
              ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <Badge tone={r.status === 'active' ? 'success' : 'danger'}>
                {r.status}
              </Badge>
            ),
          },
          {
            key: 'mfa',
            header: 'MFA',
            render: (r) => (
              <Badge tone={r.mfaEnabled ? 'success' : 'warning'}>
                {r.mfaEnabled ? 'Enabled' : 'Not Configured'}
              </Badge>
            ),
          },
          {
            key: 'actions',
            header: 'Controls',
            render: (r) => (
              <div className="flex flex-wrap gap-2">
                {canManageUsers && r.id !== user?.id ? (
                  <Button
                    size="sm"
                    variant={r.status === 'active' ? 'outline' : 'secondary'}
                    onClick={() =>
                      setConfirmAction({
                        type: 'status',
                        target: r,
                        nextStatus: r.status === 'active' ? 'suspended' : 'active',
                      })
                    }
                  >
                    {r.status === 'active' ? (
                      <>
                        <UserX className="h-3.5 w-3.5" />
                        <span>Suspend</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Activate</span>
                      </>
                    )}
                  </Button>
                ) : null}
                {canRevoke ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmAction({ type: 'revoke_sessions', target: r })}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Revoke Sessions</span>
                  </Button>
                ) : null}
                {canManageUsers && r.mfaEnabled ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmAction({ type: 'reset_mfa', target: r })}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Reset MFA</span>
                  </Button>
                ) : null}
              </div>
            ),
          },
        ]}
        rows={staff}
        keyExtractor={(r) => r.id}
      />

      {/* Roles Directory */}
      <Card>
        <CardHeader>
          <h2 className="text-base font-bold text-jd-navy">Role Permission Matrix ({roles.length} Roles)</h2>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {roles.map((r) => (
            <div key={r.id} className="rounded-md border border-slate-200 bg-jd-bg/50 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-jd-navy">{r.displayName}</span>
                <Badge tone="blue">{r.permissions.length} perms</Badge>
              </div>
              <p className="mt-1.5 text-jd-ink/75">{r.description}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Modal
        open={createOpen}
        title="Create Staff Account"
        description="Assign an operational or CMS role. Privileged roles must enroll MFA on first sign-in."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <FormField id="staff-name" label="Full Name" required>
            <Input
              id="staff-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Ananya Sharma"
            />
          </FormField>
          <FormField id="staff-email" label="Work Email" required>
            <Input
              id="staff-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="ananya@jdenterprises.com"
            />
          </FormField>
          <FormField id="staff-role" label="Assigned Role" required>
            <Select
              id="staff-role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
            >
              {roles
                .filter((r) => r.name !== 'buyer')
                .map((r) => (
                  <option key={r.id} value={r.name}>
                    {r.displayName}
                  </option>
                ))}
            </Select>
          </FormField>
          <FormField
            id="staff-pass"
            label="Temporary Password"
            required
            hint="Min 10 chars including uppercase, lowercase, digit, and symbol."
          >
            <Input
              id="staff-pass"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </FormField>

          {formError ? (
            <div role="alert" className="rounded bg-red-50 p-3 text-xs text-red-800">
              {formError}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Create Account</span>
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'reset_mfa'
            ? 'Confirm MFA Reset'
            : confirmAction?.type === 'revoke_sessions'
              ? 'Revoke All User Sessions'
              : 'Confirm Account Status Change'
        }
        message={
          confirmAction?.type === 'reset_mfa'
            ? `Resetting TOTP MFA for ${confirmAction.target.email} will invalidate all active sessions and force re-enrollment on next login.`
            : confirmAction?.type === 'revoke_sessions'
              ? `Revoke every active refresh session for ${confirmAction.target.email}?`
              : `Change status of ${confirmAction?.target.email ?? ''} to ${confirmAction?.type === 'status' ? confirmAction.nextStatus : ''}?`
        }
        variant={confirmAction?.type === 'status' && confirmAction.nextStatus === 'suspended' ? 'danger' : 'primary'}
        onConfirm={() => void executeConfirmedAction()}
        onCancel={() => setConfirmAction(null)}
      />

      {!user?.mfaEnabled ? (
        <Card className="border-amber-200 bg-amber-50/70">
          <CardContent className="flex items-center gap-3 p-4 text-xs text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Active TOTP MFA verification is required for administrative MFA resets.</span>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
