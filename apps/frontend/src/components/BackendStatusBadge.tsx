'use client';

import { useEffect, useState } from 'react';
import { createApiClient } from '@jd/api-client';
import { Badge } from '@jd/ui';
import type { HealthPayload } from '@jd/shared';

export function BackendStatusBadge() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const client = createApiClient();
    client
      .getHealth()
      .then((res) => {
        if (active) {
          setHealth(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'API unreachable');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return <Badge tone="warning">API Standby ({error})</Badge>;
  }

  if (!health) {
    return <Badge tone="neutral">Checking API connection...</Badge>;
  }

  return (
    <Badge tone="success">
      API Connected ({health.status.toUpperCase()} • DB: {health.database.status})
    </Badge>
  );
}
