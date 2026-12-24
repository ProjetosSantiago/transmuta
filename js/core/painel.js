// Interface comum: tema, busca de ferramentas e histórico local
(() => {
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const ler = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

  // Casca comum: menu lateral (gaveta no celular) e cabeçalho
  const ic = {inicio:'M4 11l8-7 8 7v9h-5v-6H9v6H4z', favoritos:'M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z', historico:'M12 7v5l3 2M4 12a8 8 0 1 0 3-6M4 4v4h4',
    imagens:'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.1', documentos:'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', texto:'M5 6h14M5 10h14M5 14h14M5 18h8', planilhas:'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14', 'audio-video':'M5 5h14v14H5zM10 9l5 3-5 3z', roms:'M7 8h10a4 4 0 0 1 3 7c-1 2-3 0-4-1H8c-1 1-3 3-4 1a4 4 0 0 1 3-7zM8 10v3M6.5 11.5h3M16 11h.1'};
  const icone = id => { const s = el('span', {className:'ic ic-' + id}); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic[id] || ic.documentos}"/></svg>`; return s; };
  const home = document.body.classList.contains('inicio'), raiz = home ? '' : '../';
  const link = (href, id, texto) => { const a = el('a', {href, title:texto}); a.append(icone(id), el('span', {textContent:texto})); return a; };
  const lado = el('aside', {className:'lado', id:'lado'}), marca = el('a', {className:'marca', href:raiz + 'index.html', textContent:'⇄'});
  marca.append(el('span', {textContent:'Transmuta'}));
  const geral = el('nav'); geral.setAttribute('aria-label', 'Geral');
  geral.append(link(raiz + 'index.html', 'inicio', 'Início'), link(raiz + 'index.html#favoritos', 'favoritos', 'Favoritos'), link(raiz + 'index.html#historico', 'historico', 'Histórico'));
  let conv = document.querySelector('.abas');
  if (!conv) {
    conv = el('nav', {className:'abas'});
    for (const [id, t] of [['imagens','Imagens'],['documentos','Documentos'],['texto','Texto'],['planilhas','Planilhas'],['audio-video','Áudio e vídeo'],['roms','ROMs']]) conv.append(link('paginas/' + id + '.html', id, t));
  } else conv.querySelectorAll(':scope>a').forEach(a => { const id = a.getAttribute('href').replace('.html',''); a.title = a.textContent; a.replaceChildren(icone(id), el('span', {textContent:a.textContent})); });
  lado.append(marca, geral, el('h2', {textContent:'Conversores'}), conv);
  const marcar = () => geral.querySelectorAll('a').forEach(a => a.toggleAttribute('data-atual', home && a.hash === location.hash));
  marcar();
  const abrir = el('button', {type:'button', className:'abrir', textContent:'☰', title:'Mostrar ou recolher o menu'});
  abrir.setAttribute('aria-label', abrir.title); abrir.setAttribute('aria-controls', 'lado');
  const veu = el('div', {className:'veu'}), movel = matchMedia('(max-width:860px)'), corpo = document.body;
  if (ler('transmuta-menu') === 'recolhido') corpo.classList.add('recolhido');
  abrir.onclick = () => { if (movel.matches) corpo.classList.toggle('gaveta'); else gravar('transmuta-menu', corpo.classList.toggle('recolhido') ? 'recolhido' : ''); };
  const fechar = () => corpo.classList.remove('gaveta');
  veu.onclick = fechar; geral.onclick = fechar; addEventListener('keydown', e => e.key === 'Escape' && fechar());
  const topo = document.querySelector('header'); topo.classList.add('topo');
  topo.querySelector('.barra').prepend(abrir); corpo.prepend(lado, veu);

  const botao = el('button', {type:'button', className:'tema'});
  const aplicar = t => {
    document.documentElement.dataset.theme = t;
    botao.textContent = t === 'light' ? '☾' : '☀';
    botao.setAttribute('aria-label', t === 'light' ? 'Usar tema escuro' : 'Usar tema claro');
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f6f5fb' : '#121117');
  };
  botao.onclick = () => { const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; aplicar(t); gravar('transmuta-tema', t); };
  aplicar(ler('transmuta-tema') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
  document.querySelector('.barra').append(botao);

  if (!home) {
    const caixas = document.querySelectorAll('main>.caixa'), lista = document.querySelector('#lista');
    if (caixas.length) { const d = el('details', {className:'opcoes'}); d.append(el('summary', {textContent:'Opções de salvamento'})); caixas[0].before(d); d.append(...caixas); }
    const tamanhos = new Map();
    const guardar = fs => [...fs || []].forEach(f => tamanhos.set(f.name, f.size < 1048576 ? (f.size / 1024).toFixed(1) + ' KB' : (f.size / 1048576).toFixed(1) + ' MB'));
    addEventListener('change', e => guardar(e.target.files), true);
    addEventListener('drop', e => guardar(e.dataTransfer?.files), true);
    if (lista) new MutationObserver(() => lista.querySelectorAll(':scope>li').forEach(li => {
      const n = li.querySelector('.nome'), msg = li.querySelector('small')?.textContent || '';
      const estado = li.querySelector('progress') ? 'Convertendo' : /^(Salvo|Convertido|Excluído)/.test(msg) ? 'Concluído' : /^(Falha|Não foi)/.test(msg) ? 'Erro' : 'Aguardando';
      if (li.dataset.estado !== estado) li.dataset.estado = estado;
      const t = n && tamanhos.get(n.textContent);
      if (t && n.dataset.tam !== t) n.dataset.tam = t;
    })).observe(lista, {childList:true, subtree:true, characterData:true});
    return;
  }
  const main = document.querySelector('main'), menu = document.querySelector('.menu');

  const busca = el('input', {type:'search', className:'busca', placeholder:'Buscar por nome ou extensão (ex.: docx, mp3)'});
  busca.setAttribute('aria-label', 'Buscar ferramenta');
  const vazio = el('p', {className:'nota', hidden:true, textContent:'Nenhuma ferramenta encontrada. Tente outra extensão.'});
  const limpo = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  busca.oninput = () => {
    const q = limpo(busca.value.trim().replace(/^\./, ''));
    let n = 0;
    menu.querySelectorAll('.opcao').forEach(o => { o.hidden = !limpo(o.dataset.busca).includes(q) || (soFavs && !favs.includes(o.dataset.id)); if (!o.hidden) n++; });
    vazio.hidden = n > 0;
    vazio.textContent = soFavs && !q ? 'Nenhum favorito ainda. Toque na estrela de uma categoria.' : 'Nenhuma ferramenta encontrada. Tente outra extensão.';
  };
  const hero = el('section', {className:'hero'});
  hero.append(el('h2', {textContent:'Seus arquivos, em qualquer formato.'}), el('p', {textContent:'Escolha uma categoria e converta aqui mesmo, no seu aparelho.'}));
  main.prepend(hero); document.querySelector('.barra .tema').before(busca); menu.after(vazio);

  const chips = {planilhas:'XLSX CSV ODS JSON', texto:'TXT MD HTML DOCX', documentos:'PDF DOCX ODT', imagens:'PNG JPG WEBP SVG', 'audio-video':'MP3 WAV MP4 WEBM', roms:'CHD ISO CSO Z64'};
  let favs = [];
  try { favs = JSON.parse(ler('transmuta-favoritos')) || []; } catch {}
  let soFavs = location.hash === '#favoritos';
  menu.querySelectorAll('.opcao').forEach((o, i) => {
    const id = Object.keys(chips)[i];
    o.dataset.id = id; o.dataset.busca = o.textContent + ' ' + chips[id];
    o.querySelector(':scope>p')?.remove();
    const tags = el('div', {className:'chips'});
    chips[id].split(' ').forEach(c => tags.append(el('span', {textContent:c})));
    const estrela = el('button', {type:'button', className:'estrela'});
    const pintar = () => { const on = favs.includes(id); estrela.textContent = on ? '★' : '☆'; estrela.setAttribute('aria-pressed', on); estrela.title = on ? 'Remover dos favoritos' : 'Adicionar aos favoritos'; estrela.setAttribute('aria-label', estrela.title); };
    estrela.onclick = () => { favs = favs.includes(id) ? favs.filter(f => f !== id) : [...favs, id]; gravar('transmuta-favoritos', JSON.stringify(favs)); pintar(); busca.oninput(); };
    pintar(); o.prepend(icone(id)); o.append(tags, estrela);
  });
  addEventListener('hashchange', () => { soFavs = location.hash === '#favoritos'; busca.oninput(); marcar(); });

  const sec = el('section', {className:'historico', id:'historico'});
  const tam = n => n == null ? '—' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  const desenhar = () => {
    let itens = [];
    try { itens = JSON.parse(ler('transmuta-historico')) || []; } catch {}
    sec.replaceChildren(el('h2', {textContent:'Histórico neste aparelho'}));
    if (!itens.length) { sec.append(el('p', {textContent:'Suas conversões aparecem aqui. Os arquivos em si não são guardados.'})); return; }
    const ul = el('ul');
    for (const i of itens) {
      const li = el('li');
      li.append(el('b', {textContent:i.nome}), el('small', {textContent:
        `${new Date(i.data).toLocaleString('pt-BR')}, ${i.de} para ${i.para}, ${tam(i.antes)} → ${tam(i.depois)}. ${i.status}`}));
      ul.append(li);
    }
    const limpar = el('button', {type:'button', textContent:'Limpar histórico'});
    limpar.onclick = () => { gravar('transmuta-historico', '[]'); desenhar(); };
    sec.append(ul, limpar);
  };
  vazio.after(sec); desenhar(); busca.oninput();
  addEventListener('pageshow', desenhar);
})();
