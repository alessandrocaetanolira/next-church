'use client';

import { useEffect } from 'react';
import { readRememberedTenantLogin } from '@/lib/login-routing';

export function RecoverTenantLogin() {
  useEffect(() => {
    const tenantSlug = readRememberedTenantLogin();
    if (!tenantSlug) return;
    const target = new URL(window.location.href);
    target.searchParams.set('igreja', tenantSlug);
    window.location.replace(target.href);
  }, []);

  return (
    <section aria-labelledby="login-link-title" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <h1 id="login-link-title" className="text-2xl font-semibold">Acesse pela sua igreja</h1>
      <p className="max-w-md text-sm text-muted-foreground">Abra o link de acesso enviado pela sua igreja para entrar no aplicativo.</p>
    </section>
  );
}
