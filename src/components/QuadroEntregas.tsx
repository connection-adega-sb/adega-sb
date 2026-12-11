'use client';
import { useState } from 'react';
import type { Entrega, Entregador, StatusEntrega } from '@/app/pdv/delivery-actions';
import { brl, fone } from '@/lib/formatar';
import { horaMinuto } from '@/lib/dia';
import { Icone } from '@/components/Icone';
import { numeroEntrega } from '@/components/RomaneioEntrega';

// Quadro do delivery (protótipo pdv.html › VendasModal · modulo-pdv.md DL-08…DL-11).
// Cada botão chama entrega_mover no banco; a transição inválida é recusada lá.

export const SLA_MIN = 45;
const COLUNAS = [
  { id: 'novo', nome: 'Novos', sub: 'Aceitar e separar' },
  { id: 'separacao', nome: 'Em separação', sub: 'Separando e embalando' },
  { id: 'pronto', nome: 'Prontos', sub: 'Aguardando entregador' },
  { id: 'em_rota', nome: 'Em rota', sub: 'Com o entregador' },
  { id: 'fim', nome: 'Finalizados', sub: 'Entregues, não entregues e recusados' },
] as const;
const FINAL: StatusEntrega[] = ['entregue', 'nao_entregue', 'recusado'];
export const ehAtiva = (e: Entrega) => !FINAL.includes(e.status);
const colunaDe = (e: Entrega) => (FINAL.includes(e.status) ? 'fim' : e.status);
const MOTIVOS = ['Cliente ausente', 'Endereço não encontrado', 'Cliente recusou o pedido'];
const FORMA: Record<string, string> = { pix: 'PIX', cartao: 'Cartão', dinheiro: 'Dinheiro', credito: 'Crédito' };
const FIM_TXT: Record<string, string> = { entregue: 'Entregue', nao_entregue: 'Não entregue', recusado: 'Recusado' };
const CHIP = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold';
const min = (de: string, ate: number) => Math.max(0, Math.floor((ate - new Date(de).getTime()) / 60000));

export type Mover = (e: Entrega, status: Exclude<StatusEntrega, 'novo'>, extra?: { entregadorId?: string; motivo?: string }) => Promise<void>;

function Botao({ onClick, children, sec, perigo, testid, ocupado }: {
  onClick: () => void; children: React.ReactNode; sec?: boolean; perigo?: boolean; testid?: string; ocupado?: boolean;
}) {
  return (
    <button type="button" disabled={ocupado} data-testid={testid} onClick={(ev) => { ev.stopPropagation(); onClick(); }}
      className={`${perigo ? 'flex-none' : 'min-w-0 flex-1'} flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[12.5px] font-bold disabled:opacity-60 ${perigo
        ? 'border-[1.5px] border-bad/40 bg-white text-bad hover:border-bad' : sec
        ? 'border-[1.5px] border-line bg-white text-estrutura hover:border-estrutura' : 'bg-acao-600 text-white shadow-acao hover:bg-acao-700'}`}>
      {children}
    </button>
  );
}

export function QuadroEntregas({ entregas, entregadores, agora, mover, verRomaneio, ocupado }: {
  entregas: Entrega[]; entregadores: Entregador[]; agora: number; mover: Mover;
  verRomaneio: (e: Entrega) => void; ocupado: boolean;
}) {
  const [aberto, setAberto] = useState<string | null>(null);
  const [escolha, setEscolha] = useState<Record<string, string>>({});
  const [falha, setFalha] = useState<string | null>(null);
  const ativos = entregadores.filter((g) => g.ativo);

  const acoes = (e: Entrega) => {
    const t = (s: string) => `pdv-entrega-${s}-${e.numero}`;
    if (e.status === 'novo') return <>
      <Botao testid={t('aceitar')} ocupado={ocupado} onClick={() => void mover(e, 'separacao')}>Aceitar</Botao>
      <Botao testid={t('recusar')} ocupado={ocupado} perigo onClick={() => void mover(e, 'recusado', { motivo: 'Recusado pela loja' })}>Recusar</Botao>
    </>;
    if (e.status === 'separacao') return <Botao testid={t('pronto')} ocupado={ocupado} onClick={() => void mover(e, 'pronto')}>Pronto para sair</Botao>;
    if (e.status === 'pronto') {
      const sel = escolha[e.id] ?? ativos[0]?.id ?? '';
      return (
        <div className="flex min-w-0 flex-1 gap-2" onClick={(ev) => ev.stopPropagation()}>
          <select aria-label={`Entregador da ${numeroEntrega(e.numero)}`} value={sel} data-testid={t('entregador')}
            onChange={(ev) => setEscolha((s) => ({ ...s, [e.id]: ev.target.value }))}
            className="min-w-0 flex-1 rounded-full border border-line bg-white px-3 py-2 text-[12.5px] text-ink">
            {!ativos.length && <option value="">Cadastre um entregador</option>}
            {ativos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
          </select>
          <Botao testid={t('saiu')} ocupado={ocupado} onClick={() => void mover(e, 'em_rota', { entregadorId: sel || undefined })}>
            <Icone n="caminhao" className="h-4 w-4" />Saiu
          </Botao>
        </div>
      );
    }
    if (e.status === 'em_rota') {
      if (falha === e.id) return (
        <div className="flex flex-1 flex-wrap gap-1.5" onClick={(ev) => ev.stopPropagation()}>
          {MOTIVOS.map((m, k) => (
            <button key={m} type="button" disabled={ocupado} data-testid={`${t('motivo')}-${k}`}
              onClick={() => { setFalha(null); void mover(e, 'nao_entregue', { motivo: m }); }}
              className="rounded-full border border-bad/40 px-2.5 py-1 text-[11.5px] font-bold text-bad hover:border-bad">{m}</button>
          ))}
          <button type="button" onClick={() => setFalha(null)} className="px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft hover:text-estrutura">Voltar</button>
        </div>
      );
      return <>
        <Botao testid={t('entregue')} ocupado={ocupado} onClick={() => void mover(e, 'entregue')}><Icone n="confirmar" className="h-4 w-4" />Entregue</Botao>
        <Botao testid={t('falhou')} ocupado={ocupado} perigo onClick={() => setFalha(e.id)}>Não entregue</Botao>
      </>;
    }
    if (e.status === 'nao_entregue') return <Botao testid={t('tentar')} ocupado={ocupado} sec onClick={() => void mover(e, 'pronto')}>Tentar de novo</Botao>;
    return null;
  };

  const cartao = (e: Entrega) => {
    const fim = colunaDe(e) === 'fim';
    const m = min(e.criadoEm, fim ? new Date(e.atualizadoEm).getTime() : agora);
    const tarde = !fim && m > SLA_MIN, quase = !fim && !tarde && m > SLA_MIN - 10;
    const exp = aberto === e.id, bt = acoes(e);
    const qtd = e.itens.reduce((a, i) => a + i.qtd, 0);
    return (
      <li key={e.id} data-testid={`pdv-entrega-${e.numero}`} data-status={e.status}
        className={`rounded-card border bg-white shadow-card ${tarde ? 'border-bad' : 'border-line'}`}>
        <button type="button" onClick={() => setAberto(exp ? null : e.id)} aria-expanded={exp} className="w-full space-y-1.5 p-3 text-left">
          <span className="flex items-center justify-between gap-2">
            <span className="whitespace-nowrap text-[15px] font-bold tabular-nums text-estrutura">{numeroEntrega(e.numero)}</span>
            <span className={`${CHIP} tabular-nums ${fim
              ? (e.status === 'entregue' ? 'bg-ok text-white' : e.status === 'nao_entregue' ? 'bg-bad text-white' : 'bg-fundo text-ink-soft')
              : tarde ? 'bg-bad text-white' : quase ? 'bg-warn text-white' : 'bg-fundo text-ink'}`}>
              <Icone n="relogio" className="h-3 w-3" />{fim ? `${FIM_TXT[e.status]} · ${m} min` : `${m} min${tarde ? ' · atrasado' : ''}`}
            </span>
          </span>
          <span className="flex flex-wrap gap-1">
            <span className={`${CHIP} bg-acao-100 text-acao-700`}><Icone n="loja" className="h-3 w-3" />Balcão</span>
            <span className={`${CHIP} bg-estrutura/10 text-estrutura`}>Entregador da loja</span>
            {e.itens.some((i) => i.adulto) && <span className={`${CHIP} bg-bad/10 text-bad`}>+18</span>}
          </span>
          <span className="block truncate text-sm font-semibold text-ink">{e.recebedor}</span>
          <span className="flex min-w-0 items-center gap-1 text-[12px] text-ink-soft">
            <Icone n="local" className="h-3 w-3 shrink-0" />
            <span className="truncate">{e.bairro} · {qtd.toLocaleString('pt-BR')} {qtd === 1 ? 'item' : 'itens'}</span>
            <strong className="ml-auto shrink-0 tabular-nums text-estrutura">{brl(e.vendaTotal + e.taxa)}</strong>
          </span>
          <span className="block text-[11.5px] font-semibold text-ok">
            Venda paga no caixa · {FORMA[e.vendaForma ?? ''] ?? e.vendaForma}
            {e.taxaModo === 'gratis' ? ' · entrega grátis' : e.taxaModo === 'agora' ? ` · taxa paga no caixa (${FORMA[e.taxaForma ?? '']})` : ''}
          </span>
          {e.valorCobrar > 0 && !e.acertadoEm && (
            <span className="block text-[11.5px] font-semibold text-warn" data-testid={`pdv-entrega-cobrar-${e.numero}`}>
              Cobrar {brl(e.valorCobrar)} na entrega ({FORMA[e.formaCobrar ?? '']}{e.trocoPara ? ` · troco p/ ${brl(e.trocoPara)}` : ''})
            </span>
          )}
          {e.acertadoEm && e.taxaModo === 'entrega' && (
            <span className="block text-[11.5px] font-semibold text-ok">Acerto de {brl(e.acertoValor ?? 0)} lançado no caixa</span>
          )}
          {e.status === 'em_rota' && e.entregador && (
            <span className="block text-[11.5px] text-ink-soft">
              Com <strong className="text-estrutura">{e.entregador.nome}</strong>{e.saiuEm ? ` desde ${horaMinuto(e.saiuEm)}` : ''}
            </span>
          )}
          {e.motivo && (e.status === 'nao_entregue' || e.status === 'recusado') && (
            <span className="block text-[11.5px] font-semibold text-bad">{e.motivo}</span>
          )}
        </button>
        {exp && (
          <div className="mx-3 mb-3 space-y-2 border-t border-fundo pt-2 text-[12px]">
            <p className="flex items-center gap-1.5"><Icone n="telefone" className="h-3.5 w-3.5 shrink-0 text-estrutura" /><span className="select-all tabular-nums">{fone(e.telefone)}</span></p>
            <p className="flex gap-1.5"><Icone n="local" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-estrutura" />
              <span>{e.rua} · {e.bairro}{e.complemento && ` · ${e.complemento}`}{e.referencia && <span className="block text-ink-soft">Ref.: {e.referencia}</span>}</span></p>
            <ul className="divide-y divide-fundo">
              {e.itens.map((i, k) => (
                <li key={k} className="flex justify-between gap-2 py-1"><span className="truncate">{i.qtd.toLocaleString('pt-BR')}× {i.nome}</span><span className="shrink-0 tabular-nums">{brl(i.qtd * i.preco)}</span></li>
              ))}
              <li className="flex justify-between gap-2 py-1 text-ink-soft"><span>Taxa de entrega</span><span className="tabular-nums">{brl(e.taxa)}</span></li>
            </ul>
            <ol className="space-y-0.5 text-[11.5px] text-ink-soft" data-testid={`pdv-entrega-eventos-${e.numero}`}>
              {e.eventos.map((ev, k) => <li key={k}><span className="font-semibold tabular-nums text-ink">{horaMinuto(ev.quando)}</span> · {ev.texto}{ev.por ? ` · ${ev.por}` : ''}</li>)}
            </ol>
            <button type="button" onClick={() => verRomaneio(e)} data-testid={`pdv-entrega-romaneio-${e.numero}`}
              className="w-full rounded-full border-[1.5px] border-line bg-white py-2 text-[12.5px] font-bold text-estrutura hover:border-estrutura">Ver romaneio</button>
          </div>
        )}
        {bt && <div className="flex flex-wrap gap-2 px-3 pb-3">{bt}</div>}
      </li>
    );
  };

  return (
    <div className="grid min-h-0 flex-1 auto-cols-[minmax(232px,1fr)] grid-flow-col gap-2.5 overflow-x-auto px-4 pb-4 sm:px-5" data-testid="pdv-delivery-quadro">
      {COLUNAS.map((c) => {
        const lista = entregas.filter((e) => colunaDe(e) === c.id)
          .sort((a, b) => c.id === 'fim' ? b.atualizadoEm.localeCompare(a.atualizadoEm) : a.criadoEm.localeCompare(b.criadoEm));
        return (
          <section key={c.id} aria-label={c.nome} data-testid={`pdv-delivery-col-${c.id}`}
            className="flex min-h-0 flex-col rounded-card border border-line bg-white/50">
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-2.5">
              <div className="min-w-0">
                <h3 className="text-[15px] font-extrabold leading-tight text-estrutura">{c.nome}</h3>
                <p className="truncate text-[11px] text-ink-soft">{c.sub}</p>
              </div>
              <span className="rounded-full bg-acao-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-acao-700">{lista.length}</span>
            </header>
            <ul className="flex-1 space-y-2 overflow-y-auto p-2">
              {lista.map(cartao)}
              {!lista.length && <li className="p-6 text-center text-[12px] text-ink-soft">Nenhum pedido aqui</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
