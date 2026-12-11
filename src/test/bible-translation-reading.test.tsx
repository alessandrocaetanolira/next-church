import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import BiblePage from '@/app/bible/page';
import { useBibleReadingStore } from '@/features/bible/store';

const runtime = vi.hoisted(() => ({
  getBooks: vi.fn(), getChapters: vi.fn(), getChapter: vi.fn(), openDrawer: vi.fn(), closeDrawer: vi.fn(),
  search: 'book=jo&chapter=2',
  savedItem: { id: 1, userId: 'membro@igreja.test', tenantId: 'igreja-a', translation: 'ACF', bookAbbrev: 'cl', bookName: 'Colossenses', testament: 'NT', chapter: 3, verseNumbers: [4], selectionKey: '4', createdAt: '2026-01-01T00:00:00.000Z' },
}));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { email: 'membro@igreja.test', tenantId: 'igreja-a' } } }) }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(runtime.search) }));
vi.mock('@/components/providers/DrawerProvider', () => ({ useDrawer: () => ({ openDrawer: runtime.openDrawer, closeDrawer: runtime.closeDrawer }) }));
vi.mock('@/components/ui/scroll-area', () => ({ ScrollArea: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/features/bible/api/bible.api', () => ({ getBibleBooks: runtime.getBooks, getBibleChapters: runtime.getChapters, getBibleChapter: runtime.getChapter }));
vi.mock('@/features/bible/components/BibleTranslationsDrawer', () => ({
  BibleTranslationsDrawer: ({ onSelect }: { onSelect: (translation: string) => void }) => <button onClick={() => onSelect('ACF')}>Usar ACF</button>,
}));
vi.mock('@/features/bible/components/BibleSavedItemsDrawer', () => ({
  BibleSavedItemsDrawer: ({ onSelect }: { onSelect: (item: typeof runtime.savedItem) => void }) => <button onClick={() => onSelect(runtime.savedItem)}>Colossenses salvo</button>,
}));
vi.mock('@/features/bible/components/BibleWebNavigation', () => ({
  BibleWebNavigation: ({ selectedBook, selectedChapter, onSelectChapter, onOpenTranslation, onOpenSavedItems }: {
    selectedBook: { abbrev: string; name: string } | null;
    selectedChapter: number;
    onSelectChapter: (book: { abbrev: string; name: string }, chapter: number) => void;
    onOpenTranslation: () => void;
    onOpenSavedItems: () => void;
  }) => <>
    <p>{selectedBook?.name} {selectedChapter}</p>
    <button onClick={() => selectedBook && onSelectChapter(selectedBook, 5)}>Abrir capítulo 5</button>
    <button onClick={onOpenTranslation}>Versões</button>
    <button onClick={onOpenSavedItems}>Salvos</button>
  </>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  runtime.search = 'book=jo&chapter=2';
  useBibleReadingStore.setState({ tenantId: 'igreja-a', translation: 'NVI', bookAbbrev: 'gn', chapter: 1, keepScreenAwake: false });
  runtime.getBooks.mockImplementation(async (translation: string) => ({
    source: 'network',
    data: [{ abbrev: 'gn', name: 'Gênesis', testament: 'AT', position: 1, translation },
      { abbrev: 'jo', name: 'João', testament: 'NT', position: 43, translation },
      { abbrev: 'cl', name: 'Colossenses', testament: 'NT', position: 51, translation }],
  }));
  runtime.getChapters.mockResolvedValue({ source: 'network', data: [1, 2, 3, 4, 5] });
  runtime.getChapter.mockImplementation(async (book: string, chapter: number, translation: string) => ({
    source: 'network', data: { verses: [`Texto ${translation} ${book} ${chapter}`] },
  }));
});

afterEach(cleanup);

it('troca o texto para a nova versão sem voltar ao capítulo do link inicial', async () => {
  render(<BiblePage />);
  expect(await screen.findByText('Texto NVI jo 2')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir capítulo 5' }));
  expect(await screen.findByText('Texto NVI jo 5')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Versões' }));
  render(runtime.openDrawer.mock.lastCall?.[0].content);
  fireEvent.click(screen.getByRole('button', { name: 'Usar ACF' }));
  expect(await screen.findByText('Texto ACF jo 5')).toBeTruthy();
  await waitFor(() => expect(useBibleReadingStore.getState()).toMatchObject({ bookAbbrev: 'jo', chapter: 5, translation: 'ACF' }));
});

it('abre o livro e capítulo do item salvo sem recarregar a lista de livros ao navegar', async () => {
  runtime.search = 'book=gn&chapter=1';
  render(<BiblePage />);
  expect(await screen.findByText('Texto NVI gn 1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Salvos' }));
  const savedItems = runtime.openDrawer.mock.lastCall?.[0].content;
  render(savedItems);
  fireEvent.click(screen.getByRole('button', { name: 'Colossenses salvo' }));

  expect(await screen.findByText('Texto ACF cl 3')).toBeTruthy();
  await waitFor(() => expect(useBibleReadingStore.getState()).toMatchObject({ bookAbbrev: 'cl', chapter: 3, translation: 'ACF' }));
  expect(screen.getByText('Colossenses 3')).toBeTruthy();
  expect(runtime.getBooks.mock.calls.filter(([translation]) => translation === 'ACF')).toHaveLength(1);
  expect(runtime.getChapter.mock.calls.filter(([book, chapter, translation]) => book === 'cl' && chapter === 3 && translation === 'ACF')).toHaveLength(1);
});
