'use client';
import { MaterialForm } from './material-form';
import type { Material } from '../api/materials.api';
export function MaterialFormEdit({ material, onSuccess, categories }: { material: Material; onSuccess: () => void; categories: string[] }) { return <MaterialForm categories={categories} material={material} onSuccess={onSuccess} />; }
