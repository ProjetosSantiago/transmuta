// Camada de interface da página de planilhas
const lista = document.querySelector('#lista');
const el = (tag, texto) => Object.assign(document.createElement(tag), {textContent: texto || ''});

async function adicionar(arquivos){
  for (const arq of [...arquivos]) {
    const li = el('li'), nome = el('div', arq.name), linha = el('div'), msg = el('small');
    nome.className = 'nome'; linha.className = 'linha';
    const de = el('select'), para = el('select'), aba = el('select'), btn = el('button','Converter e baixar');
    de.add(new Option('Escolha o formato',''));
    Planilhas.entradas.forEach(f => de.add(new Option(Planilhas.nomes[f], f)));
    de.value = await Planilhas.detectar(arq).catch(() => '');
    de.setAttribute('aria-label','Formato de origem');
    para.setAttribute('aria-label','Converter para');
    aba.setAttribute('aria-label','Aba'); aba.hidden = true;
    let wb = null;

    const mostrarAba = () => aba.hidden = !(para.value === 'csv' && wb && wb.SheetNames.length > 1);
    const carregar = async () => {
      wb = null; btn.disabled = true;
      para.replaceChildren(...Planilhas.saidas(de.value).map(f => new Option(Planilhas.nomes[f], f)));
      mostrarAba();
      if (!de.value) { msg.textContent = 'Formato não reconhecido. Escolha em “De” se souber qual é.'; return; }
      try {
        wb = await Planilhas.ler(arq, de.value);
        aba.replaceChildren(...wb.SheetNames.map(n => new Option(n, n)));
        btn.disabled = false; mostrarAba();
        msg.textContent = 'Formato: ' + Planilhas.nomes[de.value];
      } catch (e) { msg.textContent = 'Não foi possível ler o arquivo: ' + e.message; }
    };
    de.onchange = carregar;
    para.onchange = mostrarAba;
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const saida = Util.semExtensao(arq.name) + '.' + para.value;
        msg.textContent = await Excluir.salvar(arq, saida, () => Planilhas.converter(wb, para.value, aba.value), li);
      } catch (e) { msg.textContent = e.name === 'AbortError' ? 'Salvamento cancelado.' : 'Falha na conversão: ' + e.message; }
      btn.disabled = false;
    };
    const rem = el('button','Remover'); rem.onclick = () => li.remove();
    linha.append('De', de, 'Para', para, aba, btn, rem);
    li.append(nome, linha, msg); lista.append(li);
    await carregar();
  }
}

const entrada = document.querySelector('#entrada'), drop = document.querySelector('#drop');
entrada.onchange = () => { adicionar(entrada.files); entrada.value = ''; };
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); adicionar(e.dataTransfer.files); };
