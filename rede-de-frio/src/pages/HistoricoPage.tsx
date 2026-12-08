import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { listarMovimentacoes } from '../services/movimentacaoService';
import { listarVacinas } from '../services/vacinaService';
import { listarUbs } from '../services/ubsService';
import { listarLotes } from '../services/loteService';
import { listarUsuarios } from '../services/usuarioService';
import { ROTULO_TIPO, ehSaida, formatarDataHora, rotuloMotivo } from '../utils/movimentacao';
import type { Lote, Movimentacao, TipoMovimentacao, Ubs, Usuario, Vacina } from '../types';
import './ubs.css';
import './estoque.css';
import './historico.css';

export default function HistoricoPage() {
  const { usuario } = useAuth();
  const ehProfissional = usuario?.perfil === 'profissional';
  const semUbs = ehProfissional && !usuario?.ubsId;

  const [movs, setMovs] = useState<Movimentacao[]>([]);
  const [vacinas, setVacinas] = useState<Vacina[]>([]);
  const [ubs, setUbs] = useState<Ubs[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  const [fTipo, setFTipo] = useState<'' | TipoMovimentacao>('');
  const [fVacina, setFVacina] = useState('');
  const [fUbs, setFUbs] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');

  useEffect(() => {
    if (!usuario || semUbs) return;
    async function carregar() {
      const ubsId = ehProfissional ? usuario?.ubsId ?? undefined : undefined;
      try {
        const [m, v, u, l] = await Promise.all([listarMovimentacoes(ubsId), listarVacinas(), listarUbs(), listarLotes(ubsId)]);
        setMovs(m); setVacinas(v); setUbs(u); setLotes(l);
        if (!ehProfissional) setUsuarios(await listarUsuarios());
      } catch (e) { console.error(e); setErro('Não foi possível carregar o histórico.'); }
      finally { setCarregando(false); }
    }
    void carregar();
  }, [usuario, ehProfissional, semUbs]);

  const nomeVac = useMemo(() => new Map(vacinas.map((v) => [v.id, v.nome])), [vacinas]);
  const nomeUbs = useMemo(() => new Map(ubs.map((u) => [u.id, u.nome])), [ubs]);
  const numLote = useMemo(() => new Map(lotes.map((l) => [l.id, l.numeroLote])), [lotes]);
  const nomeUsuario = useMemo(() => new Map(usuarios.map((u) => [u.uid, u.nome])), [usuarios]);

  const filtradas = useMemo(() => movs.filter((m) => {
    const dia = m.data.slice(0, 10); // sem fuso; suficiente para filtro por período
    return (!fTipo || m.tipo === fTipo) && (!fVacina || m.vacinaId === fVacina) && (!fUbs || m.ubsId === fUbs)
      && (!de || dia >= de) && (!ate || dia <= ate);
  }), [movs, fTipo, fVacina, fUbs, de, ate]);

  if (semUbs) return <div className="card"><h2>Histórico</h2><div className="erro">Seu usuário não está vinculado a uma UBS. Peça ao administrador.</div></div>;

  const quem = (uid: string) => (uid === usuario?.uid ? 'Você' : nomeUsuario.get(uid) ?? 'Outro usuário');

  return (
    <div className="card">
      <div className="page-head">
        <div><h2>Histórico de movimentações</h2><p className="muted">{filtradas.length} registros (últimos 500)</p></div>
      </div>

      <div className="filtros">
        <select className="select" value={fTipo} onChange={(e) => setFTipo(e.target.value as '' | TipoMovimentacao)}>
          <option value="">Todos os tipos</option>
          {(Object.keys(ROTULO_TIPO) as TipoMovimentacao[]).map((t) => <option key={t} value={t}>{ROTULO_TIPO[t]}</option>)}
        </select>
        <select className="select" value={fVacina} onChange={(e) => setFVacina(e.target.value)}>
          <option value="">Todas as vacinas</option>
          {vacinas.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
        </select>
        {!ehProfissional && (
          <select className="select" value={fUbs} onChange={(e) => setFUbs(e.target.value)}>
            <option value="">Todas as UBSs</option>
            {ubs.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        )}
        <label className="check">De <input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></label>
        <label className="check">Até <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
      </div>

      {erro && <div className="erro">{erro}</div>}
      {carregando ? <p className="muted">Carregando…</p> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Data</th><th>Tipo</th><th>Vacina</th><th>Lote</th>{!ehProfissional && <th>UBS</th>}<th>Doses</th><th>Motivo</th><th>Por</th></tr>
            </thead>
            <tbody>
              {filtradas.map((m) => (
                <tr key={m.id}>
                  <td>{formatarDataHora(m.data)}</td>
                  <td><span className={`pill ${m.tipo}`}>{ROTULO_TIPO[m.tipo]}</span></td>
                  <td><strong>{nomeVac.get(m.vacinaId) ?? '—'}</strong></td>
                  <td>{m.numeroLote ?? numLote.get(m.loteId) ?? '—'}</td>
                  {!ehProfissional && <td>{nomeUbs.get(m.ubsId) ?? '—'}</td>}
                  <td>{ehSaida(m) ? '− ' : '+ '}{m.quantidade}</td>
                  <td>{m.tipo === 'baixa' ? rotuloMotivo(m.motivo) : m.tipo === 'transferencia' ? (m.sentido === 'saida' ? 'Enviada a outra UBS' : 'Recebida de outra UBS') : m.tipo === 'ajuste' ? `Ajuste: ${m.quantidadeAnterior} → ${m.quantidadeNova}` : '—'}{m.observacao && <div className="muted">{m.observacao}</div>}</td>
                  <td>{quem(m.usuarioId)}</td>
                </tr>
              ))}
              {filtradas.length === 0 && <tr><td colSpan={ehProfissional ? 7 : 8} className="muted">Nenhuma movimentação encontrada.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
