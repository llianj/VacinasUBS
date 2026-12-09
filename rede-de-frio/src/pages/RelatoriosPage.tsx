import { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useConfigAlertas } from '../hooks/useConfigAlertas';
import { listarVacinas } from '../services/vacinaService';
import { listarUbs } from '../services/ubsService';
import { listarLotes } from '../services/loteService';
import { listarUsuarios } from '../services/usuarioService';
import { LIMITE_RELATORIO, listarMovimentacoesPeriodo } from '../services/movimentacaoService';
import { formatarData, hojeISO, situacaoLote } from '../utils/estoque';
import { MOTIVOS_BAIXA, ROTULO_TIPO, ehSaida, formatarDataHora, rotuloMotivo } from '../utils/movimentacao';
import { baixarCsv, type Celula } from '../utils/csv';
import type { Movimentacao, Ubs, Usuario, Vacina } from '../types';
import './ubs.css';
import './estoque.css';
import './historico.css';

type Tipo = 'consumo' | 'perdas' | 'estoque' | 'movimentacoes';
const TIPOS: [Tipo, string, string][] = [
  ['consumo', 'Consumo', 'Doses aplicadas no período, por UBS e vacina'],
  ['perdas', 'Perdas e vencimentos', 'Doses baixadas por perda, vencimento, quebra da rede de frio ou outros motivos'],
  ['estoque', 'Estoque atual', 'Situação dos lotes hoje (não usa período)'],
  ['movimentacoes', 'Movimentações', 'Todas as entradas, baixas, ajustes e transferências do período'],
];

interface Resultado { arquivo: string; colunas: string[]; linhas: Celula[][]; resumo: string; truncado: boolean }
const PREVIA = 200;

function isoLocal(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const ha30dias = () => { const d = new Date(); d.setDate(d.getDate() - 30); return isoLocal(d); };

export default function RelatoriosPage() {
  const { config } = useConfigAlertas();
  const [vacinas, setVacinas] = useState<Vacina[]>([]);
  const [ubs, setUbs] = useState<Ubs[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [tipo, setTipo] = useState<Tipo>('consumo');
  const [de, setDe] = useState(ha30dias);
  const [ate, setAte] = useState(hojeISO);
  const [ubsFiltro, setUbsFiltro] = useState('');
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    async function carregar() {
      try {
        const [v, u, us] = await Promise.all([listarVacinas(), listarUbs(), listarUsuarios()]);
        setVacinas(v); setUbs(u); setUsuarios(us);
      } catch (e) { console.error(e); setErro('Não foi possível carregar os cadastros.'); }
    }
    void carregar();
  }, []);

  const nomeVac = useMemo(() => new Map(vacinas.map((v) => [v.id, v.nome])), [vacinas]);
  const nomeUbs = useMemo(() => new Map(ubs.map((u) => [u.id, u.nome])), [ubs]);
  const nomeUsuario = useMemo(() => new Map(usuarios.map((u) => [u.uid, u.nome])), [usuarios]);
  const vac = (id: string) => nomeVac.get(id) ?? id;
  const unid = (id: string) => nomeUbs.get(id) ?? id;
  const porNome = (a: Celula[], b: Celula[]) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1]));

  async function gerar() {
    setErro(''); setResultado(null);
    if (tipo !== 'estoque' && de > ate) return setErro('A data inicial não pode ser depois da final.');
    setGerando(true);
    const sufixo = tipo === 'estoque' ? hojeISO() : `${de}_a_${ate}`;
    try {
      if (tipo === 'estoque') {
        const lotes = (await listarLotes(ubsFiltro || undefined)).filter((l) => l.quantidadeAtual > 0);
        const rotulo = { vencido: 'Vencido', vencendo: 'A vencer', ok: 'Válido' } as const;
        const linhas = lotes
          .map((l): Celula[] => [unid(l.ubsId), vac(l.vacinaId), l.numeroLote, l.fabricante, formatarData(l.validade), l.quantidadeAtual, rotulo[situacaoLote(l.validade, config.diasVencimento)]])
          .sort(porNome);
        const doses = lotes.reduce((s, l) => s + l.quantidadeAtual, 0);
        return setResultado({ arquivo: `estoque-atual-${sufixo}.csv`, colunas: ['UBS', 'Vacina', 'Lote', 'Fabricante', 'Validade', 'Doses', 'Situação'], linhas, resumo: `${lotes.length} lotes · ${doses} doses`, truncado: false });
      }

      const bruto = await listarMovimentacoesPeriodo(new Date(`${de}T00:00:00`).toISOString(), new Date(`${ate}T23:59:59.999`).toISOString());
      const movs: Movimentacao[] = ubsFiltro ? bruto.filter((m) => m.ubsId === ubsFiltro) : bruto;
      const truncado = bruto.length >= LIMITE_RELATORIO;

      if (tipo === 'movimentacoes') {
        const linhas = movs.map((m): Celula[] => [
          formatarDataHora(m.data), unid(m.ubsId), ROTULO_TIPO[m.tipo], vac(m.vacinaId), m.numeroLote ?? '',
          ehSaida(m) ? -m.quantidade : m.quantidade, m.tipo === 'baixa' ? rotuloMotivo(m.motivo) : '',
          m.observacao ?? '', nomeUsuario.get(m.usuarioId) ?? m.usuarioId,
        ]);
        return setResultado({ arquivo: `movimentacoes-${sufixo}.csv`, colunas: ['Data/hora', 'UBS', 'Tipo', 'Vacina', 'Lote', 'Doses (− saída, + entrada)', 'Motivo', 'Observação', 'Registrado por'], linhas, resumo: `${movs.length} movimentações`, truncado });
      }

      const baixas = movs.filter((m) => m.tipo === 'baixa');
      if (tipo === 'consumo') {
        const soma = new Map<string, number>();
        baixas.filter((m) => m.motivo === 'aplicacao').forEach((m) => soma.set(`${m.ubsId}|${m.vacinaId}`, (soma.get(`${m.ubsId}|${m.vacinaId}`) ?? 0) + m.quantidade));
        const linhas = [...soma].map(([k, n]): Celula[] => { const [u, v] = k.split('|'); return [unid(u), vac(v), n]; }).sort(porNome);
        const total = [...soma.values()].reduce((s, n) => s + n, 0);
        return setResultado({ arquivo: `consumo-${sufixo}.csv`, colunas: ['UBS', 'Vacina', 'Doses aplicadas'], linhas, resumo: `${total} doses aplicadas`, truncado });
      }

      // perdas e vencimentos
      const motivos = MOTIVOS_BAIXA.map(([v]) => v).filter((v) => v !== 'aplicacao');
      const tabela = new Map<string, Record<string, number>>();
      baixas.filter((m) => m.motivo && m.motivo !== 'aplicacao').forEach((m) => {
        const k = `${m.ubsId}|${m.vacinaId}`;
        const reg = tabela.get(k) ?? {};
        reg[m.motivo!] = (reg[m.motivo!] ?? 0) + m.quantidade;
        tabela.set(k, reg);
      });
      const linhas = [...tabela].map(([k, reg]): Celula[] => {
        const [u, v] = k.split('|');
        const valores = motivos.map((mo) => reg[mo] ?? 0);
        return [unid(u), vac(v), ...valores, valores.reduce((s, n) => s + n, 0)];
      }).sort(porNome);
      const total = linhas.reduce((s, l) => s + Number(l[l.length - 1]), 0);
      setResultado({ arquivo: `perdas-e-vencimentos-${sufixo}.csv`, colunas: ['UBS', 'Vacina', ...motivos.map(rotuloMotivo), 'Total'], linhas, resumo: `${total} doses`, truncado });
    } catch (e) { console.error(e); setErro('Não foi possível gerar o relatório. Tente um período menor.'); }
    finally { setGerando(false); }
  }

  const descricao = TIPOS.find(([t]) => t === tipo)?.[2];

  return (
    <div className="card">
      <div className="page-head">
        <div><h2>Relatórios</h2><p className="muted">{descricao}</p></div>
      </div>

      <div className="filtros">
        <select className="select" value={tipo} onChange={(e) => { setTipo(e.target.value as Tipo); setResultado(null); }}>
          {TIPOS.map(([t, r]) => <option key={t} value={t}>{r}</option>)}
        </select>
        <select className="select" value={ubsFiltro} onChange={(e) => { setUbsFiltro(e.target.value); setResultado(null); }}>
          <option value="">Todas as UBSs</option>
          {ubs.filter((u) => u.ativo).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </select>
        {tipo !== 'estoque' && (
          <>
            <label className="check">De <input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></label>
            <label className="check">Até <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
          </>
        )}
        <button className="btn" onClick={gerar} disabled={gerando}><FileSpreadsheet size={16} /> {gerando ? 'Gerando…' : 'Gerar relatório'}</button>
      </div>

      {erro && <div className="erro">{erro}</div>}

      {resultado && (
        <>
          <div className="page-head">
            <p className="muted">{resultado.resumo} · {resultado.linhas.length} linhas</p>
            <button className="btn secondary" onClick={() => baixarCsv(resultado.arquivo, resultado.colunas, resultado.linhas)} disabled={resultado.linhas.length === 0}>
              <Download size={16} /> Exportar CSV
            </button>
          </div>
          {resultado.truncado && <div className="erro">O período tem mais de {LIMITE_RELATORIO} movimentações e o relatório foi limitado às mais recentes. Gere por períodos menores.</div>}
          <div className="table-wrap">
            <table>
              <thead><tr>{resultado.colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {resultado.linhas.slice(0, PREVIA).map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
                {resultado.linhas.length === 0 && <tr><td colSpan={resultado.colunas.length} className="muted">Nenhum dado para este filtro.</td></tr>}
              </tbody>
            </table>
          </div>
          {resultado.linhas.length > PREVIA && <p className="muted">Mostrando as primeiras {PREVIA} linhas; o CSV traz todas.</p>}
        </>
      )}
    </div>
  );
}
