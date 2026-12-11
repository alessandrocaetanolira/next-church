type LoginContext = {
  pathname?: string;
  isPlatformAdmin?: boolean;
  tenantSlug?: string | null;
};

export const LAST_TENANT_SLUG = 'church-last-tenant-slug';
export const BRANDING_TENANT_SLUG = 'church-tenant-slug';

export function normalizeLoginSlug(value?: string | null) {
  const slug = value?.trim().toLowerCase();
  return slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null;
}

export function rememberTenantLogin(value?: string | null) {
  const slug = normalizeLoginSlug(value);
  if (!slug) return;
  try {
    document.cookie = `${LAST_TENANT_SLUG}=${slug}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch { /* armazenamento opcional */ }
  try {
    localStorage.setItem(LAST_TENANT_SLUG, slug);
  } catch { /* armazenamento opcional */ }
}

export function readRememberedTenantLogin() {
  const readCookie = (name: string) => {
    try {
      const cookie = document.cookie.split(/;\s*/).find((entry) => entry.startsWith(`${name}=`));
      return cookie ? normalizeLoginSlug(decodeURIComponent(cookie.slice(name.length + 1))) : null;
    } catch {
      return null;
    }
  };
  let stored: string | null = null;
  try {
    stored = normalizeLoginSlug(localStorage.getItem(LAST_TENANT_SLUG));
  } catch { /* armazenamento opcional */ }
  return readCookie(LAST_TENANT_SLUG) ?? stored ?? readCookie(BRANDING_TENANT_SLUG);
}

export function isLoginRoute(pathname: string) {
  return pathname === '/admin/login' || pathname.startsWith('/admin/login/')
    || pathname === '/auth/login' || pathname.startsWith('/auth/login/');
}

export function getLoginUrl({ pathname = '', isPlatformAdmin = false, tenantSlug }: LoginContext) {
  if (isPlatformAdmin || pathname === '/admin' || pathname.startsWith('/admin/')) return '/admin/login';
  const slug = normalizeLoginSlug(tenantSlug);
  return slug ? `/auth/login?igreja=${encodeURIComponent(slug)}` : '/auth/login';
}
