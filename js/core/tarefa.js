// Executa a conversão em um Web Worker, com barra de progresso e cancelamento
const Tarefa = (() => {
  const script = new URL('../worker-roms.js?v=1', document.currentScript.src);
  async function direto(metodo, args){
    if (metodo === 'pacote') return (await Outros.criarPacote(...args)).blob;
    const [j, para, base, con, empacota] = args, itens = await Roms.converter(j, para, base, con);
    return empacota || itens.length > 1 ? Roms.zip(itens) : itens[0].blob;
  }
  function rodar(li, metodo, args, tamanho){
    let w;
    // abrindo o index.html direto do disco o navegador não permite Worker
    try { w = new Worker(script); } catch { return direto(metodo, args); }
    const barra = Object.assign(document.createElement('progress'), {max:100});
    const parar = Object.assign(document.createElement('button'), {type:'button', className:'cancelar', textContent:'Cancelar'});
    barra.style.width = '100%';
    barra.setAttribute('aria-label', 'Progresso estimado');
    li.append(barra, parar);
    return new Promise((ok, falha) => {
      const fim = () => { w.terminate(); barra.remove(); parar.remove(); };
      parar.onclick = () => { fim(); falha(new DOMException('cancelado', 'AbortError')); };
      w.onmessage = ({data}) => {
        if ('progresso' in data) { barra.value = data.progresso; return; }
        fim();
        'erro' in data ? falha(new Error(data.erro)) : ok(data.pronto);
      };
      w.onerror = () => { fim(); falha(new Error('não foi possível iniciar o conversor; recarregue a página')); };
      w.postMessage({metodo, args, tamanho});
    });
  }
  // Arquivos grandes: avisa no primeiro toque e só converte no segundo
  const LIMITE = 1024 ** 3;
  async function confirmado(botao, msg, tamanho){
    if (tamanho < LIMITE || botao.dataset.avisado === String(tamanho)) return true;
    botao.dataset.avisado = tamanho;
    msg.textContent = 'Arquivo grande (' + (tamanho / LIMITE).toFixed(1) + ' GB). A conversão pode demorar e falhar por falta de memória, principalmente no celular. Deixe livre pelo menos o dobro desse espaço. Toque de novo para continuar.';
    return false;
  }
  return {rodar, confirmado};
})();
