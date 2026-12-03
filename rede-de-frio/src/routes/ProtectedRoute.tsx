import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import type { Perfil } from '../types';

export default function ProtectedRoute({ perfis }: { perfis?: Perfil[] }) {
  const { usuario, carregando } = useAuth();
  if (carregando) return <div className="splash">Carregando…</div>;
  if (!usuario) return <Navigate to="/login" replace />;
  if (perfis && !perfis.includes(usuario.perfil)) return <Navigate to="/" replace />;
  return <Outlet />;
}
