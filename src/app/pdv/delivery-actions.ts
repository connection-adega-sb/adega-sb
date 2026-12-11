'use server';
import { z } from 'zod';
import { exigirSessao } from '@/lib/sessao';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { inicioDoDia } from '@/lib/dia';

// Delivery do balcão (0013 · modulo-pdv.md DL-02…DL-06, DL-08…DL-12).
// Toda regra fica no banco (entrega_criar / entrega_mover): taxa lida do bairro, transições válidas,
// acerto só com o caixa do PRÓPRIO operador aberto. Aqui só se valida o formato e se acha a sessão do operador.

const UUID = z.string().uuid();
const PAPEIS = ['master', 'gerente', 'caixa'] as const;
const PAPEIS_CADASTRO = ['master', 'gerente'] as const;

export type Bairro = { id: string; nome: string; taxa: number; ativo: boolean };
export type Entregador = { id: string; nome: string; telefone: string | null; ativo: boolean };
export type StatusEntrega = 'novo' | 'separacao' | 'pronto' | 'em_rota' | 'entregue' | 'nao_entregue' | 'recusado';
export type Entrega = {
  id: string; numero: number; status: StatusEntrega; origem: string; modalidade: string;
  recebedor: string; telefone: string; bairro: string; rua: string; complemento: string | null; referencia: string | null;
  taxa: number; taxaModo: 'entrega' | 'agora' | 'gratis'; taxaForma: string | null; trocoPara: number | null;
  valorCobrar: number; formaCobrar: string | null;
  entregador: { id: string; nome: string } | null; motivo: string | null;
  criadoEm: string; prometidoAte: string; saiuEm: string | null; atualizadoEm: string;
  acertoValor: number | null; acertoForma: string | null; acertadoEm: string | null;
  vendaId: string | null; vendaTotal: number; vendaForma: string | null;
  itens: { nome: string; qtd: number; preco: number; adulto: boolean }[];
  eventos: { texto: string; quando: string; por: string }[];
};

// sessão de caixa ABERTA do próprio operador (o banco confere de novo: s.operador_id = p_usuario)
async function minhaSessao(usuario: string): Promise<string | null> {
  const { data } = await supabaseAdmin().from('caixa_sessoes')
    .select('id').eq('operador_id', usuario).eq('status', 'aberta')
    .order('aberta_em', { ascending: false }).limit(1).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

// ---------------------------------------------------------------- cadastros (bairros e entregadores)
export async function listarCadastrosDelivery(): Promise<{ bairros: Bairro[]; entregadores: Entregador[] }> {
  const s = await exigirSessao([...PAPEIS]);
  const sb = supabaseAdmin();
  const [{ data: bs }, { data: es }] = await Promise.all([
    sb.from('bairros').select('id, nome, taxa, ativo').eq('tenant_id', s.tenantId).order('nome'),
    sb.from('entregadores').select('id, nome, telefone, ativo').eq('tenant_id', s.tenantId).order('nome'),
  ]);
  return {
    bairros: (bs ?? []).map((b) => ({ id: b.id, nome: b.nome, taxa: Number(b.taxa), ativo: b.ativo })),
    entregadores: (es ?? []).map((e) => ({ id: e.id, nome: e.nome, telefone: e.telefone, ativo: e.ativo })),
  };
}

const BairroForm = z.object({
  id: UUID.nullable().default(null),
  nome: z.string().trim().min(1, 'Informe o nome do bairro.').max(80),
  taxa: z.coerce.number({ message: 'Informe a taxa.' }).min(0, 'A taxa não pode ser negativa.').max(999),
  ativo: z.boolean().default(true),
});

export async function salvarBairro(dados: z.input<typeof BairroForm>): Promise<{ erro?: string; id?: string }> {
  const s = await exigirSessao([...PAPEIS_CADASTRO]);
  const p = BairroForm.safeParse(dados);
  if (!p.success) return { erro: p.error.issues[0].message };
  const { data, error } = await supabaseAdmin().rpc('bairro_salvar', {
    p_usuario: s.id, p_id: p.data.id, p_nome: p.data.nome, p_taxa: p.data.taxa, p_ativo: p.data.ativo,
  });
  if (error) return { erro: error.message };
  return { id: data as string };
}

const EntregadorForm = z.object({
  id: UUID.nullable().default(null),
  nome: z.string().trim().min(1, 'Informe o nome do entregador.').max(80),
  telefone: z.string().trim().max(20).nullable().default(null),
  ativo: z.boolean().default(true),
});

export async function salvarEntregador(dados: z.input<typeof EntregadorForm>): Promise<{ erro?: string; id?: string }> {
  const s = await exigirSessao([...PAPEIS_CADASTRO]);
  const p = EntregadorForm.safeParse(dados);
  if (!p.success) return { erro: p.error.issues[0].message };
  const { data, error } = await supabaseAdmin().rpc('entregador_salvar', {
    p_usuario: s.id, p_id: p.data.id, p_nome: p.data.nome, p_telefone: p.data.telefone || null, p_ativo: p.data.ativo,
  });
  if (error) return { erro: error.message };
  return { id: data as string };
}

// ---------------------------------------------------------------- quadro (F9 › Delivery)
// Tudo que ainda está andando + o que terminou hoje (dia de São Paulo).
export async function listarEntregas(): Promise<Entrega[]> {
  const s = await exigirSessao([...PAPEIS]);
  const sb = supabaseAdmin();
  const campos = 'id, numero, status, origem, modalidade, recebedor, telefone, bairro_nome, rua, complemento, referencia, ' +
    'taxa, taxa_modo, taxa_forma, troco_para, valor_cobrar, forma_cobrar, entregador_id, motivo, criado_em, prometido_ate, ' +
    'saiu_em, atualizado_em, acerto_valor, acerto_forma, acertado_em, venda_id, entregadores(nome), vendas(total, forma_pagamento)';
  const [{ data: andando }, { data: hoje }] = await Promise.all([
    sb.from('entregas').select(campos).eq('tenant_id', s.tenantId)
      .in('status', ['novo', 'separacao', 'pronto', 'em_rota', 'nao_entregue']).order('criado_em').limit(200),
    sb.from('entregas').select(campos).eq('tenant_id', s.tenantId)
      .in('status', ['entregue', 'recusado']).gte('atualizado_em', inicioDoDia()).order('atualizado_em', { ascending: false }).limit(200),
  ]);
  type Linha = Record<string, unknown>;
  const linhas = [...((andando ?? []) as unknown as Linha[]), ...((hoje ?? []) as unknown as Linha[])];
  if (!linhas.length) return [];

  const idsEntrega = linhas.map((l) => l.id as string);
  const idsVenda = linhas.map((l) => l.venda_id as string | null).filter((v): v is string => !!v);
  const [{ data: itens }, { data: evs }] = await Promise.all([
    idsVenda.length
      ? sb.from('venda_itens').select('venda_id, quantidade, preco_unit, produtos(nome, adulto)').in('venda_id', idsVenda)
      : Promise.resolve({ data: [] as Linha[] }),
    sb.from('entrega_eventos').select('entrega_id, texto, criado_em, profiles(nome)').in('entrega_id', idsEntrega).order('criado_em'),
  ]);
  const itensPor = new Map<string, Entrega['itens']>();
  for (const i of (itens ?? []) as Linha[]) {
    const prod = i.produtos as { nome: string; adulto: boolean } | null;
    const l = itensPor.get(i.venda_id as string) ?? [];
    l.push({ nome: prod?.nome ?? '?', qtd: Number(i.quantidade), preco: Number(i.preco_unit), adulto: !!prod?.adulto });
    itensPor.set(i.venda_id as string, l);
  }
  const evPor = new Map<string, Entrega['eventos']>();
  for (const e of (evs ?? []) as Linha[]) {
    const l = evPor.get(e.entrega_id as string) ?? [];
    l.push({ texto: e.texto as string, quando: e.criado_em as string, por: (e.profiles as { nome: string } | null)?.nome ?? '' });
    evPor.set(e.entrega_id as string, l);
  }
  const num = (x: unknown) => (x === null || x === undefined ? null : Number(x));
  return linhas.map((l) => {
    const venda = l.vendas as { total: number; forma_pagamento: string } | null;
    const ent = l.entregadores as { nome: string } | null;
    return {
      id: l.id as string, numero: Number(l.numero), status: l.status as StatusEntrega,
      origem: l.origem as string, modalidade: l.modalidade as string,
      recebedor: l.recebedor as string, telefone: l.telefone as string, bairro: l.bairro_nome as string,
      rua: l.rua as string, complemento: (l.complemento as string | null) ?? null, referencia: (l.referencia as string | null) ?? null,
      taxa: Number(l.taxa), taxaModo: l.taxa_modo as Entrega['taxaModo'], taxaForma: (l.taxa_forma as string | null) ?? null,
      trocoPara: num(l.troco_para), valorCobrar: Number(l.valor_cobrar), formaCobrar: (l.forma_cobrar as string | null) ?? null,
      entregador: l.entregador_id && ent ? { id: l.entregador_id as string, nome: ent.nome } : null,
      motivo: (l.motivo as string | null) ?? null,
      criadoEm: l.criado_em as string, prometidoAte: l.prometido_ate as string, saiuEm: (l.saiu_em as string | null) ?? null,
      atualizadoEm: l.atualizado_em as string,
      acertoValor: num(l.acerto_valor), acertoForma: (l.acerto_forma as string | null) ?? null, acertadoEm: (l.acertado_em as string | null) ?? null,
      vendaId: (l.venda_id as string | null) ?? null, vendaTotal: Number(venda?.total ?? 0), vendaForma: venda?.forma_pagamento ?? null,
      itens: l.venda_id ? itensPor.get(l.venda_id as string) ?? [] : [],
      eventos: evPor.get(l.id as string) ?? [],
    };
  });
}

// ---------------------------------------------------------------- enviar venda de balcão por delivery (DL-03/04/05)
const Envio = z.object({
  vendaId: UUID,
  recebedor: z.string().trim().max(80),
  telefone: z.string().max(20),
  bairroId: UUID.nullable(),
  rua: z.string().trim().max(160),
  complemento: z.string().trim().max(80).default(''),
  referencia: z.string().trim().max(160).default(''),
  taxaModo: z.enum(['entrega', 'agora', 'gratis']),
  taxaForma: z.enum(['pix', 'cartao', 'dinheiro']).nullable().default(null),
  trocoPara: z.coerce.number().positive().max(10000).nullable().default(null),
});

export async function enviarPorDelivery(dados: z.input<typeof Envio>): Promise<{ erro?: string; entregaId?: string }> {
  const s = await exigirSessao([...PAPEIS]);
  const p = Envio.safeParse(dados);
  if (!p.success) return { erro: p.error.issues[0].message };
  const sessao = p.data.taxaModo === 'agora' ? await minhaSessao(s.id) : null;
  const { data, error } = await supabaseAdmin().rpc('entrega_criar', {
    p_usuario: s.id, p_venda: p.data.vendaId, p_recebedor: p.data.recebedor, p_telefone: p.data.telefone,
    p_bairro: p.data.bairroId, p_rua: p.data.rua, p_complemento: p.data.complemento || null, p_referencia: p.data.referencia || null,
    p_taxa_modo: p.data.taxaModo, p_taxa_forma: p.data.taxaModo === 'gratis' ? null : p.data.taxaForma,
    p_troco_para: p.data.taxaModo === 'entrega' && p.data.taxaForma === 'dinheiro' ? p.data.trocoPara : null,
    p_sessao: sessao,
  });
  if (error) return { erro: error.message };
  return { entregaId: data as string };
}

// ---------------------------------------------------------------- mover no quadro (DL-08/10/11)
const Mover = z.object({
  entregaId: UUID,
  status: z.enum(['separacao', 'pronto', 'em_rota', 'entregue', 'nao_entregue', 'recusado']),
  entregadorId: UUID.nullable().default(null),
  motivo: z.string().trim().max(160).nullable().default(null),
  codigo: z.string().trim().max(40).nullable().default(null),
});

export async function moverEntrega(dados: z.input<typeof Mover>): Promise<{ erro?: string }> {
  const s = await exigirSessao([...PAPEIS]);
  const p = Mover.safeParse(dados);
  if (!p.success) return { erro: p.error.issues[0].message };
  const sessao = p.data.status === 'entregue' ? await minhaSessao(s.id) : null;
  const { error } = await supabaseAdmin().rpc('entrega_mover', {
    p_usuario: s.id, p_entrega: p.data.entregaId, p_status: p.data.status,
    p_entregador: p.data.entregadorId, p_motivo: p.data.motivo, p_codigo: p.data.codigo, p_sessao: sessao,
  });
  if (error) return { erro: error.message };
  return {};
}
