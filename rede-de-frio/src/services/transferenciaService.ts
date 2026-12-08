import {
  addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, where,
  type DocumentData, type QuerySnapshot, type Transaction,
} from 'firebase/firestore';
import { db } from './firebase';
import { idDoLote, listarLotes } from './loteService';
import { situacaoLote } from '../utils/estoque';
import type { ItemTransferencia, Lote, StatusTransferencia, Transferencia } from '../types';

const col = collection(db, 'transferencias');
const agora = () => new Date().toISOString();
const paraLista = (s: QuerySnapshot<DocumentData>) =>
  s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transferencia, 'id'>) }));

/** Com ubsId: transferências em que a UBS é origem ou destino. Sem: todas (gestor/admin). */
export async function listarTransferencias(ubsId?: string): Promise<Transferencia[]> {
  let lista: Transferencia[];
  if (ubsId) {
    const [o, d] = await Promise.all([
      getDocs(query(col, where('origemUbsId', '==', ubsId))),
      getDocs(query(col, where('destinoUbsId', '==', ubsId))),
    ]);
    lista = [...paraLista(o), ...paraLista(d)];
  } else {
    lista = paraLista(await getDocs(query(col, orderBy('criadaEm', 'desc'), limit(300))));
  }
  return lista.sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
}

interface Pedido { origemUbsId: string; destinoUbsId: string; vacinaId: string; quantidade: number; usuarioId: string }

/** RF012: a UBS de destino pede doses a outra UBS. Não mexe no estoque. */
export async function solicitarTransferencia(p: Pedido): Promise<void> {
  const ag = agora();
  await addDoc(col, {
    origemUbsId: p.origemUbsId, destinoUbsId: p.destinoUbsId, vacinaId: p.vacinaId, quantidade: p.quantidade,
    status: 'solicitada', solicitadoPor: p.usuarioId, criadaEm: ag, atualizadoEm: ag,
  });
}

/** Candidatos FEFO: lotes válidos da origem, os que vencem antes primeiro (RN005 e RN006). */
async function candidatosFefo(origemUbsId: string, vacinaId: string): Promise<Lote[]> {
  return (await listarLotes(origemUbsId))
    .filter((l) => l.vacinaId === vacinaId && l.quantidadeAtual > 0 && situacaoLote(l.validade) !== 'vencido')
    .sort((a, b) => a.validade.localeCompare(b.validade));
}

/** Relê os candidatos dentro da transação e separa a quantidade pedida entre eles. */
async function alocarFefo(tx: Transaction, origemUbsId: string, quantidade: number, candidatos: Lote[]) {
  const snaps = await Promise.all(candidatos.map((c) => tx.get(doc(db, 'lotes', c.id))));
  let falta = quantidade;
  const itens: ItemTransferencia[] = [];
  const baixas: { id: string; nova: number }[] = [];
  for (const s of snaps) {
    if (falta === 0 || !s.exists()) continue;
    const l = s.data() as Omit<Lote, 'id'>;
    if (l.ubsId !== origemUbsId || l.quantidadeAtual <= 0 || situacaoLote(l.validade) === 'vencido') continue;
    const tira = Math.min(falta, l.quantidadeAtual);
    itens.push({ loteId: s.id, numeroLote: l.numeroLote, fabricante: l.fabricante, validade: l.validade, quantidade: tira });
    baixas.push({ id: s.id, nova: l.quantidadeAtual - tira });
    falta -= tira;
  }
  if (falta > 0) throw new Error(`ESTOQUE_INSUFICIENTE:${quantidade - falta}`);
  return { itens, baixas };
}

/** RN008: o estoque da origem cai no envio; as doses ficam "em trânsito" até o recebimento. */
function gravarSaida(
  tx: Transaction, transferenciaId: string, origemUbsId: string, vacinaId: string, usuarioId: string,
  itens: ItemTransferencia[], baixas: { id: string; nova: number }[], ag: string,
) {
  baixas.forEach((b) => tx.update(doc(db, 'lotes', b.id), { quantidadeAtual: b.nova }));
  itens.forEach((i) => tx.set(doc(collection(db, 'movimentacoes')), {
    tipo: 'transferencia', sentido: 'saida', transferenciaId, loteId: i.loteId, ubsId: origemUbsId, vacinaId,
    numeroLote: i.numeroLote, quantidade: i.quantidade, usuarioId, data: ag,
  }));
}

/** A UBS de origem atende um pedido: baixa os lotes (FEFO) e marca como enviada. */
export async function enviarDoses(transferenciaId: string, ubsId: string, usuarioId: string): Promise<void> {
  const ref = doc(db, 'transferencias', transferenciaId);
  const previa = await getDoc(ref);
  if (!previa.exists()) throw new Error('STATUS_INVALIDO');
  const p = previa.data() as Omit<Transferencia, 'id'>;
  const candidatos = await candidatosFefo(ubsId, p.vacinaId);

  await runTransaction(db, async (tx) => {
    const ts = await tx.get(ref);
    if (!ts.exists()) throw new Error('STATUS_INVALIDO');
    const t = ts.data() as Omit<Transferencia, 'id'>;
    if (t.origemUbsId !== ubsId || t.status !== 'solicitada') throw new Error('STATUS_INVALIDO');
    const { itens, baixas } = await alocarFefo(tx, t.origemUbsId, t.quantidade, candidatos);
    const ag = agora();
    gravarSaida(tx, transferenciaId, t.origemUbsId, t.vacinaId, usuarioId, itens, baixas, ag);
    tx.update(ref, { status: 'enviada', itens, enviadaEm: ag, atualizadoEm: ag });
  });
}

/** RF012 (oferta): a UBS envia doses excedentes por iniciativa própria; o destino só confirma o recebimento. */
export async function enviarDireto(p: Pedido): Promise<void> {
  const candidatos = await candidatosFefo(p.origemUbsId, p.vacinaId);
  const ref = doc(col);
  await runTransaction(db, async (tx) => {
    const { itens, baixas } = await alocarFefo(tx, p.origemUbsId, p.quantidade, candidatos);
    const ag = agora();
    gravarSaida(tx, ref.id, p.origemUbsId, p.vacinaId, p.usuarioId, itens, baixas, ag);
    tx.set(ref, {
      origemUbsId: p.origemUbsId, destinoUbsId: p.destinoUbsId, vacinaId: p.vacinaId, quantidade: p.quantidade,
      status: 'enviada', solicitadoPor: p.usuarioId, itens, criadaEm: ag, enviadaEm: ag, atualizadoEm: ag,
    });
  });
}

/** RF014: a UBS de destino confirma o recebimento; só agora o estoque dela aumenta (RN008). */
export async function receberTransferencia(transferenciaId: string, ubsId: string, usuarioId: string): Promise<void> {
  const ref = doc(db, 'transferencias', transferenciaId);
  await runTransaction(db, async (tx) => {
    const ts = await tx.get(ref);
    if (!ts.exists()) throw new Error('STATUS_INVALIDO');
    const t = ts.data() as Omit<Transferencia, 'id'>;
    if (t.destinoUbsId !== ubsId || t.status !== 'enviada') throw new Error('STATUS_INVALIDO');
    const itens = t.itens ?? [];

    // Leituras primeiro. O lote mantém número, fabricante e validade (rastreabilidade).
    const alvos = new Map<string, { existente: number | null; soma: number; item: ItemTransferencia }>();
    for (const i of itens) {
      const base = idDoLote(t.destinoUbsId, t.vacinaId, i.numeroLote);
      let id = base;
      let s = await tx.get(doc(db, 'lotes', id));
      if (s.exists() && (s.data() as Omit<Lote, 'id'>).validade !== i.validade) {
        id = `${base}_${i.validade}`; // mesmo número com outra validade: documento separado
        s = await tx.get(doc(db, 'lotes', id));
      }
      const jaNoMapa = alvos.get(id);
      if (jaNoMapa) jaNoMapa.soma += i.quantidade;
      else alvos.set(id, { existente: s.exists() ? (s.data() as Omit<Lote, 'id'>).quantidadeAtual : null, soma: i.quantidade, item: i });
    }

    const ag = agora();
    alvos.forEach(({ existente, soma, item }, id) => {
      const loteRef = doc(db, 'lotes', id);
      if (existente !== null) tx.update(loteRef, { quantidadeAtual: existente + soma });
      else tx.set(loteRef, {
        ubsId: t.destinoUbsId, vacinaId: t.vacinaId, numeroLote: item.numeroLote,
        fabricante: item.fabricante, validade: item.validade, quantidadeAtual: soma,
      });
    });
    itens.forEach((i) => tx.set(doc(collection(db, 'movimentacoes')), {
      tipo: 'transferencia', sentido: 'entrada', transferenciaId, loteId: idDoLote(t.destinoUbsId, t.vacinaId, i.numeroLote),
      ubsId: t.destinoUbsId, vacinaId: t.vacinaId, numeroLote: i.numeroLote, quantidade: i.quantidade, usuarioId, data: ag,
    }));
    tx.update(ref, { status: 'recebida', recebidaEm: ag, atualizadoEm: ag });
  });
}

async function mudarStatus(id: string, ubsId: string, papel: 'origem' | 'destino', de: StatusTransferencia, para: StatusTransferencia) {
  const ref = doc(db, 'transferencias', id);
  await runTransaction(db, async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists()) throw new Error('STATUS_INVALIDO');
    const t = s.data() as Omit<Transferencia, 'id'>;
    const dono = papel === 'origem' ? t.origemUbsId : t.destinoUbsId;
    if (dono !== ubsId || t.status !== de) throw new Error('STATUS_INVALIDO');
    tx.update(ref, { status: para, atualizadoEm: agora() });
  });
}

/** A origem recusa um pedido que ainda não foi enviado. */
export const recusarTransferencia = (id: string, ubsId: string) => mudarStatus(id, ubsId, 'origem', 'solicitada', 'recusada');
/** Quem pediu cancela enquanto a origem ainda não enviou. */
export const cancelarTransferencia = (id: string, ubsId: string) => mudarStatus(id, ubsId, 'destino', 'solicitada', 'cancelada');
