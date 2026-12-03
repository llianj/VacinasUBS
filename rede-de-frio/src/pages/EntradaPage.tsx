import { useEffect, useState, type FormEvent } from 'react';
import { PackagePlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { listarVacinas } from '../services/vacinaService';
import { listarUbs } from '../services/ubsService';
import { registrarEntrada } from '../services/loteService';
import { hojeISO } from '../utils/estoque';
import type { Vacina } from '../types';
import './ubs.css';
import './estoque.css';

const vazio = { vacinaId: '', numeroLote: '', fabricante: '', validade: '', quantidade: '' };

export default function EntradaPage() {
  const { usuario } = useAuth();
  const [vacinas, setVacinas] = useState<Vacina[]>([]);
  const [ubsNome, setUbsNome] = useState('');
  const [form, setForm] = useState(vazio);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    async function carregar() {
      try {
        const [v, u] = await Promise.all([listarVacinas(), listarUbs()]);
        setVacinas(v.filter((x) => x.ativo));
        setUbsNome(u.find((x) => x.id === usuario?.ubsId)?.nome ?? '');
      } catch (e) { console.error(e); setErro('Não foi possível carregar os dados.'); }
      finally { setCarregando(false); }
    }
    void carregar();
  }, [usuario?.ubsId]);

  if (!usuario) return null;
  if (!usuario.ubsId) {
    return <div className="card"><h2>Entrada de lote</h2><div className="erro">Seu usuário não está vinculado a uma UBS. Peça ao administrador.</div></div>;
  }
  const ubsId = usuario.ubsId;
  const set = (campo: keyof typeof vazio, valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setSucesso('');
    const quantidade = Number(form.quantidade);
    if (!Number.isInteger(quantidade) || quantidade <= 0) return setErro('A quantidade deve ser um número inteiro maior que zero.');
    if (form.validade < hojeISO()) return setErro('Lote com validade vencida não pode ser registrado (RN005).');
    setOcupado(true);
    try {
      await registrarEntrada({
        ubsId, vacinaId: form.vacinaId, numeroLote: form.numeroLote.trim(),
        fabricante: form.fabricante.trim(), validade: form.validade, quantidade, usuarioId: usuario!.uid,
      });
      const nome = vacinas.find((v) => v.id === form.vacinaId)?.nome ?? 'vacina';
      setSucesso(`Entrada registrada: ${quantidade} doses de ${nome} (lote ${form.numeroLote.trim()}).`);
      setForm(vazio);
    } catch (err) {
      console.error(err);
      setErro(err instanceof Error && err.message === 'VALIDADE_DIFERENTE'
        ? 'Esse lote já existe nesta UBS com outra validade. Confira o número do lote e a data.'
        : 'Não foi possível registrar a entrada. Tente novamente.');
    } finally { setOcupado(false); }
  }

  return (
    <div className="card entrada">
      <h2>Entrada de lote</h2>
      <p className="muted">{ubsNome || 'Sua UBS'}</p>

      {carregando ? <p className="muted">Carregando…</p> : vacinas.length === 0 ? (
        <div className="erro">O catálogo de vacinas está vazio. Peça a um gestor ou administrador para cadastrar.</div>
      ) : (
        <form onSubmit={enviar}>
          <label>Vacina
            <select value={form.vacinaId} onChange={(e) => set('vacinaId', e.target.value)} required>
              <option value="">Selecione…</option>
              {vacinas.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
            </select>
          </label>
          <div className="duas">
            <label>Número do lote<input value={form.numeroLote} onChange={(e) => set('numeroLote', e.target.value)} required /></label>
            <label>Fabricante<input value={form.fabricante} onChange={(e) => set('fabricante', e.target.value)} required /></label>
          </div>
          <div className="duas">
            <label>Validade<input type="date" min={hojeISO()} value={form.validade} onChange={(e) => set('validade', e.target.value)} required /></label>
            <label>Quantidade (doses)<input type="number" min={1} step={1} inputMode="numeric" value={form.quantidade} onChange={(e) => set('quantidade', e.target.value)} required /></label>
          </div>
          {erro && <div className="erro">{erro}</div>}
          {sucesso && <div className="sucesso">{sucesso}</div>}
          <button className="btn" disabled={ocupado}><PackagePlus size={16} /> {ocupado ? 'Registrando…' : 'Registrar entrada'}</button>
        </form>
      )}
    </div>
  );
}
