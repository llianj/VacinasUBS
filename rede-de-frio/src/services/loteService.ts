import { collection, doc, getDocs, query, runTransaction, where } from 'firebase/firestore';
import { db } from './firebase';
import { situacaoLote } from '../utils/estoque';
import type { Lote, MotivoBaixa } from '../types';

/** Mesmo lote (número) da mesma vacina na mesma UBS = mesmo documento. */
export function idDoLote(ubsId: string, vacinaId: string, numeroLote: string): string {
  return `${ubsId}_${vacinaId}_${numeroLote.replace(/[^A-Za-z0-9_-]/g, '-')}`;
}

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
  const id = idDoLote(e.ubsId, e.vacinaId, e.numeroLote);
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
      tipo: 'entrada', loteId: id, ubsId: e.ubsId, vacinaId: e.vacinaId, numeroLote: e.numeroLote,
      quantidade: e.quantidade, usuarioId: e.usuarioId, data: new Date().toISOString(),
    });
  });
}

export interface NovaBaixa {
  loteId: string;
  ubsId: string;
  quantidade: number;
  motivo: MotivoBaixa;
  observacao: string;
  usuarioId: string;
}

/**
 * RF007/RF008: baixa de doses de um lote, com motivo obrigatório.
 * Relê o lote dentro da transação para garantir RN003 (nunca negativo) mesmo com uso simultâneo.
 * Erros: LOTE_NAO_ENCONTRADO, ESTOQUE_INSUFICIENTE:<disponível>, MOTIVO_INVALIDO.
 */
export async function registrarBaixa(b: NovaBaixa): Promise<{ vacinaId: string; numeroLote: string }> {
  const loteRef = doc(db, 'lotes', b.loteId);
  const movRef = doc(collection(db, 'movimentacoes'));

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(loteRef);
    if (!snap.exists()) throw new Error('LOTE_NAO_ENCONTRADO');
    const lote = snap.data() as Omit<Lote, 'id'>;
    if (lote.ubsId !== b.ubsId) throw new Error('LOTE_NAO_ENCONTRADO');
    if (b.quantidade > lote.quantidadeAtual) throw new Error(`ESTOQUE_INSUFICIENTE:${lote.quantidadeAtual}`);

    // RN005: lote vencido só pode ser baixado como "vencimento"; e "vencimento" só vale para lote vencido.
    const vencido = situacaoLote(lote.validade) === 'vencido';
    if (vencido !== (b.motivo === 'vencimento')) throw new Error('MOTIVO_INVALIDO');

    tx.update(loteRef, { quantidadeAtual: lote.quantidadeAtual - b.quantidade });
    tx.set(movRef, {
      tipo: 'baixa', loteId: b.loteId, ubsId: b.ubsId, vacinaId: lote.vacinaId, numeroLote: lote.numeroLote,
      quantidade: b.quantidade, motivo: b.motivo, ...(b.observacao ? { observacao: b.observacao } : {}),
      usuarioId: b.usuarioId, data: new Date().toISOString(),
    });
    return { vacinaId: lote.vacinaId, numeroLote: lote.numeroLote };
  });
}

export interface NovoAjuste {
  loteId: string;
  ubsId: string;
  quantidadeEsperada: number; // o que a tela mostrava; detecta mudança simultânea
  quantidadeNova: number;     // contagem real
  justificativa: string;
  usuarioId: string;
}

/**
 * RF009/RN009: corrige a quantidade de um lote por meio de um novo registro de ajuste,
 * sem alterar movimentações anteriores. Justificativa obrigatória.
 * Erros: LOTE_NAO_ENCONTRADO, ESTOQUE_MUDOU:<atual>, SEM_DIFERENCA, QUANTIDADE_INVALIDA.
 */
export async function registrarAjuste(a: NovoAjuste): Promise<void> {
  if (!Number.isInteger(a.quantidadeNova) || a.quantidadeNova < 0) throw new Error('QUANTIDADE_INVALIDA');
  const loteRef = doc(db, 'lotes', a.loteId);
  const movRef = doc(collection(db, 'movimentacoes'));

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(loteRef);
    if (!snap.exists()) throw new Error('LOTE_NAO_ENCONTRADO');
    const lote = snap.data() as Omit<Lote, 'id'>;
    if (lote.ubsId !== a.ubsId) throw new Error('LOTE_NAO_ENCONTRADO');
    if (lote.quantidadeAtual !== a.quantidadeEsperada) throw new Error(`ESTOQUE_MUDOU:${lote.quantidadeAtual}`);
    const delta = a.quantidadeNova - lote.quantidadeAtual;
    if (delta === 0) throw new Error('SEM_DIFERENCA');

    tx.update(loteRef, { quantidadeAtual: a.quantidadeNova });
    tx.set(movRef, {
      tipo: 'ajuste', sentido: delta > 0 ? 'entrada' : 'saida', loteId: a.loteId, ubsId: a.ubsId,
      vacinaId: lote.vacinaId, numeroLote: lote.numeroLote, quantidade: Math.abs(delta),
      quantidadeAnterior: lote.quantidadeAtual, quantidadeNova: a.quantidadeNova,
      observacao: a.justificativa, usuarioId: a.usuarioId, data: new Date().toISOString(),
    });
  });
}
