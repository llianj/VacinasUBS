import { deleteField, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { CONFIG_PADRAO, chaveMinimo } from '../utils/estoque';
import type { ConfigAlertas } from '../types';

const ref = doc(db, 'config', 'alertas');

/** Se ninguém configurou ainda, devolve os valores padrão. */
export async function lerConfigAlertas(): Promise<ConfigAlertas> {
  const snap = await getDoc(ref);
  if (!snap.exists()) return CONFIG_PADRAO;
  const d = snap.data() as Partial<ConfigAlertas>;
  return {
    diasVencimento: typeof d.diasVencimento === 'number' ? d.diasVencimento : CONFIG_PADRAO.diasVencimento,
    minimosPorUbs: d.minimosPorUbs ?? {},
  };
}

/** RN012 / RF018 */
export function salvarDiasVencimento(dias: number) {
  return setDoc(ref, { diasVencimento: dias }, { merge: true });
}

/** RN011 / RF018: define (número) ou remove (null) o mínimo específico de vacinas numa UBS. */
export function salvarMinimosUbs(ubsId: string, valores: Record<string, number | null>) {
  const mapa: Record<string, number | ReturnType<typeof deleteField>> = {};
  for (const [vacinaId, n] of Object.entries(valores)) mapa[chaveMinimo(ubsId, vacinaId)] = n === null ? deleteField() : n;
  return setDoc(ref, { minimosPorUbs: mapa }, { merge: true });
}
