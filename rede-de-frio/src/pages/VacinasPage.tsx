import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Pencil, Power, X } from 'lucide-react';
import type { Vacina } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { alterarAtivoVacina, atualizarVacina, criarVacina, listarVacinas } from '../services/vacinaService';
import './ubs.css';

interface FormState { nome: string; descricao: string; apresentacao: string; estoqueMinimo: string }
const vazio: FormState = { nome: '', descricao: '', apresentacao: '', estoqueMinimo: '0' };
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function VacinasPage() {
  const { usuario } = useAuth();
  // RF005: só Administrador e Gestor alteram o catálogo; o profissional apenas consulta.
  const podeEditar = usuario?.perfil === 'admin' || usuario?.perfil === 'gestor';

  const [lista, setLista] = useState<Vacina[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [verInativas, setVerInativas] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [editando, setEditando] = useState<Vacina | null>(null);
  const [erroForm, setErroForm] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function carregar() {
    try { setLista(await listarVacinas()); setErro(''); }
    catch (e) { console.error(e); setErro('Não foi possível carregar as vacinas.'); }
    finally { setCarregando(false); }
  }
  useEffect(() => { void carregar(); }, []);

  const visiveis = useMemo(() => {
    const q = semAcento(busca);
    return lista.filter((v) => (verInativas || v.ativo) && (!q || semAcento(`${v.nome} ${v.descricao}`).includes(q)));
  }, [lista, busca, verInativas]);

  function abrirNova() { setEditando(null); setErroForm(''); setForm(vazio); }
  function abrirEdicao(v: Vacina) {
    setEditando(v); setErroForm('');
    setForm({ nome: v.nome, descricao: v.descricao, apresentacao: v.apresentacao, estoqueMinimo: String(v.estoqueMinimo) });
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    const nome = form.nome.trim();
    const minimo = Number(form.estoqueMinimo);
    if (!Number.isInteger(minimo) || minimo < 0) return setErroForm('O estoque mínimo deve ser um número inteiro, 0 ou maior.');
    if (lista.some((v) => v.id !== editando?.id && semAcento(v.nome) === semAcento(nome)))
      return setErroForm('Já existe uma vacina com esse nome.');
    setOcupado(true); setErroForm('');
    const dados = { nome, descricao: form.descricao.trim(), apresentacao: form.apresentacao.trim(), estoqueMinimo: minimo };
    try {
      if (editando) await atualizarVacina(editando.id, dados);
      else await criarVacina({ ...dados, ativo: true });
      setForm(null);
      await carregar();
    } catch (err) { console.error(err); setErroForm('Erro ao salvar. Verifique suas permissões.'); }
    finally { setOcupado(false); }
  }

  async function alternar(v: Vacina) {
    const msg = v.ativo
      ? `Inativar "${v.nome}"? Ela deixa de ser oferecida em novos registros, mas o histórico é preservado.`
      : `Reativar "${v.nome}"?`;
    if (!window.confirm(msg)) return;
    try { await alterarAtivoVacina(v.id, !v.ativo); await carregar(); }
    catch (err) { console.error(err); setErro('Não foi possível alterar o status.'); }
  }

  const set = (campo: keyof FormState, valor: string) => setForm((f) => (f ? { ...f, [campo]: valor } : f));

  return (
    <div className="card">
      <div className="page-head">
        <div><h2>Vacinas e imunobiológicos</h2><p className="muted">{lista.filter((v) => v.ativo).length} ativas no catálogo</p></div>
        {podeEditar && <button className="btn" onClick={abrirNova}><Plus size={16} /> Nova vacina</button>}
      </div>

      <div className="toolbar">
        <label className="search light"><Search size={16} />
          <input placeholder="Buscar vacina" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        {podeEditar && (
          <label className="check"><input type="checkbox" checked={verInativas} onChange={(e) => setVerInativas(e.target.checked)} /> Mostrar inativas</label>
        )}
      </div>

      {erro && <div className="erro">{erro}</div>}
      {carregando ? <p className="muted">Carregando…</p> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Vacina</th><th>Apresentação</th><th>Estoque mínimo</th>{podeEditar && <><th>Status</th><th /></>}</tr>
            </thead>
            <tbody>
              {visiveis.map((v) => (
                <tr key={v.id} className={v.ativo ? '' : 'inativa-row'}>
                  <td><strong>{v.nome}</strong><div className="muted">{v.descricao}</div></td>
                  <td>{v.apresentacao || '—'}</td>
                  <td>{v.estoqueMinimo}</td>
                  {podeEditar && (
                    <>
                      <td><span className={`pill ${v.ativo ? 'recebida' : 'inativa'}`}>{v.ativo ? 'Ativa' : 'Inativa'}</span></td>
                      <td className="row-actions">
                        <button className="icon-btn" title="Editar" onClick={() => abrirEdicao(v)}><Pencil size={16} /></button>
                        <button className="icon-btn" title={v.ativo ? 'Inativar' : 'Reativar'} onClick={() => alternar(v)}><Power size={16} /></button>
                      </td>
                    </>
                  )}
                </tr>
              ))}
              {visiveis.length === 0 && (
                <tr><td colSpan={podeEditar ? 5 : 3} className="muted">
                  {lista.length === 0 ? 'Nenhuma vacina cadastrada ainda.' : 'Nenhuma vacina encontrada.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <div className="modal-bg" onClick={() => setForm(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
            <div className="page-head">
              <h2>{editando ? 'Editar vacina' : 'Nova vacina'}</h2>
              <button type="button" className="icon-btn" onClick={() => setForm(null)}><X size={18} /></button>
            </div>
            <div className="form-grid">
              <label className="full">Nome *<input value={form.nome} onChange={(e) => set('nome', e.target.value)} required /></label>
              <label className="full">Tipo / descrição<input value={form.descricao} onChange={(e) => set('descricao', e.target.value)} /></label>
              <label>Apresentação
                <input list="apresentacoes" placeholder="Dose, frasco multidose…" value={form.apresentacao} onChange={(e) => set('apresentacao', e.target.value)} />
                <datalist id="apresentacoes"><option value="Dose" /><option value="Frasco multidose" /></datalist>
              </label>
              <label>Estoque mínimo padrão (doses)
                <input type="number" min={0} step={1} value={form.estoqueMinimo} onChange={(e) => set('estoqueMinimo', e.target.value)} required />
              </label>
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
