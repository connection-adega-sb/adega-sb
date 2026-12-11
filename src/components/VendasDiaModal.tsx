'use client';
import { useCallback, useEffect, useState } from 'react';
import { vendasDoDia, type VendaDia } from '@/app/pdv/actions';
import {
  listarCadastrosDelivery, listarEntregas, moverEntrega,
  type Bairro, type Entrega, type Entregador,
} from '@/app/pdv/delivery-actions';
import { Icone } from '@/components/Icone';
import { brl } from '@/lib/formatar';
import { QuadroEntregas, ehAtiva, SLA_MIN, type Mover } from '@/components/QuadroEntregas';
import { EnviarDeliveryModal } from '@/components/EnviarDeliveryModal';
import { RomaneioEntrega } from '@/components/RomaneioEntrega';
import { CadastrosDelivery } from '@/components/CadastrosDelivery';

// Modal "Vendas e entregas (F9)" do topo do PDV.
// Balcão: vendas reais do dia (public.vendas + venda_itens), com "Enviar por delivery".
// Delivery: quadro real da 0013 (entregas + entrega_eventos); cada botão passa por entrega_mover.
// App: o app do cliente ainda não existe (F5b) — a aba declara isso em vez de inventar dado.

const FORMA: Record<string, string> = { pix: 'PIX', cartao: 'Cartão', dinheiro: 'Dinheiro', boleto: 'Boleto', credito: 'Crédito' };
const LBL = 'block text-[11px] font-bold uppercase tracking-wide text-ink-soft';
const CANAL: Record<string, string> = { varejo: 'Balcão', bar: 'Bar', delivery: 'Delivery', app: 'App', b2b: 'Atacado' };
const COLUNAS_APP = ['Novos', 'Em separação', 'Prontos', 'Em rota', 'Finalizados'];

type Props = { fechar: () => void; papel: string; meuCaixaAberto: boolean; aoMudarCaixa: () => void };
type Aba = 'balcao' | 'delivery' | 'app';

export function VendasDiaModal({ fechar, papel, meuCaixaAberto, aoMudarCaixa }: Props) {
  const [aba, setAba] = useState<Aba>('balcao');
  const [dados, setDados] = useState<{ vendas: VendaDia[]; total: number } | null>(null);
  const [entregas, setEntregas] = useState<Entrega[]>([]);
  const [cad, setCad] = useState<{ bairros: Bairro[]; entregadores: Entregador[] }>({ bairros: [], entregadores: [] });
  const [busca, setBusca] = useState('');
  const [enviar, setEnviar] = useState<VendaDia | null>(null);
  const [romaneio, setRomaneio] = useState<Entrega | null>(null);
  const [cadastros, setCadastros] = useState(false);
  const [aviso, setAviso] = useState<{ tom: 'ok' | 'bad'; txt: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());
  const podeCadastrar = papel === 'master' || papel === 'gerente';

  const recarregar = useCallback(async () => {
    const [v, e, c] = await Promise.all([
      vendasDoDia().catch(() => ({ vendas: [], total: 0 })),
      listarEntregas().catch(() => [] as Entrega[]),
      listarCadastrosDelivery().catch(() => ({ bairros: [] as Bairro[], entregadores: [] as Entregador[] })),
    ]);
    setDados(v);
    setEntregas(e);
    setCad({ bairros: c.bairros ?? [], entregadores: c.entregadores ?? [] });
    setAgora(Date.now());
  }, []);

  useEffect(() => { void recarregar(); }, [recarregar]);
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 30000); return () => clearInterval(t); }, []);

  // Esc fecha primeiro o sub-modal aberto; só depois o F9
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (romaneio) setRomaneio(null);
      else if (enviar) setEnviar(null);
      else if (cadastros) setCadastros(false);
      else fechar();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [fechar, romaneio, enviar, cadastros]);

  const mover: Mover = async (e, status, extra) => {
    if (ocupado) return;
    setOcupado(true); setAviso(null);
    const r = await moverEntrega({ entregaId: e.id, status, entregadorId: extra?.entregadorId ?? null, motivo: extra?.motivo ?? null, codigo: null });
    setOcupado(false);
    if (r.erro) { setAviso({ tom: 'bad', txt: r.erro }); return; }
    if (status === 'entregue' && e.valorCobrar > 0 && e.formaCobrar === 'dinheiro') aoMudarCaixa();
    await recarregar();
  };

  const vendas = dados?.vendas ?? [];
  const total = dados?.total ?? 0;
  const dinheiro = vendas.filter((v) => v.forma === 'dinheiro').reduce((a, v) => a + v.total, 0);
  const balcao = vendas.filter((v) => v.canal === 'varejo' || v.canal === 'bar' || v.canal === 'delivery');
  const q = busca.trim().toLowerCase();
  const lista = q ? balcao.filter((v) =>
    v.hora.includes(q) || v.operador.toLowerCase().includes(q) || (v.cliente?.nome ?? '').toLowerCase().includes(q)
    || v.itens.some((i) => i.nome.toLowerCase().includes(q))) : balcao;
  const ativas = entregas.filter(ehAtiva);
  const atrasadas = ativas.filter((e) => (agora - new Date(e.criadoEm).getTime()) / 60000 > SLA_MIN).length;
  const naRua = entregas.filter((e) => e.status === 'em_rota' && !e.acertadoEm).reduce((a, e) => a + e.valorCobrar, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" data-testid="pdv-modal-vendas-dia"
      role="dialog" aria-modal="true" aria-label="Vendas do dia e entregas">
      <div className="absolute inset-0 bg-estrutura/70" onClick={fechar} data-testid="pdv-vendas-fundo" />
      <div className="relative flex h-[92dvh] w-full max-w-7xl flex-col overflow-hidden rounded-t-banner bg-fundo sm:rounded-banner">

        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-estrutura px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <span className="rounded-full bg-white/10 p-1.5"><Icone n="caminhao" className="h-5 w-5" /></span>
            <div>
              <h2 className="text-base font-extrabold leading-tight">Vendas e entregas</h2>
              <p className="text-[11.5px] text-white/70" data-testid="pdv-delivery-resumo">
                {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
                {' · '}{ativas.length} {ativas.length === 1 ? 'entrega' : 'entregas'} em andamento
                {atrasadas > 0 && <strong className="text-[#FFB4AB]"> · {atrasadas} {atrasadas === 1 ? 'atrasada' : 'atrasadas'}</strong>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="block text-[10.5px] font-bold uppercase tracking-wide text-white/60">A receber na rua</span>
              <strong className="tabular-nums" data-testid="pdv-delivery-na-rua">{brl(naRua)}</strong>
            </div>
            <button onClick={() => setCadastros(true)} data-testid="pdv-delivery-abrir-cadastros"
              className="rounded-full border border-white/30 px-3 py-1.5 text-[12.5px] font-bold hover:bg-white/10">Bairros e entregadores</button>
            <button onClick={fechar} aria-label="Fechar" data-testid="pdv-vendas-fechar"
              className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"><Icone n="fechar" /></button>
          </div>
        </header>

        <div role="tablist" className="flex shrink-0 gap-1 border-b border-line bg-fundo px-4 pt-3">
          {([['balcao', 'Balcão', balcao.length], ['delivery', 'Delivery', ativas.length], ['app', 'App', 0]] as const).map(([id, rotulo, n]) => (
            <button key={id} onClick={() => setAba(id)} data-testid={`pdv-vendas-aba-${id}`} aria-selected={aba === id} role="tab"
              className={`rounded-t-card px-4 py-2.5 text-sm font-bold ${aba === id
                ? 'bg-white text-estrutura shadow-[inset_0_-3px_0_0_var(--color-acao-600)]' : 'text-ink-soft hover:text-estrutura'}`}>
              {rotulo}
              <span className="ml-1.5 rounded-full bg-acao-100 px-1.5 py-0.5 text-[10.5px] tabular-nums text-acao-700">{n}</span>
            </button>
          ))}
        </div>

        {aviso && (
          <p role="alert" data-testid="pdv-delivery-aviso"
            className={`mx-5 mt-3 rounded-card border px-3 py-2 text-[13px] font-semibold ${aviso.tom === 'bad' ? 'border-bad/30 bg-bad/5 text-bad' : 'border-ok/30 bg-ok/5 text-ok'}`}>
            {aviso.txt}
          </p>
        )}

        {aba === 'balcao' && (
          <section className="min-h-0 flex-1 overflow-y-auto p-5" data-testid="pdv-vendas-balcao">
            {dados === null && <p className="py-8 text-center text-sm text-ink-soft">Carregando vendas…</p>}
            {dados && (
              <>
                <div className="grid gap-3 sm:grid-cols-4">
                  {([['Vendas', String(balcao.length), 'text-estrutura'], ['Faturado', brl(total), 'text-estrutura'],
                    ['Ticket médio', brl(balcao.length ? total / balcao.length : 0), 'text-ink'], ['Dinheiro em caixa', brl(dinheiro), 'text-ok']] as const)
                    .map(([k, v, cor]) => (
                      <div key={k} className="rounded-card border border-line bg-white p-3 shadow-card">
                        <span className={LBL}>{k}</span><p className={`text-2xl font-extrabold tabular-nums ${cor}`}>{v}</p>
                      </div>
                    ))}
                </div>
                <label className="relative mt-4 block">
                  <Icone n="busca" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                  <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por hora, operador, cliente ou produto"
                    data-testid="pdv-vendas-busca"
                    className="w-full rounded-full border border-line bg-white py-2.5 pl-10 pr-4 text-sm shadow-card focus:border-estrutura focus:outline-none" />
                </label>
                {lista.length === 0 ? (
                  <div className="mt-4 rounded-card border border-dashed border-line-input bg-white p-10 text-center">
                    <Icone n="carrinho" className="mx-auto mb-3 h-10 w-10 text-ink-faint" />
                    <p className="text-sm font-semibold text-estrutura">{q ? 'Nenhuma venda encontrada' : 'Nenhuma venda no balcão hoje'}</p>
                    <p className="mt-1 text-xs text-ink-soft">As vendas aparecem aqui assim que o caixa for finalizado.</p>
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto rounded-card border border-line bg-white shadow-card" data-testid="pdv-vendas-lista">
                    <table className="w-full text-sm">
                      <thead className="bg-fundo/70 text-left text-[11px] uppercase text-ink-soft">
                        <tr>
                          <th className="px-3 py-2">Hora</th><th className="px-3 py-2">Canal</th><th className="px-3 py-2">Cliente</th>
                          <th className="px-3 py-2">Operador</th><th className="px-3 py-2 text-right">Itens</th><th className="px-3 py-2">Pagamento</th>
                          <th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {lista.map((v) => (
                          <tr key={v.id} className="border-t border-line" data-testid={`pdv-venda-${v.id}`}>
                            <td className="px-3 py-2 font-bold tabular-nums text-estrutura">{v.hora}</td>
                            <td className="px-3 py-2 text-ink-soft">{CANAL[v.canal] ?? v.canal}</td>
                            <td className="max-w-[160px] truncate px-3 py-2 text-ink">{v.cliente?.nome ?? '—'}</td>
                            <td className="px-3 py-2 text-ink">{v.operador}</td>
                            <td className="px-3 py-2 text-right tabular-nums text-ink-soft">{v.itensQtd}</td>
                            <td className="px-3 py-2 text-ink-soft">{FORMA[v.forma] ?? v.forma}</td>
                            <td className="px-3 py-2 text-right font-bold tabular-nums text-estrutura">{brl(v.total)}</td>
                            <td className="px-3 py-2 text-right">
                              {v.canal === 'varejo' && (
                                <button onClick={() => { setAviso(null); setEnviar(v); }} data-testid={`pdv-delivery-enviar-${v.id}`}
                                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] border-line bg-white px-3 py-1 text-[12px] font-bold text-estrutura hover:border-estrutura">
                                  <Icone n="caminhao" className="h-3.5 w-3.5" />Enviar por delivery
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-estrutura bg-fundo/60">
                          <td colSpan={6} className="px-3 py-2.5 text-right font-extrabold text-estrutura">Total do dia</td>
                          <td className="px-3 py-2.5 text-right font-extrabold tabular-nums text-estrutura">{brl(total)}</td><td />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
                <p className="mt-3 text-[12px] text-ink-soft">
                  Cliente pediu para entregar? Use “Enviar por delivery” na venda: a entrega vai para o quadro já em separação e o romaneio sai na hora.
                </p>
              </>
            )}
          </section>
        )}

        {aba === 'delivery' && (
          <section className="flex min-h-0 flex-1 flex-col pt-4" data-testid="pdv-vendas-delivery">
            <QuadroEntregas entregas={entregas} entregadores={cad.entregadores} agora={agora} mover={mover}
              verRomaneio={setRomaneio} ocupado={ocupado} />
          </section>
        )}

        {aba === 'app' && (
          <section className="min-h-0 flex-1 overflow-y-auto p-5" data-testid="pdv-vendas-app">
            <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {COLUNAS_APP.map((c) => (
                <div key={c} className="rounded-card border border-line bg-white px-3 py-2.5 text-center">
                  <span className="text-[11px] font-bold uppercase text-ink-soft">{c}</span>
                  <p className="text-lg font-extrabold tabular-nums text-ink-faint">0</p>
                </div>
              ))}
            </div>
            <div className="rounded-card border border-dashed border-line-input bg-white p-10 text-center">
              <Icone n="globo" className="mx-auto mb-3 h-10 w-10 text-ink-faint" />
              <p className="text-sm font-semibold text-estrutura">Nenhum pedido pelo app</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-ink-soft">
                O app e o site do cliente ainda não recebem pedidos: entram na próxima fase. As entregas do balcão já funcionam na aba Delivery.
              </p>
            </div>
          </section>
        )}
      </div>

      {cadastros && (
        <div className="fixed inset-0 z-[55] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Bairros e entregadores">
          <div className="absolute inset-0 bg-estrutura/60" onClick={() => setCadastros(false)} />
          <div className="relative max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-t-banner bg-fundo p-5 sm:rounded-banner">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-estrutura">Bairros e entregadores</h2>
              <button onClick={() => setCadastros(false)} aria-label="Fechar" data-testid="pdv-delivery-cadastros-fechar"
                className="p-1 text-ink-soft hover:text-estrutura"><Icone n="fechar" className="h-6 w-6" /></button>
            </div>
            <CadastrosDelivery bairros={cad.bairros} entregadores={cad.entregadores} podeEditar={podeCadastrar} mudou={() => void recarregar()} />
          </div>
        </div>
      )}

      {enviar && (
        <EnviarDeliveryModal venda={enviar} bairros={cad.bairros} meuCaixaAberto={meuCaixaAberto}
          cancelar={() => setEnviar(null)}
          criado={async (id, mexeuNoCaixa) => {
            setEnviar(null);
            if (mexeuNoCaixa) aoMudarCaixa();
            const lista2 = await listarEntregas().catch(() => [] as Entrega[]);
            setEntregas(lista2);
            const nova = lista2.find((x) => x.id === id);
            setAviso({ tom: 'ok', txt: nova ? `Entrega D-${String(nova.numero).padStart(4, '0')} criada. Ela já está em separação na aba Delivery.` : 'Entrega criada.' });
            if (nova) setRomaneio(nova);
            void recarregar();
          }} />
      )}

      {romaneio && <RomaneioEntrega e={romaneio} fechar={() => setRomaneio(null)} />}
    </div>
  );
}
