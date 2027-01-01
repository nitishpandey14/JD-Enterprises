'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ListChecks, Plus, Save, Trash2 } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  DOCUMENT_CATEGORY_LABELS,
  EXPORT_DOCUMENT_CATEGORIES,
  type DocumentCategory,
  type ExportChecklistConfigDto,
  type ExportChecklistTemplateItem,
} from '@jd/shared';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  LoadingState,
  Select,
  useToast,
} from '@jd/ui';

export default function AdminExportChecklistConfigPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<ExportChecklistTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newLabel, setNewLabel] = useState('');
  const [newCategory, setNewCategory] = useState<DocumentCategory>('fumigation_certificate');
  const [newRequired, setNewRequired] = useState(true);

  useEffect(() => {
    const api = createApiClient();
    api
      .request<ExportChecklistConfigDto>('/admin/documents/checklist-config', { cache: 'no-store' })
      .then((res) => setItems(res.items))
      .catch((err) =>
        pushToast({
          title: 'Failed to load checklist configuration',
          message: err instanceof ApiClientError ? err.message : 'Unable to fetch settings',
          tone: 'error',
        }),
      )
      .finally(() => setLoading(false));
  }, [pushToast]);

  function handleAddTemplateItem() {
    const label = newLabel.trim();
    if (!label) return;
    const code = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (items.some((i) => i.code === code)) {
      pushToast({ title: 'Item with similar code already exists', tone: 'error' });
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        code,
        label,
        category: newCategory,
        required: newRequired,
        enabled: true,
        buyerVisibleByDefault: true,
        sortOrder: prev.length + 1,
      },
    ]);
    setNewLabel('');
  }

  async function handleSave() {
    setSaving(true);
    try {
      const api = createApiClient();
      const updated = await api.request<ExportChecklistConfigDto>(
        '/admin/documents/checklist-config',
        {
          method: 'PATCH',
          body: JSON.stringify({
            items: items.map((item, idx) => ({ ...item, sortOrder: idx + 1 })),
          }),
        },
      );
      setItems(updated.items);
      pushToast({
        title: 'Export Checklist Configuration Saved',
        message: 'New shipments will automatically instantiate this template.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Save Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save checklist',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading configurable export checklist..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <Link
            href="/documents"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Export Documentation</span>
          </Link>
          <div className="flex items-center gap-2">
            <ListChecks className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-extrabold text-jd-deep">
              Configurable Export Documentation Checklist
            </h1>
          </div>
          <p className="mt-1 text-sm text-jd-muted">
            Customize required shipping documents, categories, and Buyer Portal sharing defaults
            applied to every new export shipment.
          </p>
        </div>

        <Button onClick={handleSave} disabled={saving}>
          <Save className="h-4 w-4" />
          <span>{saving ? 'Saving Template...' : 'Save Checklist Template'}</span>
        </Button>
      </div>

      <Card surface="dimensional">
        <CardHeader>
          <span className="font-extrabold text-jd-deep">Add Custom Compliance Requirement</span>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label className="text-xs font-semibold text-jd-deep" htmlFor="chk-label">
              Checklist Item Label
            </label>
            <Input
              id="chk-label"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g., SGS Weight & Quality Certificate"
            />
          </div>
          <div className="w-60">
            <label className="text-xs font-semibold text-jd-deep" htmlFor="chk-cat">
              Document Category
            </label>
            <Select
              id="chk-cat"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as DocumentCategory)}
            >
              {EXPORT_DOCUMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {DOCUMENT_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-jd-border bg-white px-3 py-2 text-xs font-semibold text-jd-deep">
            <input
              type="checkbox"
              checked={newRequired}
              onChange={(e) => setNewRequired(e.target.checked)}
            />
            Required
          </label>
          <Button type="button" onClick={handleAddTemplateItem}>
            <Plus className="h-4 w-4" />
            <span>Add Item</span>
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {items.map((item, idx) => (
          <Card key={item.code} surface="dimensional">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="min-w-[260px] flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-jd-ice px-2 py-0.5 font-mono text-xs font-bold text-jd-blue">
                    #{idx + 1} {item.code}
                  </span>
                  <Input
                    value={item.label}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)),
                      )
                    }
                    className="max-w-sm"
                  />
                </div>
                <p className="text-xs text-jd-muted">
                  Category: {DOCUMENT_CATEGORY_LABELS[item.category]}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-jd-deep">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={item.required}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, required: e.target.checked } : x,
                        ),
                      )
                    }
                  />
                  Mandatory
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, enabled: e.target.checked } : x,
                        ),
                      )
                    }
                  />
                  Active
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={item.buyerVisibleByDefault}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? { ...x, buyerVisibleByDefault: e.target.checked }
                            : x,
                        ),
                      )
                    }
                  />
                  Share w/ Buyer
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
