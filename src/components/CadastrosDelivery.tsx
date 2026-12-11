'use client';
import { useState } from 'react';
import { salvarBairro, salvarEntregador, type Bairro, type Entregador } from '@/app/pdv/delivery-actions';
import { brl, fone } from '@/lib/formatar';

// Bairros (taxa) e entregadores da loja (0013 · DL-04). Só master/gerente gravam (o servidor confere).
// Sem apagar: desativa (a entrega antiga guarda o nome e a taxa do bairro na hora em que foi criada).

const CAMPO = 'rounded-full border border-line bg-white px-3.5 py-2 text-[13.5px] text-ink focus:border-estrutura focus:outline-none';
const LBL = 'block text-[11px] font-bold uppercase tracking-wide text-ink-soft';

export function CadastrosDelivery({ bairros, entregadores, podeEditar, mudou }: {
  bairros: Bairro[]; entregadores: Entregador[]; podeEditar: boolean; mudou: () => void;
}) {
  const [b, setB] = useState({ nome: '', taxa: '' });
  const [g, setG] = useState({ nome: '', fone: '' });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const rodar = async (fn: () => Promise<{ erro?: string }>, limpar: () => void) => {
    if (ocupado) return;
    setOcupado(true); setErro('');
    const r = await fn();
    setOcupado(false);
    if (r.erro) { setErro(r.erro); return; }
    limpar(); mudou();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="pdv-delivery-cadastros">
      {!podeEditar && (
        <p className="rounded-card border border-line bg-white p-3 text-[13px] text-ink-soft lg:col-span-2">
          Só o gerente cadastra bairros, taxas e entregadores. Aqui você só consulta.
        </p>
      )}
      {erro && <p role="alert" className="text-[13px] font-semibold text-bad lg:col-span-2" data-testid="pdv-delivery-cad-erro">{erro}</p>}

      <section className="overflow-hidden rounded-card border border-line bg-white shadow-card">
        <header className="border-b border-line bg-fundo/70 px-4 py-2.5">
          <h3 className="text-[15px] font-extrabold text-estrutura">Bairros atendidos</h3>
          <p className="text-[12px] text-ink-soft">O bairro define a taxa de entrega.</p>
        </header>
        {podeEditar && (
          <form className="flex flex-wrap items-end gap-2 border-b border-line px-4 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!b.taxa.trim()) { setErro('Informe a taxa do bairro (0 para grátis).'); return; }
              void rodar(() => salvarBairro({ nome: b.nome, taxa: Number(b.taxa.replace(',', '.')) }), () => setB({ nome: '', taxa: '' }));
            }}>
            <label className="min-w-0 flex-1"><span className={LBL}>Bairro</span>
              <input className={`${CAMPO} w-full`} value={b.nome} onChange={(e) => setB({ ...b, nome: e.target.value })}
                placeholder="Jardim Silvinia" data-testid="pdv-bairro-nome" /></label>
            <label><span className={LBL}>Taxa (R$)</span>
              <input className={`${CAMPO} w-24 text-right tabular-nums`} inputMode="decimal" value={b.taxa}
                onChange={(e) => setB({ ...b, taxa: e.target.value })} placeholder="5,00" data-testid="pdv-bairro-taxa" /></label>
            <button type="submit" disabled={ocupado} data-testid="pdv-bairro-salvar"
              className="rounded-full bg-acao-600 px-4 py-2 text-[13px] font-bold text-white shadow-acao hover:bg-acao-700 disabled:opacity-60">Adicionar</button>
          </form>
        )}
        <ul className="max-h-72 divide-y divide-fundo overflow-y-auto">
          {bairros.map((x) => (
            <li key={x.id} className={`flex items-center gap-3 px-4 py-2.5 text-[13.5px] ${x.ativo ? '' : 'opacity-50'}`} data-testid={`pdv-bairro-${x.id}`}>
              <span className="min-w-0 flex-1 truncate font-semibold text-ink">{x.nome}</span>
              <span className="tabular-nums text-estrutura">{brl(x.taxa)}</span>
              {podeEditar && (
                <button type="button" disabled={ocupado}
                  onClick={() => void rodar(() => salvarBairro({ id: x.id, nome: x.nome, taxa: x.taxa, ativo: !x.ativo }), () => {})}
                  className="rounded-full border border-line px-3 py-1 text-[12px] font-bold text-ink-soft hover:border-estrutura hover:text-estrutura">
                  {x.ativo ? 'Desativar' : 'Reativar'}
                </button>
              )}
            </li>
          ))}
          {!bairros.length && <li className="p-6 text-center text-[13px] text-ink-soft">Nenhum bairro cadastrado.</li>}
        </ul>
      </section>

      <section className="overflow-hidden rounded-card border border-line bg-white shadow-card">
        <header className="border-b border-line bg-fundo/70 px-4 py-2.5">
          <h3 className="text-[15px] font-extrabold text-estrutura">Entregadores</h3>
          <p className="text-[12px] text-ink-soft">Quem leva o pedido. Escolhido no “Saiu para entrega”.</p>
        </header>
        {podeEditar && (
          <form className="flex flex-wrap items-end gap-2 border-b border-line px-4 py-3"
            onSubmit={(e) => { e.preventDefault(); void rodar(() => salvarEntregador({ nome: g.nome, telefone: g.fone.replace(/\D/g, '') || null }), () => setG({ nome: '', fone: '' })); }}>
            <label className="min-w-0 flex-1"><span className={LBL}>Nome</span>
              <input className={`${CAMPO} w-full`} value={g.nome} onChange={(e) => setG({ ...g, nome: e.target.value })}
                placeholder="Nome do entregador" data-testid="pdv-entregador-nome" /></label>
            <label><span className={LBL}>Telefone</span>
              <input className={`${CAMPO} w-36 tabular-nums`} inputMode="tel" value={g.fone}
                onChange={(e) => setG({ ...g, fone: e.target.value })} placeholder="(11) 90000-0000" data-testid="pdv-entregador-fone" /></label>
            <button type="submit" disabled={ocupado} data-testid="pdv-entregador-salvar"
              className="rounded-full bg-acao-600 px-4 py-2 text-[13px] font-bold text-white shadow-acao hover:bg-acao-700 disabled:opacity-60">Adicionar</button>
          </form>
        )}
        <ul className="max-h-72 divide-y divide-fundo overflow-y-auto">
          {entregadores.map((x) => (
            <li key={x.id} className={`flex items-center gap-3 px-4 py-2.5 text-[13.5px] ${x.ativo ? '' : 'opacity-50'}`} data-testid={`pdv-entregador-${x.id}`}>
              <span className="min-w-0 flex-1 truncate font-semibold text-ink">{x.nome}</span>
              <span className="tabular-nums text-ink-soft">{fone(x.telefone) || '—'}</span>
              {podeEditar && (
                <button type="button" disabled={ocupado}
                  onClick={() => void rodar(() => salvarEntregador({ id: x.id, nome: x.nome, telefone: x.telefone, ativo: !x.ativo }), () => {})}
                  className="rounded-full border border-line px-3 py-1 text-[12px] font-bold text-ink-soft hover:border-estrutura hover:text-estrutura">
                  {x.ativo ? 'Desativar' : 'Reativar'}
                </button>
              )}
            </li>
          ))}
          {!entregadores.length && <li className="p-6 text-center text-[13px] text-ink-soft">Nenhum entregador cadastrado.</li>}
        </ul>
      </section>
    </div>
  );
}
