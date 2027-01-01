'use client';

import { useEffect, useState } from 'react';
import { Building2, Download, FileText } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { Badge, Button, Card, CardContent, CardHeader, EmptyState, LoadingState, useToast } from '@jd/ui';
import { PortalShell } from '@/components/PortalShell';
import { downloadPortalFile, formatDateShort } from '@/lib/portal-types';

interface BuyerProfileResp {
  companyName: string;
  country: string;
  region?: string;
  city?: string;
  address?: string;
  primaryEmail: string;
  phone?: string;
  preferredIncoterms?: string;
  preferredCurrency: string;
  destinationPorts: string[];
  onboardingStatus: string;
}

interface PortalDocDto {
  id: string;
  title: string;
  category: string;
  originalFilename: string;
  sizeBytes: number;
  createdAt: string;
}

function PortalProfileContent() {
  const { pushToast } = useToast();
  const [profile, setProfile] = useState<BuyerProfileResp | null>(null);
  const [docs, setDocs] = useState<PortalDocDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const api = createApiClient();
    Promise.all([
      api.request<BuyerProfileResp>('/portal/profile', { cache: 'no-store' }),
      api.request<PortalDocDto[]>('/portal/documents', { cache: 'no-store' }),
    ])
      .then(([p, d]) => {
        setProfile(p);
        setDocs(d);
      })
      .catch((err) => {
        pushToast({
          title: 'Failed to load profile',
          message: err instanceof ApiClientError ? err.message : 'Unable to fetch buyer details',
          tone: 'error',
        });
      })
      .finally(() => setLoading(false));
  }, [pushToast]);

  if (loading) return <LoadingState label="Loading buyer profile & documents..." />;
  if (!profile) return <EmptyState title="Profile unavailable" description="Please sign in again." />;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-bold text-jd-navy">{profile.companyName}</h1>
          <Badge tone="success">{profile.onboardingStatus.toUpperCase()}</Badge>
        </div>
        <p className="mt-1 text-sm text-jd-ink/75">
          Registered buyer profile &amp; authorized trade documentation.
        </p>
      </div>

      <Card>
        <CardHeader>
          <span className="font-bold text-jd-navy">Registered Company Details</span>
        </CardHeader>
        <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <span className="text-jd-ink/65">Primary Email:</span>{' '}
            <strong className="text-jd-navy">{profile.primaryEmail}</strong>
          </div>
          <div>
            <span className="text-jd-ink/65">Phone:</span>{' '}
            <strong className="text-jd-navy">{profile.phone || '—'}</strong>
          </div>
          <div>
            <span className="text-jd-ink/65">Location:</span>{' '}
            <strong className="text-jd-navy">
              {[profile.city, profile.region, profile.country].filter(Boolean).join(', ')}
            </strong>
          </div>
          <div>
            <span className="text-jd-ink/65">Commercial Preferences:</span>{' '}
            <strong className="text-jd-navy">
              {profile.preferredIncoterms || 'CIF'} &bull; {profile.preferredCurrency}
            </strong>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <span className="font-bold text-jd-navy">Authorized Trade Documents ({docs.length})</span>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {docs.length === 0 ? (
            <p className="text-jd-ink/65">No buyer-authorized documents shared yet.</p>
          ) : (
            docs.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-jd-blue" />
                  <div>
                    <p className="font-semibold text-jd-navy">{d.title}</p>
                    <p className="text-jd-ink/65">
                      {d.originalFilename} &bull; {formatDateShort(d.createdAt)}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadPortalFile(`/portal/documents/${d.id}/download`, d.originalFilename)
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function PortalProfilePage() {
  return (
    <PortalShell>
      <PortalProfileContent />
    </PortalShell>
  );
}
