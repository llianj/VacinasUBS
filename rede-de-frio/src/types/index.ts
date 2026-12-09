export type Perfil = 'profissional' | 'gestor' | 'admin';

export interface Usuario {
  uid: string;
  nome: string;
  email: string;
  perfil: Perfil;
  ubsId: string | null; // obrigatório para profissional
  ativo: boolean;
}

export interface Ubs {
  id: string;
  cnes: string;
  nome: string;
  endereco: string;
  bairro: string;
  lat: number | null;
  lng: number | null;
  horario: string;
  ativo: boolean;
  visivelPublico: boolean;
  revisarCoordenada?: boolean;
}

export interface Vacina {
  id: string;
  nome: string;
  descricao: string;
  apresentacao: string; // dose, frasco multidose...
  estoqueMinimo: number;
  ativo: boolean;
}

export interface Lote {
  id: string;
  ubsId: string;
  vacinaId: string;
  numeroLote: string;
  fabricante: string;
  validade: string; // ISO yyyy-mm-dd
  quantidadeAtual: number;
}

export type TipoMovimentacao = 'entrada' | 'baixa' | 'ajuste' | 'transferencia';
export type MotivoBaixa = 'aplicacao' | 'perda' | 'vencimento' | 'quebra_rede_frio' | 'outros';

export interface Movimentacao {
  id: string;
  tipo: TipoMovimentacao;
  loteId: string;
  ubsId: string;
  vacinaId: string;
  quantidade: number;
  numeroLote?: string; // denormalizado para exibir no histórico
  sentido?: 'saida' | 'entrada'; // transferências e ajustes
  quantidadeAnterior?: number; // só para ajustes
  quantidadeNova?: number;
  transferenciaId?: string;
  motivo?: MotivoBaixa;
  observacao?: string;
  usuarioId: string;
  data: string; // ISO
}

export type StatusTransferencia =
  | 'solicitada' | 'autorizada' | 'enviada' | 'recebida' | 'recusada' | 'cancelada';

export interface ItemTransferencia {
  loteId: string; // lote na UBS de origem
  numeroLote: string;
  fabricante: string;
  validade: string;
  quantidade: number;
}

export interface Transferencia {
  id: string;
  origemUbsId: string;
  destinoUbsId: string;
  vacinaId: string;
  quantidade: number;
  status: StatusTransferencia;
  solicitadoPor: string;
  observacao?: string;
  itens?: ItemTransferencia[]; // definidos no envio (FEFO); doses "em trânsito" até o recebimento
  criadaEm: string;
  enviadaEm?: string;
  recebidaEm?: string;
  atualizadoEm: string;
}

export interface ConfigAlertas {
  diasVencimento: number;                 // RN012
  minimosPorUbs: Record<string, number>;  // chave "ubsId_vacinaId"; sobrepõe o mínimo padrão da vacina (RN011)
}
