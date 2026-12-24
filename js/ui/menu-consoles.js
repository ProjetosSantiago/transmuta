// Troca o link "ROMs" por um menu hambúrguer com os consoles
(() => {
  const inicio = document.body.classList.contains('inicio');
  const link = document.querySelector(inicio ? '.opcao a[href$="roms.html"]' : '.abas a[href="roms.html"]');
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const menu = el('details', {className:'hamburguer'}), botao = el('summary'), painel = el('div', {className:'consoles'});
  botao.innerHTML = '<i aria-hidden="true">☰</i> ' + (inicio ? '<span><b>ROMs</b><span>Escolha o console</span></span>' : 'ROMs');
  if (link.hasAttribute('aria-current')) botao.setAttribute('aria-current', 'page');
  const atual = new URLSearchParams(location.search).get('console');
  let marca;
  for (const c of Consoles.lista) {
    if (c.marca !== marca) painel.append(el('h2', {textContent: marca = c.marca}));
    const a = el('a', {href: (inicio ? 'paginas/' : '') + 'roms.html?console=' + c.id});
    a.append(el('b', {textContent:c.nome}), el('small', {textContent:Consoles.extensoes(c)}));
    if (c.id === atual) a.setAttribute('aria-current', 'page');
    painel.append(a);
  }
  menu.append(botao, painel);
  link.replaceWith(menu);
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { menu.open = false; botao.focus(); } });
})();
