import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PackageMinus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { listarVacinas } from '../services/vacinaService';
import { listarLotes, registrarBaixa } from '../services/loteService';
import { formatarData, situacaoLote, textoPrazo, diasParaVencer } from '../utils/estoque';
import { MOTIVOS_BAIXA, rotuloMotivo } from '../utils/movimentacao';
import type { Lote, MotivoBaixa, Vacina } from '../types';
import './ubs.css';
import './estoque.css';

export default function BaixaPage() {
  const { usuario } = useAuth();
  const [vacinas, setVacinas] = useState<Vacina[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [vacinaId, setVacinaId] = useState('');
  const [loteId, setLoteId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [motivo, setMotivo] = useState<MotivoBaixa>('aplicacao');
  const [observacao, setObservacao] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const ubsId = usuario?.ubsId ?? null;

  const carregarLotes = useCallback(async () => {
    if (!ubsId) return;
    setLotes((await listarLotes(ubsId)).filter((l) => l.quantidadeAtual > 0));
  }, [ubsId]);

  useEffect(() => {
    async function carregar() {
      try { setVacinas(await listarVacinas()); await carregarLotes(); }
      catch (e) { console.error(e); setErro('Não foi possível carregar o estoque.'); }
      finally { setCarregando(false); }
    }
    void carregar();
  }, [carregarLotes]);

  const vacinasComEstoque = useMemo(
    () => vacinas.filter((v) => lotes.some((l) => l.vacinaId === v.id)),
    [vacinas, lotes],
  );

  // Lotes válidos primeiro (FEFO, RN006), vencidos por último.
  const lotesDaVacina = useMemo(() => {
    const doVac = lotes.filter((l) => l.vacinaId === vacinaId);
    const ord = (a: Lote, b: Lote) => a.validade.localeCompare(b.validade);
    return [
      ...doVac.filter((l) => situacaoLote(l.validade) !== 'vencido').sort(ord),
      ...doVac.filter((l) => situacaoLote(l.validade) === 'vencido').sort(ord),
    ];
  }, [lotes, vacinaId]);

  const lote = lotesDaVacina.find((l) => l.id === loteId);
  const loteVencido = lote ? situacaoLote(lote.validade) === 'vencido' : false;
  const motivoEfetivo: MotivoBaixa = loteVencido ? 'vencimento' : motivo; // RN005

  function escolherVacina(id: string) {
    setVacinaId(id); setErro(''); setSucesso('');
    const primeiro = lotes.filter((l) => l.vacinaId === id)
      .sort((a, b) => (situacaoLote(a.validade) === 'vencido' ? 1 : 0) - (situacaoLote(b.validade) === 'vencido' ? 1 : 0) || a.validade.localeCompare(b.validade))[0];
    setLoteId(primeiro?.id ?? '');
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!usuario || !ubsId || !lote) return;
    setErro(''); setSucesso('');
    const q = Number(quantidade);
    if (!Number.isInteger(q) || q <= 0) return setErro('A quantidade deve ser um número inteiro maior que zero.');
    if (q > lote.quantidadeAtual) return setErro(`O lote tem apenas ${lote.quantidadeAtual} doses disponíveis.`);
    setOcupado(true);
    try {
      await registrarBaixa({ loteId: lote.id, ubsId, quantidade: q, motivo: motivoEfetivo, observacao: observacao.trim(), usuarioId: usuario.uid });
      const nome = vacinas.find((v) => v.id === vacinaId)?.nome ?? 'vacina';
      setSucesso(`Baixa registrada: ${q} doses de ${nome} (lote ${lote.numeroLote}) — ${rotuloMotivo(motivoEfetivo)}.`);
      setQuantidade(''); setObservacao('');
      await carregarLotes();
      if (q === lote.quantidadeAtual) setLoteId(''); // lote zerado saiu da lista
    } catch (err) {
      console.error(err);
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('ESTOQUE_INSUFICIENTE')) {
        setErro(`Estoque insuficiente: restam ${msg.split(':')[1]} doses neste lote. Alguém pode ter registrado outra baixa.`);
        await carregarLotes();
      } else if (msg === 'MOTIVO_INVALIDO') setErro('Lote vencido só pode ser baixado com o motivo "Vencimento".');
      else setErro('Não foi possível registrar a baixa. Tente novamente.');
    } finally { setOcupado(false); }
  }

  if (!usuario) return null;
  if (!ubsId) return <div className="card"><h2>Baixa de doses</h2><div className="erro">Seu usuário não está vinculado a uma UBS. Peça ao administrador.</div></div>;

  return (
    <div className="card entrada">
      <h2>Baixa de doses</h2>
      <p className="muted">Registre aplicação, perda, vencimento ou quebra da rede de frio</p>

      {carregando ? <p className="muted">Carregando…</p> : vacinasComEstoque.length === 0 ? (
        <p className="muted">Não há lotes em estoque. {sucesso ? '' : <>Registre uma <Link to="/entrada">entrada de lote</Link> primeiro.</>}</p>
      ) : (
        <form onSubmit={enviar}>
          <label>Vacina
            <select value={vacinaId} onChange={(e) => escolherVacina(e.target.value)} required>
              <option value="">Selecione…</option>
              {vacinasComEstoque.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
            </select>
          </label>

          {vacinaId && (
            <label>Lote
              <select value={loteId} onChange={(e) => setLoteId(e.target.value)} required>
                <option value="">Selecione…</option>
                {lotesDaVacina.map((l, i) => (
                  <option key={l.id} value={l.id}>
                    {l.numeroLote} · val. {formatarData(l.validade)} ({textoPrazo(diasParaVencer(l.validade))}) · {l.quantidadeAtual} doses
                    {i === 0 && situacaoLote(l.validade) !== 'vencido' ? ' — sugerido (vence antes)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          {lote && (
            <>
              <div className="duas">
                <label>Quantidade (doses)
                  <input type="number" min={1} max={lote.quantidadeAtual} step={1} inputMode="numeric" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} required />
                </label>
                <label>Motivo
                  <select value={motivoEfetivo} onChange={(e) => setMotivo(e.target.value as MotivoBaixa)} disabled={loteVencido}>
                    {MOTIVOS_BAIXA.filter(([v]) => loteVencido ? v === 'vencimento' : v !== 'vencimento')
                      .map(([v, r]) => <option key={v} value={v}>{r}</option>)}
                  </select>
                </label>
              </div>
              {loteVencido && <div className="erro">Este lote está vencido e só pode ser baixado como "Vencimento".</div>}
              <label>Observação (opcional)
                <input value={observacao} onChange={(e) => setObservacao(e.target.value)} maxLength={200} />
              </label>
            </>
          )}

          {erro && <div className="erro">{erro}</div>}
          {sucesso && <div className="sucesso">{sucesso}</div>}
          <button className="btn" disabled={ocupado || !lote}><PackageMinus size={16} /> {ocupado ? 'Registrando…' : 'Registrar baixa'}</button>
        </form>
      )}
      {!carregando && vacinasComEstoque.length === 0 && sucesso && <div className="sucesso">{sucesso}</div>}
    </div>
  );
}
