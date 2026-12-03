import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../services/firebase';
import { buscarPerfil, logout } from '../services/authService';
import type { Usuario } from '../types';

interface AuthState {
  usuario: Usuario | null;
  carregando: boolean;
}

const AuthContext = createContext<AuthState>({ usuario: null, carregando: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ usuario: null, carregando: true });

  useEffect(() => {
    return onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) return setState({ usuario: null, carregando: false });
      try {
        const perfil = await buscarPerfil(fbUser.uid);
        if (!perfil || !perfil.ativo) {
          await logout(); // sem perfil ou desativado (RF003)
          return setState({ usuario: null, carregando: false });
        }
        setState({ usuario: perfil, carregando: false });
      } catch {
        setState({ usuario: null, carregando: false });
      }
    });
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
