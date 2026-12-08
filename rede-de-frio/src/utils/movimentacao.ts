import type { MotivoBaixa, Movimentacao, TipoMovimentacao } from '../types';

export const MOTIVOS_BAIXA: [MotivoBaixa, string][] = [
  ['aplicacao', 'Aplicação'],
  ['perda', 'Perda'],
  ['vencimento', 'Vencimento'],
  ['quebra_rede_frio', 'Quebra da rede de frio'],
  ['outros', 'Outros'],
];

export const rotuloMotivo = (m?: MotivoBaixa) => MOTIVOS_BAIXA.find(([v]) => v === m)?.[1] ?? '—';

export const ROTULO_TIPO: Record<TipoMovimentacao, string> = {
  entrada: 'Entrada', baixa: 'Baixa', ajuste: 'Ajuste', transferencia: 'Transferência',
};

export const formatarDataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Baixa e envio de transferência reduzem o estoque da UBS. */
export const ehSaida = (m: Movimentacao) => m.tipo === 'baixa' || (m.tipo === 'transferencia' && m.sentido === 'saida');
