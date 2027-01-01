'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Archive,
  CheckCircle2,
  Edit3,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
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
  Select,
  Textarea,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminCategoryDto, AdminProductDto } from '@/lib/cms-types';
import { MediaPickerModal } from '@/components/cms/MediaPickerModal';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface ProductFormState {
  id?: string;
  name: string;
  slug: string;
  sku: string;
  categorySlug: string;
  tagline: string;
  shortDescription: string;
  description: string;
  origin: string;
  hsCodeNote: string;
  gradesText: string;
  packagingText: string;
  moqQuantity: string;
  moqUnit: string;
  moqContainerNote: string;
  visibility: 'public' | 'private';
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
  specifications: Array<{ key: string; value: string; unit?: string }>;
  varieties: AdminProductDto['varieties'];
  images: AdminProductDto['images'];
}

function emptyProductForm(categories: AdminCategoryDto[]): ProductFormState {
  return {
    name: '',
    slug: '',
    sku: '',
    categorySlug: categories[0]?.slug || 'rice',
    tagline: '',
    shortDescription: '',
    description: '',
    origin: 'Madhya Pradesh, India',
    hsCodeNote: '',
    gradesText: 'Export Grade A',
    packagingText: '25 kg PP Woven Bags\n50 kg PP Woven Bags',
    moqQuantity: '24',
    moqUnit: 'MT (Metric Tons)',
    moqContainerNote: 'Configurable per buyer contract',
    visibility: 'public',
    featured: false,
    seoTitle: '',
    seoDescription: '',
    specifications: [{ key: 'Moisture', value: '12.5% max', unit: 'lot basis' }],
    varieties: [],
    images: [
      {
        mediaAssetId: null,
        url: '/assets/images/rice-export.jpg',
        alt: 'Agricultural commodity export visual',
        isPrimary: true,
      },
    ],
  };
}

function formFromDto(p: AdminProductDto): ProductFormState {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku ?? '',
    categorySlug: p.category?.slug || 'rice',
    tagline: p.tagline ?? '',
    shortDescription: p.shortDescription,
    description: p.description,
    origin: p.origin,
    hsCodeNote: p.hsCodeNote ?? '',
    gradesText: (p.grades ?? []).join('\n'),
    packagingText: (p.packagingOptions ?? []).join('\n'),
    moqQuantity: String(p.moq.quantity),
    moqUnit: p.moq.unit,
    moqContainerNote: p.moq.containerNote ?? '',
    visibility: p.visibility,
    featured: p.featured,
    seoTitle: p.seo?.title ?? '',
    seoDescription: p.seo?.description ?? '',
    specifications:
      p.specifications.length > 0 ? structuredClone(p.specifications) : [],
    varieties: p.varieties.length > 0 ? structuredClone(p.varieties) : [],
    images: p.images.length > 0 ? structuredClone(p.images) : [],
  };
}

export function ProductManagerView({
  heading = 'Product & Commodity Catalogue',
  subheading = 'Create, edit, configure grades & MOQs, organize image galleries, and publish agricultural products live to the website.',
}: {
  heading?: string;
  subheading?: string;
}) {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [products, setProducts] = useState<AdminProductDto[]>([]);
  const [categories, setCategories] = useState<AdminCategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProductFormState>(() => emptyProductForm([]));
  const [saving, setSaving] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  const canWrite = hasPermission(PERMISSIONS.PRODUCTS_WRITE);
  const canPublish = hasPermission(PERMISSIONS.PRODUCTS_PUBLISH);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50', status: statusFilter });
      if (categoryFilter !== 'all') qs.set('category', categoryFilter);
      if (search.trim()) qs.set('search', search.trim());

      const [cats, prods] = await Promise.all([
        api.request<AdminCategoryDto[]>('/admin/categories'),
        api.request<AdminProductDto[]>(`/admin/products?${qs.toString()}`),
      ]);
      setCategories(cats);
      setProducts(prods);
    } catch (err) {
      pushToast({
        title: 'Failed to load products',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch catalogue',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, search, pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreateModal() {
    setForm(emptyProductForm(categories));
    setModalOpen(true);
  }

  function openEditModal(product: AdminProductDto) {
    setForm(formFromDto(product));
    setModalOpen(true);
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const api = createApiClient();
      const grades = form.gradesText
        .split(/\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);
      const packagingOptions = form.packagingText
        .split(/\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim(),
        sku: form.sku.trim() || undefined,
        categorySlug: form.categorySlug,
        tagline: form.tagline.trim() || undefined,
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim(),
        origin: form.origin.trim(),
        hsCodeNote: form.hsCodeNote.trim() || undefined,
        grades: grades.length > 0 ? grades : ['Export Grade A'],
        varieties: form.varieties.filter((v) => v.name.trim() && v.grade.trim()),
        specifications: form.specifications.filter((s) => s.key.trim() && s.value.trim()),
        packagingOptions,
        moq: {
          quantity: Number(form.moqQuantity) || 20,
          unit: form.moqUnit.trim() || 'MT',
          containerNote: form.moqContainerNote.trim() || undefined,
        },
        images: form.images,
        visibility: form.visibility,
        featured: form.featured,
        seo: {
          title: form.seoTitle.trim() || undefined,
          description: form.seoDescription.trim() || undefined,
        },
      };

      if (form.id) {
        await api.request(`/admin/products/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        pushToast({ title: 'Product updated', message: `${form.name} saved cleanly.`, tone: 'success' });
      } else {
        await api.request('/admin/products', {
          method: 'POST',
          body: JSON.stringify({ ...payload, status: 'draft' }),
        });
        pushToast({
          title: 'Product created as draft',
          message: `${form.name} saved. Publish when ready to show on the website.`,
          tone: 'success',
        });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      pushToast({
        title: 'Save failed',
        message: err instanceof ApiClientError ? err.message : 'Check required fields cleanly.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleAction(productId: string, action: 'publish' | 'unpublish' | 'archive' | 'restore') {
    try {
      const api = createApiClient();
      await api.request(`/admin/products/${productId}/${action}`, { method: 'POST', body: '{}' });
      pushToast({
        title: `Product ${action}ed`,
        message:
          action === 'publish'
            ? 'Live public website updated.'
            : 'Product lifecycle state updated.',
        tone: 'success',
      });
      await loadData();
    } catch (err) {
      pushToast({
        title: `Failed to ${action} product`,
        message: err instanceof ApiClientError ? err.message : 'Request rejected',
        tone: 'error',
      });
    }
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    try {
      const api = createApiClient();
      await api.request('/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: newCatName.trim(),
          slug: newCatSlug.trim() || slugify(newCatName),
          description: newCatDesc.trim(),
          isActive: true,
        }),
      });
      pushToast({ title: 'Category created', tone: 'success' });
      setNewCatName('');
      setNewCatSlug('');
      setNewCatDesc('');
      setCategoryModalOpen(false);
      await loadData();
    } catch (err) {
      pushToast({
        title: 'Category creation failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to create category',
        tone: 'error',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">{heading}</h1>
          <p className="mt-1 text-sm text-jd-ink/75">{subheading}</p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setCategoryModalOpen(true)}>
              Categories ({categories.length})
            </Button>
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              <span>New Product</span>
            </Button>
          </div>
        ) : null}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, slug, origin..."
            className="pl-9"
          />
        </div>
        <Select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="w-44"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-40"
        >
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </Select>
      </div>

      {loading ? (
        <LoadingState label="Loading product catalogue from MongoDB..." />
      ) : products.length === 0 ? (
        <EmptyState
          title="No products match filters"
          description="Adjust filters or create a new agricultural product item."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {products.map((product) => {
            const thumb =
              product.images.find((i) => i.isPrimary)?.url ??
              product.images[0]?.url ??
              '/assets/images/hero-commodities.jpg';
            return (
              <Card key={product.id} className="overflow-hidden">
                <div className="grid sm:grid-cols-12">
                  <div className="aspect-[4/3] bg-slate-100 sm:col-span-5 sm:aspect-auto">
                    <img
                      src={thumb}
                      alt={product.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <CardContent className="flex flex-col justify-between space-y-3 p-5 sm:col-span-7">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          tone={
                            product.status === 'published'
                              ? 'success'
                              : product.status === 'archived'
                                ? 'neutral'
                                : 'warning'
                          }
                        >
                          {product.status}
                        </Badge>
                        {product.featured ? (
                          <Badge tone="gold">
                            <Star className="mr-1 inline h-3 w-3" />
                            Featured
                          </Badge>
                        ) : null}
                        {product.category ? (
                          <Badge tone="blue">{product.category.name}</Badge>
                        ) : null}
                      </div>

                      <h3 className="text-lg font-bold text-jd-navy">{product.name}</h3>
                      <p className="font-mono text-xs text-slate-500">/products/{product.slug}</p>
                      <p className="line-clamp-2 text-xs text-jd-ink/80">
                        {product.shortDescription}
                      </p>
                      <p className="text-xs font-medium text-jd-navy">
                        MOQ: {product.moq.quantity} {product.moq.unit} &bull; {product.grades.length}{' '}
                        grades
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      {canWrite ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditModal(product)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                      ) : null}
                      {canPublish && product.status === 'draft' ? (
                        <Button
                          size="sm"
                          onClick={() => void handleAction(product.id, 'publish')}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Publish</span>
                        </Button>
                      ) : null}
                      {canPublish && product.status === 'published' ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleAction(product.id, 'unpublish')}
                          >
                            <span>Unpublish</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleAction(product.id, 'archive')}
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>Archive</span>
                          </Button>
                        </>
                      ) : null}
                      {canWrite && product.status === 'archived' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleAction(product.id, 'restore')}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Restore</span>
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? `Edit Product: ${form.name}` : 'Create Export Product'}
        description="Products saved as Draft remain hidden from the public website until explicitly published."
        className="max-w-4xl"
      >
        <form onSubmit={handleSaveProduct} className="max-h-[72vh] space-y-5 overflow-y-auto pr-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="prod-name" label="Product Name" required>
              <Input
                id="prod-name"
                required
                value={form.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({
                    ...f,
                    name: val,
                    slug: f.id ? f.slug : slugify(val),
                  }));
                }}
              />
            </FormField>
            <FormField id="prod-slug" label="URL Slug" required>
              <Input
                id="prod-slug"
                required
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: slugify(e.target.value) }))}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="prod-cat" label="Category" required>
              <Select
                id="prod-cat"
                value={form.categorySlug}
                onChange={(e) => setForm((f) => ({ ...f, categorySlug: e.target.value }))}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="prod-vis" label="Visibility">
              <Select
                id="prod-vis"
                value={form.visibility}
                onChange={(e) =>
                  setForm((f) => ({ ...f, visibility: e.target.value as 'public' | 'private' }))
                }
              >
                <option value="public">Public (on publish)</option>
                <option value="private">Private (hidden)</option>
              </Select>
            </FormField>
            <FormField id="prod-sku" label="Internal Code / SKU">
              <Input
                id="prod-sku"
                value={form.sku}
                onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                placeholder="JDE-RICE-1121"
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="prod-origin" label="Commodity Origin" required>
              <Input
                id="prod-origin"
                required
                value={form.origin}
                onChange={(e) => setForm((f) => ({ ...f, origin: e.target.value }))}
              />
            </FormField>
            <FormField id="prod-hs" label="HS Classification Note">
              <Input
                id="prod-hs"
                value={form.hsCodeNote}
                onChange={(e) => setForm((f) => ({ ...f, hsCodeNote: e.target.value }))}
              />
            </FormField>
          </div>

          <FormField id="prod-tagline" label="Tagline">
            <Input
              id="prod-tagline"
              value={form.tagline}
              onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
            />
          </FormField>

          <FormField id="prod-short" label="Short Catalogue Description (min 10 chars)" required>
            <Textarea
              id="prod-short"
              rows={2}
              required
              minLength={10}
              value={form.shortDescription}
              onChange={(e) => setForm((f) => ({ ...f, shortDescription: e.target.value }))}
            />
          </FormField>

          <FormField id="prod-full" label="Full Product Description (min 20 chars)" required>
            <Textarea
              id="prod-full"
              rows={4}
              required
              minLength={20}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="moq-qty" label="MOQ Quantity" required>
              <Input
                id="moq-qty"
                type="number"
                required
                min={1}
                value={form.moqQuantity}
                onChange={(e) => setForm((f) => ({ ...f, moqQuantity: e.target.value }))}
              />
            </FormField>
            <FormField id="moq-unit" label="MOQ Unit" required>
              <Input
                id="moq-unit"
                required
                value={form.moqUnit}
                onChange={(e) => setForm((f) => ({ ...f, moqUnit: e.target.value }))}
              />
            </FormField>
            <FormField id="moq-note" label="Container Note">
              <Input
                id="moq-note"
                value={form.moqContainerNote}
                onChange={(e) => setForm((f) => ({ ...f, moqContainerNote: e.target.value }))}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="prod-grades" label="Grades (one per line)">
              <Textarea
                id="prod-grades"
                rows={3}
                value={form.gradesText}
                onChange={(e) => setForm((f) => ({ ...f, gradesText: e.target.value }))}
              />
            </FormField>
            <FormField id="prod-pack" label="Packaging Options (one per line)">
              <Textarea
                id="prod-pack"
                rows={3}
                value={form.packagingText}
                onChange={(e) => setForm((f) => ({ ...f, packagingText: e.target.value }))}
              />
            </FormField>
          </div>

          {/* Specifications builder */}
          <div className="space-y-2 rounded-lg border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-jd-navy uppercase">
                Technical Specifications ({form.specifications.length})
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    specifications: [...f.specifications, { key: '', value: '', unit: '' }],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </Button>
            </div>
            {form.specifications.map((spec, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-12">
                <Input
                  placeholder="Parameter (e.g. Moisture)"
                  value={spec.key}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      specifications: f.specifications.map((s, i) =>
                        i === idx ? { ...s, key: e.target.value } : s,
                      ),
                    }))
                  }
                  className="sm:col-span-4"
                />
                <Input
                  placeholder="Benchmark (e.g. 12.5% max)"
                  value={spec.value}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      specifications: f.specifications.map((s, i) =>
                        i === idx ? { ...s, value: e.target.value } : s,
                      ),
                    }))
                  }
                  className="sm:col-span-4"
                />
                <Input
                  placeholder="Unit / Basis"
                  value={spec.unit ?? ''}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      specifications: f.specifications.map((s, i) =>
                        i === idx ? { ...s, unit: e.target.value } : s,
                      ),
                    }))
                  }
                  className="sm:col-span-3"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      specifications: f.specifications.filter((_, i) => i !== idx),
                    }))
                  }
                  className="rounded border border-red-200 px-2 text-red-600 hover:bg-red-50 sm:col-span-1"
                  aria-label="Remove spec row"
                >
                  <Trash2 className="mx-auto h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Gallery */}
          <div className="space-y-3 rounded-lg border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-jd-navy uppercase">
                Product Image Gallery ({form.images.length})
              </span>
              <Button size="sm" variant="outline" onClick={() => setMediaOpen(true)}>
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Add Image from Media Library</span>
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {form.images.map((img, i) => (
                <div key={`${img.url}-${i}`} className="rounded border border-slate-200 p-2 text-xs">
                  <img
                    src={img.url}
                    alt={img.alt}
                    className="aspect-[4/3] w-full rounded object-cover"
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          images: f.images.map((item, idx) => ({
                            ...item,
                            isPrimary: idx === i,
                          })),
                        }))
                      }
                      className={`font-semibold ${
                        img.isPrimary ? 'text-jd-gold' : 'text-slate-500 hover:text-jd-navy'
                      }`}
                    >
                      {img.isPrimary ? 'Primary Image' : 'Set Primary'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          images: f.images.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="prod-seo-t" label="SEO Meta Title">
              <Input
                id="prod-seo-t"
                value={form.seoTitle}
                onChange={(e) => setForm((f) => ({ ...f, seoTitle: e.target.value }))}
              />
            </FormField>
            <FormField id="prod-seo-d" label="SEO Meta Description">
              <Input
                id="prod-seo-d"
                value={form.seoDescription}
                onChange={(e) => setForm((f) => ({ ...f, seoDescription: e.target.value }))}
              />
            </FormField>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-jd-navy">
            <input
              type="checkbox"
              checked={form.featured}
              onChange={(e) => setForm((f) => ({ ...f, featured: e.target.checked }))}
              className="rounded border-slate-300"
            />
            <span>Feature commodity on Homepage showcase</span>
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Create Draft Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Categories Modal */}
      <Modal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        title="Product Categories"
        description="Organize exported commodity families (e.g. Rice, Soybean, Spices, Pulses)."
      >
        <div className="space-y-5">
          <div className="space-y-2">
            {categories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-semibold text-jd-navy">{c.name}</span>
                  <span className="ml-2 font-mono text-xs text-slate-500">/{c.slug}</span>
                </div>
                <Badge tone={c.isActive ? 'success' : 'neutral'}>
                  {c.isActive ? 'Active' : 'Inactive'}
                </Badge>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateCategory} className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs font-bold text-jd-navy uppercase">Add New Category</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                required
                value={newCatName}
                onChange={(e) => {
                  setNewCatName(e.target.value);
                  setNewCatSlug(slugify(e.target.value));
                }}
                placeholder="Category Name"
              />
              <Input
                required
                value={newCatSlug}
                onChange={(e) => setNewCatSlug(slugify(e.target.value))}
                placeholder="slug"
              />
            </div>
            <Input
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Short description"
            />
            <Button type="submit" size="sm">
              <Plus className="h-3.5 w-3.5" />
              <span>Create Category</span>
            </Button>
          </form>
        </div>
      </Modal>

      <MediaPickerModal
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
        folderHint="products"
        onSelect={(asset) => {
          setForm((f) => ({
            ...f,
            images: [
              ...f.images,
              {
                mediaAssetId: asset.id,
                url: asset.publicUrl,
                alt: asset.altText || form.name || asset.title,
                isPrimary: f.images.length === 0,
              },
            ],
          }));
        }}
      />
    </div>
  );
}
