"use client";

import { useEffect } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { WebPageContainer } from '@/components/shared/web';
import { CanteenMetrics } from '@/features/canteen/components/CanteenMetrics';
import { useUIStore } from '@/features/ui/store';

export default function MetricsPage() {
  const setPageTitle = useUIStore((state) => state.setPageTitle);

  useEffect(() => {
    setPageTitle('Métricas');
  }, [setPageTitle]);

  return (
    <WebPageContainer size="wide" className="space-y-4">
      <PageHeader title="Métricas" description="Acompanhe os resultados das áreas da sua igreja." />
      <CanteenMetrics />
    </WebPageContainer>
  );
}
