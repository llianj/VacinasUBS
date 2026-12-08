import { getApps, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { collection, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, firebaseConfig } from './firebase';
import type { Perfil, Usuario } from '../types';

/** Apenas gestor/admin podem listar usuários (regras do Firestore). */
export async function listarUsuarios(): Promise<Usuario[]> {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Usuario, 'uid'>) }));
}

export interface NovoUsuario { nome: string; email: string; senha: string; perfil: Perfil; ubsId: string | null }

/**
 * RF003: cria a conta no Firebase Authentication e o perfil em users/{uid}.
 * A conta é criada por uma segunda instância do app, para não desconectar o administrador.
 */
export async function criarUsuario(n: NovoUsuario): Promise<void> {
  const nomeApp = 'cadastro-usuarios';
  const app2 = getApps().find((a) => a.name === nomeApp) ?? initializeApp(firebaseConfig, nomeApp);
  const auth2 = getAuth(app2);
  const cred = await createUserWithEmailAndPassword(auth2, n.email, n.senha);
  await signOut(auth2);
  try {
    await setDoc(doc(db, 'users', cred.user.uid), {
      nome: n.nome, email: n.email, perfil: n.perfil, ubsId: n.perfil === 'profissional' ? n.ubsId : null, ativo: true,
    });
  } catch (e) {
    console.error('Conta criada no Authentication, mas o perfil não foi gravado. UID:', cred.user.uid);
    throw new Error('PERFIL_NAO_GRAVADO');
  }
}

export function atualizarUsuario(uid: string, d: { nome: string; perfil: Perfil; ubsId: string | null }) {
  return updateDoc(doc(db, 'users', uid), { nome: d.nome, perfil: d.perfil, ubsId: d.perfil === 'profissional' ? d.ubsId : null });
}

/** RN010: usuário não é excluído, só desativado. O login deixa de dar acesso aos dados. */
export function alterarAtivoUsuario(uid: string, ativo: boolean) {
  return updateDoc(doc(db, 'users', uid), { ativo });
}

export function redefinirSenha(email: string) {
  return sendPasswordResetEmail(auth, email);
}
