import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductDetailView } from '@/components/ProductDetailView';
import { fetchPublicPage, fetchPublicProductBySlug } from '@/lib/cms';

export const dynamic = 'force-dynamic';

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const [{ product }, pageRes] = await Promise.all([
    fetchPublicProductBySlug(slug),
    fetchPublicPage(`products/${slug}`),
  ]);

  if (!product) {
    return {
      title: 'Commodity Not Found',
    };
  }

  return {
    title:
      pageRes.page?.seo?.title ||
      (product as { seo?: { title?: string } }).seo?.title ||
      product.name,
    description:
      pageRes.page?.seo?.description ||
      (product as { seo?: { description?: string } }).seo?.description ||
      product.shortDescription,
  };
}

export default async function ProductSlugPage({ params }: ProductDetailPageProps) {
  const { slug } = await params;
  const { product } = await fetchPublicProductBySlug(slug);

  if (!product) {
    notFound();
  }

  return <ProductDetailView product={product} />;
}
