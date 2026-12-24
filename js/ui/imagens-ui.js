// Camada de interface da página de imagens
const lista = document.querySelector('#lista');
const el = (tag, texto) => Object.assign(document.createElement(tag), {textContent: texto || ''});

async function adicionar(arquivos){
  for (const arq of [...arquivos]) {
    const li = el('li'), nome = el('div', arq.name), linha = el('div'), msg = el('small');
    nome.className = 'nome'; linha.className = 'linha';
    const de = el('select'), para = el('select'), btn = el('button','Converter e baixar');
    de.add(new Option('Escolha o formato',''));
    Imagens.entradas.forEach(f => de.add(new Option(Imagens.nomes[f], f)));
    de.value = await Imagens.detectar(arq).catch(() => '');
    de.setAttribute('aria-label','Formato de origem');
    para.setAttribute('aria-label','Converter para');
    const largura = el('input'), qual = el('input');
    Object.assign(largura, {type:'number', min:1, max:16000, placeholder:'Original', className:'largura'});
    Object.assign(qual, {type:'range', min:10, max:100, value:92});
    largura.setAttribute('aria-label','Largura em pixels (altura proporcional)');
    qual.setAttribute('aria-label','Qualidade para JPG, WEBP e PDF');
    const previa = el('img'); previa.className = 'previa'; previa.alt = 'Pré-visualização de ' + arq.name;
    previa.src = URL.createObjectURL(arq); previa.onload = previa.onerror = () => URL.revokeObjectURL(previa.src);
    const atualizar = () => {
      para.replaceChildren(...Imagens.saidas(de.value).map(f => new Option(Imagens.nomes[f], f)));
      btn.disabled = !de.value;
      msg.textContent = de.value ? 'Formato: ' + Imagens.nomes[de.value] : 'Formato não reconhecido. Escolha em “De” se souber qual é.';
    };
    de.onchange = atualizar;
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        let tamanhos = '';
        const saida = Util.semExtensao(arq.name) + '.' + para.value;
        msg.textContent = await Excluir.salvar(arq, saida, async () => {
          const b = await Imagens.converter(await Imagens.ler(arq, de.value), para.value, {largura:+largura.value, qualidade:qual.value / 100});
          tamanhos = ` (${(arq.size / 1024).toFixed(1)} KB → ${(b.size / 1024).toFixed(1)} KB)`;
          return b;
        }, li) + tamanhos;
      } catch (e) { msg.textContent = e.name === 'AbortError' ? 'Salvamento cancelado.' : 'Falha na conversão: ' + e.message; }
      btn.disabled = false;
    };
    const rem = el('button','Remover'); rem.onclick = () => li.remove();
    linha.append('De', de, 'Para', para, 'Largura (px)', largura, 'Qualidade', qual, btn, rem);
    li.append(nome, previa, linha, msg); lista.append(li);
    atualizar();
  }
}

const entrada = document.querySelector('#entrada'), drop = document.querySelector('#drop');
entrada.onchange = () => { adicionar(entrada.files); entrada.value = ''; };
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); adicionar(e.dataTransfer.files); };
