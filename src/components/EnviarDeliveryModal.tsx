'use client';
import { useState } from 'react';
import { enviarPorDelivery, type Bairro } from '@/app/pdv/delivery-actions';
import type { VendaDia } from '@/app/pdv/actions';
import { brl } from '@/lib/formatar';
import { Icone } from '@/components/Icone';

// Balcão → delivery (protótipo pdv.html › EnviarDelivery · modulo-pdv.md DL-03/04/05).
// A taxa vem do BAIRRO cadastrado (o servidor lê de novo; o valor da tela é só exibição).

const FORMA: Record<string, string> = { pix: 'PIX', cartao: 'Cartão', dinheiro: 'Dinheiro', credito: 'Crédito' };
const CAMPO = 'w-full rounded-full border border-line bg-white px-4 py-2.5 text-[14px] text-ink focus:border-estrutura focus:outline-none';
const LBL = 'mb-1 block text-[11px] font-bold uppercase tracking-wide text-ink-soft';

const mascaraFone = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 11);
  return d.length <= 10
    ? d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2')
    : d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
};

type Modo = 'entrega' | 'agora' | 'gratis';
type FormaTaxa = 'dinheiro' | 'pix' | 'cartao';

function Pilulas<T extends string>({ rotulo, valor, set, opcoes, prefixo }: {
  rotulo: string; valor: T; set: (v: T) => void; opcoes: [T, string][]; prefixo: string;
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="flex flex-wrap gap-1.5">
      {opcoes.map(([k, l]) => (
        <button key={k} type="button" role="radio" aria-checked={valor === k} onClick={() => set(k)}
          data-testid={`${prefixo}-${k}`}
          className={`rounded-full border px-3.5 py-2 text-[13px] ${valor === k
            ? 'border-estrutura bg-estrutura font-bold text-white'
            : 'border-line bg-white font-semibold text-ink-soft hover:border-estrutura hover:text-estrutura'}`}>{l}</button>
      ))}
    </div>
  );
}

export function EnviarDeliveryModal({ venda, bairros, meuCaixaAberto, cancelar, criado }: {
  venda: VendaDia; bairros: Bairro[]; meuCaixaAberto: boolean;
  cancelar: () => void; criado: (entregaId: string, mexeuNoCaixa: boolean) => void;
}) {
  const [f, setF] = useState({
    nome: venda.cliente?.nome ?? '', fone: venda.cliente?.telefone ? mascaraFone(venda.cliente.telefone) : '',
    bairroId: '', rua: '', compl: '', ref: '', modo: 'entrega' as Modo, forma: 'dinheiro' as FormaTaxa, troco: '',
  });
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const up = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setErro(''); };

  const ativos = bairros.filter((b) => b.ativo);
  const bairro = ativos.find((b) => b.id === f.bairroId);
  const taxa = f.modo === 'gratis' ? 0 : bairro?.taxa ?? 0;
  const cobrar = f.modo === 'entrega' ? taxa : 0;
  const adulto = venda.itens.some((i) => i.adulto);   // o romaneio leva o aviso +18 ao entregador

  const ok = async () => {
    if (salvando) return;
    // mesmas mensagens da entrega_criar (o servidor confere tudo de novo)
    if (!f.nome.trim()) return setErro('Informe o nome de quem recebe.');
    if (f.fone.replace(/\D/g, '').length < 10) return setErro('Informe o telefone com DDD.');
    if (!f.rua.trim()) return setErro('Informe a rua e o número.');
    if (!bairro) return setErro('Escolha o bairro: ele define a taxa de entrega.');
    if (f.modo === 'agora' && taxa > 0 && !meuCaixaAberto) return setErro('Abra o seu caixa para cobrar a taxa agora.');
    const troco = f.modo === 'entrega' && f.forma === 'dinheiro' && f.troco.trim() !== '' ? Number(f.troco.replace(',', '.')) : null;
    if (troco !== null && (!Number.isFinite(troco) || troco < cobrar)) return setErro(`O troco deve ser para um valor igual ou maior que a taxa (${brl(cobrar)}).`);
    setSalvando(true);
    const r = await enviarPorDelivery({
      vendaId: venda.id, recebedor: f.nome, telefone: f.fone.replace(/\D/g, ''), bairroId: bairro.id,
      rua: f.rua, complemento: f.compl, referencia: f.ref, taxaModo: f.modo,
      taxaForma: f.modo === 'gratis' ? null : f.forma, trocoPara: troco,
    });
    setSalvando(false);
    if (r.erro || !r.entregaId) return setErro(r.erro ?? 'Não foi possível criar a entrega.');
    criado(r.entregaId, f.modo === 'agora' && f.forma === 'dinheiro' && taxa > 0);
  };

  const qtd = venda.itens.reduce((a, i) => a + i.qtd, 0);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true"
      aria-label="Enviar por delivery" data-testid="pdv-delivery-enviar">
      <div className="absolute inset-0 bg-estrutura/60" onClick={cancelar} />
      <form onSubmit={(e) => { e.preventDefault(); void ok(); }}
        className="relative max-h-[94dvh] w-full space-y-4 overflow-y-auto rounded-t-banner bg-white p-5 shadow-soft sm:max-w-lg sm:rounded-banner">
        <div>
          <h2 className="text-xl font-extrabold leading-tight text-estrutura">Enviar por delivery</h2>
          <p className="text-[13px] tabular-nums text-ink-soft">
            {venda.hora} · {qtd.toLocaleString('pt-BR')} {qtd === 1 ? 'item' : 'itens'} · {brl(venda.total)} pago no {FORMA[venda.forma] ?? venda.forma}
          </p>
          {adulto && <p className="mt-1 text-xs font-bold text-bad">Contém bebida alcoólica: o entregador confere o documento.</p>}
        </div>

        {ativos.length === 0 && (
          <p className="rounded-card border border-warn/40 bg-warn/10 p-3 text-[13px] font-semibold text-warn" data-testid="pdv-delivery-sem-bairro">
            Nenhum bairro cadastrado. O gerente cadastra os bairros e as taxas em “Bairros e entregadores”.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2"><span className={LBL}>Quem recebe</span>
            <input autoFocus autoComplete="off" className={CAMPO} value={f.nome} onChange={(e) => up({ nome: e.target.value })}
              placeholder="Nome do cliente" data-testid="pdv-delivery-nome" /></label>
          <label><span className={LBL}>Telefone / WhatsApp</span>
            <input inputMode="tel" autoComplete="off" className={`${CAMPO} tabular-nums`} value={f.fone}
              onChange={(e) => up({ fone: mascaraFone(e.target.value) })} placeholder="(11) 90000-0000" data-testid="pdv-delivery-fone" /></label>
          <label><span className={LBL}>Bairro (taxa)</span>
            <select className={CAMPO} value={f.bairroId} onChange={(e) => up({ bairroId: e.target.value })} data-testid="pdv-delivery-bairro">
              <option value="">Escolha</option>
              {ativos.map((b) => <option key={b.id} value={b.id}>{b.nome} · {brl(b.taxa)}</option>)}
            </select></label>
          <label className="col-span-2"><span className={LBL}>Rua e número</span>
            <input autoComplete="off" className={CAMPO} value={f.rua} onChange={(e) => up({ rua: e.target.value })}
              placeholder="Rua, número" data-testid="pdv-delivery-rua" /></label>
          <label><span className={LBL}>Complemento</span>
            <input autoComplete="off" className={CAMPO} value={f.compl} onChange={(e) => up({ compl: e.target.value })} placeholder="Apto, bloco, casa" /></label>
          <label><span className={LBL}>Referência</span>
            <input autoComplete="off" className={CAMPO} value={f.ref} onChange={(e) => up({ ref: e.target.value })} placeholder="Perto de..." /></label>
        </div>

        <div className="space-y-2">
          <span className={LBL}>Taxa de entrega{bairro ? ` · ${brl(bairro.taxa)}` : ''}</span>
          <Pilulas<Modo> rotulo="Como cobrar a taxa" valor={f.modo} set={(k) => up({ modo: k })} prefixo="pdv-delivery-modo"
            opcoes={[['entrega', 'Cobrar na entrega'], ['agora', 'Cobrar agora no caixa'], ['gratis', 'Entrega grátis']]} />
          {f.modo !== 'gratis' && (
            <Pilulas<FormaTaxa> rotulo="Forma da taxa" valor={f.forma} set={(k) => up({ forma: k })} prefixo="pdv-delivery-forma"
              opcoes={[['dinheiro', 'Dinheiro'], ['pix', 'PIX'], ['cartao', 'Cartão']]} />
          )}
          {f.modo === 'entrega' && f.forma === 'dinheiro' && (
            <div className="flex items-center justify-between pt-1 text-sm text-ink-soft">
              <label htmlFor="pdv-delivery-troco">Troco para</label>
              <span className="flex items-center gap-2">
                {f.troco !== '' && Number(f.troco.replace(',', '.')) >= cobrar && cobrar > 0 && (
                  <span className="font-bold tabular-nums text-ok">Levar {brl(Number(f.troco.replace(',', '.')) - cobrar)}</span>
                )}
                <input id="pdv-delivery-troco" inputMode="decimal" value={f.troco} onChange={(e) => up({ troco: e.target.value })}
                  placeholder="Sem troco" data-testid="pdv-delivery-troco"
                  className="w-28 rounded-full border border-line bg-white px-3 py-1.5 text-right text-[13px] tabular-nums text-ink" />
              </span>
            </div>
          )}
          {f.modo === 'agora' && <p className="text-[12px] text-ink-soft">A taxa entra no seu caixa agora, com a forma escolhida.</p>}
          {f.modo === 'entrega' && <p className="text-[12px] font-semibold text-warn">A taxa entra no caixa quando a entrega for confirmada.</p>}
        </div>

        <div className="space-y-1 rounded-card bg-fundo/60 p-3 text-sm tabular-nums">
          <p className="flex justify-between text-ink-soft"><span>Venda (já paga)</span><span>{brl(venda.total)}</span></p>
          <p className="flex justify-between text-ink-soft">
            <span>Taxa de entrega{bairro ? ` · ${bairro.nome}` : ''}</span><span>{bairro ? (taxa ? brl(taxa) : 'grátis') : '—'}</span>
          </p>
          <p className="flex justify-between border-t border-line pt-1 font-bold text-estrutura">
            <span>A cobrar na entrega</span><span className="text-lg" data-testid="pdv-delivery-cobrar">{brl(cobrar)}</span>
          </p>
        </div>

        {erro && <p role="alert" className="px-1 text-[12.5px] font-semibold text-bad" data-testid="pdv-delivery-erro">{erro}</p>}

        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button type="button" onClick={cancelar}
            className="rounded-full border-[1.5px] border-line bg-white px-5 py-3 text-[13.5px] font-bold text-estrutura hover:border-estrutura">Voltar</button>
          <button type="submit" disabled={salvando} data-testid="pdv-delivery-criar"
            className="flex items-center justify-center gap-1.5 rounded-full bg-acao-600 py-3 font-bold text-white shadow-acao hover:bg-acao-700 disabled:opacity-60">
            <Icone n="caminhao" />{salvando ? 'Criando…' : 'Criar entrega e romaneio'}
          </button>
        </div>
      </form>
    </div>
  );
}
