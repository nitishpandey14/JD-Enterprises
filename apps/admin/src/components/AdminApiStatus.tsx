'use client';

import { useEffect, useState } from 'react';
import { createApiClient } from '@jd/api-client';
import { Badge } from '@jd/ui';
import type { HealthPayload } from '@jd/shared';

export function AdminApiStatus() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    createApiClient()
      .getHealth()
      .then((res) => {
        if (active) {
          setHealth(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unavailable');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return <Badge tone="warning">Backend API Offline ({error})</Badge>;
  }
  if (!health) {
    return <Badge tone="neutral">Connecting to Backend...</Badge>;
  }
  return (
    <Badge tone="success">
      API {health.status.toUpperCase()} • DB: {health.database.status}
    </Badge>
  );
}
