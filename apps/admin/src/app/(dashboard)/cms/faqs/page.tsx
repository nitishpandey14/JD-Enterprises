'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Modal,
  Textarea,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminFaqDto } from '@/lib/cms-types';

export default function FaqManagerPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [faqs, setFaqs] = useState<AdminFaqDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [category, setCategory] = useState('Orders & MOQ');
  const [sortOrder, setSortOrder] = useState('1');
  const [isPublished, setIsPublished] = useState(false);
  const [saving, setSaving] = useState(false);

  const canEdit = hasPermission(PERMISSIONS.CMS_EDIT_DRAFT);
  const canPublish = hasPermission(PERMISSIONS.CMS_PUBLISH);

  const loadFaqs = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const rows = await api.request<AdminFaqDto[]>('/admin/cms/faqs');
      setFaqs(rows);
    } catch (err) {
      pushToast({
        title: 'Failed to load FAQs',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch FAQs',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadFaqs();
  }, [loadFaqs]);

  function openCreate() {
    setEditId(null);
    setQuestion('');
    setAnswer('');
    setCategory('Orders & MOQ');
    setSortOrder(String(faqs.length + 1));
    setIsPublished(false);
    setModalOpen(true);
  }

  function openEdit(item: AdminFaqDto) {
    setEditId(item.id);
    setQuestion(item.question);
    setAnswer(item.answer);
    setCategory(item.category);
    setSortOrder(String(item.sortOrder));
    setIsPublished(item.isPublished);
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const api = createApiClient();
      const payload = {
        question: question.trim(),
        answer: answer.trim(),
        category: category.trim(),
        sortOrder: Number(sortOrder) || 0,
        ...(canPublish ? { isPublished } : {}),
      };
      if (editId) {
        await api.request(`/admin/cms/faqs/${editId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        pushToast({ title: 'FAQ updated', tone: 'success' });
      } else {
        await api.request('/admin/cms/faqs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast({ title: 'FAQ created', tone: 'success' });
      }
      setModalOpen(false);
      await loadFaqs();
    } catch (err) {
      pushToast({
        title: 'Save failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save FAQ',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(item: AdminFaqDto) {
    try {
      const api = createApiClient();
      await api.request(`/admin/cms/faqs/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !item.isPublished }),
      });
      pushToast({
        title: item.isPublished ? 'FAQ unpublished to draft' : 'FAQ published live',
        tone: 'success',
      });
      await loadFaqs();
    } catch (err) {
      pushToast({
        title: 'Status change failed',
        message: err instanceof ApiClientError ? err.message : 'Action rejected',
        tone: 'error',
      });
    }
  }

  async function handleDelete(id: string) {
    try {
      const api = createApiClient();
      await api.request(`/admin/cms/faqs/${id}`, { method: 'DELETE' });
      pushToast({ title: 'FAQ removed', tone: 'info' });
      await loadFaqs();
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        message: err instanceof ApiClientError ? err.message : 'Action rejected',
        tone: 'error',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">FAQ Manager</h1>
          <p className="mt-1 text-sm text-jd-ink/75">
            Maintain buyer trade questions around MOQs, Incoterms, inspections, and export logistics.
          </p>
        </div>
        {canEdit ? (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>Add FAQ</span>
          </Button>
        ) : null}
      </div>

      {loading ? (
        <LoadingState label="Loading FAQs..." />
      ) : faqs.length === 0 ? (
        <EmptyState
          title="No FAQs added yet"
          description="Create your first buyer question to publish on the public homepage."
        />
      ) : (
        <div className="space-y-3">
          {faqs.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div className="max-w-3xl space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="blue">{item.category}</Badge>
                    <Badge tone={item.isPublished ? 'success' : 'warning'}>
                      {item.isPublished ? 'Published Live' : 'Draft Only'}
                    </Badge>
                    <span className="text-xs text-slate-500">Order #{item.sortOrder}</span>
                  </div>
                  <h2 className="text-base font-bold text-jd-navy">{item.question}</h2>
                  <p className="text-sm text-jd-ink/85">{item.answer}</p>
                </div>

                <div className="flex items-center gap-2">
                  {canEdit ? (
                    <Button size="sm" variant="outline" onClick={() => openEdit(item)}>
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                  ) : null}
                  {canPublish ? (
                    <>
                      <Button size="sm" onClick={() => void togglePublish(item)}>
                        {item.isPublished ? 'Unpublish' : 'Publish'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void handleDelete(item.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? 'Edit FAQ Item' : 'Create FAQ Item'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormField id="faq-q" label="Question" required>
            <Input
              id="faq-q"
              required
              minLength={5}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </FormField>
          <FormField id="faq-a" label="Answer" required>
            <Textarea
              id="faq-a"
              rows={4}
              required
              minLength={5}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="faq-cat" label="Category">
              <Input
                id="faq-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </FormField>
            <FormField id="faq-ord" label="Sort Order">
              <Input
                id="faq-ord"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              />
            </FormField>
          </div>
          {canPublish ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-jd-navy">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              <span>Published live on website</span>
            </label>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save FAQ'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
