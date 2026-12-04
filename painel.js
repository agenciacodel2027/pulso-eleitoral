// Pulso Eleitoral - painel do cliente.
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => (n ?? 0).toLocaleString('pt-BR');
const DEMO = new URLSearchParams(location.search).has('demo') || location.hostname.endsWith('github.io');
let EU = null, P = null, ABA = 'cenario', CIDADE = '';

async function api(url, corpo) {
  const r = await fetch(url, corpo ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(corpo)} : {});
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !corpo) { location.href = 'entrar.html'; throw 0; }
  if (!r.ok) throw new Error(j.erro || 'Falhou');
  return j;
}

function foto(src, nome, cor, cls = '') {
  const ini = esc((nome || '?').split(' ').filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase());
  if (src) return `<img class="foto ${cls}" src="${esc(src)}" alt="${esc(nome)}" loading="lazy" onerror="this.outerHTML='<span class=&quot;foto ${cls}&quot; style=&quot;background:${cor || '#8A96A6'}&quot;>${ini}</span>'">`;
  return `<span class="foto ${cls}" style="background:${cor || '#8A96A6'}">${ini}</span>`;
}
const tomTag = t => t > 0.15 ? `<span class="tag ok">positivo</span>` : t < -0.15 ? `<span class="tag ruim">negativo</span>` : `<span class="tag">neutro</span>`;
const nomeP = id => (P.pessoas.find(p => p.id === id) || {}).nome || (id === '_cidade' ? 'Cidade' : id);
const corP = id => (P.pessoas.find(p => p.id === id) || {}).cor || '#8A96A6';
const dataBR = iso => iso ? new Date(iso).toLocaleDateString('pt-BR') : '';

const ABAS = [
  ['cenario', 'Cenário'], ['analise', 'Análise completa'], ['indicados', 'Indicados 2028'], ['radar', 'Quem pode chegar'], ['nomes', 'Todos os nomes'], ['camara', 'Câmara'], ['cruzar', 'Cruzar perfis'], ['fichas', 'Fichas'], ['votos', 'Votos oficiais'],
  ['midia', 'Mídia'], ['temas', 'Temas'], ['pesquisas', 'Pesquisas'], ['redes', 'Redes'], ['ajustes', 'Ajustes'],
];

async function iniciar() {
  if (DEMO) {
    $('#demo').hidden = false; $('#sair').hidden = true;
    EU = {nome: 'Demonstração', cidades: [{slug: 'demo', nome: 'Coromandel', uf: 'MG'}], admin: false};
  } else {
    try { EU = await api('/api/eu'); } catch { return; }
    $('#sair').onclick = async () => { await api('/api/sair', {}); location.href = 'entrar.html'; };
  }
  $('#quem').textContent = EU.nome;
  $('#cidade').innerHTML = EU.cidades.map(c => `<option value="${c.slug}">${esc(c.nome)} · ${c.uf}</option>`).join('');
  $('#cidade').onchange = () => carregar($('#cidade').value);
  $('#abas').innerHTML = ABAS.map(([k, t]) => `<button data-a="${k}">${t}</button>`).join('');
  $('#abas').onclick = e => { const a = e.target.dataset.a; if (a) { ABA = a; desenhar(); } };
  if (!EU.cidades.length) { $('#conteudo').innerHTML = '<div class="vazio">Nenhuma cidade liberada para o seu acesso.</div>'; return; }
  carregar(EU.cidades[0].slug);
}

async function carregar(slug) {
  CIDADE = slug;
  $('#conteudo').innerHTML = '<div class="carregando">Juntando mídia, redes, pesquisas e votos…</div>';
  P = DEMO ? await (await fetch('demo.json?t=' + Date.now(), {cache: 'no-store'})).json() : await api('/api/painel?cidade=' + slug);
  desenhar();
}

function desenhar() {
  document.querySelectorAll('#abas button').forEach(b => b.classList.toggle('on', b.dataset.a === ABA));
  $('#conteudo').innerHTML = ({cenario, analise, indicados, camara, nomes, radar, cruzar, fichas, votos, midia, temas, vice, pesquisas, redes, ajustes})[ABA]();
  (POS[ABA] || (() => {}))();
  window.scrollTo({top: 0});
}

function titulo(t, sub, extra = '') {
  return `<div class="titulo-aba"><div><h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${extra}</div>`;
}

/* ---------------- Cenário ---------------- */
function cenario() {
  const pv = P.previsao, fichasById = Object.fromEntries(P.fichas.map(f => [f.id, f]));
  const dias = Math.max(0, Math.round((new Date(P.cidade.eleicao) - new Date()) / 864e5));
  const men30 = P.noticias.filter(n => n.pessoa === '_cidade' && (Date.now() - new Date(n.data)) < 30 * 864e5).length;
  const col = P.ultima_coleta ? `Última leitura da mídia: ${new Date(P.ultima_coleta.quando).toLocaleString('pt-BR')}` : '';
  let h = titulo(`${esc(P.cidade.nome)} · ${P.cidade.uf}`, col,
    DEMO ? '' : `<button class="btn btn-linha btn-peq" id="coletar">Ler a mídia agora</button>`);
  h += `<div class="kpis">
    <div class="kpi"><b>${fmt(dias)}</b><span>dias até a eleição</span></div>
    <div class="kpi"><b>${fmt((P.tse.eleicoes.find(e => e.eleitores) || {}).eleitores)}</b><span>eleitores (TSE, última eleição)</span></div>
    <div class="kpi"><b>${men30}</b><span>notícias da cidade em 30 dias</span></div>
    <div class="kpi"><b>${P.radar.length}</b><span>nomes no radar</span></div></div>`;
  h += `<div class="aviso"><b>Uso interno.</b> ${esc(pv.aviso || 'Estimativa interna de cenário. Não é pesquisa eleitoral (Lei 9.504/97, art. 33): não divulgue.')}</div>`;
  if (!pv.ok) return h + `<div class="caixa"><div class="vazio">${esc(pv.motivo)}</div></div><div class="caixa"><h3>Menções na mídia por semana (12 semanas)</h3>${grafSemanas()}</div>`;
  const nomesSinal = {pesquisa: 'Pesquisas registradas', historico: 'Votos oficiais', redes: 'Redes', midia: 'Mídia'};
  h += `<div class="g2"><div class="caixa"><h3>Cenário estimado <span class="tag ${pv.confianca === 'baixa' ? 'a' : 'ok'}">confiança ${pv.confianca}</span></h3>`;
  for (const l of pv.linhas) {
    const f = fichasById[l.id] || {};
    h += `<div class="cand">${foto(f.foto, l.nome, l.cor)}<div><div class="nome">${esc(l.nome)}</div>
      <div class="faixa">faixa provável ${l.faixa[0]}% a ${l.faixa[1]}% · chance de vencer ${l.chance}%</div>
      <div class="trilho"><i style="left:${l.faixa[0]}%;width:${l.faixa[1] - l.faixa[0]}%;background:${l.cor}"></i><b style="width:${l.estimativa}%;background:${l.cor}"></b></div></div>
      <div class="num">${l.estimativa}%<small>dos válidos</small></div></div>`;
  }
  h += `<p class="nota" style="margin-top:12px">Sinais usados: ${pv.sinais_usados.map(s => nomesSinal[s]).join(', ')}.
    ${pv.sinais_usados.includes('pesquisa') ? '' : 'Sem pesquisa registrada a faixa fica larga: cadastre pesquisas na aba Pesquisas.'}</p></div>`;
  h += `<div class="caixa"><h3>De onde vem cada número</h3><table><tr><th></th>${pv.sinais_usados.map(s => `<th>${nomesSinal[s]}<br><span class="nota">peso ${Math.round(pv.pesos[s] / Object.values(pv.pesos).reduce((a, b) => a + b, 0) * 100)}%</span></th>`).join('')}</tr>`;
  for (const l of pv.linhas) h += `<tr><td><b>${esc(l.nome)}</b></td>${pv.sinais_usados.map(s => `<td>${l.sinais[s]}%</td>`).join('')}</tr>`;
  h += `</table><p class="nota" style="margin-top:10px">Redes e mídia mostram força de presença, não voto: por isso pesam menos e são suavizadas. Votos oficiais = melhor votação de cada um na cidade (2024 ou 2026); vice leva metade dos votos da chapa.</p></div></div>`;
  h += `<div class="caixa"><h3>Menções na mídia por semana (12 semanas)</h3>${grafSemanas()}</div>`;
  return h;
}

function grafSemanas() {
  const ids = P.pessoas.map(p => p.id).filter(id => P.semanas[id]);
  if (!ids.length) return '<div class="vazio">Ainda sem menções suficientes. A leitura roda a cada 6 horas.</div>';
  const W = 900, H = 200, max = Math.max(1, ...ids.flatMap(id => P.semanas[id]));
  const x = i => 30 + i * (W - 50) / 11, y = v => H - 24 - v * (H - 44) / max;
  let s = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">`;
  for (let k = 0; k <= max; k += Math.max(1, Math.ceil(max / 4))) s += `<line x1="30" x2="${W - 20}" y1="${y(k)}" y2="${y(k)}" stroke="#EEE"/><text x="4" y="${y(k) + 4}" font-size="11" fill="#8A96A6">${k}</text>`;
  for (let i = 0; i < 12; i++) if (i % 2 === 1) s += `<text x="${x(i)}" y="${H - 6}" font-size="11" fill="#8A96A6" text-anchor="middle">${i === 11 ? 'esta' : (11 - i) + ' sem.'}</text>`;
  for (const id of ids) s += `<polyline fill="none" stroke="${corP(id)}" stroke-width="2.5" stroke-linejoin="round" points="${P.semanas[id].map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`;
  s += '</svg><div class="legenda">' + ids.map(id => `<span><i style="background:${corP(id)}"></i>${esc(nomeP(id))}</span>`).join('') + '</div>';
  return s;
}

/* ---------------- Radar ---------------- */
function radar() {
  let h = titulo('Quem pode chegar', 'Nomes com movimentação: quem tem ou já teve mandato, quem já disputou e quem nunca foi à urna mas aparece na vida pública. Sem ranking: cada grupo se compara só dentro dele.');
  h += `<div class="aviso"><b>Por que separado e sem nota única?</b> Quem tem mandato aparece mais na imprensa, na Câmara e nas redes por causa do cargo. Colocar todo mundo numa régua só favorece quem já está no poder. Por isso cada grupo é medido pelo que dá para medir nele.</div>`;
  const ord = l => [...l].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const fora = P.radar.filter(r => r.prefeito_2028 && !r.prefeito_2028.pode);
  const ok = P.radar.filter(r => !(r.prefeito_2028 && !r.prefeito_2028.pode));
  const com = ok.filter(r => r.mandatos > 0), disputou = ok.filter(r => !r.mandatos && !r.nunca_candidato), nunca = ok.filter(r => !r.mandatos && r.nunca_candidato);
  h += `<div class="caixa"><h3>Têm ou já tiveram mandato (${com.length})</h3><p class="nota">Prefeitos, vices e vereadores eleitos desde 2000 (TSE). Medidos por mandatos, votos e trabalho registrado.</p>${tabelaRadar(ord(com))}</div>`;
  h += `<div class="caixa"><h3>Já disputaram, mas nunca foram eleitos (${disputou.length})</h3><p class="nota">Medidos pelos votos que já tiveram, redes e imprensa.</p>${tabelaRadar(ord(disputou))}</div>`;
  h += `<div class="caixa"><h3>Nunca disputaram eleição (${nunca.length})</h3><p class="nota">Medidos por presença pública: redes, imprensa, mobilização e reconhecimento (moções, uso da tribuna).</p>${tabelaRadar(ord(nunca))}</div>`;
  if (fora.length) h += `<div class="caixa"><h3>Não podem ser prefeito em 2028, mas pesam como apoio</h3>${tabelaRadar(ord(fora))}</div>`;
  return h + `<p class="nota">Nomes vêm de notícias públicas e dos resultados oficiais. Um nome aqui é só sinal de movimentação, nunca afirmação de candidatura.</p>`;
}

function tabelaRadar(lista) {
  let h = `<table><tr><th></th><th>Nome</th><th>Sinal</th><th>Mandatos</th><th>Votos 2024</th><th>Redes</th><th>Menções</th><th></th></tr>`;
  for (const r of lista) {
    h += `<tr><td>${foto(r.foto, r.nome, '#8A96A6', 'p')}</td><td><b>${esc(r.nome)}</b><br><span class="nota">${perfilTxt(r.perfil)}${esc(r.partido || '')} ${r.cargo_2024 ? '· ' + esc(r.cargo_2024) + ' 2024' + (r.posicao_2024 ? ' (' + r.posicao_2024 + 'º)' : '') : ''}</span></td>
      <td><span class="tag ${r.prefeito_2028 && !r.prefeito_2028.pode ? 'ruim' : r.eleito_2024 ? 'ok' : r.votos_2024 ? '' : 'q'}">${esc(r.sinal)}</span>${r.prefeito_2028 && r.prefeito_2028.motivo ? `<br><span class="nota">${esc(r.prefeito_2028.motivo)}</span>` : ''}</td>
      <td>${r.mandatos ? `<b>${r.mandatos}</b><br><span class="nota">${esc((r.mandatos_lista || []).join(', '))}</span>` : (r.nunca_candidato ? '<span class="tag q">nunca disputou</span>' : '0')}${r.primeiro_mandato ? ' <span class="tag a">1º mandato</span>' : ''}</td>
      <td>${r.votos_2024 ? fmt(r.votos_2024) + (r.vice_de ? `<br><span class="nota">vice de ${esc(r.vice_de)}</span>` : '') : '–'}</td>
      <td>${r.redes ? `${fmt(r.redes.seguidores)} seg.<br><span class="nota">${fmt(r.redes.views)} views/post</span>` : '–'}</td><td>${r.mencoes}</td>
      <td>${r.monitorado ? '<span class="tag">acompanhado</span>' : DEMO ? '' : `<button class="btn btn-linha btn-peq" data-seguir="${esc(r.nome)}">Acompanhar</button>`}</td></tr>`;
  }
  return h + '</table>';
}

function perfilTxt(pf) {
  if (!pf || !pf.ocupacao) return '';
  const idade = pf.nascimento ? Math.floor((Date.now() - new Date(pf.nascimento.split('/').reverse().join('-'))) / 3.15576e10) : '';
  return esc(pf.ocupacao) + (idade ? ', ' + idade + ' anos' : '') + ' · ';
}
const mandTag = c => c.mandatos == null ? '' : c.primeiro_mandato ? '<span class="tag a">1º mandato</span>' : `<span class="tag">${c.mandatos}º mandato</span>`;

/* ---------------- Cruzar perfis ---------------- */
function cruzar() {
  const C = P.cruzar || {ligacoes: [], perfis: {}}, porId = Object.fromEntries(P.fichas.map(f => [f.id, f]));
  const rad = Object.fromEntries(P.radar.filter(r => r.pessoa_id).map(r => [r.pessoa_id, r]));
  let h = titulo('Cruzar perfis', 'Todos os acompanhados lado a lado: carreira, voto, redes, imprensa e temas. Embaixo, o que liga um ao outro.',
    DEMO ? '' : `<button class="btn btn-linha btn-peq" id="todos">Acompanhar todos do radar</button>`);
  h += `<div class="caixa" style="overflow-x:auto"><table><tr><th></th><th>Nome</th><th>Pode ser prefeito em 2028?</th><th>Mandatos</th><th>Votos 2024</th><th>Redes</th><th>Ritmo</th><th>Imprensa</th><th>Temas</th><th>Anda com</th></tr>`;
  const lista = [...P.fichas].sort((a, b) => ((rad[b.id] || {}).pontos || 0) - ((rad[a.id] || {}).pontos || 0));
  for (const f of lista) {
    const r = rad[f.id] || {}, pf = C.perfis[f.id] || {}, re = f.redes;
    const p28 = f.prefeito_2028 || {pode: true};
    h += `<tr><td>${foto(f.foto, f.nome, f.cor, 'p')}</td><td><b>${esc(f.nome)}</b><br><span class="nota">${perfilTxt(f.perfil).replace(/ · $/, '')}</span></td>
      <td>${p28.pode ? (p28.atencao ? '<span class="tag a">sim, conferir</span>' : '<span class="tag ok">sim</span>') : '<span class="tag ruim">não</span>'}</td>
      <td>${esc(String(f.mandatos).split(' ')[0])}${f.primeiro_mandato === 'sim' ? ' <span class="tag a">1º</span>' : ''}</td>
      <td>${r.votos_2024 ? fmt(r.votos_2024) : '–'}</td>
      <td>${re ? `${fmt(re.seguidores)} seg.<br><span class="nota">${fmt(re.views)} views · ${fmt(re.curtidas)} curt.</span>` : `<span class="nota">${f.instagram ? 'sem leitura' : 'falta o @'}</span>`}</td>
      <td>${pf.posts_30d != null ? pf.posts_30d + ' posts/mês<br><span class="nota">último ' + esc(pf.ultimo_post) + '</span>' : '–'}</td>
      <td>${f.mencoes_90d} ${f.mencoes_90d ? tomTag(f.tom_90d) : ''}</td>
      <td>${(f.temas || []).slice(0, 3).map(([t]) => `<span class="tag">${esc(t)}</span>`).join(' ') || '–'}</td>
      <td class="nota">${(pf.parceiros || []).slice(0, 4).map(x => '@' + esc(x)).join(' ') || '–'}</td></tr>`;
  }
  h += '</table></div>';
  h += `<div class="caixa"><h3>O que liga um ao outro</h3>`;
  if (!C.ligacoes.length) h += '<div class="vazio">Nenhuma ligação ainda. Acompanhe mais nomes e leia as redes para aparecerem parcerias.</div>';
  for (const l of C.ligacoes) {
    const a = porId[l.a] || {nome: l.a}, b = porId[l.b] || {nome: l.b};
    h += `<div class="not" style="grid-template-columns:auto auto 1fr;align-items:center">${foto(a.foto, a.nome, a.cor, 'p')}${foto(b.foto, b.nome, b.cor, 'p')}
      <div><b>${esc(a.nome)} ↔ ${esc(b.nome)}</b><div class="meta">${l.motivos.map(esc).join(' · ')}</div></div></div>`;
  }
  h += `<p class="nota" style="margin-top:10px">Ligações vêm de dados públicos: resultados do TSE, notícias e posts públicos (parceria = post em conjunto ou marcação). Mostram proximidade, não acordo político.</p></div>`;
  return h;
}

/* ---------------- Fichas ---------------- */
function fichas() {
  let h = titulo('Fichas', 'Cada nome acompanhado: foto oficial do TSE, todas as votações na cidade, mídia, temas, redes e o checklist de elegibilidade.');
  h += '<div class="fichas">';
  for (const f of P.fichas) {
    const r = f.redes;
    h += `<div class="ficha" style="--c:${f.cor}"><div class="top">${foto(f.foto, f.nome, f.cor, 'g')}<div><h3>${esc(f.nome)}</h3>
      <div class="papel">${esc(f.papel)}${f.candidato ? ' · <span class="tag q">no cenário</span>' : ''}${f.prefeito_2028 && !f.prefeito_2028.pode ? ' <span class="tag ruim">não pode ser prefeito em 2028</span>' : ''}</div>
      ${f.instagram ? `<div class="nota">@${esc(f.instagram)}</div>` : ''}</div></div>
      <dl><dt>Mandatos</dt><dd>${esc(f.mandatos)}</dd>
      <dt>1º mandato?</dt><dd>${esc(f.primeiro_mandato)}</dd>
      <dt>Perfil</dt><dd>${f.perfil && f.perfil.ocupacao ? perfilTxt(f.perfil).replace(/ · $/, '') + (f.perfil.instrucao ? ' · ' + esc(f.perfil.instrucao) : '') : '–'}</dd>
      <dt>Mídia (90 dias)</dt><dd>${f.mencoes_90d} menções ${f.mencoes_90d ? tomTag(f.tom_90d) : ''}</dd>
      <dt>Temas</dt><dd>${f.temas.length ? f.temas.map(([t, n]) => `${esc(t)} (${n})`).join(', ') : '–'}</dd>
      <dt>Redes</dt><dd>${r ? `${fmt(r.seguidores)} seguidores · ${fmt(r.views)} views · ${fmt(r.curtidas)} curtidas · ${fmt(r.comentarios)} coment. <span class="nota">(${esc(r.data)})</span>` : 'sem registro'}</dd></dl>
      <b style="font-size:.85rem">Carreira eleitoral na cidade (2000 a 2026)</b><ul>${(f.carreira || []).length ? f.carreira.map(d => `<li>${d.ano} · ${esc(d.cargo)} · ${esc(d.partido || '')}${d.votos ? ' · <b>' + fmt(d.votos) + '</b> votos' : ''} · ${d.eleito ? '<span class="tag ok">' + esc(d.resultado) + '</span>' : esc(d.resultado)}</li>`).join('') : '<li>Nunca disputou eleição na cidade desde 2000</li>'}</ul>
      <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:600;font-size:.88rem">Checklist de elegibilidade</summary><ul>
      ${f.elegibilidade.map(e => `<li${e.impede ? ' style="color:var(--verm)"' : ''}>${esc(e.item)}<br><span class="nota">${esc(e.base)} · <b>${esc(e.status)}</b></span></li>`).join('')}</ul>
      <p class="nota">Orientativo. Confirme com advogado eleitoral.</p></details></div>`;
  }
  h += '</div>';
  const pref = P.tse.eleicoes.find(e => e.ano === '2024' && e.cargo === 'Prefeito');
  const ver = P.tse.eleicoes.find(e => e.ano === '2024' && e.cargo === 'Vereador');
  if (pref || ver) {
    h += `<div class="caixa" style="margin-top:24px"><h3>Eleitos em 2024 na cidade</h3><div class="mini">`;
    for (const c of (pref ? pref.candidatos.filter(c => /^eleito/i.test(c.situacao)) : []))
      h += `<div>${foto(c.foto_local, c.nome, '#2B6CB0')}<b>${esc(tc(c.nome))}</b>Prefeito · ${esc(c.partido)}<br>${fmt(c.votos)} votos<br>${mandTag(c)}${c.vice?.length ? '<br>vice: ' + esc(tc(c.vice[0])) + (c.vice_info ? ' (' + c.vice_info[0].mandatos + 'º mandato)' : '') : ''}</div>`;
    for (const c of (ver ? ver.candidatos.filter(c => /^eleito/i.test(c.situacao)) : []))
      h += `<div>${foto(c.foto_local, c.nome, '#11865A')}<b>${esc(tc(c.nome))}</b>Vereador · ${esc(c.partido)}<br>${fmt(c.votos)} votos<br>${mandTag(c)}</div>`;
    h += `</div><p class="nota" style="margin-top:10px">Mandatos contados com os dados abertos do TSE de 2016 a 2026 (vereador, prefeito, vice e deputado). Mandatos antes de 2016 não entram.</p></div>`;
  }
  return h;
}
const tc = s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase());

/* ---------------- Votos oficiais ---------------- */
let CARGO = 0;
function votos() {
  const el = P.tse.eleicoes;
  let h = titulo('Votos oficiais na cidade', 'Resultados do TSE (resultados.tse.jus.br) só desta cidade: municipais de 2024 e gerais de 2026.');
  if (!el.length) return h + '<div class="caixa vazio">Sem dados do TSE para esta cidade ainda.</div>';
  h += `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">${el.map((e, i) => `<button class="btn btn-peq ${i === CARGO ? 'btn-quente' : 'btn-linha'}" data-cargo="${i}">${esc(e.cargo)} ${e.ano}</button>`).join('')}</div>`;
  const e = el[CARGO];
  h += `<div class="kpis"><div class="kpi"><b>${fmt(e.eleitores)}</b><span>eleitores</span></div><div class="kpi"><b>${fmt(e.comparecimento)}</b><span>votaram</span></div>
    <div class="kpi"><b>${e.abstencao_pct}%</b><span>abstenção</span></div><div class="kpi"><b>${fmt(e.brancos + e.nulos)}</b><span>brancos e nulos</span></div></div>`;
  h += `<div class="caixa"><table><tr><th></th><th>#</th><th>Candidato</th><th>Partido</th><th>Votos na cidade</th><th>%</th><th>Situação</th></tr>`;
  e.candidatos.slice(0, 40).forEach((c, i) => {
    h += `<tr><td>${foto(c.foto_local, c.nome, '#8A96A6', 'p')}</td><td>${i + 1}</td><td><b>${esc(tc(c.nome))}</b>${c.vice?.length ? `<br><span class="nota">vice: ${esc(tc(c.vice[0]))}</span>` : ''}</td>
      <td>${esc(c.partido)}</td><td>${fmt(c.votos)}</td><td>${c.pct}%</td><td><span class="tag ${/^eleito/i.test(c.situacao) ? 'ok' : ''}">${esc(c.situacao)}</span></td></tr>`;
  });
  return h + '</table></div>';
}

/* ---------------- Mídia ---------------- */
let FILTRO = '';
function midia() {
  const lista = P.noticias.filter(n => !FILTRO || n.pessoa === FILTRO);
  let h = titulo('Mídia', 'Notícias públicas lidas a cada 6 horas (Google Notícias e feeds dos portais locais). O tom é automático: confira a matéria antes de tirar conclusão.');
  h += `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px"><button class="btn btn-peq ${!FILTRO ? 'btn-quente' : 'btn-linha'}" data-f="">Tudo</button>
    ${[...new Set(P.noticias.map(n => n.pessoa))].map(id => `<button class="btn btn-peq ${FILTRO === id ? 'btn-quente' : 'btn-linha'}" data-f="${esc(id)}">${esc(nomeP(id))}</button>`).join('')}</div>`;
  h += '<div class="caixa">';
  if (!lista.length) h += '<div class="vazio">Nada por aqui ainda.</div>';
  for (const n of lista.slice(0, 120)) {
    const temas = JSON.parse(n.temas || '[]');
    h += `<div class="not"><span class="bola" style="background:${n.tom > .15 ? 'var(--verde)' : n.tom < -.15 ? 'var(--verm)' : '#C6CCD5'}"></span><div>
      ${n.link ? `<a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.titulo)}</a>` : `<b>${esc(n.titulo)}</b>`}
      <div class="meta">${esc(n.fonte)} · ${dataBR(n.data)} · ${esc(nomeP(n.pessoa))} ${temas.map(t => `<span class="tag">${esc(t)}</span>`).join(' ')}</div></div></div>`;
  }
  return h + '</div>';
}

/* ---------------- Temas ---------------- */
function temas() {
  const cid = Object.fromEntries(P.temas_cidade), pess = P.pessoas.filter(p => p.id !== '_cidade');
  const max = Math.max(1, ...Object.values(cid));
  let h = titulo('Cruzamento de temas', 'Do que a cidade fala na mídia (últimos 6 meses) e quem aparece em cada tema. Tema muito falado e sem dono é espaço para ocupar.');
  h += `<div class="caixa" style="overflow-x:auto"><div class="mapa" style="grid-template-columns:200px 110px repeat(${pess.length},minmax(90px,1fr))">
    <div class="cel cab">Tema</div><div class="cel cab">Cidade</div>${pess.map(p => `<div class="cel cab" style="text-align:center">${esc(p.nome)}</div>`).join('')}`;
  const ops = [];
  for (const t of P.temas) {
    const v = cid[t] || 0;
    h += `<div class="cel cab">${esc(t)}</div><div class="cel" style="background:rgba(228,87,46,${(.08 + .6 * v / max).toFixed(2)})">${v}</div>`;
    let dono = 0;
    for (const p of pess) {
      const n = (P.cruzamento[p.id] || {})[t] || 0; dono = Math.max(dono, n);
      h += `<div class="cel" style="background:${n ? p.cor + '33' : '#F6F6F3'}">${n || '·'}</div>`;
    }
    if (v >= 2 && dono <= 1) ops.push([t, v]);
  }
  h += '</div></div>';
  h += `<div class="caixa"><h3>Temas sem dono</h3>${ops.length ? '<ul style="list-style:none">' + ops.sort((a, b) => b[1] - a[1]).map(([t, v]) => `<li style="padding:6px 0"><b>${esc(t)}</b>: ${v} notícias na cidade e quase ninguém associado.</li>`).join('') + '</ul>' : '<div class="vazio">Nenhum tema livre com os dados de agora.</div>'}</div>`;
  return h;
}

/* ---------------- Vice ---------------- */
let VICE = '';
function vice() {
  const cands = P.pessoas.filter(p => p.candidato);
  VICE = VICE || (cands.find(p => p.principal) || cands[0] || {}).id;
  let h = titulo('Quem pode ser um bom vice', 'Cruza os perfis dos vereadores mais votados de 2024 com o candidato: voto próprio, temas que ele completa, partido fora do bloco adversário e tom na mídia.');
  h += `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">${cands.map(p => `<button class="btn btn-peq ${p.id === VICE ? 'btn-quente' : 'btn-linha'}" data-vice="${p.id}">Para ${esc(p.nome)}</button>`).join('')}</div>`;
  if (DEMO && !Object.keys(P.vice).length) return h + '<div class="caixa vazio">A sugestão de vice cruza os perfis com a estratégia do cliente: fica só no painel dos assinantes.</div>';
  const l = P.vice[VICE] || [];
  h += `<div class="caixa"><table><tr><th></th><th>Nome</th><th>Votos 2024</th><th>Completa os temas</th><th>Partido</th><th>Tom na mídia</th><th>Pontos</th></tr>`;
  for (const v of l) h += `<tr><td>${foto(v.foto, v.nome, '#8A96A6', 'p')}</td><td><b>${esc(v.nome)}</b>${v.eleito_2024 ? ' <span class="tag ok">vereador</span>' : ''}</td><td>${fmt(v.votos_2024)}</td>
    <td>${v.temas_que_completa.map(t => `<span class="tag">${esc(t)}</span>`).join(' ') || '–'}</td>
    <td>${esc(v.partido)} ${v.mesmo_partido_do_bloco_rival ? '<span class="tag ruim">bloco rival</span>' : ''}</td><td>${v.tom_midia == null ? '–' : tomTag(v.tom_midia)}</td><td><b>${v.pontos}</b></td></tr>`;
  if (!l.length) h += '<tr><td colspan="7" class="vazio">Sem dados de vereadores para esta cidade.</td></tr>';
  return h + `</table><p class="nota" style="margin-top:12px">Lista para abrir conversa, não decisão. Antes de convidar, confira elegibilidade, filiação até 6 meses antes da eleição e afinidade pessoal.</p></div>`;
}

/* ---------------- Pesquisas ---------------- */
function pesquisas() {
  const cands = P.pessoas.filter(p => p.candidato);
  let h = titulo('Pesquisas registradas', 'Só entram pesquisas com número de registro no TSE (sistema PesqEle). Elas são o sinal mais forte do cenário.');
  if (!DEMO) h += `<div class="caixa"><h3>Cadastrar pesquisa</h3><form class="linha" id="fp">
    <div><label>Instituto</label><input name="instituto" required></div>
    <div><label>Registro no TSE</label><input name="registro" placeholder="MG-00000/2028" required></div>
    <div><label>Data do campo</label><input name="data" type="date" required></div>
    <div><label>Entrevistas</label><input name="amostra" type="number" min="50" required></div>
    <div><label>Margem (±%)</label><input name="margem" type="number" step="0.1"></div>
    <div><label>Tipo</label><select name="tipo"><option>estimulada</option><option>espontânea</option></select></div>
    ${cands.map(p => `<div><label>${esc(p.nome)} (%)</label><input name="r_${p.id}" type="number" step="0.1" required></div>`).join('')}
    <div><label>Indecisos, brancos e nulos (%)</label><input name="indecisos" type="number" step="0.1"></div>
    <div><button class="btn btn-quente">Salvar</button></div></form><div class="erro" id="ep"></div></div>`;
  h += `<div class="caixa"><table><tr><th>Data</th><th>Instituto</th><th>Registro</th><th>Amostra</th><th>Resultados</th><th></th></tr>`;
  for (const r of P.pesquisas) {
    const res = JSON.parse(r.resultados || '{}');
    h += `<tr><td>${esc(r.data)}</td><td>${esc(r.instituto)}</td><td>${esc(r.registro)}</td><td>${fmt(r.amostra)} (±${r.margem}%)</td>
      <td>${Object.entries(res).map(([k, v]) => `${esc(nomeP(k))} ${v}%`).join(' · ')}</td><td>${DEMO ? '' : `<button class="btn btn-linha btn-peq" data-apagar="pesquisa:${r.id}">Apagar</button>`}</td></tr>`;
  }
  if (!P.pesquisas.length) h += '<tr><td colspan="6" class="vazio">Nenhuma pesquisa registrada cadastrada.</td></tr>';
  return h + '</table></div>';
}

/* ---------------- Redes ---------------- */
function redes() {
  let h = titulo('Redes sociais', 'Números públicos dos perfis. Com a chave do Apify, o robô lê todos os perfis toda semana; sem ela, anote aqui a mediana dos últimos posts.',
    DEMO ? '' : `<button class="btn btn-quente btn-peq" id="lerredes">Ler as redes agora</button>`);
  if (!DEMO) h += `<div class="caixa"><h3>Anotar números</h3><form class="linha" id="fr">
    <div><label>Pessoa</label><select name="pessoa">${P.pessoas.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select></div>
    <div><label>Rede</label><select name="rede"><option>Instagram</option><option>TikTok</option><option>Facebook</option><option>YouTube</option></select></div>
    <div><label>Data</label><input name="data" type="date" required value="${new Date().toISOString().slice(0, 10)}"></div>
    <div><label>Seguidores</label><input name="seguidores" type="number"></div>
    <div><label>Views (mediana)</label><input name="views" type="number" required></div>
    <div><label>Curtidas (mediana)</label><input name="curtidas" type="number" required></div>
    <div><label>Comentários (mediana)</label><input name="comentarios" type="number" required></div>
    <div><label>Posts no mês</label><input name="posts_mes" type="number"></div>
    <div><button class="btn btn-quente">Salvar</button></div></form></div>`;
  h += `<div class="caixa"><table><tr><th>Data</th><th>Pessoa</th><th>Rede</th><th>Seguidores</th><th>Views</th><th>Curtidas</th><th>Coment.</th><th>Engaj./view</th><th></th></tr>`;
  for (const r of P.redes) h += `<tr><td>${esc(r.data)}</td><td><b>${esc(nomeP(r.pessoa))}</b></td><td>${esc(r.rede)}</td><td>${fmt(r.seguidores)}</td><td>${fmt(r.views)}</td><td>${fmt(r.curtidas)}</td><td>${fmt(r.comentarios)}</td>
    <td>${r.views ? ((r.curtidas + r.comentarios) / r.views * 100).toFixed(1) + '%' : '–'}</td><td>${DEMO ? '' : `<button class="btn btn-linha btn-peq" data-apagar="redes:${r.id}">Apagar</button>`}</td></tr>`;
  if (!P.redes.length) h += '<tr><td colspan="9" class="vazio">Nenhum número anotado.</td></tr>';
  return h + '</table></div>';
}

/* ---------------- Ajustes ---------------- */
function ajustes() {
  if (DEMO) return titulo('Ajustes', '') + '<div class="caixa vazio">Na versão contratada você escolhe quem acompanhar, cadastra cidades e cria acessos para a sua equipe.</div>';
  let h = titulo('Ajustes', 'Quem acompanhar nesta cidade. Marque "no cenário" para quem deve entrar na estimativa.');
  h += `<div class="caixa"><table><tr><th>Nome</th><th>Papel</th><th>No cenário</th><th>Mandatos</th><th>Bloco</th><th></th></tr>`;
  for (const p of P.pessoas) h += `<tr><td><b style="color:${p.cor}">${esc(p.nome)}</b></td><td>${esc(p.papel || '')}</td><td>${p.candidato ? 'sim' : 'não'}</td>
    <td>${esc((P.fichas.find(f => f.id === p.id) || {}).mandatos || '')}</td><td></td><td><button class="btn btn-linha btn-peq" data-editar="${p.id}">Editar</button></td></tr>`;
  h += `</table></div><div class="caixa"><h3 id="tf">Acompanhar alguém novo</h3><form class="linha" id="fpess">
    <input type="hidden" name="id">
    <div><label>Nome</label><input name="nome" required></div>
    <div><label>Papel</label><input name="papel" placeholder="Vereador, pré-candidato..."></div>
    <div><label>Instagram (sem @)</label><input name="instagram"></div>
    <div><label>Nome de urna (TSE)</label><input name="nome_tse" placeholder="como aparece na urna"></div>
    <div><label>Palavras para achar na mídia</label><input name="palavras" placeholder="separe por vírgula"></div>
    <div><label>Mandatos</label><input name="mandatos" placeholder="ex.: 2 (vereador 2016 e 2020)"></div>
    <div><label>1º mandato?</label><select name="primeiro_mandato"><option>PENDENTE</option><option>sim</option><option>não</option></select></div>
    <div><label>Bloco</label><select name="bloco"><option value="">neutro</option><option value="aliado">aliado</option><option value="adversario">adversário</option></select></div>
    <div><label>Cor</label><input name="cor" type="color" value="#2B6CB0"></div>
    <div><label><input name="candidato" type="checkbox" style="width:auto"> No cenário</label></div>
    <div><button class="btn btn-quente">Salvar</button></div></form><div class="erro" id="epess"></div></div>`;
  if (EU.admin) h += `<div class="g2"><div class="caixa"><h3>Nova cidade</h3><form class="linha" id="fcid">
      <div><label>Cidade</label><input name="nome" required></div><div><label>UF</label><input name="uf" maxlength="2" required></div>
      <div><label>Feed RSS de portal local (opcional)</label><input name="feed"></div><div><button class="btn btn-quente">Adicionar</button></div></form>
      <p class="nota" style="margin-top:8px">Os votos do TSE e as fotos entram na hora; a mídia, em alguns minutos.</p><div class="erro" id="ecid"></div></div>
    <div class="caixa"><h3>Clientes (acessos vendidos)</h3><div id="lusu" class="nota">carregando…</div><form class="linha" id="fusu" style="margin-top:12px">
      <div><label>Usuário</label><input name="login" required></div><div><label>Nome</label><input name="nome"></div>
      <div><label>Senha</label><input name="senha" type="text" placeholder="vazio = mantém"></div>
      <div><label>Cidades (slugs, vírgula)</label><input name="cidades" placeholder="${esc(CIDADE)}"></div>
      <div><label>Acesso até</label><input name="validade" type="date"></div><div><button class="btn btn-quente">Salvar</button></div></form><div class="erro" id="eusu"></div></div></div>`;
  return h;
}

/* ---------------- Análise completa ---------------- */
let GRUPO = 'com';
const lnk = (t, u) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
function blocoComparativo(c) {
  const ps = c.pessoas;
  const v = n => n === null || n === undefined ? '—' : typeof n === 'string' ? esc(n) : fmt(Math.round(n));
  const tab = `<div style="overflow-x:auto"><table class="cmp"><tr><th></th>${ps.map(p => `<th>${esc(p.nome)}${p.disputa ? '' : '<br><small class="nota">não pode ser prefeito</small>'}</th>`).join('')}</tr>
    ${c.linhas.map(l => { const vals = ps.filter(p => p.disputa).map(p => typeof l.valores[p.id] === 'number' ? l.valores[p.id] : -1); const mx = Math.max(...vals);
      return `<tr><td title="${esc(l.explica)}">${esc(l.metrica)}</td>${ps.map(p => `<td${p.disputa && l.valores[p.id] === mx && mx > 0 ? ' style="font-weight:700;color:var(--verde)"' : ''}>${v(l.valores[p.id])}</td>`).join('')}</tr>`; }).join('')}</table></div>
    <div class="nota">Em verde, o maior número entre quem pode disputar a prefeitura. Fontes: TSE, Câmara, imprensa e perfis públicos.</div>`;
  const pl = c.plano_90;
  const d = s => s.split('-').reverse().join('/');
  return `<div class="caixa" style="margin-top:12px;border:2px solid var(--verde)">
    <h3>Você comparado aos adversários</h3>${tab}
    <div class="g2" style="gap:12px;margin-top:10px">
      <div><b class="mini-tit ruim">Onde você está atrás</b><ul>${c.atras.map(a => `<li>${esc(a)}</li>`).join('') || '<li class="nota">Em nenhum número</li>'}</ul></div>
      <div><b class="mini-tit ok">Onde você está na frente</b><ul>${c.frente.map(a => `<li>${esc(a)}</li>`).join('') || '<li class="nota">—</li>'}</ul></div>
    </div>
    ${c.melhorar.length ? `<b class="mini-tit ruim" style="display:block;margin-top:14px">O que melhorar, e por quê</b><ul>${c.melhorar.map(m => `<li><b>${esc(m.ponto)}.</b> ${esc(m.por_que)} <span class="nota">· ${esc(m.fonte)}</span></li>`).join('')}</ul>` : ''}
  </div>
  ${pl ? `<div class="caixa" style="margin-top:12px">
    <h3>Plano de 90 dias · ${d(pl.inicio)} a ${d(pl.fim)}</h3><p>${esc(pl.objetivo)}</p>
    <table class="cmp"><tr><th>Meta</th><th>Hoje</th><th>Em 90 dias</th></tr>${pl.metas.map(m => `<tr><td>${esc(m.meta)}</td><td>${esc(m.hoje)}</td><td><b>${esc(m.alvo)}</b></td></tr>`).join('')}</table>
    ${pl.frentes.map(f => `<b class="mini-tit" style="display:block;margin-top:14px">${esc(f.nome)}</b><ul>${f.acoes.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`).join('')}
    <b class="mini-tit" style="display:block;margin-top:14px">As três fases</b>${pl.fases.map(f => `<div class="vice-op" style="margin:6px 0"><b>${esc(f.periodo)} · ${esc(f.titulo)}</b><ul>${f.acoes.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>`).join('')}
    <div class="nota"><b>Medir em:</b> ${pl.medicoes.map(esc).join(' · ')} (a tabela acima se atualiza sozinha com a leitura semanal das redes).</div>
    <div class="aviso" style="margin-top:8px"><b>Regras:</b> ${pl.regras.map(esc).join(' · ')}</div>
  </div>` : ''}`;
}
function cartaoAnalise(x) {
  const cam = x.camara, r = x.redes;
  const d = (x.destaques || [])[0];
  return `<div class="ficha" style="--c:${x.principal ? '#0E9F6E' : x.bloco === 'adversario' ? '#64748B' : '#E4572E'}${x.comparativo ? ';grid-column:1/-1' : ''}">
    <div class="top">${foto(x.foto, x.nome, '', 'g')}<div><h3>${esc(x.nome)}</h3>
      <div class="papel">${esc(x.papel)}${x.partido ? ' · ' + esc(x.partido) : ''}</div>
      <div style="margin-top:4px">${x.tem_mandato ? `<span class="tag">${x.mandatos} mandato${x.mandatos > 1 ? 's' : ''}</span>` : '<span class="tag a">nunca teve mandato</span>'}
      ${x.primeiro_mandato === 'sim' ? '<span class="tag q">1º mandato</span>' : ''}
      ${x.prefeito_2028 && !x.prefeito_2028.pode ? '<span class="tag ruim">não pode ser prefeito em 2028</span>' : ''}
      ${x.apelo_popular ? '<span class="tag ok">apelo popular</span>' : ''}</div></div></div>
    ${d ? `<div class="destaque"><b>Ação de maior destaque</b>${lnk(d.texto, d.link)}<small>${esc(d.fonte)}</small></div>` : ''}
    ${x.comparativo ? blocoComparativo(x.comparativo) : ''}
    ${cam ? `<div class="indice"><div><b>${cam.indicacoes}</b><span>indicações</span></div><div><b>${cam.projetos}</b><span>projetos</span></div><div><b>${cam.mocoes}</b><span>moções</span></div>
      ${cam.presenca ? `<div><b>${cam.presenca.pct}%</b><span>presença (${cam.presenca.faltas} faltas em ${cam.presenca.sessoes})</span></div>` : ''}</div>
      <div class="nota">Média da Câmara: ${cam.media.indicacoes} indicações e ${cam.media.projetos} projetos por vereador. Assuntos: ${(cam.assuntos || []).filter(a => a[0] !== 'Outros').slice(0, 3).map(a => esc(a[0]) + ' (' + a[1] + ')').join(' · ') || '—'}</div>` : ''}
    ${x.executivo && x.executivo.length ? `<div class="nota" style="margin:6px 0"><b>Executivo:</b> ${x.executivo.map(esc).join(' · ')}</div>` : ''}
    ${x.mandatos_lista && x.mandatos_lista.length ? `<div class="nota"><b>Mandatos (TSE, desde 2000):</b> ${x.mandatos_lista.map(esc).join(' · ')}</div>` : ''}
    ${r && !r.fechado ? `<div class="nota" style="margin:8px 0">Instagram: ${fmt(r.seguidores)} seguidores · ${fmt(Math.round(r.views || 0))} views por vídeo · ${r.engajamento ?? '—'}% de engajamento · ${r.posts_30d ?? 0} posts no mês</div>` : ''}
    <div class="g2" style="gap:12px;margin-top:10px">
      <div><b class="mini-tit ok">Pontos fortes</b><ul>${(x.fortes || []).map(f => `<li>${esc(f)}</li>`).join('') || '<li class="nota">Sem dado suficiente</li>'}</ul></div>
      <div><b class="mini-tit ruim">Pontos fracos</b><ul>${(x.fracos || []).map(f => `<li>${esc(f)}</li>`).join('') || '<li class="nota">Nenhum ponto fraco nos dados</li>'}</ul></div>
    </div>
    ${(x.feitos || []).length ? `<details style="margin-top:10px" open><summary class="nota"><b>Feitos e aparições do último ano (${x.feitos.length})</b></summary><ul>${x.feitos.slice(0, 8).map(f => `<li><span class="nota">${esc(f.data)}</span> ${lnk(f.texto, f.link)} <span class="nota">· ${esc(f.fonte)}</span></li>`).join('')}</ul></details>` : '<div class="nota" style="margin-top:8px">Nenhum feito com data no último ano nas fontes lidas.</div>'}
    ${(x.destaques || []).length > 1 ? `<details style="margin-top:10px"><summary class="nota">Outros destaques</summary><ul>${x.destaques.slice(1).map(d => `<li>${lnk(d.texto, d.link)} <span class="nota">· ${esc(d.fonte)}</span></li>`).join('')}</ul></details>` : ''}
    ${cam && cam.atos && cam.atos.length ? `<details><summary class="nota">Últimos atos na Câmara</summary><ul>${cam.atos.map(a => `<li>${lnk(a.tipo + ' ' + a.numero, a.link)} <span class="nota">${esc(a.data)}</span><br>${esc(a.resumo)}</li>`).join('')}</ul></details>` : ''}
  </div>`;
}
function analise() {
  const A = P.analise;
  if (!A) return titulo('Análise completa') + '<div class="vazio">Disponível no painel completo.</div>';
  if (!A.com_mandato) GRUPO = 'pad';
  const lista = GRUPO === 'com' ? A.com_mandato : GRUPO === 'sem' ? A.sem_mandato : null;
  const botoes = !A.com_mandato ? '' : [['com', `Têm ou já tiveram mandato, desde 2000 (${A.com_mandato.length})`], ['sem', `Nunca tiveram mandato (${A.sem_mandato.length})`], ['pad', 'Padrões da cidade']]
    .map(([k, t]) => `<button class="btn btn-peq ${GRUPO === k ? 'btn-quente' : 'btn-linha'}" data-grupo="${k}">${t}</button>`).join(' ');
  let h = titulo('Análise completa', A.com_mandato ? 'Cada pessoa com a ação de maior destaque, a aferição do trabalho, os pontos fortes e os fracos. Tudo de fonte pública: TSE, Câmara Municipal, imprensa e perfis públicos.' : 'Padrões da cidade a partir de dados públicos. A análise de cada pessoa (destaques, pontos fortes e fracos) e os indicados ficam no painel dos assinantes.', `<div>${botoes}</div>`);
  if (lista) {
    const ord = [...lista].sort((a, b) => (b.principal - a.principal) || a.nome.localeCompare(b.nome, 'pt-BR'));
    const cm = A.indicados && A.indicados.como_medimos;
    if (cm) h += `<div class="aviso"><b>Como este grupo é medido:</b> ${(GRUPO === 'com' ? cm.com_mandato : cm.sem_mandato).map(esc).join(' · ')}. Sem nota e sem ranking: em ordem alfabética.</div>`;
    h += `<div class="fichas">${ord.map(cartaoAnalise).join('')}</div>`;
  } else {
    h += A.padroes.map(p => `<div class="caixa"><h3>${esc(p.titulo)}</h3><p>${esc(p.texto)}</p>
      ${p.barras ? `<div class="barras">${p.barras.map(([k, v]) => { const m = Math.max(...p.barras.map(b => b[1])) || 1; return `<div><span>${esc(k)}</span><i style="width:${Math.max(2, 100 * v / m)}%"></i><b>${v}${p.unidade || ''}</b></div>`; }).join('')}</div>` : ''}
      ${p.leitura ? `<p class="leitura"><b>Leitura:</b> ${esc(p.leitura)}</p>` : ''}<div class="nota">Fonte: ${esc(p.fonte)}</div></div>`).join('');
  }
  return h;
}

/* ---------------- Indicados 2028 ---------------- */
function indicados() {
  const A = P.analise;
  if (!A || !A.indicados) return titulo('Indicados 2028') + '<div class="vazio">Disponível no painel completo.</div>';
  const I = A.indicados;
  let h = titulo('Indicados para 2028', 'Prefeito, vice e vereador: quem os dados apontam, separado entre quem tem ou teve mandato e quem nunca teve. Sem nota e sem ranking.');
  h += `<div class="aviso"><b>Uso interno.</b> ${esc(I.regra)}</div>`;
  const cartao = x => `<div class="cand" style="grid-template-columns:52px 1fr">${foto(x.foto, x.nome)}<div><div class="nome">${esc(x.nome)} ${x.partido ? '<span class="nota">· ' + esc(x.partido) + '</span>' : ''} ${x.principal ? '<span class="tag ok">você</span>' : ''}</div>
     <div class="faixa">${esc(x.papel || '')}${x.mandatos_lista && x.mandatos_lista.length ? ' · ' + x.mandatos_lista.map(esc).join(', ') : ''}</div>
     <div class="faixa" style="color:var(--verde)">${(x.por_que || []).map(esc).join(' · ')}</div>${x.cuidado && x.cuidado.length ? `<div class="faixa" style="color:var(--verm)">Cuidado: ${x.cuidado.map(esc).join(' · ')}</div>` : ''}</div></div>`;
  h += `<div class="g2"><div class="caixa"><h3>Prefeito: nomes que têm ou já tiveram mandato</h3><p class="nota">Ex-prefeitos, vices e vereadores com voto ou candidatura. Ordem alfabética.</p>${I.prefeito_com_mandato.map(cartao).join('') || '<div class="vazio">Nenhum.</div>'}</div>
    <div class="caixa"><h3>Prefeito: nomes que nunca tiveram mandato</h3><p class="nota">Medidos por mobilização, redes, imprensa e reconhecimento público.</p>${I.prefeito_sem_mandato.map(cartao).join('') || '<div class="vazio">Nenhum.</div>'}</div></div>`;
  const linhas = [['Votos 2024 (próprios)', 'votos_2024'], ['Mandatos', 'mandatos'], ['Áreas de atuação', 'areas'], ['Gênero', 'genero'], ['Partido', 'partido'], ['Grupo', 'grupo'], ['Seguidores', 'seguidores'], ['Câmara', 'camara'], ['Imprensa no ano', 'imprensa_12m']];
  const cmp = (a, b) => `<table class="cmp"><tr><th></th><th>Prefeito</th><th>Vice</th></tr>${linhas.map(([t, k]) => `<tr><td>${t}</td><td>${esc(typeof a[k] === 'number' ? fmt(a[k]) : a[k] ?? '—')}</td><td>${esc(typeof b[k] === 'number' ? fmt(b[k]) : b[k] ?? '—')}</td></tr>`).join('')}</table>`;
  h += `<h3 style="margin:26px 0 6px">Cenários de composição: prefeito + vice</h3><p class="nota" style="margin-bottom:12px">Para cada nome que pode encabeçar, até quatro jeitos de montar a chapa: <b>Equilíbrio</b> (quem mais completa), <b>Mais votos</b> (voto próprio), <b>Experiência</b> (mandato ou Executivo) e <b>Renovação</b> (cara nova). Em cada um, o motivo do cruzamento e os dois lado a lado.</p>`;
  h += I.chapas.map(c => `<div class="caixa" style="border-top:4px solid ${c.prefeito.principal ? '#0E9F6E' : '#2563EB'}">
     <div class="top" style="display:flex;gap:14px;align-items:center;margin-bottom:10px">${foto(c.prefeito.foto, c.prefeito.nome, '', 'g')}<div><span class="nota">Cabeça de chapa</span><h3 style="margin:0">${esc(c.prefeito.nome)}</h3><div class="nota">${esc(c.prefeito.papel || '')}</div></div></div>
     <div class="fichas">${(c.cenarios || []).map(e => `<div class="ficha" style="--c:#F4A259"><div class="nota" style="font-weight:700;text-transform:uppercase;letter-spacing:.04em">${e.tipos.map(esc).join(' + ')}</div>
       <div class="top" style="margin:6px 0">${foto(e.vice.foto, e.vice.nome, '', 'p')}<div><b>Vice: ${esc(e.vice.nome)}</b><div class="nota">${esc(e.vice.partido || '')}${e.vice.tem_mandato ? '' : ' · nunca teve mandato'}</div></div></div>
       <div class="nota">Critério: ${esc(e.criterio)}</div>
       <b class="mini-tit ok" style="margin-top:8px">Por que cruzar os dois</b><ul>${e.motivos.map(m => `<li class="${m.startsWith('atenção') ? 'alerta' : ''}">${esc(m)}</li>`).join('') || '<li>—</li>'}</ul>
       <details><summary class="nota">Comparar lado a lado</summary>${cmp(c.comparacao_prefeito, e.comparacao)}</details></div>`).join('') || '<div class="nota">Sem nome compatível nos dados.</div>'}</div></div>`).join('');
  const n = v => v == null ? '—' : fmt(v);
  h += `<div class="caixa" style="margin-top:20px"><h3>Vereadores: possíveis candidatos à reeleição</h3><p class="nota">Dados de cada um, sem nota. "Situação" compara os votos de 2024 com o último eleito (${fmt(I.corte_2024)} votos).</p>
    <table><tr><th></th><th>Vereador</th><th>Votos 2024</th><th>Indicações</th><th>Projetos</th><th>Presença</th><th>Seguidores</th><th>Situação</th></tr>${I.vereadores_reeleicao.map(x => `<tr><td>${foto(x.foto, x.nome, '', 'p')}</td><td><b>${esc(x.nome)}</b> <span class="nota">${esc(x.partido)}</span>${x.obs ? `<br><span class="nota">${esc(x.obs)}</span>` : ''}</td>
      <td>${fmt(x.votos_2024)}</td><td>${n(x.indicacoes)}</td><td>${n(x.projetos)}</td><td>${x.presenca != null ? x.presenca + '%' : '—'}</td><td>${n(x.seguidores)}</td><td><span class="tag">${esc(x.situacao)}</span></td></tr>`).join('')}</table></div>`;
  h += `<div class="caixa"><h3>Possíveis pré-candidatos novos a vereador</h3><p class="nota">Suplentes de 2024 por votos recebidos (dado do TSE) e nomes acompanhados que nunca foram à urna. "Faltaram" = votos que faltaram para alcançar o último eleito.</p>
    <table><tr><th></th><th>Nome</th><th>Mandatos antes</th><th>Votos 2024</th><th>Faltaram</th><th>Seguidores</th><th>Situação</th></tr>${I.vereadores_novos.map(x => `<tr><td>${foto(x.foto, x.nome, '', 'p')}</td><td><b>${esc(x.nome)}</b> <span class="nota">${esc(x.partido || '')}</span></td>
      <td>${x.mandatos ? x.mandatos : '—'}</td><td>${fmt(x.votos_2024)}</td><td>${x.faltaram != null ? fmt(x.faltaram) : '—'}</td><td>${n(x.seguidores)}</td><td><span class="tag ${/perto/.test(x.situacao) ? 'ok' : /nunca/.test(x.situacao) ? 'q' : 'a'}">${esc(x.situacao)}</span></td></tr>`).join('')}</table></div>`;
  h += `<div class="caixa"><h3>Como medimos e o que ainda falta medir</h3><div class="g2"><div><b>Quem tem ou teve mandato</b><ul>${I.como_medimos.com_mandato.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
    <div><b>Quem nunca teve mandato</b><ul>${I.como_medimos.sem_mandato.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></div>
    <p style="margin-top:12px"><b>Próximas fontes</b></p><ul>${I.como_medimos.falta.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
  return h;
}

/* ---------------- Todos os nomes ---------------- */
let FNOMES = 'eleitos', BUSCA = '';
function nomes() {
  const D = (P.analise && P.analise.diretorio) || [];
  if (!D.length) return titulo('Todos os nomes') + '<div class="vazio">Disponível no painel completo.</div>';
  const filtros = [['eleitos', 'Já eleitos'], ['2024', 'Disputaram em 2024'], ['todos', 'Todos desde 2000']];
  let l = D.filter(x => FNOMES === 'todos' || (FNOMES === 'eleitos' ? x.mandatos.length : x.ultimo_ano === '2024'));
  if (BUSCA) { const b = BUSCA.toLowerCase(); l = l.filter(x => (x.nome + ' ' + x.nome_completo).toLowerCase().includes(b)); }
  let h = titulo('Todos os nomes da política de Coromandel', `${D.length} pessoas que disputaram eleição municipal desde 2000 (TSE), com cargos, mandatos, ocupação, idade e escolaridade. Em ordem alfabética.`,
    `<div>${filtros.map(([k, t]) => `<button class="btn btn-peq ${FNOMES === k ? 'btn-quente' : 'btn-linha'}" data-fn="${k}">${t}</button>`).join(' ')}</div>`);
  const mortos = (P.analise.falecidos || []);
  h += `<div class="aviso">Falecidos confirmados saem da lista${mortos.length ? ' (' + mortos.map(m => esc(m.nome)).join(', ') + ')' : ''}. Quem está "sem candidatura desde" um ano antigo pode ter se afastado ou falecido: se souber, avise para eu tirar.</div>`;
  h += `<div class="caixa"><input id="busca" placeholder="Buscar nome…" value="${esc(BUSCA)}" style="margin-bottom:12px"><table><tr><th>Nome</th><th>Perfil (TSE)</th><th>Disputas</th><th>Mandatos</th><th>Situação</th></tr>
    ${l.map(x => `<tr><td><b>${esc(x.nome)}</b>${x.acompanhado ? ' <span class="tag ok">acompanhado</span>' : ''}<br><span class="nota">${esc(x.nome_completo)}</span></td>
      <td class="nota">${esc(x.ocupacao || '—')}${x.idade ? ' · ' + x.idade + ' anos' : ''}${x.instrucao ? '<br>' + esc(x.instrucao) : ''}</td>
      <td class="nota">${x.disputas.map(d => `${d.ano} ${esc(d.cargo)}${d.partido ? ' (' + esc(d.partido) + ')' : ''}${d.votos ? ' ' + fmt(d.votos) + ' votos' : ''}${d.eleito ? ' <b style="color:var(--verde)">eleito</b>' : ''}`).join('<br>')}</td>
      <td>${x.mandatos.length ? '<b>' + x.mandatos.length + '</b>' : '—'}</td><td><span class="tag ${x.ultimo_ano === '2024' ? 'ok' : 'a'}">${esc(x.situacao)}</span></td></tr>`).join('')}</table>
    <p class="nota" style="margin-top:8px">${l.length} nomes neste filtro.</p></div>`;
  return h;
}

/* ---------------- Câmara ---------------- */
function camara() {
  const C = P.analise && P.analise.camara;
  if (!C) return titulo('Câmara Municipal') + '<div class="vazio">Sem leitura da Câmara para esta cidade ainda.</div>';
  let h = titulo('Câmara Municipal: o trabalho de cada um', `Lido do site oficial da Câmara (${esc(C.lido_em)}): ${C.documentos} documentos, ${C.atos} indicações, moções e resoluções e as pautas das sessões. Só entra o que a Câmara publicou.`);
  h += `<div class="caixa"><table><tr><th></th><th>Vereador</th><th>Indicações</th><th>Projetos</th><th>Moções</th><th>Presença</th><th>Assuntos principais</th></tr>
    ${C.vereadores.map(v => `<tr><td>${foto(v.foto, v.nome, '', 'p')}</td><td><b>${esc(v.nome)}</b> <span class="nota">${esc(v.partido)}</span></td><td>${v.indicacoes}</td><td>${v.projetos}</td><td>${v.mocoes}</td><td>${v.presenca && v.presenca.sessoes ? Math.round(100 * (v.presenca.sessoes - v.presenca.faltas) / v.presenca.sessoes) + '% <span class="nota">(' + v.presenca.faltas + ' faltas)</span>' : '—'}</td>
      <td class="nota">${v.assuntos.filter(a => a[0] !== 'Outros').slice(0, 3).map(a => esc(a[0]) + ' (' + a[1] + ')').join(' · ')}</td></tr>`).join('')}</table>
    <p class="nota" style="margin-top:8px">${C.sem_autor} documentos escaneados ficaram sem autor reconhecido. Fonte: <a href="${esc(C.fonte)}" target="_blank" rel="noopener">${esc(C.fonte)}</a></p></div>`;
  if (C.tribuna && C.tribuna.length) h += `<div class="caixa"><h3>Cidadãos que usaram a tribuna</h3><p class="nota">Pelas atas de ${C.sessoes_nas_atas} sessões. Mostra quem leva causas da cidade à Câmara sem ter mandato.</p><ul>${C.tribuna.map(t => `<li><b>${esc(t.nome)}</b> · ${dataBR(t.data + 'T12:00')}</li>`).join('')}</ul></div>`;
  h += `<div class="g2"><div class="caixa"><h3>Projetos dos vereadores</h3><ul>${C.legislativo.map(p => `<li><b>${esc(p.numero)}</b> ${esc(p.ementa)} <span class="nota">· ${p.autores.length ? p.autores.map(a => esc(a)).join(', ') : 'Mesa/Câmara'}</span></li>`).join('')}</ul></div>
    <div class="caixa"><h3>Projetos da prefeitura (últimos)</h3><ul>${C.executivo.slice().reverse().slice(0, 40).map(p => `<li><b>${esc(p.numero)}</b> ${esc(p.ementa)}${p.valor ? ' <span class="nota">· ' + esc(p.valor) + '</span>' : ''}</li>`).join('')}</ul></div></div>`;
  return h;
}

/* ---------------- ações depois de desenhar ---------------- */
const formObj = f => Object.fromEntries(new FormData(f).entries());
const POS = {
  nomes() { document.querySelectorAll('[data-fn]').forEach(b => b.onclick = () => { FNOMES = b.dataset.fn; desenhar(); }); const i = $('#busca'); if (i) i.onchange = () => { BUSCA = i.value; desenhar(); }; },
  analise() { document.querySelectorAll('[data-grupo]').forEach(b => b.onclick = () => { GRUPO = b.dataset.grupo; desenhar(); }); },
  cenario() { const b = $('#coletar'); if (b) b.onclick = async () => { b.textContent = 'Lendo…'; b.disabled = true; try { const r = await api('/api/coletar', {cidade: CIDADE}); alert(r.novas + ' notícias novas.'); } catch (e) { alert(e.message); } carregar(CIDADE); }; },
  radar() { document.querySelectorAll('[data-seguir]').forEach(b => b.onclick = () => { ABA = 'ajustes'; desenhar(); const f = $('#fpess'); f.nome.value = b.dataset.seguir; f.nome_tse.value = b.dataset.seguir.toUpperCase(); f.palavras.value = b.dataset.seguir.toLowerCase(); f.scrollIntoView(); }); },
  votos() { document.querySelectorAll('[data-cargo]').forEach(b => b.onclick = () => { CARGO = +b.dataset.cargo; desenhar(); }); },
  midia() { document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { FILTRO = b.dataset.f; desenhar(); }); },
  vice() { document.querySelectorAll('[data-vice]').forEach(b => b.onclick = () => { VICE = b.dataset.vice; desenhar(); }); },
  pesquisas() {
    apagar();
    const f = $('#fp'); if (!f) return;
    f.onsubmit = async e => { e.preventDefault(); const o = formObj(f), res = {};
      Object.keys(o).filter(k => k.startsWith('r_')).forEach(k => res[k.slice(2)] = +o[k]);
      try { await api('/api/pesquisa', {...o, cidade: CIDADE, resultados: res}); carregar(CIDADE); } catch (x) { $('#ep').textContent = x.message; } };
  },
  cruzar() { const b = $('#todos'); if (b) b.onclick = async () => { b.disabled = true; b.textContent = 'Adicionando…'; const r = await api('/api/acompanhar_todos', {cidade: CIDADE}); alert(r.novos + ' nomes adicionados. Coloque o @ de cada um em Ajustes para as redes entrarem.'); carregar(CIDADE); }; },
  redes() { apagar(); const lr = $('#lerredes'); if (lr) lr.onclick = async () => { lr.disabled = true; lr.textContent = 'Lendo…'; try { const r = await api('/api/ler_redes', {cidade: CIDADE}); alert(r.perfis + ' perfis lidos.'); carregar(CIDADE); } catch (e) { alert(e.message); lr.disabled = false; lr.textContent = 'Ler as redes agora'; } }; const f = $('#fr'); if (f) f.onsubmit = async e => { e.preventDefault(); await api('/api/redes', {...formObj(f), cidade: CIDADE}); carregar(CIDADE); }; },
  async ajustes() {
    if (DEMO) return;
    const f = $('#fpess');
    document.querySelectorAll('[data-editar]').forEach(b => b.onclick = async () => {
      const c = await api('/api/config?cidade=' + CIDADE), p = c.pessoas.find(x => x.id === b.dataset.editar);
      for (const k of ['id', 'nome', 'papel', 'instagram', 'mandatos', 'primeiro_mandato', 'bloco', 'cor']) if (f[k]) f[k].value = p[k] || (k === 'primeiro_mandato' ? 'PENDENTE' : '');
      f.nome_tse.value = (p.nome_tse || []).join(', '); f.palavras.value = (p.palavras || []).join(', '); f.candidato.checked = !!p.candidato;
      $('#tf').textContent = 'Editar ' + p.nome; f.scrollIntoView({behavior: 'smooth'});
    });
    f.onsubmit = async e => { e.preventDefault(); const o = formObj(f);
      const lista = s => (s || '').split(',').map(x => x.trim()).filter(Boolean);
      const pessoa = {...o, candidato: f.candidato.checked, nome_tse: lista(o.nome_tse).map(x => x.toUpperCase()), palavras: lista(o.palavras).map(x => x.toLowerCase())};
      if (!pessoa.id) delete pessoa.id; if (!pessoa.palavras.length) delete pessoa.palavras; if (!pessoa.nome_tse.length) delete pessoa.nome_tse;
      try { await api('/api/pessoa', {cidade: CIDADE, pessoa}); carregar(CIDADE); } catch (x) { $('#epess').textContent = x.message; } };
    if (!EU.admin) return;
    $('#fcid').onsubmit = async e => { e.preventDefault(); const o = formObj(e.target);
      try { const r = await api('/api/cidade', {nome: o.nome, uf: o.uf, feeds: [o.feed]}); location.reload(); } catch (x) { $('#ecid').textContent = x.message; } };
    const us = await api('/api/usuarios');
    $('#lusu').innerHTML = us.map(u => `<div>${esc(u.login)} · ${esc(u.nome)} · ${u.cidades.join(', ')}${u.validade ? ' · até ' + esc(u.validade) : ''}</div>`).join('');
    $('#fusu').onsubmit = async e => { e.preventDefault(); const o = formObj(e.target);
      try { await api('/api/usuarios', {...o, cidades: (o.cidades || CIDADE).split(',').map(x => x.trim()).filter(Boolean)}); desenhar(); } catch (x) { $('#eusu').textContent = x.message; } };
  },
};
function apagar() {
  document.querySelectorAll('[data-apagar]').forEach(b => b.onclick = async () => {
    if (!confirm('Apagar este registro?')) return;
    const [tipo, id] = b.dataset.apagar.split(':'); await api('/api/apagar', {cidade: CIDADE, tipo, id}); carregar(CIDADE);
  });
}

iniciar();
