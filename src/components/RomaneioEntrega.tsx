'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { EMPRESA } from '@/lib/empresa';
import { brl, fone } from '@/lib/formatar';
import { horaMinuto } from '@/lib/dia';
import { Icone } from '@/components/Icone';
import type { Entrega } from '@/app/pdv/delivery-actions';

// Romaneio de entrega (protótipo pdv.html › Romaneio): vai impresso com o entregador.
// Mesmo esquema do comprovante: cópia presa no <body> (.area-impressao) é a única coisa que sai no papel.
// NÃO é documento fiscal: a venda de origem é identificada pelo nº interno, nunca por "NFC-e".

export const numeroEntrega = (n: number) => `D-${String(n).padStart(4, '0')}`;
const FORMA: Record<string, string> = { pix: 'PIX', cartao: 'Cartão', dinheiro: 'Dinheiro', credito: 'Crédito' };
const n2 = (v: number) => v.toFixed(2).replace('.', ',');

export function RomaneioEntrega({ e, fechar }: { e: Entrega; fechar: () => void }) {
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true"
      aria-label={`Romaneio ${numeroEntrega(e.numero)}`} data-testid="pdv-romaneio">
      <div className="absolute inset-0 bg-estrutura/60" onClick={fechar} />
      <div className="relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-banner bg-white shadow-soft sm:max-w-md sm:rounded-banner">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold leading-tight text-estrutura">Romaneio {numeroEntrega(e.numero)}</h2>
            <p className="text-[13px] text-ink-soft">
              Vai impresso com o entregador. {e.valorCobrar > 0 ? `Cobrar ${brl(e.valorCobrar)}.` : 'Nada a cobrar.'}
            </p>
          </div>
          <button onClick={fechar} aria-label="Fechar" className="p-1 text-ink-soft hover:text-estrutura"><Icone n="fechar" className="h-6 w-6" /></button>
        </div>
        <div className="flex-1 overflow-y-auto bg-fundo/60 p-5">
          <PapelRomaneio e={e} />
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-line p-4">
          <button onClick={fechar} data-testid="pdv-romaneio-fechar"
            className="rounded-full border-[1.5px] border-line bg-white py-3 font-bold text-estrutura hover:border-estrutura">Fechar</button>
          <button onClick={() => window.print()} data-testid="pdv-romaneio-imprimir"
            className="flex items-center justify-center gap-1.5 rounded-full bg-acao-600 py-3 font-bold text-white shadow-acao hover:bg-acao-700">
            <Icone n="impressora" />Imprimir
          </button>
        </div>
      </div>
      {montado && createPortal(<div className="area-impressao"><PapelRomaneio e={e} copia /></div>, document.body)}
    </div>
  );
}

function PapelRomaneio({ e, copia = false }: { e: Entrega; copia?: boolean }) {
  const Sep = () => <hr className="my-2 border-dashed border-black/40" />;
  const L = ({ k, v, b }: { k: string; v: string; b?: boolean }) =>
    <p className={`flex justify-between gap-2 ${b ? 'font-bold' : ''}`}><span>{k}</span><span className="tabular-nums">{v}</span></p>;
  const adulto = e.itens.some((i) => i.adulto);
  const totalPedido = e.vendaTotal + e.taxa;
  const venda = e.vendaId ? e.vendaId.replace(/-/g, '').slice(0, 8).toUpperCase() : '';
  return (
    <div className="papel-recibo mx-auto w-full max-w-[80mm] bg-white p-4 font-mono text-[11px] leading-snug text-black shadow-card"
      data-testid={copia ? undefined : 'pdv-romaneio-papel'}>
      <div className="flex flex-col items-center text-center">
        <Image src="/brand/logo-black.png" alt="ADEGA SB" width={120} height={48} className="h-auto w-[100px]" />
        <p className="mt-1 font-bold">{EMPRESA.fantasia}</p>
        <p>{EMPRESA.fone}</p>
      </div>
      <Sep />
      <p className="text-center text-[13px] font-bold">ROMANEIO DE ENTREGA · {numeroEntrega(e.numero)}</p>
      <p className="text-center">Venda nº {venda} · {horaMinuto(e.criadoEm)}</p>
      <p className="text-center">Entregar até {horaMinuto(e.prometidoAte)}</p>
      <p className="text-center">Entregador: {e.entregador?.nome ?? '____________'}</p>
      <p className="text-center text-[10px]">NÃO É DOCUMENTO FISCAL</p>
      <Sep />
      <p className="font-bold uppercase">{e.recebedor}</p>
      <p>Tel.: {fone(e.telefone)}</p>
      <p>{e.rua}</p>
      <p>{e.bairro}{e.complemento ? ` · ${e.complemento}` : ''}</p>
      {e.referencia && <p>Ref.: {e.referencia}</p>}
      <Sep />
      {e.itens.map((i, k) => (
        <p key={k} className="flex justify-between gap-2">
          <span>{i.qtd.toLocaleString('pt-BR')} x {i.nome}</span><span className="shrink-0 tabular-nums">{n2(i.qtd * i.preco)}</span>
        </p>
      ))}
      <Sep />
      <L k="Itens (pago no caixa) R$" v={n2(e.vendaTotal)} />
      <L k="Taxa de entrega R$" v={e.taxaModo === 'gratis' ? 'grátis' : n2(e.taxa)} />
      <L k="Total do pedido R$" v={n2(totalPedido)} b />
      <div className="mt-2 border-2 border-black p-1.5 text-center text-[12px] font-bold" data-testid={copia ? undefined : 'pdv-romaneio-cobrar'}>
        {e.valorCobrar > 0 ? (
          <>
            COBRAR NA ENTREGA: R$ {n2(e.valorCobrar)}<br />
            {(FORMA[e.formaCobrar ?? ''] ?? '').toUpperCase()}
            {e.formaCobrar === 'dinheiro' && e.trocoPara ? ` · TROCO P/ ${n2(e.trocoPara)} (LEVAR ${n2(e.trocoPara - e.valorCobrar)})` : ''}
            {e.formaCobrar === 'cartao' ? ' · LEVAR MAQUININHA' : ''}
          </>
        ) : 'PAGO · NADA A COBRAR'}
      </div>
      {adulto && <p className="mt-2 text-center font-bold">BEBIDA ALCOÓLICA: CONFERIR DOCUMENTO. NÃO ENTREGAR A MENORES DE 18 ANOS.</p>}
      <Sep />
      <p className="mt-3">Recebido por: ______________________</p>
      <p className="mt-2">Documento: _________ Hora: _______</p>
    </div>
  );
}
