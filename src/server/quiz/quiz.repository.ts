import type { PrismaClient as TenantPrismaClient } from '@/generated/prisma-tenant';
import { generateId } from '@/lib/id';
import type { QuizQuestion } from '@/lib/db';

export class QuizRepository {
  constructor(private readonly prisma: TenantPrismaClient) {}

  async ensureSeedQuestions(questions: QuizQuestion[]) {
    const existing = await this.prisma.quizQuestion.findMany({ select: { question: true } });
    const known = new Set(existing.map((item) => item.question));
    const missing = questions.filter((item) => !known.has(item.question));
    if (!missing.length) return;

    const now = new Date().toISOString();
    await this.prisma.$transaction(async (transaction) => {
      for (const item of missing) {
        // A verificação dentro do INSERT evita repetir uma pergunta caso dois
        // acessos sincronizem o catálogo ao mesmo tempo.
        await transaction.$executeRawUnsafe(
          `INSERT INTO "QuizQuestion" (id, question, options, correctIndex, category, difficulty, points, createdAt, updatedAt, deletedAt)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL
           WHERE NOT EXISTS (SELECT 1 FROM "QuizQuestion" WHERE question = ?)`,
          generateId(), item.question, JSON.stringify(item.options), item.correctIndex,
          item.category, item.difficulty, item.points, now, now, item.question,
        );
      }
    });
  }

  listQuestions() { return this.prisma.quizQuestion.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'asc' } }); }
  listAttempts() { return this.prisma.quizAttempt.findMany({ where: { deletedAt: null }, orderBy: { completedAt: 'desc' } }); }

  createAttempt(data: { userId: string; userName: string; score: number; totalQuestions: number; correctAnswers: number; completedAt: Date }) {
    return this.prisma.quizAttempt.create({ data: { id: generateId(), ...data } });
  }
}
