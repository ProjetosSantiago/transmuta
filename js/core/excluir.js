// Camada core: opção de excluir o arquivo original depois de salvar o convertido
const Excluir = (() => {
  const suporta = !!(window.showOpenFilePicker && window.showSaveFilePicker && window.FileSystemFileHandle && 'remove' in FileSystemFileHandle.prototype);
  const originais = new Map();
  const chave = f => [f.name, f.size, f.lastModified].join('|');
  const marcado = () => document.querySelector('#excluir')?.checked;

  addEventListener('DOMContentLoaded', () => {
    const caixa = document.querySelector('#excluir');
    if (!caixa) return;
    if (!suporta) {
      caixa.disabled = true;
      document.querySelector('#excluir-aviso').textContent = 'Este navegador não permite que um site exclua arquivos. Use o Chrome ou o Edge no computador.';
      return;
    }
    // O seletor do sistema devolve a permissão necessária para excluir depois
    document.querySelector('#drop').addEventListener('click', async e => {
      e.preventDefault();
      try {
        const handles = await showOpenFilePicker({multiple:true});
        const arquivos = await Promise.all(handles.map(async h => { const f = await h.getFile(); originais.set(chave(f), h); return f; }));
        adicionar(arquivos);
      } catch (erro) { if (erro.name !== 'AbortError') alert('Não foi possível abrir o arquivo: ' + erro.message); }
    });
    document.addEventListener('drop', e => {
      for (const item of e.dataTransfer.items)
        item.getAsFileSystemHandle?.().then(async h => { if (h?.kind === 'file') originais.set(chave(await h.getFile()), h); });
    }, true);
  });

  // Converte e salva. Devolve a mensagem para mostrar no cartão
  // Guarda só os dados da conversão (nunca o arquivo), no máximo 50 itens
  function registrar(item){
    try {
      const k = 'transmuta-historico', l = JSON.parse(localStorage.getItem(k)) || [];
      localStorage.setItem(k, JSON.stringify([item, ...l].slice(0, 50)));
    } catch {}
  }
  async function salvar(arq, nome, gerar, li, extras = []){
    const ext = n => (n.match(/\.(iso\.gz|[^.]+)$/i)?.[1] || '?').toUpperCase();
    const item = {nome:arq.name, data:Date.now(), de:ext(arq.name), para:ext(nome), antes:[arq, ...extras].reduce((s, f) => s + f.size, 0), depois:null};
    try {
      const msg = await salvarArquivo(arq, nome, async () => { const b = await gerar(); item.depois = b.size; return b; }, li, extras);
      registrar({...item, status:'Concluída'});
      return msg;
    } catch (erro) {
      registrar({...item, status:erro.name === 'AbortError' ? 'Cancelada' : 'Falhou'});
      throw erro;
    }
  }
  async function salvarArquivo(arq, nome, gerar, li, extras){
    li.querySelector('.apagar')?.remove();
    // jogos com vários arquivos: só exclui se houver acesso a todos
    const arquivos = [arq, ...extras], handles = arquivos.map(f => originais.get(chave(f)));
    const original = handles.every(Boolean);
    const nomes = arquivos.map(f => f.name).join(', ');
    nome = Renomear.nome(li, nome);
    const excluir = marcado() && original;
    const rotulo = extras.length ? 'Excluir originais: ' : 'Excluir original: ';
    const semExclusao = marcado() && !original ? '. Original mantido: anexe o arquivo de novo para poder excluí-lo.' : '';
    // Sem a janela "Salvar como", o navegador baixa para a pasta de downloads
    if (!window.showSaveFilePicker) {
      Util.baixar(await gerar(), nome);
      return 'Convertido: ' + nome + semExclusao;
    }
    const destino = await showSaveFilePicker({suggestedName:nome});
    for (const h of handles) if (h && await destino.isSameEntry(h)) throw new Error('escolha um nome diferente do original');
    let blob;
    try { blob = await gerar(); }
    catch (erro) {
      // não deixa um arquivo vazio para trás
      if ((await destino.getFile()).size === 0) await destino.remove?.();
      throw erro;
    }
    const escrita = await destino.createWritable();
    await escrita.write(blob);
    await escrita.close();
    if ((await destino.getFile()).size !== blob.size) throw new Error('o novo arquivo não foi salvo por completo; o original foi mantido');

    if (!excluir || !blob.size) return 'Salvo: ' + destino.name + semExclusao;

    const botao = Object.assign(document.createElement('button'), {type:'button', className:'apagar', textContent:rotulo + nomes});
    botao.onclick = async () => {
      botao.disabled = true;
      const msg = li.querySelector('small');
      try {
        for (const [i, f] of arquivos.entries()) {
          if (!originais.has(chave(f))) continue;
          await handles[i].remove();
          originais.delete(chave(f));
        }
        li.querySelectorAll('.linha button, select').forEach(x => x.disabled = x.textContent !== 'Remover');
        botao.remove();
        msg.textContent = 'Excluído: ' + nomes;
      } catch (erro) {
        botao.disabled = false;
        msg.textContent = 'Não foi possível excluir o original: ' + erro.message;
      }
    };
    li.append(botao);
    return 'Salvo: ' + destino.name + '. Confira o novo arquivo antes de excluir o original.';
  }
  return {salvar};
})();
