import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Truck, PackageCheck, Hourglass, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { listarVacinas } from '../services/vacinaService';
import { listarUbs } from '../services/ubsService';
import { listarLotes } from '../services/loteService';
import {
  cancelarTransferencia, enviarDireto, enviarDoses, listarTransferencias,
  receberTransferencia, recusarTransferencia, solicitarTransferencia,
} from '../services/transferenciaService';
import { dosesValidas, formatarData } from '../utils/estoque';
import { formatarDataHora } from '../utils/movimentacao';
import type { Lote, StatusTransferencia, Transferencia, Ubs, Vacina } from '../types';
import './ubs.css';
import './estoque.css';
import './transferencias.css';

const ROTULO: Record<StatusTransferencia, string> = {
  solicitada: 'Solicitada', autorizada: 'Autorizada', enviada: 'Em trânsito',
  recebida: 'Recebida', recusada: 'Recusada', cancelada: 'Cancelada',
};
type Modo = 'solicitar' | 'enviar';

export default function TransferenciasPage() {
  const { usuario } = useAuth();
  const ehProfissional = usuario?.perfil === 'profissional';
  const ubsId = usuario?.ubsId ?? null;
  const semUbs = ehProfissional && !ubsId;

  const [lista, setLista] = useState<Transferencia[]>([]);
  const [vacinas, setVacinas] = useState<Vacina[]>([]);
  const [ubs, setUbs] = useState<Ubs[]>([]);
  const [meusLotes, setMeusLotes] = useState<Lote[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [filtro, setFiltro] = useState<'' | StatusTransferencia>('');
  const [ocupadoId, setOcupadoId] = useState('');

  const [modal, setModal] = useState(false);
  const [modo, setModo] = useState<Modo>('solicitar');
  const [outraUbs, setOutraUbs] = useState('');
  const [vacinaId, setVacinaId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [erroForm, setErroForm] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const [t, v, u, l] = await Promise.all([
        listarTransferencias(ehProfissional ? ubsId ?? undefined : undefined),
        listarVacinas(), listarUbs(),
        ehProfissional && ubsId ? listarLotes(ubsId) : Promise.resolve([] as Lote[]),
      ]);
      setLista(t); setVacinas(v); setUbs(u.filter((x) => x.ativo)); setMeusLotes(l.filter((x) => x.quantidadeAtual > 0));
      setErro('');
    } catch (e) { console.error(e); setErro('Não foi possível carregar as transferências.'); }
    finally { setCarregando(false); }
  }, [ehProfissional, ubsId]);

  useEffect(() => { if (!semUbs) void carregar(); }, [carregar, semUbs]);

  const nomeUbs = useMemo(() => new Map(ubs.map((u) => [u.id, u.nome])), [ubs]);
  const nomeVac = useMemo(() => new Map(vacinas.map((v) => [v.id, v.nome])), [vacinas]);
  const visiveis = lista.filter((t) => !filtro || t.status === filtro);

  const aguardandoEnvio = lista.filter((t) => t.origemUbsId === ubsId && t.status === 'solicitada').length;
  const aReceber = lista.filter((t) => t.destinoUbsId === ubsId && t.status === 'enviada').length;
  const pedidosAbertos = lista.filter((t) => t.destinoUbsId === ubsId && t.status === 'solicitada').length;

  const vacinasDoForm = modo === 'enviar'
    ? vacinas.filter((v) => dosesValidas(meusLotes, v.id) > 0)
    : vacinas.filter((v) => v.ativo);
  const disponivel = modo === 'enviar' && vacinaId ? dosesValidas(meusLotes, vacinaId) : null;

  function abrir() { setModo('solicitar'); setOutraUbs(''); setVacinaId(''); setQuantidade(''); setErroForm(''); setModal(true); }

  function mensagem(err: unknown): string {
    const m = err instanceof Error ? err.message : '';
    if (m.startsWith('ESTOQUE_INSUFICIENTE')) return `Só há ${m.split(':')[1]} doses válidas disponíveis para essa vacina.`;
    if (m === 'STATUS_INVALIDO') return 'Essa transferência mudou de status. A lista foi atualizada.';
    return 'Não foi possível concluir a operação. Tente novamente.';
  }

  async function criar(e: FormEvent) {
    e.preventDefault();
    if (!usuario || !ubsId) return;
    const q = Number(quantidade);
    if (!Number.isInteger(q) || q <= 0) return setErroForm('A quantidade deve ser um número inteiro maior que zero.');
    if (disponivel !== null && q > disponivel) return setErroForm(`Você tem apenas ${disponivel} doses válidas dessa vacina.`);
    setSalvando(true); setErroForm('');
    try {
      if (modo === 'solicitar') await solicitarTransferencia({ origemUbsId: outraUbs, destinoUbsId: ubsId, vacinaId, quantidade: q, usuarioId: usuario.uid });
      else await enviarDireto({ origemUbsId: ubsId, destinoUbsId: outraUbs, vacinaId, quantidade: q, usuarioId: usuario.uid });
      setModal(false);
      setAviso(modo === 'solicitar' ? 'Pedido enviado à UBS de origem.' : 'Doses enviadas. A UBS de destino precisa confirmar o recebimento.');
      await carregar();
    } catch (err) { console.error(err); setErroForm(mensagem(err)); }
    finally { setSalvando(false); }
  }

  async function agir(t: Transferencia, texto: string, fn: () => Promise<void>, ok: string) {
    if (!window.confirm(texto)) return;
    setOcupadoId(t.id); setAviso(''); setErro('');
    try { await fn(); setAviso(ok); }
    catch (err) { console.error(err); setErro(mensagem(err)); }
    finally { setOcupadoId(''); await carregar(); }
  }

  if (semUbs) return <div className="card"><h2>Transferências</h2><div className="erro">Seu usuário não está vinculado a uma UBS. Peça ao administrador.</div></div>;
  if (!usuario) return null;

  function acoes(t: Transferencia) {
    if (!ehProfissional || !ubsId || ocupadoId === t.id) return ocupadoId === t.id ? <span className="muted">Processando…</span> : null;
    const v = nomeVac.get(t.vacinaId) ?? 'vacina';
    const sou = { origem: t.origemUbsId === ubsId, destino: t.destinoUbsId === ubsId };
    if (sou.origem && t.status === 'solicitada') return (
      <div className="acoes">
        <button className="btn sm" onClick={() => agir(t, `Enviar ${t.quantidade} doses de ${v} para ${nomeUbs.get(t.destinoUbsId)}? Serão usados os lotes que vencem primeiro.`, () => enviarDoses(t.id, ubsId, usuario!.uid), 'Doses enviadas.')}>Enviar</button>
        <button className="btn sm danger" onClick={() => agir(t, 'Recusar este pedido?', () => recusarTransferencia(t.id, ubsId), 'Pedido recusado.')}>Recusar</button>
      </div>
    );
    if (sou.destino && t.status === 'enviada') return (
      <button className="btn sm" onClick={() => agir(t, `Confirmar o recebimento de ${t.quantidade} doses de ${v}? Elas entram no seu estoque.`, () => receberTransferencia(t.id, ubsId, usuario!.uid), 'Recebimento confirmado. Estoque atualizado.')}>Confirmar recebimento</button>
    );
    if (sou.destino && t.status === 'solicitada') return (
      <button className="btn sm danger" onClick={() => agir(t, 'Cancelar este pedido?', () => cancelarTransferencia(t.id, ubsId), 'Pedido cancelado.')}>Cancelar</button>
    );
    return null;
  }

  return (
    <>
      {ehProfissional && (
        <section className="grid-stats">
          <div className="card stat"><span className="stat-icon" style={{ background: 'var(--air-lemon)' }}><Hourglass size={20} /></span><div><div className="stat-valor">{aguardandoEnvio}</div><div className="muted">Pedidos para você enviar</div></div></div>
          <div className="card stat"><span className="stat-icon" style={{ background: 'var(--air-tangerine)' }}><Truck size={20} /></span><div><div className="stat-valor">{aReceber}</div><div className="muted">Doses a caminho</div></div></div>
          <div className="card stat"><span className="stat-icon" style={{ background: 'var(--air-pistachio)' }}><PackageCheck size={20} /></span><div><div className="stat-valor">{pedidosAbertos}</div><div className="muted">Seus pedidos em aberto</div></div></div>
        </section>
      )}

      <div className="card">
        <div className="page-head">
          <div><h2>Transferências</h2><p className="muted">{ehProfissional ? 'Entre a sua UBS e as demais' : 'Todas as UBSs'}</p></div>
          {ehProfissional && <button className="btn" onClick={abrir}><Plus size={16} /> Nova transferência</button>}
        </div>

        <div className="toolbar">
          <select className="select" value={filtro} onChange={(e) => setFiltro(e.target.value as '' | StatusTransferencia)}>
            <option value="">Todos os status</option>
            {(['solicitada', 'enviada', 'recebida', 'recusada', 'cancelada'] as const).map((s) => <option key={s} value={s}>{ROTULO[s]}</option>)}
          </select>
        </div>

        {aviso && <div className="sucesso">{aviso}</div>}
        {erro && <div className="erro">{erro}</div>}
        {carregando ? <p className="muted">Carregando…</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Data</th><th>Vacina</th><th>Origem → Destino</th><th>Doses</th><th>Status</th><th /></tr></thead>
              <tbody>
                {visiveis.map((t) => (
                  <tr key={t.id}>
                    <td>{formatarDataHora(t.criadaEm)}</td>
                    <td><strong>{nomeVac.get(t.vacinaId) ?? '—'}</strong></td>
                    <td>
                      <div className="rota">
                        <span>{nomeUbs.get(t.origemUbsId) ?? t.origemUbsId}{t.origemUbsId === ubsId && ' (você)'}</span>
                        <span className="seta">↓</span>
                        <span>{nomeUbs.get(t.destinoUbsId) ?? t.destinoUbsId}{t.destinoUbsId === ubsId && ' (você)'}</span>
                      </div>
                    </td>
                    <td>
                      {t.quantidade}
                      {t.itens && <div className="muted">{t.itens.map((i) => `${i.numeroLote} (${i.quantidade}) val. ${formatarData(i.validade)}`).join(' · ')}</div>}
                    </td>
                    <td><span className={`pill ${t.status}`}>{ROTULO[t.status]}</span></td>
                    <td>{acoes(t)}</td>
                  </tr>
                ))}
                {visiveis.length === 0 && <tr><td colSpan={6} className="muted">Nenhuma transferência encontrada.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && (
        <div className="modal-bg" onClick={() => setModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={criar}>
            <div className="page-head">
              <h2>Nova transferência</h2>
              <button type="button" className="icon-btn" onClick={() => setModal(false)}><X size={18} /></button>
            </div>
            <div className="seg" style={{ marginTop: 12 }}>
              <button type="button" className={modo === 'solicitar' ? 'on' : ''} onClick={() => { setModo('solicitar'); setVacinaId(''); }}>Pedir doses</button>
              <button type="button" className={modo === 'enviar' ? 'on' : ''} onClick={() => { setModo('enviar'); setVacinaId(''); }}>Enviar doses</button>
            </div>
            <div className="form-grid">
              <label className="full">{modo === 'solicitar' ? 'Pedir para (UBS de origem)' : 'Enviar para (UBS de destino)'}
                <select value={outraUbs} onChange={(e) => setOutraUbs(e.target.value)} required>
                  <option value="">Selecione…</option>
                  {ubs.filter((u) => u.id !== ubsId).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </select>
              </label>
              <label className="full">Vacina
                <select value={vacinaId} onChange={(e) => setVacinaId(e.target.value)} required>
                  <option value="">Selecione…</option>
                  {vacinasDoForm.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
                </select>
                {modo === 'enviar' && vacinasDoForm.length === 0 && <span className="muted">Você não tem doses válidas para enviar.</span>}
                {disponivel !== null && <span className="muted">Disponível na sua UBS: {disponivel} doses válidas</span>}
              </label>
              <label className="full">Quantidade (doses)
                <input type="number" min={1} step={1} inputMode="numeric" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} required />
              </label>
            </div>
            {modo === 'enviar' && <p className="muted">Os lotes com validade mais próxima serão usados. A UBS de destino precisa confirmar o recebimento.</p>}
            {erroForm && <div className="erro">{erroForm}</div>}
            <div className="actions end">
              <button type="button" className="btn secondary" onClick={() => setModal(false)}>Cancelar</button>
              <button className="btn" disabled={salvando}>{salvando ? 'Enviando…' : modo === 'solicitar' ? 'Enviar pedido' : 'Enviar doses'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
