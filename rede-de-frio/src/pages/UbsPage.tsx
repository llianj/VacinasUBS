import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Ubs } from '../types';
import { listarUbs } from '../services/ubsService';
import './ubs.css';

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function UbsPage() {
  const [lista, setLista] = useState<Ubs[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');

  useEffect(() => {
    async function carregar() {
      try { setLista((await listarUbs()).filter((u) => u.ativo)); }
      catch (e) { console.error(e); setErro('Não foi possível carregar as UBSs.'); }
      finally { setCarregando(false); }
    }
    void carregar();
  }, []);

  const visiveis = useMemo(() => {
    const q = semAcento(busca);
    return lista.filter((u) => !q || semAcento(`${u.nome} ${u.endereco} ${u.bairro} ${u.cnes}`).includes(q));
  }, [lista, busca]);

  return (
    <div className="card">
      <div className="page-head">
        <div><h2>UBSs</h2><p className="muted">{lista.length} unidades cadastradas</p></div>
      </div>

      <div className="toolbar">
        <label className="search light"><Search size={16} />
          <input placeholder="Buscar por nome, endereço ou bairro" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
      </div>

      {erro && <div className="erro">{erro}</div>}
      {carregando ? <p className="muted">Carregando…</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Unidade</th><th>Endereço</th><th>Bairro</th><th>CNES</th></tr></thead>
            <tbody>
              {visiveis.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.nome}</strong></td>
                  <td>{u.endereco || '—'}</td>
                  <td>{u.bairro || '—'}</td>
                  <td>{u.cnes}</td>
                </tr>
              ))}
              {visiveis.length === 0 && <tr><td colSpan={4} className="muted">Nenhuma UBS encontrada.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
