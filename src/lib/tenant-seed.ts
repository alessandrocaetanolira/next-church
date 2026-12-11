import { PrismaClient } from '../../src/generated/prisma-tenant';
import { QuizRepository } from '../server/quiz/quiz.repository';
import { initialQuizQuestions } from './db-seeds';

/**
 * Reserva o ponto de extensão para dados estruturais de um novo tenant.
 *
 * Perguntas são conteúdo estrutural: o desafio online roda no servidor e não
 * consegue acessar as perguntas que ficam no Dexie do navegador. O seed é
 * idempotente e não cria usuários, equipes ou publicações de demonstração.
 * @param prisma Instância do PrismaClient conectada ao banco do tenant.
 */
export async function seedTenantStructure(prisma: PrismaClient) {
  await new QuizRepository(prisma).ensureSeedQuestions(initialQuizQuestions);
  console.log('[TenantSeed] Estrutura inicial validada; perguntas padrão do quiz sincronizadas.');
}
