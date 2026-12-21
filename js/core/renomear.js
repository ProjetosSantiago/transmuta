// Camada core: opção de escolher o nome do arquivo convertido
const Renomear = (() => {
  const ligado = () => document.querySelector('#renomear')?.checked;

  addEventListener('DOMContentLoaded', () => {
    const caixa = document.querySelector('#renomear'), lista = document.querySelector('#lista');
    if (!caixa) return;
    const mostrar = () => lista.querySelectorAll('.novo-nome').forEach(c => c.hidden = !caixa.checked);
    new MutationObserver(() => {
      for (const li of lista.children) {
        if (li.querySelector('.novo-nome')) continue;
        const original = li.querySelector('.nome');
        const campo = Object.assign(document.createElement('input'), {type:'text', className:'novo-nome', value:Util.semExtensao(original.textContent), placeholder:'Novo nome (sem extensão)'});
        campo.setAttribute('aria-label', 'Novo nome do arquivo');
        original.after(campo);
      }
      mostrar();
    }).observe(lista, {childList:true});
    caixa.addEventListener('change', mostrar);
  });

  // Recebe o nome padrão (com extensão) e devolve o nome final
  function nome(li, padrao){
    if (!ligado()) return padrao;
    const ext = (padrao.match(/(\.iso\.gz|\.[^.]+)$/i) || [''])[0];
    let base = li.querySelector('.novo-nome').value.replace(/[\\/:*?"<>|]/g, '_').trim();
    if (base.toLowerCase().endsWith(ext.toLowerCase())) base = base.slice(0, -ext.length);
    return base ? base + ext : padrao;
  }
  return {nome};
})();
