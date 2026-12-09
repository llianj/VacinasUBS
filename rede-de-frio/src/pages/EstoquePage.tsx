import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useConfigAlertas } from '../hooks/useConfigAlertas';
import { listarVacinas } from '../services/vacinaService';
import { listarUbs } from '../services/ubsService';
import { listarLotes } from '../services/loteService';
import { diasParaVencer, dosesValidas, formatarData, minimoEfetivo, situacaoLote, textoPrazo } from '../utils/estoque';
import type { Lote, Ubs, Vacina } from '../types';
import './ubs.css';
import './estoque.css';

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const rotulo = { vencido: 'Vencido', vencendo: 'A vencer', ok: 'Válido' } as const;

export default function EstoquePage() {
  const { usuario } = useAuth();
  const { config } = useConfigAlertas();
  const ehProfissional = usuario?.perfil === 'profissional';
  const [vacinas, setVacinas] = useState<Vacina[]>([]);
  const [ubs, setUbs] = useState<Ubs[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [selecao, setSelecao] = useState('todas'); // só gestor/admin
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  const ubsId = ehProfissional ? usuario?.ubsId ?? null : selecao === 'todas' ? null : selecao;
  const semUbs = ehProfissional && !usuario?.ubsId;

  useEffect(() => {
    async function carregar() {
      try {
        const [v, u] = await Promise.all([listarVacinas(), listarUbs()]);
        setVacinas(v); setUbs(u.filter((x) => x.ativo));
      } catch (e) { console.error(e); setErro('Não foi possível carregar o catálogo.'); }
    }
    void carregar();
  }, []);

  useEffect(() => {
    if (semUbs) return;
    async function carregar() {
      setCarregando(true);
      try { setLotes(await listarLotes(ubsId ?? undefined)); setErro(''); }
      catch (e) { console.error(e); setErro('Não foi possível carregar o estoque.'); }
      finally { setCarregando(false); }
    }
    void carregar();
  }, [ubsId, semUbs]);

  const nomeUbs = useMemo(() => new Map(ubs.map((u) => [u.id, u.nome])), [ubs]);
  const consolidado = ubsId === null;

  const grupos = useMemo(() => {
    const q = semAcento(busca);
    return vacinas
      .filter((v) => v.ativo || lotes.some((l) => l.vacinaId === v.id && l.quantidadeAtual > 0))
      .filter((v) => !q || semAcento(v.nome).includes(q))
      .map((v) => {
        const doVac = lotes.filter((l) => l.vacinaId === v.id && l.quantidadeAtual > 0)
          .sort((a, b) => a.validade.localeCompare(b.validade)); // FEFO (RN006)
        const total = dosesValidas(doVac);
        // O mínimo é por UBS; no consolidado não faz sentido compará-lo ao total da rede.
        const minimo = ubsId ? minimoEfetivo(config, ubsId, v) : 0;
        const baixo = !consolidado && minimo > 0 && total <= minimo;
        return { v, lotes: doVac, total, baixo, minimo };
      });
  }, [vacinas, lotes, busca, consolidado, config, ubsId]);

  if (semUbs) return <div className="card"><h2>Estoque</h2><div className="erro">Seu usuário não está vinculado a uma UBS. Peça ao administrador.</div></div>;

  return (
    <div className="card">
      <div className="page-head">
        <div>
          <h2>Estoque</h2>
          <p className="muted">{consolidado ? 'Todas as UBSs (consolidado)' : nomeUbs.get(ubsId) ?? 'Sua UBS'}</p>
        </div>
      </div>

      <div className="toolbar">
        {!ehProfissional && (
          <select className="select" value={selecao} onChange={(e) => setSelecao(e.target.value)}>
            <option value="todas">Todas as UBSs</option>
            {ubs.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        )}
        <label className="search light"><Search size={16} />
          <input placeholder="Buscar vacina" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
      </div>

      {erro && <div className="erro">{erro}</div>}
      {carregando ? <p className="muted">Carregando…</p> : grupos.length === 0 ? (
        <p className="muted">Nenhuma vacina encontrada.</p>
      ) : grupos.map(({ v, lotes: ls, total, baixo, minimo }) => (
        <section className="group" key={v.id}>
          <div className="group-head">
            <h3>{v.nome}</h3>
            <div className="actions">
              {baixo && <span className="pill baixo">Estoque baixo (mín. {minimo})</span>}
              <span className="group-total">{total} doses válidas</span>
            </div>
          </div>
          {ls.length === 0 ? <p className="muted">Sem lotes em estoque.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Lote</th><th>Fabricante</th>{consolidado && <th>UBS</th>}<th>Validade</th><th>Quantidade</th><th>Situação</th></tr></thead>
                <tbody>
                  {ls.map((l) => {
                    const s = situacaoLote(l.validade, config.diasVencimento);
                    return (
                      <tr key={l.id}>
                        <td><strong>{l.numeroLote}</strong></td>
                        <td>{l.fabricante}</td>
                        {consolidado && <td>{nomeUbs.get(l.ubsId) ?? l.ubsId}</td>}
                        <td>{formatarData(l.validade)}<div className="muted">{textoPrazo(diasParaVencer(l.validade))}</div></td>
                        <td>{l.quantidadeAtual}</td>
                        <td><span className={`pill ${s}`}>{rotulo[s]}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
