'use client';

import { Switch } from '@/components/ui/switch';
import { getRoleDefaultPermissions, PERMISSION_CATALOG, PERMISSION_MODULES, SPECIAL_PERMISSION_KEYS } from '@/lib/permission-catalog';

const moduleLabels: Record<string, string> = {
  members: 'Membros',
  groups: 'Grupos',
  teams: 'Equipes',
  tasks: 'Tarefas',
  materials: 'Materiais',
  canteen: 'Cantina',
  pastoral: 'Pastoral',
  kids: 'Infantil',
  parking: 'Estacionamento',
  social_projects: 'Projetos sociais',
  feed: 'Feed',
  bible: 'Bíblia',
  games: 'Jogos',
  notifications: 'Notificações',
  settings: 'Configurações',
};

const actionLabels: Record<string, string> = {
  view: 'Ver',
  catalog: 'Ver catálogo',
  order: 'Fazer pedidos',
  create: 'Criar',
  publish: 'Publicar',
  share: 'Compartilhar',
  comment: 'Comentar',
  moderate: 'Moderar',
  update: 'Editar',
  delete: 'Excluir',
  approve: 'Aprovar',
  manage_access: 'Gerenciar acessos',
  manage: 'Gerenciar',
  manage_products: 'Gerenciar produtos',
  operate: 'Operar',
  sell: 'Vender',
  export: 'Exportar',
  request: 'Solicitar',
  'online:view': 'Ver membros online',
};

export function getPermissionModuleLabel(module: string) {
  return moduleLabels[module] ?? module.replaceAll('_', ' ');
}

export function getPermissionLabel(permission: string) {
  const normalized = permission.trim().toLowerCase();
  const [module, ...actions] = normalized.split(':');
  if (normalized === 'pastor') return 'Acesso pastoral';
  if (!actions.length) {
    return moduleLabels[module] ? `${getPermissionModuleLabel(module)}: acesso` : permission.replaceAll('_', ' ');
  }
  const action = actions.join(':');
  const translatedAction = actionLabels[action] ?? action.replaceAll('_', ' ');
  return `${getPermissionModuleLabel(module)}: ${translatedAction}`;
}

export const permissionOptions = [
  ...PERMISSION_MODULES.flatMap((module) => PERMISSION_CATALOG[module].map((action) => {
    const id = `${module}:${action}`;
    return { id, label: getPermissionLabel(id) };
  })),
  ...SPECIAL_PERMISSION_KEYS.map((id) => ({ id, label: getPermissionLabel(id) })),
].sort((left, right) => left.label.localeCompare(right.label, 'pt-BR'));

type MemberPermissionTogglesProps = {
  permissions: string[];
  role: string;
  onChange: (permissions: string[]) => void;
};

/** Permissões traduzidas e agrupadas por módulo em toggles acessíveis. */
export function MemberPermissionToggles({ permissions, role, onChange }: MemberPermissionTogglesProps) {
  const isAdmin = role.toUpperCase() === 'ADMIN';
  const defaults = new Set(getRoleDefaultPermissions(role));
  const groups = permissionOptions.reduce<Record<string, typeof permissionOptions[number][]>>((result, item) => {
    const [module] = item.id.split(':');
    (result[module] ??= []).push(item);
    return result;
  }, {});

  const togglePermission = (permission: string) => {
    onChange(permissions.includes(permission)
      ? permissions.filter((item) => item !== permission)
      : [...permissions, permission]);
  };

  return (
    <div className="space-y-3">
      {Object.entries(groups).map(([module, items]) => (
        <section key={module} className="space-y-2 rounded-xl border p-3">
          <h3 className="text-sm font-semibold">{getPermissionModuleLabel(module)}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {items.map((item) => {
              const actionLabel = item.label.split(':').slice(1).join(':').trim();
              const profileDefault = defaults.has(item.id);
              const enabled = isAdmin || profileDefault || permissions.includes(item.id);
              return (
                <div key={item.id} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border/70 px-3 py-2 text-sm">
                  <span className="min-w-0">{actionLabel}{profileDefault ? <span className="ml-1 text-xs text-muted-foreground">(perfil)</span> : null}</span>
                  <Switch
                    checked={enabled}
                    onCheckedChange={() => togglePermission(item.id)}
                    aria-label={item.label}
                    disabled={isAdmin || profileDefault}
                  />
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {isAdmin ? <p className="text-xs text-muted-foreground">O perfil Admin já possui acesso total; esses toggles não restringem suas permissões.</p> : null}
    </div>
  );
}
