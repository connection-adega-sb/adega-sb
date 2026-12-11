// E2E funcional do PDV (leitor + comanda ao vivo) — DIFERENTE do gate acesso-gate:
// roda contra o STAGING de verdade (login real, venda real, baixa real de estoque).
// Uso: npm run build && npm run e2e:pdv   (fora do CI: precisa do .env.local com chaves reais)
// Cria/atualiza o usuário de teste caixa.e2e@adega-sb.invalid (senha nova a cada execução)
// e exige o seed 0003 aplicado (28 produtos + Caixa #01 na loja).
const { spawn, execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');

const RAIZ = path.join(__dirname, '..');
const PORTA = 3103;
const BASE = `http://127.0.0.1:${PORTA}`;
const EMAIL = 'caixa.e2e@adega-sb.invalid';
const NOME = 'Caixa E2E';
const SENHA = 'Ad' + randomBytes(8).toString('hex') + '!7q'; // troca a cada execução (staging only)
let ok = 0, falha = 0;

const check = async (id, nome, fn) => {
  try { const r = await fn(); if (r === false) throw new Error('falso'); ok++; console.log('PASS', id, nome); }
  catch (e) { falha++; console.log('FAIL', id, nome, '—', String(e.message).split('\n')[0]); }
};

// ---------------------------------------------------------------- env (.env.local do staging)
function carregarEnv() {
  const env = { ...process.env };
  const arq = path.join(RAIZ, '.env.local');
  if (fs.existsSync(arq)) {
    for (const l of fs.readFileSync(arq, 'utf8').split(/\r?\n/)) {
      const m = l.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/);
      if (m && !(m[1] in env)) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return env;
}
const env = carregarEnv();
for (const k of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY']) {
  if (!env[k]) { console.error(`Falta ${k}: rode esta suíte no staging com .env.local completo.`); process.exit(1); }
}

// ---------------------------------------------------------------- banco (admin)
const adm = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

// 0012: liga/desliga a trava de estoque negativo da empresa (tenants.config.estoque.permitir_negativo)
async function travaNegativo(ligar) {
  const { data: t, error } = await adm.from('tenants').select('id, config').eq('cnpj', '43.466.024/0001-43').single();
  if (error) throw new Error('tenant para a trava de estoque: ' + error.message);
  const cfg = { ...(t.config || {}) };
  const est = { ...(cfg.estoque || {}) };
  if (ligar) est.permitir_negativo = false; else delete est.permitir_negativo;
  cfg.estoque = est;
  const { error: eu } = await adm.from('tenants').update({ config: cfg }).eq('id', t.id);
  if (eu) throw new Error('não consegui mudar a trava de estoque: ' + eu.message);
}

async function garantirUsuario() {
  const { data: t, error: et } = await adm.from('tenants').select('id').eq('cnpj', '43.466.024/0001-43').single();
  if (et) throw new Error('tenant ADEGA SB não encontrado (0001 aplicada?): ' + et.message);
  const { data: loja, error: el } = await adm.from('locais').select('id').eq('tenant_id', t.id).eq('codigo', 'loja').single();
  if (el || !loja) throw new Error("local 'loja' não encontrado");

  let usuarios = [], pagina = 1;
  for (;;) {
    const { data, error } = await adm.auth.admin.listUsers({ page: pagina, perPage: 200 });
    if (error) throw error;
    usuarios = usuarios.concat(data.users);
    if (data.users.length < 200 || pagina > 10) break;
    pagina++;
  }
  const existe = usuarios.find((u) => (u.email ?? '').toLowerCase() === EMAIL);
  let uid;
  if (existe) {
    const { error: eUp } = await adm.auth.admin.updateUserById(existe.id, { password: SENHA, email_confirm: true });
    if (eUp) throw eUp;
    uid = existe.id;
  } else {
    const { data: novo, error: eCriar } = await adm.auth.admin.createUser({ email: EMAIL, password: SENHA, email_confirm: true });
    if (eCriar) throw eCriar;
    uid = novo.user.id;
  }
  const { error: ePerfil } = await adm.from('profiles').upsert(
    { id: uid, tenant_id: t.id, nome: NOME, role: 'caixa', ativo: true, deve_trocar_senha: false },
    { onConflict: 'id' });
  if (ePerfil) throw ePerfil;
  // vínculo com a loja (sem ele listarCaixas devolve [] para papel caixa)
  await adm.from('profile_locais').delete().eq('profile_id', uid);
  const { error: eVinc } = await adm.from('profile_locais').insert({ profile_id: uid, local_id: loja.id, tenant_id: t.id });
  if (eVinc) throw eVinc;
  // 0011: conta de cliente que sobrou de uma execução que falhou no meio barra o fechamento do caixa → fecha
  await adm.from('comandas').update({ status: 'fechada', fechada_em: new Date().toISOString() })
    .eq('origem', 'pdv').eq('status', 'aberta').like('nome', 'Conta E2E %');
  return { lojaId: loja.id, uid };
}

async function conferirSeed() {
  const { data: caixas } = await adm.from('caixas').select('id').eq('ativo', true);
  const { data: p } = await adm.from('produtos').select('id').eq('codigo_barras', '7898107').eq('ativo', true).maybeSingle();
  if (!caixas?.length || !p) throw new Error('seed 0003 ausente — aplique supabase/seed/0003_seed_catalogo_exemplo.sql no staging');
}

async function estoque(localId, codigo) {
  const { data: p } = await adm.from('produtos').select('id').eq('codigo_barras', codigo).single();
  const { data: s } = await adm.from('estoque_saldos').select('quantidade').eq('produto_id', p.id).eq('local_id', localId).maybeSingle();
  return Number(s?.quantidade ?? 0);
}

// ---------------------------------------------------------------- servidor (build + next start)
function subirServidor() {
  const proximo = path.join(RAIZ, 'node_modules/next/dist/bin/next');
  console.log('=== build (.next, com .env.local) — sempre rebuild para testar o código atual');
  execFileSync(process.execPath, [proximo, 'build'], { cwd: RAIZ, env, stdio: ['ignore', 'inherit', 'inherit'] });
  const p = spawn(process.execPath, [proximo, 'start', '-p', String(PORTA)], { cwd: RAIZ, env, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((ok_, erro) => {
    const t = setTimeout(() => erro(new Error('servidor não subiu em 40 s (porta 3103 ocupada?)')), 40000);
    p.stdout.on('data', (b) => { if (/Ready|started server|Local:/i.test(String(b))) { clearTimeout(t); setTimeout(() => ok_(p), 300); } });
    p.on('exit', (c) => { clearTimeout(t); erro(new Error('next start saiu com código ' + c)); });
  });
}

// ---------------------------------------------------------------- helpers de tela
const status = async (pg) => (await pg.getByTestId('pdv-status').innerText()).includes('ABERTO') ? 'ABERTO' : 'FECHADO';
const paraReal = (txt) => {
  const m = txt.match(/R\$\s*([\d.]+,\d{2})/);
  if (!m) throw new Error('valor não encontrado em: ' + txt.slice(0, 80));
  return Number(m[1].replace(/\./g, '').replace(',', '.'));
};
// pt-BR formata BRL com espaço inquebrável (U+00A0) — normaliza antes de comparar texto
const limpa = (t) => String(t).replace(/[\u00A0\u202F]/g, ' ');
async function entrar(pg) {
  await pg.goto(BASE + '/login?next=/pdv');
  await pg.getByTestId('login-email').fill(EMAIL);
  await pg.getByTestId('login-senha').fill(SENHA);
  await pg.getByTestId('login-entrar').click();
  await pg.waitForURL('**/pdv', { timeout: 20000 });
  await pg.getByTestId('pdv-status').waitFor({ timeout: 15000 });
}
async function abrirCaixa(pg, valor) {
  await pg.getByTestId('pdv-abrir-caixa-btn').click();
  await pg.getByTestId('pdv-valor-abertura').fill(String(valor));
  await pg.getByTestId('pdv-abrir-submit').click();
  await pg.waitForFunction(() => {
    const el = document.querySelector('[data-testid="pdv-status"]');
    return !!el && el.textContent.includes('ABERTO');
  }, undefined, { timeout: 15000 });
  await fecharPainel(pg); // painel fica aberto após abrir — Esc libera a tela
}
async function fecharPainel(pg) {
  await pg.keyboard.press('Escape');
  await pg.getByTestId('pdv-painel').waitFor({ state: 'detached', timeout: 5000 });
}
// o relatório de fechamento abre sozinho ao fechar o turno: lê o papel e fecha (Esc)
let ultimoRelatorio = '';
async function fecharRelatorio(pg) {
  const rel = pg.getByTestId('pdv-relatorio');
  try { await pg.getByTestId('pdv-relatorio-papel').waitFor({ timeout: 15000 }); } catch { ultimoRelatorio = ''; return; }
  ultimoRelatorio = limpa(await pg.getByTestId('pdv-relatorio-papel').innerText());
  await pg.keyboard.press('Escape');
  await rel.waitFor({ state: 'detached', timeout: 5000 });
}
// fecha o caixa com o valor EXATO esperado (contado = esperado → "Caixa confere.")
async function fecharCaixa(pg) {
  await pg.keyboard.press('F8');                      // funciona também no mobile (comanda escondida)
  await pg.getByTestId('pdv-painel').waitFor({ timeout: 5000 });
  await pg.getByTestId('pdv-aba-fechar').click();
  const txt = await pg.getByText(/Esperado na gaveta/).innerText();
  await pg.getByTestId('pdv-valor-contado').fill(String(paraReal(txt)));
  await pg.getByTestId('pdv-fechar-submit').click();
  try { await pg.getByTestId('pdv-resultado-fechamento').waitFor({ timeout: 15000 }); }
  catch (e) {
    // mostra o motivo real (ex.: "Esta sessão é de outro operador.") em vez de só timeout
    const motivo = (await pg.locator('[data-testid="pdv-form-fechar"] [role="alert"]').innerText().catch(() => '')).trim();
    throw new Error('fechamento sem resultado' + (motivo ? ' — servidor respondeu: ' + motivo : '') + ' | ' + e.message.split('\n')[0]);
  }
  const resultado = (await pg.getByTestId('pdv-resultado-fechamento').innerText()).trim();
  await fecharRelatorio(pg);
  await pg.getByTestId('pdv-resultado-ok').click();
  await pg.waitForFunction(() => {
    const el = document.querySelector('[data-testid="pdv-status"]');
    return !!el && el.textContent.includes('FECHADO');
  }, undefined, { timeout: 15000 });
  return resultado;
}
const qtdLinhas = (pg) => pg.locator('[data-testid^="pdv-item-"]').count();
const qtds = (pg) => pg.getByTestId('pdv-qtd').allInnerTexts();
const aviso = (pg) => pg.getByTestId('pdv-aviso').innerText();
const digitar = (pg, t) => pg.getByTestId('pdv-busca').pressSequentially(t, { delay: 40 });
// F12 → "CPF na nota?" (Enter; com cpf, digita antes) → comprovante (lê o texto e fecha com Enter).
// Validação local que barra antes do modal (comanda vazia, +18) → volta sem nada. Recusa do servidor → modal fecha sem comprovante.
// "Gerar QR Code PIX?" (toda forma menos crédito): opc.qr = gera o QR e confirma "PIX recebido"; senão "sem QR"
async function receberPix(pg, opc = {}) {
  const pix = pg.getByTestId('pdv-pix-modal');
  try { await pix.waitFor({ timeout: 4000 }); } catch { return; }
  if (opc.qr) {
    await pg.getByTestId('pix-gerar').click();
    try { await pg.getByTestId('pix-qr').waitFor({ timeout: 8000 }); ultimoQr = true; } catch { ultimoQr = false; }
    await pg.getByTestId('pix-confirmar').click();
  } else {
    await pg.getByTestId('pix-sem-qr').click();
  }
  await pix.waitFor({ state: 'detached', timeout: 25000 });
}

// chave PIX de teste (CNPJ da própria ADEGA SB) só durante o P17; devolve a configuração anterior
async function chavePixTeste(ligar) {
  const { data: t } = await adm.from('tenants').select('id, config').eq('cnpj', '43.466.024/0001-43').single();
  const cfg = { ...(t.config || {}) };
  if (ligar) { chavePixTeste.antes = cfg.pix ?? null; cfg.pix = { chave: '43466024000143', nome: 'ADEGA SB', cidade: 'SAO BERNARDO', tipo: 'cnpj' }; }
  else if (chavePixTeste.antes) cfg.pix = chavePixTeste.antes; else delete cfg.pix;
  await adm.from('tenants').update({ config: cfg }).eq('id', t.id);
}

let ultimoRecibo = null;
let ultimoQr = false;   // o QR PIX apareceu na última venda?
async function vender(pg, cpf, opc = {}) {
  ultimoRecibo = null; ultimoQr = false;
  await pg.keyboard.press('F12');
  const modal = pg.getByTestId('pdv-cpf-modal');
  try { await modal.waitFor({ timeout: 4000 }); } catch { return null; }
  if (cpf) await pg.getByTestId('pdv-cpf').fill(cpf);
  await pg.getByTestId('pdv-cpf').press('Enter');
  await modal.waitFor({ state: 'detached', timeout: 25000 });
  await receberPix(pg, opc);
  const recibo = pg.getByTestId('pdv-recibo');
  if (!(await recibo.count())) return null;
  ultimoRecibo = (await pg.getByTestId('pdv-recibo-papel').innerText()).replace(/[\u00A0\u202F]/g, ' ');
  await pg.keyboard.press('Enter');
  await recibo.waitFor({ state: 'detached', timeout: 5000 });
  return ultimoRecibo;
}
// o Enter busca no servidor (staging remoto, ~500 ms) — sempre esperar a comanda refletir
const esperaQtd = (pg, n) => pg.waitForFunction((esperado) =>
  [...document.querySelectorAll('[data-testid="pdv-qtd"]')].some((el) => el.textContent.trim() === String(esperado)),
  n, { timeout: 15000 });
const esperaLinhas = (pg, n) => pg.waitForFunction((esperado) =>
  document.querySelectorAll('[data-testid^="pdv-item-"]').length === esperado, n, { timeout: 15000 });

let browser = null, srv = null;
(async () => {
  try {
    const { lojaId, uid: usuarioE2E } = await garantirUsuario();
    await conferirSeed();
    browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
    srv = await subirServidor();
    const pg = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    pg.on('pageerror', (e) => console.log('  [pageerror]', e.message));
    pg.on('console', (m) => { if (m.type() === 'error') console.log('  [console.error]', m.text().slice(0, 300)); });

    // ------------------------------------------------ 1) login e estado inicial
    await entrar(pg);
    await check('P1', 'login como caixa.e2e e entra no /pdv', async () =>
      (await pg.getByTestId('pdv-operador').innerText()).includes(NOME));
    let abertaAntes = (await status(pg)) === 'ABERTO';
    if (abertaAntes) console.log('  (sessão aberta de execução anterior — fechando para normalizar: ' + await fecharCaixa(pg) + ')');
    await check('P2', 'estado inicial normalizado (caixa fechado)', async () => (await status(pg)) === 'FECHADO');

    // ------------------------------------------------ 2) abrir caixa (CX-01/CX-02)
    await pg.getByTestId('pdv-abrir-caixa-btn').click();
    await check('P3', 'form de abertura mostra "Abrir caixa como Caixa E2E"', async () => {
      const rotulo = (await pg.getByTestId('pdv-abrir-submit').innerText()).trim();
      return rotulo.includes('Abrir caixa como') && rotulo.includes(NOME);
    });
    await pg.getByTestId('pdv-valor-abertura').fill('200');
    await pg.getByTestId('pdv-abrir-submit').click();
    await pg.waitForFunction(() => document.querySelector('[data-testid="pdv-status"]')?.textContent.includes('ABERTO'), undefined, { timeout: 15000 });
    await fecharPainel(pg);
    await check('P4', 'caixa ABERTO, painel liberado e busca habilitada', async () =>
      (await status(pg)) === 'ABERTO' && !(await pg.getByTestId('pdv-busca').isDisabled()));

    // ------------------------------------------------ 3) leitor + comanda
    await check('P5', 'F12 com comanda vazia → aviso "Comanda vazia."', async () => {
      await pg.keyboard.press('F12');
      await pg.getByTestId('pdv-aviso').waitFor({ timeout: 5000 });
      return (await aviso(pg)).includes('Comanda vazia.');
    });
    await digitar(pg, '7898107'); await pg.getByTestId('pdv-busca').press('Enter');
    await check('P6', 'leitor entra 1 unidade e limpa a busca (PDV-03)', async () => {
      await pg.getByTestId('pdv-comanda').getByText('Cerveja Pilsen Lata 350 ml').waitFor({ timeout: 5000 });
      return (await qtdLinhas(pg)) === 1 && (await qtds(pg))[0] === '1' && (await pg.getByTestId('pdv-busca').inputValue()) === '';
    });
    await digitar(pg, '7898107'); await pg.getByTestId('pdv-busca').press('Enter');
    await esperaQtd(pg, 2);
    await check('P7', 'mesmo produto soma na MESMA linha → qtd 2 (PDV-07)', async () =>
      (await qtdLinhas(pg)) === 1 && (await qtds(pg))[0] === '2');
    await digitar(pg, '3*7898107'); await pg.getByTestId('pdv-busca').press('Enter');
    await esperaQtd(pg, 5);
    await check('P8', 'multiplicador 3*7898107 → qtd 5 (PDV-04)', async () =>
      (await qtdLinhas(pg)) === 1 && (await qtds(pg))[0] === '5');
    await pg.getByTestId('pdv-desconto').fill('5');
    await check('P9', 'desconto R$ 5 → total 22,45 − 5 = R$ 17,45 (PDV-10)', async () =>
      limpa(await pg.getByTestId('pdv-total').innerText()).trim() === 'R$ 17,45');

    // ------------------------------------------------ 4) busca e atalhos
    await pg.getByTestId('pdv-busca').fill('pilsen');
    await pg.getByTestId('pdv-resultados').waitFor({ timeout: 8000 });
    await check('P10', 'busca por nome ≥2 resultados; Esc limpa (PDV-01/02/05)', async () => {
      const n = await pg.locator('[data-testid^="pdv-res-"]').count();
      await pg.keyboard.press('Escape');
      await pg.getByTestId('pdv-vazio').waitFor({ timeout: 5000 });
      return n >= 2;
    });
    await check('P11', 'F2 devolve o foco para a busca (PDV-05)', async () => {
      await pg.getByTestId('pdv-operador').click();   // tira o foco da busca
      await pg.keyboard.press('F2');
      return pg.getByTestId('pdv-busca').evaluate((el) => document.activeElement === el);
    });
    await pg.getByTestId('pdv-busca').fill('7898104');
    await pg.getByTestId('pdv-resultados').waitFor({ timeout: 8000 });
    await check('P12', 'estoque ≤5 mostra aviso "baixo" (PDV-09)', async () =>
      (await pg.locator('[data-testid="pdv-res-0"]').innerText()).includes('baixo'));
    await pg.keyboard.press('Escape');

    // ------------------------------------------------ 5) validações de venda (FV)
    await digitar(pg, '10*7898104'); await pg.getByTestId('pdv-busca').press('Enter');
    await esperaLinhas(pg, 2);
    await check('P13', 'comanda com 2 linhas (cerveja 5 + rosé 10)', async () => (await qtdLinhas(pg)) === 2);
    await pg.getByTestId('pdv-maior18').getByRole('checkbox').check();
    // 0012: venda pode negativar o estoque (padrão). P14 liga a trava da empresa só durante o teste.
    await travaNegativo(true);
    try {
      await vender(pg);
      await pg.getByTestId('pdv-aviso').filter({ hasText: 'Estoque insuficiente' }).waitFor({ timeout: 20000 });
      await check('P14', 'empresa com trava (permitir_negativo=false): servidor recusa e mantém a comanda (FV-03/0012)', async () =>
        (await qtdLinhas(pg)) === 2 && (await aviso(pg)).includes('Estoque insuficiente'));
    } finally { await travaNegativo(false); }
    await pg.getByTestId('pdv-maior18').getByRole('checkbox').uncheck();
    await pg.keyboard.press('F12');
    await pg.getByTestId('pdv-aviso').filter({ hasText: '+18' }).waitFor({ timeout: 8000 });
    await check('P15', 'item +18 sem confirmação → recusa do cliente (DL-12)', async () =>
      (await qtdLinhas(pg)) === 2 && (await aviso(pg)).includes('maior de 18 anos'));
    await pg.getByTestId('pdv-limpar').click();
    await check('P16', 'Limpar zera comanda, desconto e aviso', async () => {
      await pg.getByTestId('pdv-comanda').getByText('Nenhum item na comanda').waitFor({ timeout: 5000 });
      return (await qtdLinhas(pg)) === 0 && limpa(await pg.getByTestId('pdv-total').innerText()).trim() === 'R$ 0,00'
        && (await pg.getByTestId('pdv-aviso').count()) === 0;
    });

    // ------------------------------------------------ 6) venda de verdade (FV-01..04)
    const estoqueAntes = await estoque(lojaId, '7898107');
    await digitar(pg, '7898107'); await pg.getByTestId('pdv-busca').press('Enter');
    await esperaQtd(pg, 1);
    await pg.getByTestId('pdv-maior18').getByRole('checkbox').check();
    await chavePixTeste(true);
    try { await vender(pg, '52998224725', { qr: true }); }   // "CPF na nota?" com CPF válido (P42) + QR PIX (P48)
    finally { await chavePixTeste(false); }
    // se não vier "Venda finalizada", diz POR QUÊ (sem aviso = a promise do finalizar rejeitou)
    try {
      await pg.getByTestId('pdv-aviso').filter({ hasText: 'Venda finalizada' }).waitFor({ timeout: 20000 });
    } catch {
      const tem = await pg.getByTestId('pdv-aviso').count();
      throw new Error('P17 sem "Venda finalizada" — aviso na tela: '
        + (tem ? limpa(await aviso(pg)) : '(nenhum: finalizar não retornou)'));
    }
    await check('P17', 'venda finalizada: aviso "R$ 4,49 no PIX" e comanda zerada (FV-04)', async () =>
      limpa(await aviso(pg)).includes('Venda finalizada: R$ 4,49 no PIX') && (await qtdLinhas(pg)) === 0);
    await check('P48', 'PIX: "Gerar QR Code?" → QR com o valor aparece e a venda só grava no "PIX recebido"', async () => ultimoQr);

    await check('P18', 'banco: baixa de estoque −1, venda origem pdv/canal varejo, 1 item e movimento de saída (FV-03)', async () => {
      const depois = await estoque(lojaId, '7898107');
      if (depois !== estoqueAntes - 1) throw new Error(`estoque ${depois} ≠ ${estoqueAntes - 1}`);
      const { data: sess } = await adm.from('caixa_sessoes').select('id').eq('status', 'aberta')
        .order('aberta_em', { ascending: false }).limit(1).single();
      const { data: vendas } = await adm.from('vendas')
        .select('id, origem, canal, forma_pagamento, maior18, caixa_sessao_id, total, subtotal, desconto')
        .eq('caixa_sessao_id', sess.id);
      if (vendas?.length !== 1) throw new Error(`vendas na sessão = ${vendas?.length} (esperado 1)`);
      const v = vendas[0];
      if (v.origem !== 'pdv' || v.canal !== 'varejo' || v.forma_pagamento !== 'pix' || v.maior18 !== true) {
        throw new Error(`campos errados: ${JSON.stringify(v)}`);
      }
      if (Number(v.total) !== 4.49 || Number(v.subtotal) !== 4.49 || Number(v.desconto) !== 0) {
        throw new Error(`valores errados: total ${v.total} subtotal ${v.subtotal} desc ${v.desconto}`);
      }
      const { data: itens } = await adm.from('venda_itens').select('id, quantidade, preco_unit').eq('venda_id', v.id);
      if (itens?.length !== 1 || Number(itens[0].quantidade) !== 1) throw new Error('venda_itens ≠ 1 unidade');
      const { data: movs } = await adm.from('estoque_movimentos')
        .select('id, quantidade, motivo, origem_tipo, origem_id').eq('origem_id', v.id).eq('origem_tipo', 'venda');
      if (movs?.length !== 1 || Number(movs[0].quantidade) !== -1) throw new Error('movimento de saída da venda ≠ -1');
      return true;
    });

    // ------------------------------------------------ 7) painel do caixa (CX-03..09)
    await pg.keyboard.press('F8');
    await pg.getByTestId('pdv-painel').waitFor({ timeout: 5000 });
    // o recarregar pós-venda pode ainda estar em voo quando o painel abre — esperar o resumo refletir a venda
    await pg.waitForFunction(() => (document.querySelector('[data-testid="pdv-painel"]')?.textContent ?? '')
      .replace(/[\u00A0\u202F]/g, ' ').includes('1 · R$ 4,49'), undefined, { timeout: 15000 });
    await check('P42', '"CPF na nota?": CPF digitado gravado em vendas.cpf e impresso no comprovante (não fiscal)', async () => {
      const { data: v } = await adm.from('vendas').select('cpf').order('criado_em', { ascending: false }).limit(1).single();
      if (v.cpf !== '52998224725') throw new Error('vendas.cpf = ' + v.cpf);
      if (!ultimoRecibo || !ultimoRecibo.includes('CPF 529.982.247-25') || !ultimoRecibo.includes('NÃO É DOCUMENTO FISCAL')) {
        throw new Error('comprovante: ' + ultimoRecibo);
      }
      return true;
    });
    await check('P19', 'resumo: 1 venda · R$ 4,49, gaveta R$ 200,00 (CX-06)', async () => {
      const t = limpa(await pg.getByTestId('pdv-painel').innerText());
      const bate = t.includes('1 · R$ 4,49') && t.includes('Gaveta') && t.includes('R$ 200,00');
      if (!bate) console.log('  [P19 painel]', JSON.stringify(t.slice(0, 400)));
      return bate;
    });
    await pg.getByTestId('pdv-aba-mov').click();   // aba pode ter ficado em "fechar" da normalização
    await pg.getByTestId('pdv-mov-valor').fill('999999');
    await pg.getByTestId('pdv-mov-motivo').fill('teto da gaveta');
    await pg.getByTestId('pdv-mov-submit').click();
    await pg.getByTestId('pdv-form-mov').getByText(/gaveta tem só/).waitFor({ timeout: 15000 });
    await check('P20', 'sangria acima do esperado → "A gaveta tem só R$ 200.00" (CX-05)', async () =>
      (await pg.getByTestId('pdv-form-mov').innerText()).includes('gaveta tem só R$ 200.00'));
    await pg.getByTestId('pdv-mov-valor').fill('10');
    await pg.getByTestId('pdv-mov-motivo').fill('teste e2e');
    await pg.getByTestId('pdv-mov-submit').click();
    await pg.getByTestId('pdv-mov-lista').getByText('sangria · teste e2e').waitFor({ timeout: 15000 });
    await check('P21', 'sangria válida entra na lista e gaveta vira R$ 190,00 (CX-03/06)', async () => {
      const t = limpa(await pg.getByTestId('pdv-painel').innerText());
      return t.includes('sangria · teste e2e') && t.includes('R$ 10,00') && t.includes('R$ 190,00');
    });
    await pg.getByTestId('pdv-aba-fechar').click();
    const txtEsp = await pg.getByText(/Esperado na gaveta/).innerText();
    await pg.getByTestId('pdv-valor-contado').fill(String(paraReal(txtEsp)));
    await pg.getByTestId('pdv-fechar-submit').click();
    await pg.getByTestId('pdv-resultado-fechamento').waitFor({ timeout: 15000 });
    await check('P22', 'fechar com contado = esperado → "Caixa confere." (CX-07)', async () =>
      (await pg.getByTestId('pdv-resultado-fechamento').innerText()).trim() === 'Caixa confere.');
    await fecharRelatorio(pg);
    await check('P49', 'relatório de fechamento abre sozinho: vendas, PIX R$ 4,49, sangria −R$ 10,00, esperado R$ 190,00 e "CAIXA CONFERE"', async () =>
      ultimoRelatorio.includes('FECHAMENTO DE CAIXA') && ultimoRelatorio.includes('R$ 4,49') && ultimoRelatorio.includes('-R$ 10,00')
      && ultimoRelatorio.includes('R$ 190,00') && ultimoRelatorio.includes('CAIXA CONFERE'));
    await pg.getByTestId('pdv-resultado-ok').click();
    await pg.waitForFunction(() => document.querySelector('[data-testid="pdv-status"]')?.textContent.includes('FECHADO'), undefined, { timeout: 15000 });
    await check('P23', 'sessão gravada fechada com esperado = contado = 190 e diferença 0', async () => {
      const { data: sess } = await adm.from('caixa_sessoes')
        .select('status, valor_esperado, valor_contado, diferenca').eq('status', 'fechada')
        .order('fechada_em', { ascending: false }).limit(1).single();
      return sess.status === 'fechada' && Number(sess.valor_esperado) === 190
        && Number(sess.valor_contado) === 190 && Number(sess.diferenca) === 0;
    });
    await pg.close();

    // ------------------------------------------------ 8) mobile 390 px: comanda vira drawer (PDV-07 layout)
    const m = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await entrar(m);
    await check('P24', 'mobile: comanda fora do fluxo e barra inferior diz "Abrir caixa"', async () =>
      !(await m.getByTestId('pdv-comanda-area').isVisible())
      && (await m.getByTestId('pdv-barra-mobile').isVisible())
      && (await m.getByTestId('pdv-barra-mobile').innerText()).trim() === 'Abrir caixa');
    await abrirCaixa(m, 200);   // vazio-state → painel → 200 → Esc
    await digitar(m, '7898107'); await m.getByTestId('pdv-busca').press('Enter');
    await m.waitForFunction(() => (document.querySelector('[data-testid="pdv-barra-mobile"]')?.textContent ?? '')
      .replace(/[\u00A0\u202F]/g, ' ').includes('1 itens · R$ 4,49'), undefined, { timeout: 15000 });
    await check('P25', 'mobile: leitor soma item e a barra mostra 1 itens · R$ 4,49', async () =>
      limpa(await m.getByTestId('pdv-barra-mobile').innerText()).includes('1 itens · R$ 4,49'));
    await m.getByTestId('pdv-barra-mobile').click();           // abre drawer
    await m.getByTestId('pdv-drawer-fechar').waitFor({ timeout: 5000 });
    await check('P26', 'mobile: drawer abre com a comanda e fecha pelo botão', async () => {
      const visivel = (await m.getByTestId('pdv-comanda-area').isVisible())
        && (await m.getByTestId('pdv-comanda').innerText()).includes('Cerveja Pilsen Lata');
      await m.getByTestId('pdv-drawer-fechar').click();
      await m.getByTestId('pdv-drawer-fechar').waitFor({ state: 'detached', timeout: 5000 });
      return visivel;
    });
    const resumoM = limpa(await fecharCaixa(m));   // vendeu nada no mobile → esperado = abertura = 200
    await check('P27', 'mobile: fecha caixa com contado = esperado → "Caixa confere." e estado final FECHADO', async () =>
      resumoM === 'Caixa confere.' && (await status(m)) === 'FECHADO');
    await m.close();

    // ------------------------------------------------ 9) login sem next + cadastro de produto NO MEIO da venda
    // contexto separado: sem cookies, para provar que o login em si cai no módulo do papel
    const ctx9 = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const p9 = await ctx9.newPage();
    p9.on('pageerror', (e) => console.log('  [pageerror]', e.message));

    await p9.goto(BASE + '/login');
    await check('P28', 'login SEM next → entra direto no /pdv (rota inicial por papel)', async () => {
      await p9.getByTestId('login-email').fill(EMAIL);
      await p9.getByTestId('login-senha').fill(SENHA);
      await p9.getByTestId('login-entrar').click();
      await p9.waitForURL('**/pdv', { timeout: 20000 });
      await p9.getByTestId('pdv-status').waitFor({ timeout: 15000 });
      return true;
    });

    await abrirCaixa(p9, 200);
    const codigoNovo = '789' + String(Date.now());
    const nomeNovo = 'Produto Cadastro Rapido ' + String(Date.now()).slice(-6);

    await check('P29', 'busca sem resultado oferece cadastro e o modal já vem com o código lido', async () => {
      await p9.getByTestId('pdv-busca').fill(codigoNovo);
      await p9.getByTestId('pdv-nao-achou').waitFor({ timeout: 10000 });
      await p9.getByTestId('pdv-cadastrar-achado').click();
      await p9.getByTestId('cadastro-modal').waitFor({ timeout: 5000 });
      const ean = await p9.getByTestId('cadastro-ean').inputValue();
      await p9.getByTestId('cadastro-fechar').click();
      await p9.getByTestId('cadastro-modal').waitFor({ state: 'detached', timeout: 5000 });
      // o mesmo modal aberto pelo botão direto, sem nada preenchido
      await p9.getByTestId('pdv-novo-produto').click();
      await p9.getByTestId('cadastro-modal').waitFor({ timeout: 5000 });
      const eanVazio = await p9.getByTestId('cadastro-ean').inputValue();
      await p9.getByTestId('cadastro-fechar').click();
      await p9.getByTestId('cadastro-modal').waitFor({ state: 'detached', timeout: 5000 });
      return ean === codigoNovo && eanVazio === '';
    });

    await p9.getByTestId('pdv-novo-produto').click();
    await p9.getByTestId('cadastro-modal').waitFor({ timeout: 5000 });
    await p9.getByTestId('cadastro-nome').fill(nomeNovo);
    await p9.getByTestId('cadastro-ean').fill(codigoNovo);
    await p9.getByTestId('cadastro-preco').fill('7,90');
    await p9.getByTestId('cadastro-saldo').fill('12');

    await check('P30', 'cadastrar → modal fecha e o produto ENTRA NA COMANDA sozinho (venda continua)', async () => {
      await p9.getByTestId('cadastro-submit').click();
      await p9.getByTestId('cadastro-modal').waitFor({ state: 'detached', timeout: 20000 });
      // exact: o aviso de sucesso embaixo cita o mesmo nome (modo estrito pegaria os dois)
      await p9.getByTestId('pdv-comanda').getByText(nomeNovo, { exact: true }).waitFor({ timeout: 15000 });
      return (await qtdLinhas(p9)) === 1;
    });

    await check('P31', 'banco: produto novo com criado_por, saldo 12 no local e ENTRADA auditada (0007)', async () => {
      const { data: prod } = await adm.from('produtos')
        .select('id, nome, criado_por, preco_varejo, codigo_barras, ativo, tipo')
        .eq('codigo_barras', codigoNovo).maybeSingle();
      if (!prod) throw new Error('produto não encontrado no banco');
      if (!prod.criado_por) throw new Error('criado_por vazio — quem cadastrou ficou perdido');
      if (prod.nome !== nomeNovo || Number(prod.preco_varejo) !== 7.9 || prod.tipo !== 'revenda') {
        throw new Error('campos errados: ' + JSON.stringify(prod));
      }
      const { data: sal } = await adm.from('estoque_saldos')
        .select('quantidade').eq('produto_id', prod.id).eq('local_id', lojaId).maybeSingle();
      if (Number(sal?.quantidade) !== 12) throw new Error('saldo = ' + sal?.quantidade + ' (esperado 12)');
      const { data: movs } = await adm.from('estoque_movimentos')
        .select('tipo, quantidade, motivo, origem_tipo, local_id').eq('produto_id', prod.id);
      if (movs?.length !== 1 || movs[0].tipo !== 'entrada' || Number(movs[0].quantidade) !== 12
        || movs[0].origem_tipo !== 'cadastro' || movs[0].local_id !== lojaId) {
        throw new Error('movimento: ' + JSON.stringify(movs));
      }
      return true;
    });

    await check('P32', 'finaliza a venda com o produto novo e a comanda volta a zero', async () => {
      await vender(p9);
      await p9.getByTestId('pdv-aviso').filter({ hasText: 'Venda finalizada' }).waitFor({ timeout: 20000 });
      const a = limpa(await aviso(p9));
      if (!a.includes('Venda finalizada: R$ 7,90 no PIX')) throw new Error('aviso: ' + a);
      if ((await qtdLinhas(p9)) !== 0) throw new Error('comanda não zerou');
      const { data: movs } = await adm.from('estoque_movimentos')
        .select('tipo, quantidade').eq('origem_tipo', 'venda').order('criado_em', { ascending: false }).limit(1);
      if (movs?.[0]?.tipo !== 'saida_venda' || Number(movs[0].quantidade) !== -1) {
        throw new Error('último movimento: ' + JSON.stringify(movs));
      }
      return true;
    });

    // ------------------------------------------------ 10) cliente identificado na venda (0008 · PRD-clientes.md)
    const foneCli = '119' + String(Date.now()).slice(-8);              // 11 dígitos, único por execução
    const nomeCli = 'Cliente E2E ' + foneCli.slice(-4);
    let clienteId = null;
    await check('P33', 'F4 abre "Identificar cliente"; telefone novo → cadastra na hora e volta para a venda', async () => {
      await p9.keyboard.press('F4');
      await p9.getByTestId('cliente-seletor').waitFor({ timeout: 5000 });
      await p9.getByTestId('cliente-busca').fill(foneCli);
      await p9.getByTestId('cliente-nenhum').waitFor({ timeout: 10000 });
      await p9.getByTestId('cliente-novo').click();
      if ((await p9.getByTestId('cliente-telefone').inputValue()) !== foneCli) throw new Error('telefone não veio preenchido');
      await p9.getByTestId('cliente-nome').fill(nomeCli);
      await p9.getByTestId('cliente-salvar').click();
      await p9.getByTestId('cliente-seletor').waitFor({ state: 'detached', timeout: 15000 });
      return (await p9.getByTestId('pdv-cliente-nome').innerText()).trim() === nomeCli;
    });
    await check('P34', 'venda com cliente: aviso cita o cliente e vendas.cliente_id gravado no banco', async () => {
      await digitar(p9, '7898107'); await p9.getByTestId('pdv-busca').press('Enter');
      await p9.waitForFunction(() => document.querySelectorAll('[data-testid^="pdv-item-"]').length > 0, undefined, { timeout: 15000 });
      // cerveja é +18 (DL-12): sem marcar, o F12 recusa — mesma regra do P15
      const conf18 = p9.getByTestId('pdv-maior18').locator('input');
      if (await conf18.count()) await conf18.check();
      await vender(p9);
      await p9.getByTestId('pdv-aviso').filter({ hasText: nomeCli }).waitFor({ timeout: 20000 });
      const { data: cli } = await adm.from('clientes').select('id, telefone, criado_por').eq('telefone', foneCli).single();
      clienteId = cli.id;
      if (!cli.criado_por) throw new Error('criado_por vazio');
      const { data: v } = await adm.from('vendas').select('cliente_id, total').order('criado_em', { ascending: false }).limit(1).single();
      if (v.cliente_id !== cli.id) throw new Error('última venda sem o cliente: ' + JSON.stringify(v));
      return (await p9.getByTestId('pdv-cliente-btn').isVisible());   // comanda zerou → cliente sai junto
    });
    await check('P35', 'telefone já cadastrado é recusado com o nome de quem já usa', async () => {
      await p9.keyboard.press('F4');
      await p9.getByTestId('cliente-seletor').waitFor({ timeout: 5000 });
      await p9.getByTestId('cliente-novo').click();
      await p9.getByTestId('cliente-nome').fill('Outro Nome E2E');
      await p9.getByTestId('cliente-telefone').fill(foneCli);
      await p9.getByTestId('cliente-salvar').click();
      await p9.getByTestId('cliente-erro').filter({ hasText: 'Este telefone já é de ' + nomeCli }).waitFor({ timeout: 15000 });
      await p9.keyboard.press('Escape');
      await p9.getByTestId('cliente-seletor').waitFor({ state: 'detached', timeout: 5000 });
      return true;
    });
    await check('P36', '/clientes: busca pelo telefone acha o cliente com 1 compra', async () => {
      const pc = await ctx9.newPage();
      await pc.goto(BASE + '/clientes');
      await pc.getByTestId('clientes-busca').fill(foneCli);
      const linha = pc.getByTestId('clientes-linha').filter({ hasText: nomeCli });
      await linha.waitFor({ timeout: 15000 });
      const compras = (await linha.locator('td').nth(3).innerText()).trim();   // coluna "Compras"
      await pc.close();
      if (compras !== '1') throw new Error('compras = ' + compras);
      return true;
    });

    // ------------------------------------------------ 11) venda no CRÉDITO (conta do cliente · 0009)
    await check('P37', 'Crédito sem cliente abre "Identificar cliente" na hora', async () => {
      await digitar(p9, '7898107'); await p9.getByTestId('pdv-busca').press('Enter');
      await p9.waitForFunction(() => document.querySelectorAll('[data-testid^="pdv-item-"]').length > 0, undefined, { timeout: 15000 });
      const conf18 = p9.getByTestId('pdv-maior18').locator('input');
      if (await conf18.count()) await conf18.check();
      await p9.getByTestId('pdv-forma-credito').click();
      await p9.getByTestId('cliente-seletor').waitFor({ timeout: 5000 });
      await p9.getByTestId('cliente-busca').fill(foneCli);
      await p9.getByTestId('cliente-opcao').first().waitFor({ timeout: 10000 });
      await p9.getByTestId('cliente-opcao').first().click();
      await p9.getByTestId('pdv-cliente-credito').waitFor({ timeout: 10000 });
      return limpa(await p9.getByTestId('pdv-cliente-credito').innerText()).includes('Em aberto R$ 0,00');
    });
    await check('P38', 'F12 no crédito: aviso "no CRÉDITO", venda forma credito com cliente e a próxima volta ao PIX', async () => {
      const papel = await vender(p9);
      if (!papel || !papel.includes('COMPROVANTE DE COMPRA NO CRÉDITO')) throw new Error('comprovante do crédito: ' + papel);
      await p9.getByTestId('pdv-aviso').filter({ hasText: 'no CRÉDITO' }).waitFor({ timeout: 20000 });
      const { data: v } = await adm.from('vendas').select('forma_pagamento, cliente_id, total').order('criado_em', { ascending: false }).limit(1).single();
      if (v.forma_pagamento !== 'credito' || v.cliente_id !== clienteId) throw new Error('venda: ' + JSON.stringify(v));
      return (await p9.getByTestId('pdv-forma-pix').getAttribute('aria-checked')) === 'true';
    });
    await check('P39', '/clientes: em aberto R$ 4,49 → receber no PIX → saldo zera e pagamento gravado', async () => {
      const pc = await ctx9.newPage();
      await pc.goto(BASE + '/clientes');
      await pc.getByTestId('clientes-busca').fill(foneCli);
      const linha = pc.getByTestId('clientes-linha').filter({ hasText: nomeCli });
      await linha.waitFor({ timeout: 15000 });
      const aberto = limpa(await linha.getByTestId('clientes-em-aberto').innerText()).trim();
      if (aberto !== 'R$ 4,49') throw new Error('em aberto = ' + aberto);
      await linha.getByRole('button', { name: nomeCli }).click();
      await pc.getByTestId('clientes-receber').waitFor({ timeout: 10000 });
      await pc.getByTestId('clientes-receber').click();
      await pc.getByTestId('clientes-credito-saldo').filter({ hasText: 'R$ 0,00' }).waitFor({ timeout: 15000 });
      await pc.close();
      const { data: pg } = await adm.from('credito_pagamentos').select('valor, forma').eq('cliente_id', clienteId);
      if (pg?.length !== 1 || Number(pg[0].valor) !== 4.49 || pg[0].forma !== 'pix') throw new Error('pagamentos: ' + JSON.stringify(pg));
      return true;
    });

    // ------------------------------------------------ 12) /produtos: cadastro FORA da venda (0009)
    const codigoTela = '788' + String(Date.now());
    const nomeTela = 'Produto Tela Cadastro ' + String(Date.now()).slice(-6);
    await check('P40', '/produtos: "Novo produto" cadastra fora da venda e a linha aparece na tabela', async () => {
      const pp = await ctx9.newPage();
      await pp.goto(BASE + '/produtos');
      await pp.getByTestId('produtos-novo').click();
      await pp.getByTestId('cadastro-modal').waitFor({ timeout: 5000 });
      const titulo = await pp.getByTestId('cadastro-modal').getByRole('heading').innerText();
      await pp.getByTestId('cadastro-nome').fill(nomeTela);
      await pp.getByTestId('cadastro-ean').fill(codigoTela);
      await pp.getByTestId('cadastro-preco').fill('9,90');
      await pp.getByTestId('cadastro-submit').click();
      await pp.getByTestId('cadastro-modal').waitFor({ state: 'detached', timeout: 20000 });
      await pp.getByTestId('produtos-busca').fill(codigoTela);
      await pp.getByTestId('produtos-linha').filter({ hasText: nomeTela }).waitFor({ timeout: 15000 });
      const { data: prod } = await adm.from('produtos').select('criado_por, preco_varejo').eq('codigo_barras', codigoTela).single();
      await pp.close();
      if (titulo.trim() !== 'Novo produto') throw new Error('título do modal: ' + titulo);
      return !!prod.criado_por && Number(prod.preco_varejo) === 9.9;
    });
    await check('P41', 'caixa cadastra mas NÃO edita produto (botão Editar só para master/gerente/estoquista)', async () => {
      const pp = await ctx9.newPage();
      await pp.goto(BASE + '/produtos');
      await pp.getByTestId('produtos-linha').first().waitFor({ timeout: 15000 });
      const n = await pp.getByTestId('produtos-editar').count();
      await pp.close();
      return n === 0;
    });
    // ------------------------------------------------ 13) CONTA DE CLIENTE (0011): consumo no local com nome + dividir por itens
    const nomeConta = 'Conta E2E ' + String(Date.now()).slice(-6);
    const totalConta = (pg) => pg.getByTestId('pdv-conta-total').innerText().then(limpa);
    const esperaTotalConta = (pg, txt) => pg.waitForFunction((t) => {
      const el = document.querySelector('[data-testid="pdv-conta-total"]');
      return !!el && el.textContent.replace(/[\u00A0\u202F]/g, ' ').includes(t);
    }, txt, { timeout: 15000 });
    await check('P43', 'Conta de cliente: botão → nome + 18 → conta ativa e no quadro "Contas abertas"', async () => {
      await p9.getByTestId('pdv-conta-btn').click();
      await p9.getByTestId('pdv-conta-modal').waitFor({ timeout: 5000 });
      await p9.getByTestId('pdv-conta-nome').fill(nomeConta);
      await p9.getByTestId('pdv-conta-maior18').check();
      await p9.getByTestId('pdv-conta-abrir').click();
      await p9.getByTestId('pdv-conta-ativa').waitFor({ timeout: 15000 });
      const card = p9.getByTestId('pdv-contas').getByText(nomeConta);
      await card.first().waitFor({ timeout: 10000 });
      return (await p9.getByTestId('pdv-conta-nome-ativa').innerText()).includes(nomeConta);
    });
    await check('P44', 'leitor na conta: 3 cervejas + 2 do produto novo → R$ 29,27 gravado no banco', async () => {
      await digitar(p9, '3*7898107'); await p9.getByTestId('pdv-busca').press('Enter');
      await esperaTotalConta(p9, 'R$ 13,47');
      await digitar(p9, '2*' + codigoNovo); await p9.getByTestId('pdv-busca').press('Enter');
      await esperaTotalConta(p9, 'R$ 29,27');
      // a tela muda na hora (otimista); o banco grava atrás — espera até 15 s
      let c = null;
      for (let k = 0; k < 30; k++) {
        ({ data: c } = await adm.from('comandas').select('total, origem, status').eq('nome', nomeConta).single());
        if (c && Number(c.total) === 29.27) break;
        await new Promise((r) => setTimeout(r, 500));
      }
      await esperaTotalConta(p9, 'R$ 29,27');   // tela depois do banco confirmar (sem voltar ao total antigo)
      const tela = await totalConta(p9);
      if (!(Number(c.total) === 29.27 && c.origem === 'pdv' && c.status === 'aberta' && tela.includes('R$ 29,27'))) {
        throw new Error(`banco ${c.total}/${c.origem}/${c.status} · tela ${limpa(tela)}`);
      }
      return true;
    });
    await check('P45', 'Guardar conta: volta para a venda de balcão e a conta continua no quadro', async () => {
      await p9.getByTestId('pdv-conta-guardar').click();
      await p9.getByTestId('pdv-conta-ativa').waitFor({ state: 'detached', timeout: 5000 });
      await p9.getByTestId('pdv-finalizar').waitFor({ timeout: 5000 });
      return (await p9.getByTestId('pdv-contas').innerText()).includes(nomeConta);
    });
    await check('P46', 'fechar o caixa com conta aberta é barrado', async () => {
      await p9.keyboard.press('F8');
      await p9.getByTestId('pdv-painel').waitFor({ timeout: 5000 });
      await p9.getByTestId('pdv-aba-fechar').click();
      const txt = await p9.getByText(/Esperado na gaveta/).innerText();
      await p9.getByTestId('pdv-valor-contado').fill(String(paraReal(txt)));
      await p9.getByTestId('pdv-fechar-submit').click();
      // o <p role="alert"> existe sempre (vazio): espera o TEXTO do bloqueio, não só o elemento
      const alerta = p9.locator('[data-testid="pdv-form-fechar"] [role="alert"]').filter({ hasText: /de cliente aberta/ });
      await alerta.waitFor({ timeout: 15000 });
      const msg = await alerta.innerText();
      await fecharPainel(p9);
      return /conta de cliente aberta/.test(msg) && (await status(p9)) === 'ABERTO';
    });
    await check('P47', 'dividir por itens: pessoa 1 paga 2 cervejas + 1 produto (PIX), pessoa 2 o resto (dinheiro); conta fecha', async () => {
      await p9.getByTestId('pdv-contas').getByText(nomeConta).first().click();
      await p9.getByTestId('pdv-conta-ativa').waitFor({ timeout: 5000 });
      await p9.getByTestId('pdv-conta-fechar').click();
      await p9.getByTestId('conta-fechar-modal').waitFor({ timeout: 5000 });
      await p9.getByTestId('conta-aba-itens').click();
      // ordem alfabética: 0 = Cerveja Pilsen (3), 1 = Produto Cadastro Rapido (2)
      await p9.getByTestId('conta-q-0-0-mais').click();
      await p9.getByTestId('conta-q-0-0-mais').click();
      await p9.getByTestId('conta-q-0-1-mais').click();
      await p9.getByTestId('conta-resto-1').click();
      const falta = limpa(await p9.getByTestId('conta-falta-total').innerText());
      const v0 = limpa(await p9.getByTestId('conta-valor-0').innerText());
      const v1 = limpa(await p9.getByTestId('conta-valor-1').innerText());
      if (falta !== 'R$ 0,00' || v0 !== 'R$ 16,88' || v1 !== 'R$ 12,39') throw new Error(`divisão: falta ${falta} · ${v0} · ${v1}`);
      await p9.getByTestId('conta-receber-0').click();
      await receberPix(p9);
      await p9.getByTestId('pdv-recibo').waitFor({ timeout: 25000 });
      const papel1 = limpa(await p9.getByTestId('pdv-recibo-papel').innerText());
      await p9.keyboard.press('Enter');
      await p9.getByTestId('pdv-recibo').waitFor({ state: 'detached', timeout: 5000 });
      await p9.getByTestId('conta-forma-0').selectOption('dinheiro');
      await p9.getByTestId('conta-receber-0').click();
      await receberPix(p9);
      await p9.getByTestId('pdv-recibo').waitFor({ timeout: 25000 });
      await p9.keyboard.press('Enter');
      await p9.getByTestId('pdv-recibo').waitFor({ state: 'detached', timeout: 5000 });
      await p9.getByTestId('conta-fechar-modal').waitFor({ state: 'detached', timeout: 15000 });
      const { data: c } = await adm.from('comandas').select('status').eq('nome', nomeConta).single();
      const { data: vs } = await adm.from('vendas').select('total, forma_pagamento').order('criado_em', { ascending: false }).limit(2);
      const ok2 = vs?.some((v) => Number(v.total) === 16.88 && v.forma_pagamento === 'pix')
        && vs?.some((v) => Number(v.total) === 12.39 && v.forma_pagamento === 'dinheiro');
      if (!papel1.includes(nomeConta)) throw new Error('comprovante da pessoa 1 sem o nome da conta');
      return c.status === 'fechada' && ok2 && !(await p9.getByTestId('pdv-contas').innerText()).includes(nomeConta);
    });
    // ------------------------------------------------ 13) delivery do balcão (0013 · DL-03…DL-11)
    // Bairro e entregador de teste entram pelo service role (o caixa não cadastra: só master/gerente).
    const { data: tnt } = await adm.from('tenants').select('id').eq('cnpj', '43.466.024/0001-43').single();
    async function garantirCad(tabela, nome, extra) {
      const { data: ja } = await adm.from(tabela).select('id').eq('tenant_id', tnt.id).ilike('nome', nome).maybeSingle();
      if (ja) { await adm.from(tabela).update({ ativo: true, ...extra }).eq('id', ja.id); return ja.id; }
      const { data: novo, error } = await adm.from(tabela).insert({ tenant_id: tnt.id, nome, ...extra }).select('id').single();
      if (error) throw new Error(tabela + ': ' + error.message);
      return novo.id;
    }
    const bairroE2E = await garantirCad('bairros', 'Bairro E2E', { taxa: 7 });
    const entregadorE2E = await garantirCad('entregadores', 'Entregador E2E', {});
    let vendaDel = null, entregaDel = null;
    const sessaoP9 = async () => (await adm.from('caixa_sessoes').select('id').eq('operador_id', usuarioE2E).eq('status', 'aberta').single()).data?.id;
    const col = (st) => p9.getByTestId('pdv-delivery-col-' + st);

    await check('P50', 'F9 › Balcão: "Enviar por delivery" na venda; sem bairro o modal recusa', async () => {
      await digitar(p9, codigoNovo); await p9.getByTestId('pdv-busca').press('Enter');
      await esperaLinhas(p9, 1);
      await vender(p9);
      await p9.getByTestId('pdv-aviso').filter({ hasText: 'Venda finalizada' }).waitFor({ timeout: 20000 });
      const { data: v } = await adm.from('vendas').select('id, canal').order('criado_em', { ascending: false }).limit(1).single();
      vendaDel = v.id;
      await p9.keyboard.press('F9');
      await p9.getByTestId('pdv-modal-vendas-dia').waitFor({ timeout: 8000 });
      await p9.getByTestId('pdv-delivery-enviar-' + vendaDel).click({ timeout: 15000 });
      await p9.getByTestId('pdv-delivery-enviar').waitFor({ timeout: 5000 });
      await p9.getByTestId('pdv-delivery-nome').fill('Cliente Delivery E2E');
      await p9.getByTestId('pdv-delivery-fone').fill('11987654321');
      await p9.getByTestId('pdv-delivery-rua').fill('Rua do Teste, 10');
      await p9.getByTestId('pdv-delivery-criar').click();
      const erro = await p9.getByTestId('pdv-delivery-erro').innerText({ timeout: 5000 });
      if (!erro.includes('bairro')) throw new Error('erro: ' + erro);
      return v.canal === 'varejo';
    });

    await check('P51', 'cobrar na entrega em dinheiro com troco p/ 20 → romaneio "COBRAR R$ 7,00 · LEVAR 13,00"; nada entra no caixa', async () => {
      const antes = (await adm.from('caixa_movimentos').select('id').eq('sessao_id', await sessaoP9())).data.length;
      await p9.getByTestId('pdv-delivery-bairro').selectOption(bairroE2E);
      await p9.getByTestId('pdv-delivery-modo-entrega').click();
      await p9.getByTestId('pdv-delivery-forma-dinheiro').click();
      await p9.getByTestId('pdv-delivery-troco').fill('20');
      const cobrar = limpa(await p9.getByTestId('pdv-delivery-cobrar').innerText());
      if (cobrar !== 'R$ 7,00') throw new Error('a cobrar: ' + cobrar);
      await p9.getByTestId('pdv-delivery-criar').click();
      await p9.getByTestId('pdv-romaneio-papel').waitFor({ timeout: 20000 });
      const papel = limpa(await p9.getByTestId('pdv-romaneio-cobrar').innerText());
      if (!papel.includes('COBRAR NA ENTREGA: R$ 7,00') || !papel.includes('TROCO P/ 20,00 (LEVAR 13,00)')) throw new Error('romaneio: ' + papel);
      const { data: e } = await adm.from('entregas').select('id, numero, status, valor_cobrar, forma_cobrar').eq('venda_id', vendaDel).single();
      entregaDel = e;
      const { data: v } = await adm.from('vendas').select('canal').eq('id', vendaDel).single();
      const depois = (await adm.from('caixa_movimentos').select('id').eq('sessao_id', await sessaoP9())).data.length;
      if (e.status !== 'separacao' || Number(e.valor_cobrar) !== 7 || e.forma_cobrar !== 'dinheiro') throw new Error('entrega: ' + JSON.stringify(e));
      if (v.canal !== 'delivery') throw new Error('canal da venda: ' + v.canal);
      if (depois !== antes) throw new Error('caixa mexeu antes da entrega');
      await p9.keyboard.press('Escape');                       // fecha só o romaneio
      await p9.getByTestId('pdv-romaneio').waitFor({ state: 'detached', timeout: 5000 });
      return (await p9.getByTestId('pdv-modal-vendas-dia').count()) === 1;
    });

    await check('P52', 'quadro: separação → pronto → saiu com o entregador; "A receber na rua" R$ 7,00', async () => {
      const n = entregaDel.numero;
      await p9.getByTestId('pdv-vendas-aba-delivery').click();
      await col('separacao').getByTestId('pdv-entrega-' + n).waitFor({ timeout: 8000 });
      await p9.getByTestId('pdv-entrega-pronto-' + n).click();
      await col('pronto').getByTestId('pdv-entrega-' + n).waitFor({ timeout: 15000 });
      await p9.getByTestId('pdv-entrega-entregador-' + n).selectOption(entregadorE2E);
      await p9.getByTestId('pdv-entrega-saiu-' + n).click();
      await col('em_rota').getByTestId('pdv-entrega-' + n).waitFor({ timeout: 15000 });
      const rua = limpa(await p9.getByTestId('pdv-delivery-na-rua').innerText());
      const { data: e } = await adm.from('entregas').select('status, entregador_id').eq('id', entregaDel.id).single();
      return e.status === 'em_rota' && e.entregador_id === entregadorE2E && rua === 'R$ 7,00';
    });

    await check('P53', 'não entregue com motivo → finalizados; "Tentar de novo" → prontos → sai de novo', async () => {
      const n = entregaDel.numero;
      await p9.getByTestId('pdv-entrega-falhou-' + n).click();
      await p9.getByTestId('pdv-entrega-motivo-' + n + '-0').click();
      await col('fim').getByTestId('pdv-entrega-' + n).waitFor({ timeout: 15000 });
      const { data: e1 } = await adm.from('entregas').select('status, motivo').eq('id', entregaDel.id).single();
      if (e1.status !== 'nao_entregue' || e1.motivo !== 'Cliente ausente') throw new Error('falha: ' + JSON.stringify(e1));
      await p9.getByTestId('pdv-entrega-tentar-' + n).click();
      await col('pronto').getByTestId('pdv-entrega-' + n).waitFor({ timeout: 15000 });
      await p9.getByTestId('pdv-entrega-entregador-' + n).selectOption(entregadorE2E);
      await p9.getByTestId('pdv-entrega-saiu-' + n).click();
      await col('em_rota').getByTestId('pdv-entrega-' + n).waitFor({ timeout: 15000 });
      return true;
    });

    await check('P54', 'entregue → acerto R$ 7,00 em dinheiro na sessão do caixa + suprimento "acerto de entrega D-…"', async () => {
      const n = entregaDel.numero;
      await p9.getByTestId('pdv-entrega-entregue-' + n).click();
      await col('fim').locator('[data-testid="pdv-entrega-' + n + '"][data-status="entregue"]').waitFor({ timeout: 15000 });
      const sess = await sessaoP9();
      const { data: e } = await adm.from('entregas').select('status, acerto_valor, acerto_forma, acerto_sessao_id').eq('id', entregaDel.id).single();
      const rotulo = 'acerto de entrega D-' + String(n).padStart(4, '0');
      const { data: mv } = await adm.from('caixa_movimentos').select('tipo, valor, motivo').eq('sessao_id', sess).like('motivo', rotulo + '%');
      if (e.status !== 'entregue' || Number(e.acerto_valor) !== 7 || e.acerto_forma !== 'dinheiro' || e.acerto_sessao_id !== sess) throw new Error('entrega: ' + JSON.stringify(e));
      if (mv?.length !== 1 || mv[0].tipo !== 'suprimento' || Number(mv[0].valor) !== 7) throw new Error('movimento: ' + JSON.stringify(mv));
      await p9.keyboard.press('Escape');                        // fecha o F9
      await p9.getByTestId('pdv-modal-vendas-dia').waitFor({ state: 'detached', timeout: 5000 });
      return true;
    });
    {
      const { error: eP } = await adm.from('produtos').update({ ativo: false }).eq('codigo_barras', codigoTela);
      if (eP) console.log('  (aviso: não consegui desativar o produto da tela: ' + eP.message + ')');
    }
    try { await fecharCaixa(p9); } catch (e) { console.log('  (aviso: não consegui fechar o caixa do P32: ' + e.message + ')'); }
    await check('P55', 'relatório de fechamento traz "TAXAS DE ENTREGA (1)" com o acerto em dinheiro', async () =>
      /TAXAS DE ENTREGA \(1\)/.test(ultimoRelatorio) && /Dinheiro \(no suprimento\)\s*R\$ 7,00/.test(ultimoRelatorio)
      || Promise.reject(new Error('relatório: ' + ultimoRelatorio.slice(ultimoRelatorio.indexOf('TAXAS'), ultimoRelatorio.indexOf('TAXAS') + 160))));
    // bairro e entregador de teste: desativa (as entregas guardam o vínculo; não dá para apagar)
    await adm.from('bairros').update({ ativo: false }).eq('id', bairroE2E);
    await adm.from('entregadores').update({ ativo: false }).eq('id', entregadorE2E);

    // Limpeza: o produto criado aqui fica com movimento de estoque (append-only), então não dá
    // para apagar — desativa para não poluir o catálogo de demonstração do staging.
    // Venda e movimentos permanecem: são dados reais de auditoria.
    const { error: eLimpa } = await adm.from('produtos').update({ ativo: false }).eq('codigo_barras', codigoNovo);
    if (eLimpa) console.log('  (aviso: não consegui desativar o produto de teste: ' + eLimpa.message + ')');
    else console.log('  (produto de teste desativado do catálogo: ' + nomeNovo + ')');
    // clientes de teste (esta execução e sobras de execuções que falharam no meio): desativa.
    // Vendas ligadas a eles são auditoria e ficam; o cadastro some da lista de ativos.
    {
      const { data: des, error: eCli } = await adm.from('clientes').update({ ativo: false })
        .like('nome', 'Cliente E2E %').eq('ativo', true).select('id');
      console.log(eCli ? '  (aviso: não consegui desativar clientes de teste: ' + eCli.message + ')'
        : '  (clientes de teste desativados: ' + (des?.length ?? 0) + (clienteId ? '' : ' · P34 não gravou o cliente') + ')');
    }
    await ctx9.close();

    console.log(`TOTAL: ${ok + falha} checks · ${ok} PASS · ${falha} FAIL`);
    if (falha) process.exitCode = 1;
  } catch (e) {
    console.error('ERRO', e && e.message ? e.message : JSON.stringify(e));
    process.exitCode = 2;
  } finally {
    if (srv) srv.kill();
    if (browser) await browser.close().catch(() => {});
  }
})();
