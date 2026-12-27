// Gera os cartões de estatísticas do README com dados dos repositórios públicos.
// Roda pelo GitHub Actions a cada publicação e toda segunda-feira, sem dependências.
import { writeFileSync } from 'node:fs';

const USUARIO = 'henriquesosa013';
const LINGUAGENS = {
  js: ['JavaScript', '#f1e05a'], mjs: ['JavaScript', '#f1e05a'], cjs: ['JavaScript', '#f1e05a'], jsx: ['JavaScript', '#f1e05a'],
  ts: ['TypeScript', '#3178c6'], tsx: ['TypeScript', '#3178c6'], py: ['Python', '#3572A5'],
  css: ['CSS', '#a371f7'], html: ['HTML', '#e34c26'], java: ['Java', '#b07219'], sql: ['SQL', '#e38c00'],
};
// pastas de ferramentas e de terceiros não são código do Henrique
const IGNORAR = /(^|\/)(\.claude|aidlc|node_modules|dist|vendor)\//;

async function api(caminho) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': USUARIO };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const r = await fetch(`https://api.github.com${caminho}`, { headers });
  if (r.status === 409) return null; // repositório vazio
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status} em ${caminho}`);
  return r.json();
}

async function todas(caminho) {
  const itens = [];
  for (let pagina = 1; ; pagina++) {
    const lote = (await api(`${caminho}${caminho.includes('?') ? '&' : '?'}per_page=100&page=${pagina}`)) ?? [];
    itens.push(...lote);
    if (lote.length < 100) return itens;
  }
}

export function somarLinguagens(arquivos) {
  const soma = {};
  for (const { path, size } of arquivos) {
    const lingua = LINGUAGENS[path.split('.').pop()];
    if (!lingua || IGNORAR.test(path)) continue;
    soma[lingua[0]] ??= { nome: lingua[0], cor: lingua[1], bytes: 0 };
    soma[lingua[0]].bytes += size ?? 0;
  }
  return Object.values(soma).sort((a, b) => b.bytes - a.bytes);
}

async function coletar() {
  const repos = (await todas(`/users/${USUARIO}/repos?type=owner`)).filter((r) => !r.fork && !r.private && r.name !== USUARIO);
  const dias = new Set(), arquivos = [];
  let commits = 0;
  for (const r of repos) {
    for (const c of await todas(`/repos/${r.full_name}/commits`)) {
      commits++;
      dias.add(new Date(c.commit.committer.date).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }));
    }
    const arvore = await api(`/repos/${r.full_name}/git/trees/${r.default_branch}?recursive=1`);
    arquivos.push(...(arvore?.tree ?? []).filter((f) => f.type === 'blob'));
  }
  return {
    commits, dias: dias.size, repos: repos.length,
    estrelas: repos.reduce((s, r) => s + r.stargazers_count, 0),
    linguagens: somarLinguagens(arquivos),
  };
}

const FONTE = 'font-family="Segoe UI,Ubuntu,Helvetica,Arial,sans-serif"';
const moldura = (l, titulo, rotulo, corpo) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l} 200" width="${l}" height="200" role="img" aria-label="${rotulo}"><rect x=".5" y=".5" width="${l - 1}" height="199" rx="6" fill="#1a1b27" stroke="#383b52"/><g ${FONTE}><text x="25" y="37" font-size="18" font-weight="600" fill="#70a5fd">${titulo}</text>${corpo}</g></svg>\n`;

const ICONES = {
  estrela: 'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z',
  commit: 'M11.93 8.5a4.002 4.002 0 0 1-7.86 0H.75a.75.75 0 0 1 0-1.5h3.32a4.002 4.002 0 0 1 7.86 0h3.32a.75.75 0 0 1 0 1.5Zm-1.43-.75a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z',
  repo: 'M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8Z',
  dia: 'M4.75 0a.75.75 0 0 1 .75.75V2h5V.75a.75.75 0 0 1 1.5 0V2h1.25c.966 0 1.75.784 1.75 1.75v10.5A1.75 1.75 0 0 1 13.25 16H2.75A1.75 1.75 0 0 1 1 14.25V3.75C1 2.784 1.784 2 2.75 2H4V.75A.75.75 0 0 1 4.75 0ZM2.5 7.5v6.75c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25V7.5Z',
};

export function cartaoStats(d) {
  const linhas = [
    ['commit', 'Total de commits', d.commits], ['repo', 'Repositórios públicos', d.repos],
    ['dia', 'Dias com commit', d.dias], ['estrela', 'Total de estrelas', d.estrelas],
  ];
  const corpo = linhas.map(([i, nome, n], k) => {
    const y = 74 + k * 30;
    return `<path transform="translate(25 ${y - 13})" fill="#bf91f3" d="${ICONES[i]}"/><text x="51" y="${y}" font-size="15" font-weight="600" fill="#38bdae">${nome}:</text><text x="252" y="${y}" font-size="15" font-weight="700" fill="#38bdae">${n}</text>`;
  }).join('');
  const anel = `<circle cx="372" cy="112" r="46" fill="none" stroke="#70a5fd" stroke-width="6"/><text x="372" y="120" font-size="30" font-weight="700" fill="#70a5fd" text-anchor="middle">${d.commits}</text><text x="372" y="137" font-size="12" fill="#a9b1d6" text-anchor="middle">commits</text>`;
  return moldura(450, 'Estatísticas do GitHub do Henrique', linhas.map((l) => `${l[1]}: ${l[2]}`).join('; '), corpo + anel);
}

export function cartaoLinguagens(lista) {
  const total = lista.reduce((s, l) => s + l.bytes, 0) || 1;
  const topo = lista.slice(0, 6).map((l) => ({ ...l, p: (100 * l.bytes) / total }));
  let x = 25;
  const barra = topo.map((l) => { const w = (l.p / 100) * 320; const r = `<rect x="${x.toFixed(1)}" y="58" width="${w.toFixed(1)}" height="9" fill="${l.cor}"/>`; x += w; return r; }).join('');
  const pct = (l) => `${l.p.toFixed(1).replace('.', ',')}%`;
  const itens = topo.map((l, i) => {
    const cx = 25 + (i % 2) * 165, y = 101 + Math.floor(i / 2) * 32;
    return `<circle cx="${cx + 5}" cy="${y - 5}" r="5.5" fill="${l.cor}"/><text x="${cx + 18}" y="${y}" font-size="14" fill="#38bdae">${l.nome} ${pct(l)}</text>`;
  }).join('');
  return moldura(370, 'Linguagens mais usadas', topo.map((l) => `${l.nome} ${pct(l)}`).join('; '), `<clipPath id="b"><rect x="25" y="58" width="320" height="9" rx="4.5"/></clipPath><g clip-path="url(#b)">${barra}</g>${itens}`);
}

export function gravar(d) {
  writeFileSync(new URL('../assets/estatisticas.svg', import.meta.url), cartaoStats(d));
  writeFileSync(new URL('../assets/linguagens.svg', import.meta.url), cartaoLinguagens(d.linguagens));
}

if (process.argv[1]?.endsWith('cartoes.mjs')) {
  const dados = await coletar();
  gravar(dados);
  console.log(dados);
}
