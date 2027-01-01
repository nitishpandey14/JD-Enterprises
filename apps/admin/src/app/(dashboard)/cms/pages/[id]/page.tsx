'use client';

import { useParams } from 'next/navigation';
import { CmsPageBuilder } from '@/components/cms/CmsPageBuilder';

export default function SingleCmsPageBuilderRoute() {
  const params = useParams<{ id: string }>();
  return <CmsPageBuilder pageId={params.id} />;
}
