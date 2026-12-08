import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { listarVacinas } from '../services/vacinaService';
import { listarUbs } from '../services/ubsService';
import { listarLotes, registrarAjuste } from '../services/loteService';
import { diasParaVencer, formatarData, textoPrazo } from '../utils/estoque';
import type { Lote, Ubs, Vacina } from '../types';
import './ubs.css';
import './estoque.css';
import './ajuste.css';

export default function AjustePage() {
  const { usuario } = useAuth();
  const ehGestor = usuario?.perfil === 'gestor';
  const [ubs, setUbs] = useState<Ubs[]>([]);
  const [vacinas, setVacinas] = useState<Vacina[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [ubsSel, setUbsSel] = useState('');
  const [vacinaId, setVacinaId] = useState('');
  const [loteId, setLoteId] = useState('');
  const [nova, setNova] = useState('');
  const [justificativa, setJustificativa] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  // Profissional ajusta só a própria UBS; gestor escolhe a UBS.
  const ubsId = ehGestor ? ubsSel : usuario?.ubsId ?? '';

  useEffect(() => {
    async function carregar() {
      try {
        const [v, u] = await Promise.all([listarVacinas(), listarUbs()]);
        setVacinas(v); setUbs(u.filter((x) => x.ativo));
      } catch (e) { console.error(e); setErro('Não foi possível carregar os dados.'); }
      finally { setCarregando(false); }
    }
    void carregar();
  }, []);

  const carregarLotes = useCallback(async () => {
    if (!ubsId) return setLotes([]);
    try { setLotes(await listarLotes(ubsId)); }
    catch (e) { console.error(e); setErro('Não foi possível carregar os lotes.'); }
  }, [ubsId]);
  useEffect(() => { void carregarLotes(); }, [carregarLotes]);

  const vacinasDaUbs = useMemo(() => vacinas.filter((v) => lotes.some((l) => l.vacinaId === v.id)), [vacinas, lotes]);
  const lotesDaVacina = useMemo(
    () => lotes.filter((l) => l.vacinaId === vacinaId).sort((a, b) => a.validade.localeCompare(b.validade)),
    [lotes, vacinaId],
  );
  const lote = lotesDaVacina.find((l) => l.id === loteId);
  const novaNum = Number(nova);
  const novaValida = nova !== '' && Number.isInteger(novaNum) && novaNum >= 0;
  const delta = lote && novaValida ? novaNum - lote.quantidadeAtual : null;

  function trocarUbs(id: string) { setUbsSel(id); setVacinaId(''); setLoteId(''); setNova(''); setErro(''); setSucesso(''); }
  function trocarVacina(id: string) { setVacinaId(id); setLoteId(''); setNova(''); setErro(''); setSucesso(''); }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!usuario || !lote) return;
    setErro(''); setSucesso('');
    if (!novaValida) return setErro('Informe a quantidade real como um número inteiro, 0 ou maior.');
    if (delta === 0) return setErro('A quantidade informada é igual à registrada. Não há o que ajustar.');
    if (justificativa.trim().length < 10) return setErro('Descreva a justificativa (mínimo de 10 caracteres).');
    const sinal = delta! > 0 ? `+${delta}` : `${delta}`;
    if (!window.confirm(`Ajustar o lote ${lote.numeroLote} de ${lote.quantidadeAtual} para ${novaNum} doses (${sinal})? O ajuste ficará registrado no histórico.`)) return;
    setOcupado(true);
    try {
      await registrarAjuste({
        loteId: lote.id, ubsId, quantidadeEsperada: lote.quantidadeAtual, quantidadeNova: novaNum,
        justificativa: justificativa.trim(), usuarioId: usuario.uid,
      });
      setSucesso(`Ajuste registrado: lote ${lote.numeroLote} agora tem ${novaNum} doses.`);
      setNova(''); setJustificativa(''); setLoteId('');
      await carregarLotes();
    } catch (err) {
      console.error(err);
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('ESTOQUE_MUDOU')) {
        setErro(`O estoque deste lote mudou enquanto você preenchia (agora ${msg.split(':')[1]} doses). Confira e tente de novo.`);
        await carregarLotes();
      } else setErro('Não foi possível registrar o ajuste. Tente novamente.');
    } finally { setOcupado(false); }
  }

  if (!usuario) return null;
  if (!ehGestor && !usuario.ubsId) {
    return <div className="card"><h2>Ajuste de estoque</h2><div className="erro">Seu usuário não está vinculado a uma UBS. Peça ao administrador.</div></div>;
  }

  return (
    <div className="card entrada">
      <h2>Ajuste de estoque</h2>
      <p className="muted">Corrija divergências com a contagem física. O ajuste não apaga nada: fica registrado no histórico com a sua justificativa.</p>

      {carregando ? <p className="muted">Carregando…</p> : (
        <form onSubmit={enviar}>
          {ehGestor && (
            <label>UBS
              <select value={ubsSel} onChange={(e) => trocarUbs(e.target.value)} required>
                <option value="">Selecione…</option>
                {ubs.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </label>
          )}

          {ubsId && vacinasDaUbs.length === 0 && <p className="muted">Esta UBS não tem lotes registrados.</p>}

          {vacinasDaUbs.length > 0 && (
            <label>Vacina
              <select value={vacinaId} onChange={(e) => trocarVacina(e.target.value)} required>
                <option value="">Selecione…</option>
                {vacinasDaUbs.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
              </select>
            </label>
          )}

          {vacinaId && (
            <label>Lote
              <select value={loteId} onChange={(e) => { setLoteId(e.target.value); setNova(''); setSucesso(''); }} required>
                <option value="">Selecione…</option>
                {lotesDaVacina.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.numeroLote} · val. {formatarData(l.validade)} ({textoPrazo(diasParaVencer(l.validade))}) · {l.quantidadeAtual} doses
                  </option>
                ))}
              </select>
            </label>
          )}

          {lote && (
            <>
              <div className="resumo">
                <span>Registrado no sistema: <strong>{lote.quantidadeAtual}</strong> doses</span>
                {delta !== null && delta !== 0 && <span className={`diff ${delta > 0 ? 'mais' : 'menos'}`}>Diferença: {delta > 0 ? '+' : ''}{delta} doses</span>}
              </div>
              <label>Quantidade real (contagem física)
                <input type="number" min={0} step={1} inputMode="numeric" value={nova} onChange={(e) => setNova(e.target.value)} required />
              </label>
              <label>Justificativa
                <textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} maxLength={300} required
                  placeholder="Ex.: contagem do inventário de dezembro; 3 doses perdidas na remessa recebida de outra UBS" />
              </label>
            </>
          )}

          {erro && <div className="erro">{erro}</div>}
          {sucesso && <div className="sucesso">{sucesso}</div>}
          <button className="btn" disabled={ocupado || !lote}><SlidersHorizontal size={16} /> {ocupado ? 'Registrando…' : 'Registrar ajuste'}</button>
        </form>
      )}
    </div>
  );
}
