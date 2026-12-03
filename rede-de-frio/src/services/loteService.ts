import { collection, doc, getDocs, query, runTransaction, where } from 'firebase/firestore';
import { db } from './firebase';
import type { Lote } from '../types';

/** Sem ubsId = todas as UBSs (somente gestor/admin têm permissão). */
export async function listarLotes(ubsId?: string): Promise<Lote[]> {
  const col = collection(db, 'lotes');
  const snap = await getDocs(ubsId ? query(col, where('ubsId', '==', ubsId)) : col);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Lote, 'id'>) }));
}

export interface NovaEntrada {
  ubsId: string;
  vacinaId: string;
  numeroLote: string;
  fabricante: string;
  validade: string; // yyyy-mm-dd
  quantidade: number;
  usuarioId: string;
}

/**
 * RF006: registra a entrada de um lote. Se o mesmo lote já existe na UBS, soma a quantidade.
 * Lote e movimentação são gravados na mesma transação (RNF007).
 */
export async function registrarEntrada(e: NovaEntrada): Promise<void> {
  const id = `${e.ubsId}_${e.vacinaId}_${e.numeroLote.replace(/[^A-Za-z0-9_-]/g, '-')}`;
  const loteRef = doc(db, 'lotes', id);
  const movRef = doc(collection(db, 'movimentacoes'));

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(loteRef);
    if (snap.exists()) {
      const atual = snap.data() as Omit<Lote, 'id'>;
      if (atual.validade !== e.validade) throw new Error('VALIDADE_DIFERENTE');
      tx.update(loteRef, { quantidadeAtual: atual.quantidadeAtual + e.quantidade });
    } else {
      tx.set(loteRef, {
        ubsId: e.ubsId, vacinaId: e.vacinaId, numeroLote: e.numeroLote,
        fabricante: e.fabricante, validade: e.validade, quantidadeAtual: e.quantidade,
      });
    }
    tx.set(movRef, {
      tipo: 'entrada', loteId: id, ubsId: e.ubsId, vacinaId: e.vacinaId,
      quantidade: e.quantidade, usuarioId: e.usuarioId, data: new Date().toISOString(),
    });
  });
}
