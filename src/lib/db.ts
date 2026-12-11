/**
 * lib/db.ts
 * 
 * Configuração do Dexie.js (IndexedDB) para o Church App.
 * Atua como a camada de persistência local (Offline-First).
 * Centraliza a definição do schema e as instâncias das tabelas.
 */

import Dexie, { type Table } from 'dexie';
import { initialQuizQuestions } from './db-seeds';

// --- INTERFACES SINCRONIZADAS (PRISMA-LIKE) ---

/** Representa uma tarefa/escala armazenada localmente. */
export interface LocalTask {
  id: string;
  tenantId?: string;
  tenantSlug?: string;
  title: string;
  description?: string;
  teamId: string;
  date: string;
  status: string;
  type: string;
  recurrence: string;
  updatedAt: string;
  _status?: 'synced' | 'pending' | 'error';
}

/** Representa um item de carrinho de compras da cantina. */
export interface CartItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
}

/** Representa uma venda da cantina armazenada localmente. */
export interface LocalSale {
  id: string;
  tenantId?: string;
  tenantSlug?: string;
  total: number;
  paymentMethod: string;
  consumerType?: 'MEMBER' | 'VISITOR' | 'UNIDENTIFIED';
  items: CartItem[];
  orderStatus?: 'pending' | 'preparing' | 'ready' | 'cancelled';
  memberId?: string;
  memberName?: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string | null;
  _status?: 'synced' | 'pending' | 'error';
}

/** Representa um produto da cantina armazenado localmente. */
export interface LocalProduct {
  id: string;
  tenantId?: string;
  tenantSlug?: string;
  name: string;
  price: number;
  cost?: number;
  stock: number;
  minStock?: number;
  category: string;
  active?: boolean;
  availableToday?: boolean;
  imageUrl?: string | null;
  description?: string;
  /** Destaque derivado das vendas, somente leitura; não é uma preferência do cadastro. */
  recommended?: boolean;
  recommendationCalculatedAt?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  _status?: 'synced' | 'pending' | 'error';
}

/** Representa um membro da igreja armazenado localmente. */
export interface LocalMember {
  id: string;
  tenantId?: string;
  tenantSlug?: string;
  name: string;
  email?: string;
  phone?: string;
  creditBalance?: number;
  role: string;
  status: string;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  _status?: 'synced' | 'pending' | 'error';
}

/** Representa uma equipe armazenada localmente. */
export interface LocalTeam {
  id: string;
  tenantId?: string;
  tenantSlug?: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  leaderIds?: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  _status?: 'synced' | 'pending' | 'error';
}

// --- INTERFACES DE ENGAJAMENTO (MIGRADO DO MESA APP) ---

/** Pergunta do Quiz Bíblico. */
export interface QuizQuestion {
  id?: number;
  /** ID da questão no banco do tenant; o ID local continua sendo autoincremento do Dexie. */
  serverId?: string;
  tenantId?: string;
  question: string;
  options: string[];
  correctIndex: number;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  points: number;
}

/** Tentativa/Resultado de um Quiz por usuário. */
export interface QuizAttempt {
  id?: number;
  tenantId?: string;
  userId: string;
  userName: string;
  userAvatar?: string | null;
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  completedAt: string;
}

/** Postagem no Feed da Comunidade. */
export interface FeedPost {
  id?: number;
  tenantId?: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  senderType?: 'user' | 'group';
  senderGroupId?: string;
  type: 'verse' | 'devotional' | 'testimony' | 'prayer' | 'quiz_score' | 'event' | 'social_project' | 'announcement';
  title?: string;
  content: string;
  reference?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  visibility?: 'public' | 'group' | 'individual';
  groupId?: string;
  pinnedUntil?: string;
  targetUserIds?: string[];
  readBy?: string[];
  likes: string[];
  comments: FeedComment[];
  mentions?: Array<{ id: string; name: string; handle: string }>;
  createdAt: string;
}

/** Comentário em postagem do feed. */
export interface FeedComment {
  id: string;
  parentId?: string;
  userId: string;
  userName: string;
  userAvatar?: string | null;
  content: string;
  mentions?: Array<{ id: string; name: string; handle: string }>;
  createdAt: string;
}

/** Favorito vinculado a um ou mais versículos. */
export interface BibleFavorite {
  id?: number;
  tenantId?: string;
  userId: string;
  translation: 'AA' | 'ACF' | 'NVI';
  bookAbbrev: string;
  bookName: string;
  testament: 'AT' | 'NT';
  chapter: number;
  verseNumbers: number[];
  selectionKey: string;
  createdAt: string;
}

/** Anotação pessoal vinculada a um ou mais versículos. */
export interface BibleAnnotation extends BibleFavorite {
  note: string;
  updatedAt: string;
}

/** Livro disponível localmente para leitura offline. */
export interface OfflineBibleBook {
  translation: 'AA' | 'ACF' | 'NVI';
  abbrev: string;
  name: string;
  testament: 'AT' | 'NT';
  position: number;
  chapterNumbers?: number[];
  cachedAt: string;
  contentVersion: string;
}

/** Capítulo disponível localmente para leitura offline. */
export interface OfflineBibleChapter {
  translation: 'AA' | 'ACF' | 'NVI';
  bookAbbrev: string;
  chapter: number;
  verses: string[];
  cachedAt: string;
  contentVersion: string;
}

export interface OfflineBibleDownload {
  translation: 'AA' | 'ACF' | 'NVI';
  status: 'idle' | 'downloading' | 'paused' | 'ready' | 'error';
  downloadedChapters: number;
  totalChapters: number;
  contentVersion: string;
  updatedAt: string;
  lastError?: string;
}

// --- INFRAESTRUTURA DE SINCRONIZAÇÃO ---

/** Fila de saída para sincronização com o servidor. */
export interface SyncOutbox {
  id?: number;
  tenantId?: string;
  tenantSlug?: string;
  userId?: string;
  /** ID da outbox original; o ID da syncQueue é independente. */
  legacyOutboxId?: number;
  module: 'sales' | 'tasks' | 'members' | 'memberCredits' | 'products' | 'feed' | 'quiz' | 'bookmarks' | 'teams';
  action: 'create' | 'update' | 'delete';
  data: unknown;
  timestamp: string;
}

export interface OfflineMetadata {
  key: string;
  tenantSlug?: string;
  userId?: string;
  contentVersion?: string;
  lastSyncAt?: string;
  updatedAt: string;
}

export interface OfflineUserState {
  key: string;
  tenantSlug: string;
  userId: string;
  email?: string;
  name?: string;
  role?: string;
  lastAuthenticatedAt: string;
  updatedAt: string;
}

export interface SyncQueueItem extends SyncOutbox {
  tenantSlug?: string;
  userId?: string;
  entity?: string;
  entityId?: string;
  status?: 'pending' | 'processing' | 'error' | 'conflict';
  retryCount?: number;
  lastError?: string;
  idempotencyKey?: string;
  conflictReason?: 'version' | 'idempotency' | 'unverifiable';
}

// --- CLASSE PRINCIPAL DO BANCO ---

/**
 * ChurchDB
 * 
 * Classe que estende o Dexie para gerenciar o IndexedDB.
 */
class ChurchDB extends Dexie {
  tasks!: Table<LocalTask>;
  teams!: Table<LocalTeam>;
  sales!: Table<LocalSale>;
  products!: Table<LocalProduct>;
  members!: Table<LocalMember>;
  syncOutbox!: Table<SyncOutbox>;
  offlineMetadata!: Table<OfflineMetadata>;
  offlineUserState!: Table<OfflineUserState>;
  syncQueue!: Table<SyncQueueItem>;
  quizQuestions!: Table<QuizQuestion>;
  quizAttempts!: Table<QuizAttempt>;
  feedPosts!: Table<FeedPost>;
  bibleFavorites!: Table<BibleFavorite>;
  bibleAnnotations!: Table<BibleAnnotation>;
  offlineBibleBooks!: Table<OfflineBibleBook>;
  offlineBibleChapters!: Table<OfflineBibleChapter>;
  offlineBibleDownloads!: Table<OfflineBibleDownload>;

  constructor() {
    super('church-app-db-v1');
    
    // Definição do Schema e Índices
    this.version(1).stores({
      tasks: 'id, teamId, date, status, _status',
      teams: 'id, name, _status, deletedAt',
      sales: 'id, memberId, createdAt, _status',
      products: 'id, category, stock, _status, deletedAt',
      members: 'id, email, status, _status, deletedAt',
      syncOutbox: '++id, module, action, timestamp',
      offlineMetadata: 'key, tenantSlug, userId, updatedAt',
      offlineUserState: 'key, tenantSlug, userId, updatedAt',
      syncQueue: '++id, tenantSlug, userId, module, action, status, timestamp, idempotencyKey',
      quizQuestions: '++id, category, difficulty',
      quizAttempts: '++id, userId, score, completedAt',
      feedPosts: '++id, userId, type, createdAt',
      bibleFavorites: '++id, userId, &[userId+translation+bookAbbrev+chapter+selectionKey], translation, bookAbbrev, chapter, createdAt',
      bibleAnnotations: '++id, userId, translation, bookAbbrev, chapter, createdAt, updatedAt',
      offlineBibleBooks: '[translation+abbrev], translation, testament, position',
      offlineBibleChapters: '[translation+bookAbbrev+chapter], translation, bookAbbrev',
      offlineBibleDownloads: 'translation, status',
    });

    // v2: os índices dos dados pessoais passam a considerar o tenant. O
    // conteúdo bíblico continua compartilhado e não é alterado nesta versão.
    this.version(2).stores({
      quizAttempts: '++id, tenantId, userId, score, completedAt',
      feedPosts: '++id, tenantId, userId, type, createdAt',
      bibleFavorites: '++id, tenantId, userId, &[tenantId+userId+translation+bookAbbrev+chapter+selectionKey], translation, bookAbbrev, chapter, createdAt',
      bibleAnnotations: '++id, tenantId, userId, translation, bookAbbrev, chapter, createdAt, updatedAt',
    });

    // v3: perguntas recebidas do servidor ficam separadas por tenant no cache offline.
    this.version(3).stores({
      quizQuestions: '++id, tenantId, serverId, category, difficulty',
    });
  }
}

/** Instância única exportada do banco de dados local. */
export const db = new ChurchDB();

// --- FUNÇÕES DE SEED ---

/**
 * Alimenta o banco local com questões de quiz se estiver vazio.
 */
export async function seedQuizQuestions() {
  const existing = await db.quizQuestions.toArray();
  const knownQuestions = new Set(existing.map((item) => item.question));
  const missingQuestions = initialQuizQuestions.filter((item) => !knownQuestions.has(item.question));

  // O seed também precisa atualizar instalações existentes; checar apenas
  // count deixava usuários antigos presos ao primeiro conjunto de perguntas.
  if (missingQuestions.length > 0) await db.quizQuestions.bulkAdd(missingQuestions);
}

/** Prioriza o catálogo sincronizado do tenant e usa seeds locais como fallback offline. */
export function getQuizQuestionsForTenant(questions: QuizQuestion[], tenantId: string) {
  const tenantQuestions = tenantId ? questions.filter((item) => item.tenantId === tenantId) : [];
  if (!tenantQuestions.length) return questions.filter((item) => !item.tenantId);

  const tenantPrompts = new Set(tenantQuestions.map((item) => item.question));
  return [
    ...tenantQuestions,
    ...questions.filter((item) => !item.tenantId && !tenantPrompts.has(item.question)),
  ];
}

/** Atualiza o cache local com as perguntas do banco do tenant sem apagar o fallback offline. */
export async function syncQuizQuestions(remoteQuestions: Array<Omit<QuizQuestion, 'id' | 'tenantId'> & { id: string }>, tenantId: string) {
  const existing = await db.quizQuestions.toArray();
  const tenantQuestions = existing.filter((item) => item.tenantId === tenantId);
  const byServerId = new Map(tenantQuestions.filter((item) => item.serverId).map((item) => [item.serverId!, item]));
  const byQuestion = new Map(tenantQuestions.map((item) => [item.question, item]));
  const serverIds = new Set(remoteQuestions.map((item) => item.id));
  const remotePrompts = new Set(remoteQuestions.map((item) => item.question));

  await db.transaction('rw', db.quizQuestions, async () => {
    const upserts = remoteQuestions.map((remote) => {
      const current = byServerId.get(remote.id) ?? byQuestion.get(remote.question);
      return {
        ...(current?.id !== undefined ? { id: current.id } : {}),
        serverId: remote.id,
        tenantId,
        question: remote.question,
        options: remote.options,
        correctIndex: remote.correctIndex,
        category: remote.category,
        difficulty: remote.difficulty,
        points: remote.points,
      } satisfies QuizQuestion;
    });

    if (upserts.length) await db.quizQuestions.bulkPut(upserts);

    const staleServerQuestions = existing
      .filter((item) => item.tenantId === tenantId && item.serverId && !serverIds.has(item.serverId) && !remotePrompts.has(item.question))
      .map((item) => item.id)
      .filter((id): id is number => id !== undefined);
    if (staleServerQuestions.length) await db.quizQuestions.bulkDelete(staleServerQuestions);
  });
}

/**
 * Alimenta todos os dados iniciais necessários para o funcionamento offline.
 */
export async function seedOfflineData() {
  await seedQuizQuestions();
}

/**
 * Remove somente registros legados que não possuem contexto de tenant.
 * Conteúdo bíblico não entra nesta limpeza: ele é compartilhado e versionado.
 */
export async function clearUnscopedOfflineData() {
  const tables = [db.tasks, db.teams, db.sales, db.products, db.members] as const;
  let removed = 0;

  for (const table of tables) {
    const records = await table.filter((record) => !record.tenantId).toArray();
    if (records.length > 0) {
      await table.bulkDelete(records.map((record) => record.id));
      removed += records.length;
    }
  }

  const legacyQueue = await db.syncQueue.filter((item) => !item.tenantSlug || !item.userId).toArray();
  if (legacyQueue.length > 0) {
    await db.syncQueue.bulkDelete(legacyQueue.map((item) => item.id!).filter(Boolean));
    removed += legacyQueue.length;
  }

  const legacyOutbox = await db.syncOutbox.toArray();
  if (legacyOutbox.length > 0) {
    await db.syncOutbox.clear();
    removed += legacyOutbox.length;
  }

  return removed;
}
