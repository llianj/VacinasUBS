import { addDoc, collection, doc, getDocs, orderBy, query, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { Vacina } from '../types';

const col = collection(db, 'vacinas');

export async function listarVacinas(): Promise<Vacina[]> {
  const snap = await getDocs(query(col, orderBy('nome')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Vacina, 'id'>) }));
}

export async function criarVacina(dados: Omit<Vacina, 'id'>): Promise<string> {
  return (await addDoc(col, dados)).id;
}

export function atualizarVacina(id: string, dados: Partial<Omit<Vacina, 'id'>>) {
  return updateDoc(doc(db, 'vacinas', id), dados);
}

/** RN010: vacina nunca é excluída, apenas inativada, para preservar o histórico. */
export function alterarAtivoVacina(id: string, ativo: boolean) {
  return updateDoc(doc(db, 'vacinas', id), { ativo });
}
