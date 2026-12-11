'use client';
import { MaterialForm } from './material-form';
export function MaterialFormCreate({ onSuccess, categories }: { onSuccess: () => void; categories: string[] }) { return <MaterialForm categories={categories} onSuccess={onSuccess} />; }
