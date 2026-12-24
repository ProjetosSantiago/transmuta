// Camada core: funções sem interface
const Util = {
  esc: s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),
  semExtensao: n => n.replace(/(\.iso\.gz|\.[^.]+)$/i,''),
  baixar(blob, nome){
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
};

// Registro de operações: repete as mensagens de cada arquivo
addEventListener('DOMContentLoaded', () => {
  const lista = document.querySelector('#lista');
  if (!lista) return;
  const reg = document.createElement('div');
  reg.className = 'registro'; reg.setAttribute('role', 'log'); reg.textContent = '> pronto';
  document.querySelector('.nota').before(reg);
  const estado = document.querySelector('.estado');
  new MutationObserver(() => {
    const n = lista.querySelectorAll(':scope > li:not(.pacote)').length;
    estado.textContent = n === 0 ? 'Nenhum arquivo selecionado' : n === 1 ? '1 arquivo selecionado' : n + ' arquivos selecionados';
  }).observe(lista, {childList:true});
  new MutationObserver(ms => ms.forEach(m => {
    const s = m.target;
    if (s.tagName !== 'SMALL' || !s.closest('li')) return;
    reg.textContent += '\n> ' + s.closest('li').querySelector('.nome').textContent + ': ' + s.textContent;
    reg.scrollTop = reg.scrollHeight;
  })).observe(lista, {childList:true, subtree:true});
});
