'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { LoadingState } from '@/components/common';
import { OfflineScreen } from '@/components/common/OfflineScreen';
import { useConnectivity } from '@/hooks/use-connectivity';
import { getLoginUrl, readRememberedTenantLogin } from '@/lib/login-routing';

/**
 * Ponto de entrada estável do PWA.
 * Deve responder 200 para os critérios de instalação do Chrome; a decisão
 * sobre dashboard ou login acontece somente depois que a sessão é carregada.
 */
export default function PwaStartPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const online = useConnectivity();

  useEffect(() => {
    if (!online || status === 'loading') return;
    const adminStart = new URLSearchParams(window.location.search).get('admin') === '1';
    const activeSession = status === 'authenticated' && session?.user?.authValid !== false;
    const target = activeSession
      ? session?.user?.isPlatformAdmin ? '/admin' : '/'
      : getLoginUrl({
          isPlatformAdmin: adminStart || session?.user?.isPlatformAdmin,
          tenantSlug: session?.user?.tenantSlug || readRememberedTenantLogin(),
        });
    router.replace(target);
  }, [online, router, session, status]);

  if (!online) return <OfflineScreen preserveLocation />;
  return <LoadingState label="Abrindo o Church App..." className="min-h-screen" />;
}
