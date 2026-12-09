import { useEffect, useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useConfigAlertas } from '../hooks/useConfigAlertas';
import { listarVacinas } from '../services/vacinaService';
import { listarUbs } from '../services/ubsService';
import { listarLotes } from '../services/loteService';
import { salvarDiasVencimento, salvarMinimosUbs } from '../services/configService';
import { calcularAlertas, chaveMinimo } from '../utils/estoque';
import type { Lote, Ubs, Vacina } from '../types';
import './ubs.css';
import './estoque.css';
import './alertas.css';

const ROTULO = { vencido: 'Vencido', vencendo: 'A vencer', baixo: 'Estoque baixo' } as const;
type Tipo = keyof typeof ROTULO;

export default function AlertasPage() {
  const { usuario } = useAuth();
  const { config, recarregar } = useConfigAlertas();
  const ehProfissional = usuario?.perfil === 'profissional';
  const podeConfigurar = usuario?.perfil === 'gestor' || usuario?.perfil === 'admin'; // RF018
  const semUbs = ehProfissional && !usuario?.ubsId;

  const [vacinas, setVacinas] = useState<Vacina[]>([]);
  const [ubs, setUbs] = useState<Ubs[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [fTipo, setFTipo] = useState<'' | Tipo>('');
  const [fUbs, setFUbs] = useState('');

  const [diasTxt, setDiasTxt] = useState('');
  const [ubsEd, setUbsEd] = useState('');
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  const [msgCfg, setMsgCfg] = useState('');
  const [erroCfg, setErroCfg] = useState('');
  const [salvando, setSalvando] = useState(false);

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
      } catch (e) { console.error(e); setErro('Não foi possível carregar os dados.'); }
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
  const visiveis = alertas.filter((a) => (!fTipo || a.tipo === fTipo) && (!fUbs || a.ubsId === fUbs));
  const contar = (t: Tipo) => alertas.filter((a) => a.tipo === t).length;
  const vacinasAtivas = vacinas.filter((v) => v.ativo);

  async function salvarDias() {
    const n = Number(diasTxt);
    if (!Number.isInteger(n) || n < 1 || n > 365) return setErroCfg('Informe um número inteiro de dias entre 1 e 365.');
    setSalvando(true); setErroCfg(''); setMsgCfg('');
    try { await salvarDiasVencimento(n); await recarregar(); setDiasTxt(''); setMsgCfg(`Prazo de alerta de vencimento: ${n} dias.`); }
    catch (e) { console.error(e); setErroCfg('Não foi possível salvar. Verifique suas permissões.'); }
    finally { setSalvando(false); }
  }

  async function salvarMinimos() {
    const valores: Record<string, number | null> = {};
    for (const v of vacinasAtivas) {
      const txt = rascunho[v.id];
      if (txt === undefined) continue;
      if (txt.trim() === '') { valores[v.id] = null; continue; } // volta ao padrão da vacina
      const n = Number(txt);
      if (!Number.isInteger(n) || n < 0) return setErroCfg(`Mínimo inválido para ${v.nome}: use um inteiro, 0 ou maior.`);
      valores[v.id] = n;
    }
    if (Object.keys(valores).length === 0) return setMsgCfg('Nenhuma alteração para salvar.');
    setSalvando(true); setErroCfg(''); setMsgCfg('');
    try {
      await salvarMinimosUbs(ubsEd, valores);
      await recarregar(); setRascunho({});
      setMsgCfg('Mínimos desta UBS salvos.');
    } catch (e) { console.error(e); setErroCfg('Não foi possível salvar. Verifique suas permissões.'); }
    finally { setSalvando(false); }
  }

  if (semUbs) return <div className="card"><h2>Alertas</h2><div className="erro">Seu usuário não está vinculado a uma UBS. Peça ao administrador.</div></div>;

  return (
    <>
      <div className="card">
        <div className="page-head">
          <div>
            <h2>Alertas</h2>
            <p className="muted">
              {contar('vencido')} vencidos · {contar('vencendo')} a vencer em até {config.diasVencimento} dias · {contar('baixo')} com estoque baixo
            </p>
          </div>
        </div>

        <div className="toolbar">
          <select className="select" value={fTipo} onChange={(e) => setFTipo(e.target.value as '' | Tipo)}>
            <option value="">Todos os tipos</option>
            {(Object.keys(ROTULO) as Tipo[]).map((t) => <option key={t} value={t}>{ROTULO[t]}</option>)}
          </select>
          {!ehProfissional && (
            <select className="select" value={fUbs} onChange={(e) => setFUbs(e.target.value)}>
              <option value="">Todas as UBSs</option>
              {ubs.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          )}
        </div>

        {erro && <div className="erro">{erro}</div>}
        {carregando ? <p className="muted">Carregando…</p> : visiveis.length === 0 ? (
          <p className="muted">Nenhum alerta no momento.</p>
        ) : (
          <ul className="list">
            {visiveis.map((a) => (
              <li key={`${a.tipo}-${a.texto}`} className="alerta-item">
                <span className={`pill ${a.tipo === 'baixo' ? 'baixo' : a.tipo}`}>{ROTULO[a.tipo]}</span>
                {a.texto}
              </li>
            ))}
          </ul>
        )}
      </div>

      {podeConfigurar && (
        <div className="card">
          <h2>Configuração dos alertas</h2>

          <div className="cfg">
            <h3>Prazo do alerta de vencimento</h3>
            <p className="muted">Lotes que vencem dentro deste prazo aparecem como "a vencer". Atual: {config.diasVencimento} dias.</p>
            <div className="cfg-linha">
              <label>Dias
                <input type="number" min={1} max={365} step={1} placeholder={String(config.diasVencimento)} value={diasTxt} onChange={(e) => setDiasTxt(e.target.value)} />
              </label>
              <button className="btn" onClick={salvarDias} disabled={salvando || diasTxt === ''}><Save size={16} /> Salvar prazo</button>
            </div>
          </div>

          <div className="cfg">
            <h3>Estoque mínimo por UBS</h3>
            <p className="muted">
              Cada vacina tem um mínimo padrão (no cadastro da vacina). Aqui você define um valor diferente para uma UBS;
              deixe em branco para usar o padrão. O alerta dispara quando o estoque válido é igual ou menor que o mínimo.
            </p>
            <div className="cfg-linha">
              <label>UBS
                <select className="select" value={ubsEd} onChange={(e) => { setUbsEd(e.target.value); setRascunho({}); setMsgCfg(''); setErroCfg(''); }}>
                  <option value="">Selecione…</option>
                  {ubs.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </select>
              </label>
            </div>

            {ubsEd && (
              <>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Vacina</th><th>Padrão</th><th>Mínimo desta UBS</th></tr></thead>
                    <tbody>
                      {vacinasAtivas.map((v) => (
                        <tr key={v.id}>
                          <td><strong>{v.nome}</strong></td>
                          <td>{v.estoqueMinimo}</td>
                          <td>
                            <input type="number" min={0} step={1} placeholder={String(v.estoqueMinimo)}
                              value={rascunho[v.id] ?? config.minimosPorUbs[chaveMinimo(ubsEd, v.id)]?.toString() ?? ''}
                              onChange={(e) => setRascunho((r) => ({ ...r, [v.id]: e.target.value }))} />
                          </td>
                        </tr>
                      ))}
                      {vacinasAtivas.length === 0 && <tr><td colSpan={3} className="muted">Nenhuma vacina ativa no catálogo.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <div className="actions end">
                  <button className="btn" onClick={salvarMinimos} disabled={salvando || Object.keys(rascunho).length === 0}><Save size={16} /> Salvar mínimos</button>
                </div>
              </>
            )}
          </div>

          {msgCfg && <div className="sucesso">{msgCfg}</div>}
          {erroCfg && <div className="erro">{erroCfg}</div>}
        </div>
      )}
    </>
  );
}
