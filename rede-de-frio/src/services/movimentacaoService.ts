import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from './firebase';
import type { Movimentacao } from '../types';

const LIMITE = 500;

/** Mais recentes primeiro. Sem ubsId = todas as UBSs (gestor/admin). */
export async function listarMovimentacoes(ubsId?: string): Promise<Movimentacao[]> {
  const col = collection(db, 'movimentacoes');
  // Com filtro de UBS ordenamos no cliente, para não exigir índice composto no Firestore.
  const snap = await getDocs(ubsId ? query(col, where('ubsId', '==', ubsId)) : query(col, orderBy('data', 'desc'), limit(LIMITE)));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Movimentacao, 'id'>) }))
    .sort((a, b) => b.data.localeCompare(a.data))
    .slice(0, LIMITE);
}

export const LIMITE_RELATORIO = 5000;

/** Movimentações entre dois instantes ISO (para relatórios). O filtro de UBS é feito no código. */
export async function listarMovimentacoesPeriodo(deISO: string, ateISO: string): Promise<Movimentacao[]> {
  const snap = await getDocs(query(
    collection(db, 'movimentacoes'),
    where('data', '>=', deISO), where('data', '<=', ateISO),
    orderBy('data', 'desc'), limit(LIMITE_RELATORIO),
  ));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Movimentacao, 'id'>) }));
}
