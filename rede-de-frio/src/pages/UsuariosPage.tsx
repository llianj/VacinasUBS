import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Pencil, Power, Mail, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { listarUbs } from '../services/ubsService';
import {
  alterarAtivoUsuario, atualizarUsuario, criarUsuario, listarUsuarios, redefinirSenha,
} from '../services/usuarioService';
import type { Perfil, Ubs, Usuario } from '../types';
import './ubs.css';
import './estoque.css';
import './usuarios.css';

const ROTULO: Record<Perfil, string> = { profissional: 'Profissional da UBS', gestor: 'Gestor', admin: 'Administrador' };
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

interface FormState { nome: string; email: string; senha: string; perfil: Perfil; ubsId: string }
const vazio: FormState = { nome: '', email: '', senha: '', perfil: 'profissional', ubsId: '' };

export default function UsuariosPage() {
  const { usuario } = useAuth();
  const [lista, setLista] = useState<Usuario[]>([]);
  const [ubs, setUbs] = useState<Ubs[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [busca, setBusca] = useState('');
  const [verInativos, setVerInativos] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [erroForm, setErroForm] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function carregar() {
    try {
      const [u, l] = await Promise.all([listarUbs(), listarUsuarios()]);
      setUbs(u); setLista(l.sort((a, b) => a.nome.localeCompare(b.nome))); setErro('');
    } catch (e) { console.error(e); setErro('Não foi possível carregar os usuários.'); }
    finally { setCarregando(false); }
  }
  useEffect(() => { void carregar(); }, []);

  const nomeUbs = useMemo(() => new Map(ubs.map((u) => [u.id, u.nome])), [ubs]);
  const visiveis = useMemo(() => {
    const q = semAcento(busca);
    return lista.filter((u) => (verInativos || u.ativo) && (!q || semAcento(`${u.nome} ${u.email}`).includes(q)));
  }, [lista, busca, verInativos]);

  function abrirNovo() { setEditando(null); setErroForm(''); setForm(vazio); }
  function abrirEdicao(u: Usuario) {
    setEditando(u); setErroForm('');
    setForm({ nome: u.nome, email: u.email, senha: '', perfil: u.perfil, ubsId: u.ubsId ?? '' });
  }
  const set = (campo: keyof FormState, valor: string) => setForm((f) => (f ? { ...f, [campo]: valor } : f));

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (form.perfil === 'profissional' && !form.ubsId) return setErroForm('Selecione a UBS do profissional.');
    if (!editando && form.senha.length < 6) return setErroForm('A senha temporária deve ter pelo menos 6 caracteres.');
    setOcupado(true); setErroForm(''); setAviso('');
    const ubsId = form.perfil === 'profissional' ? form.ubsId : null;
    try {
      if (editando) await atualizarUsuario(editando.uid, { nome: form.nome.trim(), perfil: form.perfil, ubsId });
      else {
        await criarUsuario({ nome: form.nome.trim(), email: form.email.trim(), senha: form.senha, perfil: form.perfil, ubsId });
        setAviso(`Usuário ${form.email.trim()} criado. Informe a senha temporária e peça para ele redefini-la.`);
      }
      setForm(null);
      await carregar();
    } catch (err) {
      console.error(err);
      const codigo = (err as { code?: string }).code;
      const msg = err instanceof Error ? err.message : '';
      if (codigo === 'auth/email-already-in-use') setErroForm('Já existe uma conta com esse e-mail.');
      else if (codigo === 'auth/weak-password') setErroForm('Senha fraca. Use pelo menos 6 caracteres.');
      else if (codigo === 'auth/invalid-email') setErroForm('E-mail inválido.');
      else if (msg === 'PERFIL_NAO_GRAVADO') setErroForm('A conta foi criada, mas o perfil não foi gravado. Verifique as regras do Firestore e crie o documento users/{uid} no console.');
      else setErroForm('Não foi possível salvar. Verifique suas permissões.');
    } finally { setOcupado(false); }
  }

  async function alternar(u: Usuario) {
    const msg = u.ativo ? `Desativar ${u.nome}? Ele perde o acesso ao sistema, mas o histórico é preservado.` : `Reativar ${u.nome}?`;
    if (!window.confirm(msg)) return;
    try { await alterarAtivoUsuario(u.uid, !u.ativo); await carregar(); }
    catch (err) { console.error(err); setErro('Não foi possível alterar o status.'); }
  }

  async function senha(u: Usuario) {
    if (!window.confirm(`Enviar e-mail de redefinição de senha para ${u.email}?`)) return;
    setAviso(''); setErro('');
    try { await redefinirSenha(u.email); setAviso(`E-mail de redefinição enviado para ${u.email}.`); }
    catch (err) { console.error(err); setErro('Não foi possível enviar o e-mail.'); }
  }

  return (
    <div className="card">
      <div className="page-head">
        <div><h2>Usuários</h2><p className="muted">{lista.filter((u) => u.ativo).length} ativos · {lista.length} cadastrados</p></div>
        <button className="btn" onClick={abrirNovo}><Plus size={16} /> Novo usuário</button>
      </div>

      <div className="toolbar">
        <label className="search light"><Search size={16} />
          <input placeholder="Buscar por nome ou e-mail" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <label className="check"><input type="checkbox" checked={verInativos} onChange={(e) => setVerInativos(e.target.checked)} /> Mostrar inativos</label>
      </div>

      {aviso && <div className="sucesso">{aviso}</div>}
      {erro && <div className="erro">{erro}</div>}
      {carregando ? <p className="muted">Carregando…</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Usuário</th><th>Perfil</th><th>UBS</th><th>Status</th><th /></tr></thead>
            <tbody>
              {visiveis.map((u) => {
                const euMesmo = u.uid === usuario?.uid;
                return (
                  <tr key={u.uid} className={u.ativo ? '' : 'inativa-row'}>
                    <td><strong>{u.nome}</strong>{euMesmo && ' (você)'}<div className="muted">{u.email}</div></td>
                    <td><span className={`pill p-${u.perfil}`}>{ROTULO[u.perfil]}</span></td>
                    <td>{u.ubsId ? nomeUbs.get(u.ubsId) ?? u.ubsId : '—'}</td>
                    <td><span className={`pill ${u.ativo ? 'recebida' : 'inativa'}`}>{u.ativo ? 'Ativo' : 'Inativo'}</span></td>
                    <td className="row-actions">
                      <button className="icon-btn" title="Editar" onClick={() => abrirEdicao(u)}><Pencil size={16} /></button>
                      <button className="icon-btn" title="Enviar redefinição de senha" onClick={() => senha(u)}><Mail size={16} /></button>
                      {!euMesmo && <button className="icon-btn" title={u.ativo ? 'Desativar' : 'Reativar'} onClick={() => alternar(u)}><Power size={16} /></button>}
                    </td>
                  </tr>
                );
              })}
              {visiveis.length === 0 && <tr><td colSpan={5} className="muted">Nenhum usuário encontrado.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <div className="modal-bg" onClick={() => setForm(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
            <div className="page-head">
              <h2>{editando ? 'Editar usuário' : 'Novo usuário'}</h2>
              <button type="button" className="icon-btn" onClick={() => setForm(null)}><X size={18} /></button>
            </div>
            <div className="form-grid">
              <label className="full">Nome *<input value={form.nome} onChange={(e) => set('nome', e.target.value)} required /></label>
              <label className="full">E-mail *
                <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} required disabled={!!editando} />
              </label>
              {!editando && (
                <label className="full">Senha temporária *
                  <input type="text" autoComplete="off" value={form.senha} onChange={(e) => set('senha', e.target.value)} minLength={6} required />
                </label>
              )}
              <label>Perfil *
                <select value={form.perfil} onChange={(e) => set('perfil', e.target.value)} disabled={editando?.uid === usuario?.uid}>
                  {(Object.keys(ROTULO) as Perfil[]).map((p) => <option key={p} value={p}>{ROTULO[p]}</option>)}
                </select>
              </label>
              {form.perfil === 'profissional' && (
                <label>UBS *
                  <select value={form.ubsId} onChange={(e) => set('ubsId', e.target.value)} required>
                    <option value="">Selecione…</option>
                    {ubs.filter((u) => u.ativo).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                  </select>
                </label>
              )}
            </div>
            {erroForm && <div className="erro">{erroForm}</div>}
            <div className="actions end">
              <button type="button" className="btn secondary" onClick={() => setForm(null)}>Cancelar</button>
              <button className="btn" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
