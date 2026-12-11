import { Metadata } from 'next';
import { TaskList } from '@/features/schedules/components/TaskList';
import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { hasActionPermission, hasPermission } from '@/lib/access-control';
import Link from 'next/link';
import { MobileCreateFab } from '@/components/shared/MobileCreateFab';

export const metadata: Metadata = {
  title: 'Escalas | Church App',
  description: 'Gestão de escalas e tarefas',
};

import { WebPageLayout } from '@/components/shared/web';

export default async function SchedulesPage() {
  const session = await auth();
  
  if (!session) {
    redirect('/auth/login');
  }

  if (!hasPermission(session.user, 'tasks')) {
    redirect('/');
  }

  return (
    <WebPageLayout
      title="Escalas"
      description="Organize escalas, tarefas e responsabilidades da equipe."
      actions={hasActionPermission(session.user, 'tasks', 'create') ? <><Button className="hidden min-[1025px]:inline-flex" asChild><Link href="/schedules/new"><Plus className="mr-2 h-4 w-4" />Nova Escala</Link></Button><MobileCreateFab label="Nova escala" href="/schedules/new" /></> : null}
    >
      <TaskList />
    </WebPageLayout>
  );
}
