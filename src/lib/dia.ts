// Dia de operação da loja = fuso de São Paulo (sem horário de verão desde 2019).
// O servidor do Vercel roda em UTC: sem isto, "hoje" começava às 21:00 de ontem.
export const FUSO = 'America/Sao_Paulo';

export function inicioDoDia(agora: Date = new Date()): string {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(agora);   // AAAA-MM-DD
  return new Date(`${ymd}T00:00:00-03:00`).toISOString();
}

export const horaMinuto = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: FUSO });
