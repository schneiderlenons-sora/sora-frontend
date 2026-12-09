// Arquivos de uma conta que está sendo excluída (admin): o storage não sai em
// cascata com o banco, então o Drive, os anexos da Agenda e os prints dos
// chamados ficavam guardados pra sempre, contra o que a privacidade promete.
import type { SupabaseClient } from '@supabase/supabase-js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Esvazia UMA pasta. ⚠️ Sem id válido recusa: pasta vazia seria o bucket inteiro. */
async function esvaziar(db: SupabaseClient, bucket: string, pasta: string): Promise<number> {
  if (!UUID.test(pasta)) throw new Error('id inválido');
  for (let total = 0; ;) {
    const { data, error } = await db.storage.from(bucket).list(pasta, { limit: 100 });
    if (error) throw error;
    const nomes = (data || []).filter((a) => a.id).map((a) => `${pasta}/${a.name}`);
    if (!nomes.length) return total;
    const { data: foram, error: e } = await db.storage.from(bucket).remove(nomes);
    if (e) throw e;
    if (!foram?.length) throw new Error('o storage não confirmou a exclusão');
    total += foram.length;
  }
}

/** Lança se algo falhar: quem chama aborta a exclusão da conta e dá pra repetir. */
export async function apagarArquivosDaConta(db: SupabaseClient, userId: string): Promise<number> {
  let total = await esvaziar(db, 'dados-arquivos', userId);
  const { data: bugs, error } = await db.from('bug_reports').select('id').eq('user_id', userId);
  if (error) throw error;
  for (const b of bugs || []) {
    const n = await esvaziar(db, 'bug-anexos', String(b.id));
    total += n;
    if (!n) continue;
    await db.from('bug_reports').update({ imagem_path: null }).eq('id', b.id);
    await db.from('bug_mensagens').update({ imagem_path: null }).eq('bug_id', b.id);
  }
  return total;
}
