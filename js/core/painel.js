// Interface comum: tema, busca de ferramentas e histórico local
(() => {
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const ler = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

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

  if (!document.body.classList.contains('inicio')) return;
  const main = document.querySelector('main'), menu = document.querySelector('.menu');

  const busca = el('input', {type:'search', className:'busca', placeholder:'Buscar por nome ou extensão (ex.: docx, mp3)'});
  busca.setAttribute('aria-label', 'Buscar ferramenta');
  const vazio = el('p', {className:'nota', hidden:true, textContent:'Nenhuma ferramenta encontrada. Tente outra extensão.'});
  const limpo = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  busca.oninput = () => {
    const q = limpo(busca.value.trim().replace(/^\./, ''));
    let n = 0;
    menu.querySelectorAll('.opcao').forEach(o => { o.hidden = !limpo(o.textContent).includes(q); if (!o.hidden) n++; });
    vazio.hidden = n > 0;
  };
  main.prepend(busca); menu.after(vazio);

  const sec = el('section', {className:'historico'});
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
  menu.after(sec); desenhar();
  addEventListener('pageshow', desenhar);
})();
