import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { Usuario } from '../types';

export async function login(email: string, senha: string) {
  await signInWithEmailAndPassword(auth, email, senha);
}

export function logout() {
  return signOut(auth);
}

/** Busca o perfil do usuário em users/{uid}. */
export async function buscarPerfil(uid: string): Promise<Usuario | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return { uid, ...(snap.data() as Omit<Usuario, 'uid'>) };
}
