import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from './firebase';
import type { Ubs } from '../types';

export async function listarUbs(): Promise<Ubs[]> {
  const snap = await getDocs(query(collection(db, 'ubs'), orderBy('nome')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Ubs, 'id'>) }));
}
