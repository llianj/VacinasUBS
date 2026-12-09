import { useCallback, useEffect, useState } from 'react';
import { lerConfigAlertas } from '../services/configService';
import { CONFIG_PADRAO } from '../utils/estoque';
import type { ConfigAlertas } from '../types';

/** Configuração de alertas (prazo de vencimento e mínimos por UBS). Usa o padrão enquanto carrega. */
export function useConfigAlertas() {
  const [config, setConfig] = useState<ConfigAlertas>(CONFIG_PADRAO);
  const recarregar = useCallback(async () => {
    try { setConfig(await lerConfigAlertas()); } catch (e) { console.error(e); }
  }, []);
  useEffect(() => { void recarregar(); }, [recarregar]);
  return { config, recarregar };
}
