'use client';

import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

type MobileCreateFabProps = { label: string } & (
  | { href: string; onClick?: never }
  | { href?: never; onClick: () => void }
);

/** Ação principal de criação no mobile, posicionada acima da navegação inferior. */
export function MobileCreateFab({ label, href, onClick }: MobileCreateFabProps) {
  const className = 'fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] right-4 z-40 h-14 w-14 rounded-full p-0 shadow-lg min-[1025px]:hidden';
  const icon = <><Plus className="h-6 w-6" /><span className="sr-only">{label}</span></>;

  if (href) {
    return <Button asChild size="icon" className={className} aria-label={label}><Link href={href}>{icon}</Link></Button>;
  }

  return <Button type="button" size="icon" className={className} onClick={onClick} aria-label={label}>{icon}</Button>;
}
