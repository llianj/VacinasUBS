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
  motivo?: MotivoBaixa;
  observacao?: string;
  usuarioId: string;
  data: string; // ISO
}

export type StatusTransferencia =
  | 'solicitada' | 'autorizada' | 'enviada' | 'recebida' | 'recusada' | 'cancelada';

export interface Transferencia {
  id: string;
  origemUbsId: string;
  destinoUbsId: string;
  vacinaId: string;
  quantidade: number;
  status: StatusTransferencia;
  criadaEm: string;
}
