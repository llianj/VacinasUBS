import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Syringe, CalendarClock, TriangleAlert, PackageX } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useConfigAlertas } from '../hooks/useConfigAlertas';
import { listarVacinas } from '../services/vacinaService';
import { listarUbs } from '../services/ubsService';
import { listarLotes } from '../services/loteService';
import {
  calcularAlertas, diasParaVencer, dosesValidas, formatarData, situacaoLote, textoPrazo,
} from '../utils/estoque';
import type { Lote, Ubs, Vacina } from '../types';
import './estoque.css';

export default function Dashboard() {
  const { usuario } = useAuth();
  const { config } = useConfigAlertas();
  const ehProfissional = usuario?.perfil === 'profissional';
  const semUbs = ehProfissional && !usuario?.ubsId;

  const [vacinas, setVacinas] = useState<Vacina[]>([]);
  const [ubs, setUbs] = useState<Ubs[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!usuario || semUbs) return;
    async function carregar() {
      try {
        const [v, l, u] = await Promise.all([
          listarVacinas(),
          listarLotes(ehProfissional ? usuario?.ubsId ?? undefined : undefined),
          listarUbs(),
        ]);
        setVacinas(v); setLotes(l.filter((x) => x.quantidadeAtual > 0)); setUbs(u.filter((x) => x.ativo));
      } catch (e) { console.error(e); setErro('Não foi possível carregar os dados do estoque.'); }
      finally { setCarregando(false); }
    }
    void carregar();
  }, [usuario, ehProfissional, semUbs]);

  const ubsIds = useMemo(
    () => (ehProfissional && usuario?.ubsId ? [usuario.ubsId] : ubs.map((u) => u.id)),
    [ehProfissional, usuario?.ubsId, ubs],
  );
  const alertas = useMemo(
    () => calcularAlertas(lotes, vacinas, ubs, ubsIds, !ehProfissional, config),
    [lotes, vacinas, ubs, ubsIds, ehProfissional, config],
  );
  const nomeUbs = useMemo(() => new Map(ubs.map((u) => [u.id, u.nome])), [ubs]);
  const nomeVac = useMemo(() => new Map(vacinas.map((v) => [v.id, v.nome])), [vacinas]);

  const porVacina = useMemo(
    () => vacinas.map((v) => ({ nome: v.nome, qtd: dosesValidas(lotes, v.id) }))
      .filter((x) => x.qtd > 0).sort((a, b) => b.qtd - a.qtd).slice(0, 8),
    [vacinas, lotes],
  );
  const proximos = useMemo(
    () => lotes.filter((l) => situacaoLote(l.validade) !== 'vencido')
      .sort((a, b) => a.validade.localeCompare(b.validade)).slice(0, 5),
    [lotes],
  );

  if (semUbs) return <div className="card"><div className="erro">Seu usuário não está vinculado a uma UBS. Peça ao administrador.</div></div>;
  if (carregando) return <p className="muted">Carregando…</p>;
  if (erro) return <div className="erro">{erro}</div>;

  const max = Math.max(1, ...porVacina.map((e) => e.qtd));
  const contar = (t: string) => alertas.filter((a) => a.tipo === t).length;
  const stats = [
    { label: 'Doses válidas', valor: dosesValidas(lotes), icon: Syringe, cor: 'var(--air-pistachio)' },
    { label: 'Lotes a vencer', valor: contar('vencendo'), icon: CalendarClock, cor: 'var(--air-lemon)' },
    { label: 'Lotes vencidos', valor: contar('vencido'), icon: PackageX, cor: 'var(--air-raspberry)' },
    { label: 'Estoque baixo', valor: contar('baixo'), icon: TriangleAlert, cor: 'var(--air-tangerine)' },
  ];

  return (
    <>
      {lotes.length === 0 && (
        <div className="card">
          <h2>Nenhum lote registrado ainda</h2>
          <p className="muted">
            {ehProfissional ? <>Comece registrando a primeira <Link to="/entrada">entrada de lote</Link>.</> : 'As UBSs ainda não registraram entradas.'}
          </p>
        </div>
      )}

      <section className="grid-stats">
        {stats.map(({ label, valor, icon: Icon, cor }) => (
          <div className="card stat" key={label}>
            <span className="stat-icon" style={{ background: cor }}><Icon size={20} /></span>
            <div><div className="stat-valor">{valor}</div><div className="muted">{label}</div></div>
          </div>
        ))}
      </section>

      <section className="grid-main">
        <div className="card">
          <h2>Estoque por vacina</h2>
          <p className="muted">{ehProfissional ? 'Doses válidas na sua UBS' : 'Doses válidas em toda a rede'}</p>
          {porVacina.length === 0 ? <p className="muted">Sem doses em estoque.</p> : (
            <div className="bars">
              {porVacina.map((e) => (
                <div className="bar-col" key={e.nome}>
                  <span className="bar-val">{e.qtd}</span>
                  <div className={`bar ${e.qtd === max ? 'top' : ''}`} style={{ height: `${(e.qtd / max) * 100}%` }} />
                  <span className="bar-label">{e.nome}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2>Alertas <Link to="/alertas" className="ver-todos">ver todos</Link></h2>
          {alertas.length === 0 ? <p className="muted">Nenhum alerta no momento.</p> : (
            <ul className="list">
              {alertas.slice(0, 8).map((a) => (
                <li key={a.texto}><span className={`dot ${a.tipo === 'vencendo' ? 'warn' : 'danger'}`} />{a.texto}</li>
              ))}
              {alertas.length > 8 && <li className="muted">+ {alertas.length - 8} alertas</li>}
            </ul>
          )}
        </div>
      </section>

      <section className="card">
        <h2>Próximos vencimentos</h2>
        <p className="muted">Use primeiro os lotes que vencem antes (FEFO)</p>
        {proximos.length === 0 ? <p className="muted">Nenhum lote válido em estoque.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Vacina</th><th>Lote</th>{!ehProfissional && <th>UBS</th>}<th>Validade</th><th>Doses</th></tr></thead>
              <tbody>
                {proximos.map((l) => (
                  <tr key={l.id}>
                    <td><strong>{nomeVac.get(l.vacinaId) ?? '—'}</strong></td>
                    <td>{l.numeroLote}</td>
                    {!ehProfissional && <td>{nomeUbs.get(l.ubsId) ?? '—'}</td>}
                    <td>{formatarData(l.validade)}<div className="muted">{textoPrazo(diasParaVencer(l.validade))}</div></td>
                    <td>{l.quantidadeAtual}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
