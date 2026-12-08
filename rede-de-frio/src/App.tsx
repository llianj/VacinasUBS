import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Placeholder from './pages/Placeholder';
import UbsPage from './pages/UbsPage';
import VacinasPage from './pages/VacinasPage';
import EstoquePage from './pages/EstoquePage';
import EntradaPage from './pages/EntradaPage';
import BaixaPage from './pages/BaixaPage';
import HistoricoPage from './pages/HistoricoPage';
import TransferenciasPage from './pages/TransferenciasPage';

const rotas = [
  ['alertas', 'Alertas'],
  ['usuarios', 'Usuários'],
];

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="ubs" element={<UbsPage />} />
              <Route path="vacinas" element={<VacinasPage />} />
              <Route path="estoque" element={<EstoquePage />} />
              <Route path="historico" element={<HistoricoPage />} />
              <Route path="transferencias" element={<TransferenciasPage />} />
              <Route element={<ProtectedRoute perfis={['profissional']} />}>
                <Route path="entrada" element={<EntradaPage />} />
                <Route path="baixa" element={<BaixaPage />} />
              </Route>
              {rotas.map(([p, t]) => <Route key={p} path={p} element={<Placeholder titulo={t} />} />)}
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
