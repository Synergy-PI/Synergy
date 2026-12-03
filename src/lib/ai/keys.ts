// Chaves de API do OpenRouter: a do servidor (variável de ambiente) e a de cada usuário (perfil).
// A chave do usuário é guardada cifrada (AES-256-GCM, presa ao id do dono) e só é aberta aqui, no
// momento de chamar a IA para um pedido feito pelo próprio dono. Nenhuma função recebe a chave de
// outra pessoa: `resolveAiKey(userId)` só procura a linha de `userId`.
import 'server-only';
import { openSecret, sealSecret } from '@/lib/crypto/secret-box';
import { prisma } from '@/lib/prisma';

const PURPOSE = 'user-ai-key';

/** De onde vem a chave usada para um usuário: a dele, a compartilhada do servidor, ou nenhuma. */
export type AiKeySource = 'own' | 'shared' | 'none';

/** Chave compartilhada, configurada por quem hospeda o Synergy. Opcional. */
function serverAiKey(): string | null {
  return process.env.OPENROUTER_API_KEY?.trim() || null;
}

export async function saveUserAiKey(userId: string, apiKey: string): Promise<void> {
  const data = {
    ciphertext: sealSecret(apiKey, PURPOSE, process.env.SESSION_SECRET, userId),
    last4: apiKey.slice(-4),
  };
  await prisma.userAiKey.upsert({ where: { userId }, create: { userId, ...data }, update: data });
}

export async function deleteUserAiKey(userId: string): Promise<void> {
  await prisma.userAiKey.deleteMany({ where: { userId } });
}

/** O que o perfil pode mostrar sobre a chave salva: nunca a chave em si. */
export async function getUserAiKeyInfo(userId: string) {
  return prisma.userAiKey.findUnique({
    where: { userId },
    select: { last4: true, updatedAt: true },
  });
}

/** Sem abrir a chave: serve para decidir o que a interface oferece. */
export async function aiKeySource(userId: string): Promise<AiKeySource> {
  const own = await prisma.userAiKey.findUnique({ where: { userId }, select: { userId: true } });
  if (own) return 'own';
  return serverAiKey() ? 'shared' : 'none';
}

/**
 * Abre a chave salva de `userId`. Chaves gravadas antes de o valor cifrado ser preso ao dono são
 * abertas uma vez do jeito antigo e regravadas no formato novo.
 */
async function openUserAiKey(userId: string, ciphertext: string): Promise<string | null> {
  const secret = process.env.SESSION_SECRET;
  const apiKey = openSecret(ciphertext, PURPOSE, secret, userId);
  if (apiKey) return apiKey;
  const legacy = openSecret(ciphertext, PURPOSE, secret);
  if (!legacy) return null;
  await saveUserAiKey(userId, legacy);
  return legacy;
}

/**
 * Chave para uma chamada pedida por `userId`: a do próprio usuário, se existir e puder ser aberta;
 * senão a do servidor. `null` quando não há nenhuma. A chave de um usuário nunca é usada para o
 * pedido de outro.
 */
export async function resolveAiKey(
  userId: string | null,
): Promise<{ apiKey: string; source: Exclude<AiKeySource, 'none'> } | null> {
  if (userId) {
    const own = await prisma.userAiKey.findUnique({
      where: { userId },
      select: { ciphertext: true },
    });
    const apiKey = own ? await openUserAiKey(userId, own.ciphertext) : null;
    if (apiKey) return { apiKey, source: 'own' };
  }
  const shared = serverAiKey();
  return shared ? { apiKey: shared, source: 'shared' } : null;
}
