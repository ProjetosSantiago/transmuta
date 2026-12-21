// Camada de interface da página de ROMs
const lista = document.querySelector('#lista');
const el = (tag, texto) => Object.assign(document.createElement(tag), {textContent: texto || ''});
let anexados = [], fila = Promise.resolve();

function adicionar(arquivos){
  const novos = [...arquivos];
  fila = fila.then(async () => {
    anexados = [...anexados.filter(a => !novos.some(n => n.name === a.name)), ...novos];
    const jogos = await Roms.agrupar(anexados);
    lista.replaceChildren();
    for (const j of jogos) await cartao(j);
  }).catch(e => alert('Não foi possível ler os arquivos: ' + e.message));
}

async function cartao(j){
  const li = el('li'), nome = el('div', j.nome), linha = el('div'), msg = el('small');
  nome.className = 'nome'; linha.className = 'linha';
  const rem = el('button','Remover');
  rem.onclick = () => { anexados = anexados.filter(a => a !== j.arquivo && !j.extras.includes(a)); li.remove(); };
  const {lista:ops, aviso} = await Roms.opcoes(j);
  if (ops) {
    const para = el('select'), btn = el('button','Converter e baixar');
    para.setAttribute('aria-label','Converter para');
    Object.entries(ops).forEach(([v, t]) => para.add(new Option(t, v)));
    btn.onclick = async () => {
      btn.disabled = true;
      msg.textContent = 'Convertendo… deixe esta aba aberta. Jogos grandes demoram.';
      try {
        const empacota = ['bincue','zip'].includes(para.value);
        const fim = {bincue:'.zip', zip:'.zip', iso:'.iso', cso:'.cso', gz:'.gz', bin:'.' + (j.nome.replace(/\.ecm$/i,'').match(/\.(\w+)$/)?.[1] || 'bin')}[para.value];
        const padrao = j.base + (para.value === 'gz' ? '.iso' : '') + fim;
        const base = Renomear.nome(li, padrao).slice(0, -fim.length).replace(/\.iso$/i, '');
        msg.textContent = await Excluir.salvar(j.arquivo, padrao, async () => {
          const itens = await Roms.converter(j, para.value, base);
          return empacota || itens.length > 1 ? Roms.zip(itens) : itens[0].blob;
        }, li);
      } catch (e) { msg.textContent = e.name === 'AbortError' ? 'Salvamento cancelado.' : 'Falha na conversão: ' + e.message; }
      btn.disabled = false;
    };
    linha.append('Para', para, btn);
    msg.textContent = j.extras.length ? 'Arquivos do jogo: ' + [j.nome, ...j.extras.map(f => f.name)].join(', ') : 'Pronto para converter.';
  } else msg.textContent = aviso;
  linha.append(rem);
  li.append(nome, linha, msg); lista.append(li);
}

const entrada = document.querySelector('#entrada'), drop = document.querySelector('#drop');
entrada.onchange = () => { adicionar(entrada.files); entrada.value = ''; };
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); adicionar(e.dataTransfer.files); };
