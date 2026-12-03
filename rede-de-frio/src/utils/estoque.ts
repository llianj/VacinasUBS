import type { Lote, Ubs, Vacina } from '../types';

/** RN012: prazo padrão do alerta de vencimento. [confirmar com a coordenação] */
export const DIAS_ALERTA_VENCIMENTO = 30;

export function hojeISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function diasParaVencer(validade: string): number {
  const [y, m, d] = validade.split('-').map(Number);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d).getTime() - hoje.getTime()) / 86400000);
}

export type SituacaoLote = 'vencido' | 'vencendo' | 'ok';

export function situacaoLote(validade: string): SituacaoLote {
  const dias = diasParaVencer(validade);
  if (dias < 0) return 'vencido';
  return dias <= DIAS_ALERTA_VENCIMENTO ? 'vencendo' : 'ok';
}

export function formatarData(validade: string): string {
  const [y, m, d] = validade.split('-');
  return `${d}/${m}/${y}`;
}

export function textoPrazo(dias: number): string {
  const n = Math.abs(dias);
  const unidade = n === 1 ? 'dia' : 'dias';
  if (dias < 0) return `vencido há ${n} ${unidade}`;
  if (dias === 0) return 'vence hoje';
  return `vence em ${n} ${unidade}`;
}

/** Soma só as doses de lotes ainda válidos (RN005: lote vencido não pode ser usado). */
export function dosesValidas(lotes: Lote[], vacinaId?: string): number {
  return lotes
    .filter((l) => (!vacinaId || l.vacinaId === vacinaId) && situacaoLote(l.validade) !== 'vencido')
    .reduce((soma, l) => soma + l.quantidadeAtual, 0);
}

export interface Alerta { tipo: 'vencido' | 'baixo' | 'vencendo'; texto: string; ordem: number }

const peso = { vencido: 0, baixo: 1, vencendo: 2 } as const;

export function calcularAlertas(
  lotes: Lote[], vacinas: Vacina[], ubs: Ubs[], ubsIds: string[], mostrarUbs: boolean,
): Alerta[] {
  const nomeUbs = new Map(ubs.map((u) => [u.id, u.nome]));
  const nomeVac = new Map(vacinas.map((v) => [v.id, v.nome]));
  const onde = (id: string) => (mostrarUbs ? ` — ${nomeUbs.get(id) ?? id}` : '');
  const saida: Alerta[] = [];

  for (const l of lotes) {
    if (l.quantidadeAtual <= 0) continue;
    const dias = diasParaVencer(l.validade);
    const situacao = situacaoLote(l.validade);
    if (situacao === 'ok') continue;
    saida.push({
      tipo: situacao,
      ordem: dias,
      texto: `${nomeVac.get(l.vacinaId) ?? 'Vacina'} · lote ${l.numeroLote}: ${textoPrazo(dias)}${onde(l.ubsId)}`,
    });
  }

  // RF016: estoque igual ou abaixo do mínimo, por UBS e por vacina
  for (const ubsId of ubsIds) {
    const daUbs = lotes.filter((l) => l.ubsId === ubsId);
    for (const v of vacinas) {
      if (!v.ativo || v.estoqueMinimo <= 0) continue;
      const total = dosesValidas(daUbs, v.id);
      if (total <= v.estoqueMinimo) {
        saida.push({ tipo: 'baixo', ordem: total, texto: `${v.nome}: ${total} doses (mínimo ${v.estoqueMinimo})${onde(ubsId)}` });
      }
    }
  }

  return saida.sort((a, b) => peso[a.tipo] - peso[b.tipo] || a.ordem - b.ordem);
}
