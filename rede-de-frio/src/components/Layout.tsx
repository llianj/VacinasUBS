import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard, Boxes, PackagePlus, PackageMinus, ArrowLeftRight,
  Bell, History, Building2, Syringe, Users, LogOut, Search, Snowflake, SlidersHorizontal, FileSpreadsheet,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { logout } from '../services/authService';
import AvisoOficial from './AvisoOficial';
import type { Perfil } from '../types';

interface Item { to: string; label: string; icon: LucideIcon; perfis: Perfil[] }

const todos: Perfil[] = ['profissional', 'gestor', 'admin'];
const itens: Item[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, perfis: todos },
  { to: '/estoque', label: 'Estoque', icon: Boxes, perfis: todos },
  { to: '/entrada', label: 'Entrada de lote', icon: PackagePlus, perfis: ['profissional'] },
  { to: '/baixa', label: 'Baixa de doses', icon: PackageMinus, perfis: ['profissional'] },
  { to: '/ajuste', label: 'Ajuste de estoque', icon: SlidersHorizontal, perfis: ['profissional', 'gestor'] },
  { to: '/transferencias', label: 'Transferências', icon: ArrowLeftRight, perfis: todos },
  { to: '/alertas', label: 'Alertas', icon: Bell, perfis: todos },
  { to: '/historico', label: 'Histórico', icon: History, perfis: todos },
  { to: '/relatorios', label: 'Relatórios', icon: FileSpreadsheet, perfis: ['gestor', 'admin'] },
  { to: '/ubs', label: 'UBSs', icon: Building2, perfis: todos },
  { to: '/vacinas', label: 'Vacinas', icon: Syringe, perfis: todos },
  { to: '/usuarios', label: 'Usuários', icon: Users, perfis: ['admin'] },
];

export default function Layout() {
  const { usuario } = useAuth();
  if (!usuario) return null;
  const iniciais = usuario.nome.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><Snowflake size={26} /> Rede de Frio</div>
        <nav>
          {itens.filter((i) => i.perfis.includes(usuario.perfil)).map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className="nav-item">
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
        <button className="nav-item logout" onClick={() => logout()}>
          <LogOut size={18} /> Sair
        </button>
      </aside>

      <main className="content">
        <header className="topbar">
          <h1>Olá, {usuario.nome.split(' ')[0]} 👋</h1>
          <div className="topbar-right">
            <label className="search"><Search size={16} /><input placeholder="Buscar vacina ou lote" /></label>
            <div className="avatar" title={usuario.nome}>{iniciais}</div>
          </div>
        </header>
        <Outlet />
        <AvisoOficial />
      </main>
    </div>
  );
}
