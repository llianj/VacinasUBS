import { collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import type { Usuario } from '../types';

/** Apenas gestor/admin podem listar usuários (regras do Firestore). */
export async function listarUsuarios(): Promise<Usuario[]> {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Usuario, 'uid'>) }));
}
