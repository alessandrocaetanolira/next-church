'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useUIStore } from '@/features/ui/store';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Progress } from '@/components/ui/progress';
import { hasActionPermission } from '@/lib/access-control';
import { Heart, Plus, Target } from 'lucide-react';
import { toast } from 'sonner';
import { listFundraising, listGroups } from '@/services/groups/groups-api';
import { SocialProjectsWebTable } from '@/features/social-projects/components/SocialProjectsWebTable';
import { WebPageLayout } from '@/components/shared/web';
import { emptyGroupForm, GroupForm, type GroupFormValue } from '@/features/groups/components/GroupForm';
import { MobileCreateFab } from '@/components/shared/MobileCreateFab';

const NEW_SOCIAL_PROJECT: GroupFormValue = { ...emptyGroupForm(), type: 'social_project', capabilities: ['fundraising'] };

type FundraisingItem = {
  id: string;
  name: string;
  targetQty: number;
  currentQty: number;
  unit: string;
};

export type Goal = {
  id: string;
  title: string;
  description?: string | null;
  targetAmount: number;
  currentAmount: number;
  items: FundraisingItem[];
};

export type GroupItem = {
  id: string;
  name: string;
  description?: string | null;
  members: Array<{ memberId: string }>;
};

export default function SocialProjectsPage() {
  const setPageTitle = useUIStore((state) => state.setPageTitle);
  const { user } = useAuth();
  const router = useRouter();
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [goalsByGroup, setGoalsByGroup] = useState<Record<string, Goal[]>>({});
  const [projectDrawerOpen, setProjectDrawerOpen] = useState(false);
  const canCreateProject = hasActionPermission(user, 'social_projects', 'create') && hasActionPermission(user, 'groups', 'create');

  const loadData = useCallback(async () => {
    try {
      const groupsPayload = await listGroups<GroupItem[]>('social_project');
      const nextGroups = Array.isArray(groupsPayload) ? groupsPayload : [];
      setGroups(nextGroups);
      const entries = await Promise.all(
        nextGroups.map(async (group: GroupItem) => {
          const payload = await listFundraising<Goal[]>(group.id);
          return [group.id, Array.isArray(payload) ? payload : []] as const;
        }),
      );

      setGoalsByGroup(Object.fromEntries(entries));
    } catch {
      toast.error('Erro ao carregar projetos sociais.');
    }
  }, []);

  useEffect(() => {
    setPageTitle('Projetos Sociais');
    void loadData();
  }, [loadData, setPageTitle]);

  const projectCards = useMemo(
    () =>
      groups.map((group) => ({
        group,
        goals: goalsByGroup[group.id] ?? [],
      })),
    [goalsByGroup, groups],
  );

  return (
    <WebPageLayout>
      {canCreateProject && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button className="hidden min-[1025px]:inline-flex" onClick={() => setProjectDrawerOpen(true)}><Plus className="mr-2 h-4 w-4" />Novo projeto social</Button>
        </div>
      )}
      {projectCards.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Heart className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">Nenhum projeto social cadastrado.</p>
          </CardContent>
        </Card>
      ) : (
        <>
        <div className="hidden md:block"><SocialProjectsWebTable projectCards={projectCards} /></div>
        <div className="space-y-4 md:hidden">{projectCards.map(({ group, goals }) => (
          <div key={group.id} className="space-y-3">
            <div className="flex items-center gap-2">
              <Heart className="h-4 w-4 text-pink-500" />
              <Link href={`/groups/${group.id}`} className="font-semibold hover:text-primary">
                {group.name}
              </Link>
              <Badge variant="secondary" className="text-[10px]">{group.members.length} membros</Badge>
            </div>
            <p className="text-sm text-muted-foreground">{group.description || 'Sem descrição cadastrada.'}</p>

            {goals.length === 0 ? (
              <Card>
                <CardContent className="py-6 text-center text-sm text-muted-foreground">
                  Nenhuma meta de arrecadação.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {goals.map((goal) => {
                  const percentage = goal.targetAmount > 0 ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100) : 0;
                  return (
                    <Card key={goal.id}>
                      <CardContent className="space-y-3 pt-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium">{goal.title}</p>
                            <p className="text-sm text-muted-foreground">{goal.description || 'Sem descrição.'}</p>
                          </div>
                          <Target className="h-4 w-4 text-primary" />
                        </div>
                        <Progress value={percentage} className="h-2" />
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Arrecadado: R$ {goal.currentAmount.toFixed(2)}</span>
                          <span>Meta: R$ {goal.targetAmount.toFixed(2)}</span>
                        </div>
                        {goal.items.length > 0 ? (
                          <div className="space-y-2">
                            {goal.items.map((item) => {
                              const itemPercentage = item.targetQty > 0 ? Math.min(100, (item.currentQty / item.targetQty) * 100) : 0;
                              return (
                                <div key={item.id} className="space-y-1 rounded-lg bg-muted/40 p-2">
                                  <div className="flex items-center justify-between text-xs">
                                    <span>{item.name}</span>
                                    <span className="text-muted-foreground">{item.currentQty}/{item.targetQty} {item.unit}</span>
                                  </div>
                                  <Progress value={itemPercentage} className="h-1.5" />
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ))}</div>
        </>
      )}

      {canCreateProject && <Drawer open={projectDrawerOpen} onOpenChange={setProjectDrawerOpen}>
        <DrawerContent className="max-h-[92dvh]">
          <DrawerHeader>
            <DrawerTitle>Novo projeto social</DrawerTitle>
            <DrawerDescription>Cadastre o projeto e selecione os participantes.</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pb-6">
            <GroupForm initialValue={NEW_SOCIAL_PROJECT} fixedType="social_project" onSaved={(id) => {
              setProjectDrawerOpen(false);
              if (id) router.push(`/groups/${encodeURIComponent(id)}`);
              else void loadData();
            }} />
          </div>
        </DrawerContent>
      </Drawer>}
      {canCreateProject && <MobileCreateFab label="Novo projeto social" onClick={() => setProjectDrawerOpen(true)} />}
    </WebPageLayout>
  );
}
