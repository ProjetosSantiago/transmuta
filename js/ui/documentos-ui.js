// Camada de interface da página de documentos
const lista = document.querySelector('#lista');
const el = (tag, texto) => Object.assign(document.createElement(tag), {textContent: texto || ''});

async function adicionar(arquivos){
  for (const arq of [...arquivos]) {
    const li = el('li'), nome = el('div', arq.name), linha = el('div'), msg = el('small');
    nome.className = 'nome'; linha.className = 'linha';
    const de = el('select'), para = el('select'), btn = el('button','Converter e baixar');
    de.add(new Option('Escolha o formato',''));
    Documentos.entradas.forEach(f => de.add(new Option(Documentos.nomes[f], f)));
    de.value = await Documentos.detectar(arq).catch(() => '');
    de.setAttribute('aria-label','Formato de origem');
    para.setAttribute('aria-label','Converter para');
    const atualizar = () => {
      para.replaceChildren(...Documentos.saidas(de.value).map(f => new Option(Documentos.nomes[f], f)));
      btn.disabled = !de.value;
      msg.textContent = de.value ? 'Formato: ' + Documentos.nomes[de.value] : 'Formato não reconhecido. Escolha em “De” se souber qual é.';
    };
    de.onchange = atualizar;
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const saida = Util.semExtensao(arq.name) + '.' + para.value;
        msg.textContent = await Excluir.salvar(arq, saida, async () => Documentos.converter(await Documentos.ler(arq, de.value), para.value), li);
      } catch (e) { msg.textContent = e.name === 'AbortError' ? 'Salvamento cancelado.' : 'Falha na conversão: ' + e.message; }
      btn.disabled = false;
    };
    const rem = el('button','Remover'); rem.onclick = () => li.remove();
    linha.append('De', de, 'Para', para, btn, rem);
    li.append(nome, linha, msg); lista.append(li);
    atualizar();
  }
}

const entrada = document.querySelector('#entrada'), drop = document.querySelector('#drop');
entrada.onchange = () => { adicionar(entrada.files); entrada.value = ''; };
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); adicionar(e.dataTransfer.files); };
