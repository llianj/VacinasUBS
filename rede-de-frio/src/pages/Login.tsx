import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Snowflake } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { login } from '../services/authService';
import AvisoOficial from '../components/AvisoOficial';

export default function Login() {
  const { usuario } = useAuth();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (usuario) return <Navigate to="/" replace />;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setEnviando(true);
    try { await login(email, senha); }
    catch { setErro('E-mail ou senha inválidos.'); }
    finally { setEnviando(false); }
  }

  return (
    <div className="login-wrap">
      <form className="card login" onSubmit={enviar}>
        <div className="brand dark"><Snowflake size={28} /> Rede de Frio</div>
        <p className="muted">Gestão de vacinas das UBSs de Santarém</p>
        <label>E-mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Senha<input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
        {erro && <div className="erro">{erro}</div>}
        <AvisoOficial />
        <button className="btn" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  );
}
