export interface BusinessCredential {
  key: string;
  label: string;
  value: string;
  verified: boolean;
  verifiedAt?: string | null;
  evidenceDocumentId?: string | null;
}

export interface PublicBusinessCredential {
  key: string;
  label: string;
  value: string;
  verifiedAt: string | null;
}

/**
 * Enforces JD Enterprises compliance rule:
 * Never publicly display GST, IEC, APEDA, FSSAI, or other credentials
 * unless explicitly verified and backed by a non-empty value.
 */
export function filterVerifiedCredentials(
  credentials: readonly BusinessCredential[] | null | undefined,
): PublicBusinessCredential[] {
  if (!credentials || credentials.length === 0) {
    return [];
  }

  return credentials
    .filter((item) => item.verified === true && item.value.trim().length > 0)
    .map((item) => ({
      key: item.key,
      label: item.label,
      value: item.value.trim(),
      verifiedAt: item.verifiedAt ?? null,
    }));
}
