// Modo offline: guarda o site e as bibliotecas externas neste aparelho
const CACHE = 'transmuta-v2';
const LOCAIS = ["./", "manifest.webmanifest", "icones/192.png", "icones/512.png", "index.html", "paginas/roms.html", "paginas/audio-video.html", "paginas/imagens.html", "paginas/documentos.html", "paginas/texto.html", "paginas/planilhas.html", "css/estilo.css", "js/core/consoles.js", "js/core/excluir.js", "js/core/painel.js", "js/core/renomear.js", "js/core/tarefa.js", "js/core/util.js", "js/pwa.js", "js/servicos/cartuchos.js", "js/servicos/chd.js", "js/servicos/documentos.js", "js/servicos/imagens.js", "js/servicos/midia.js", "js/servicos/n64.js", "js/servicos/outros.js", "js/servicos/planilhas.js", "js/servicos/roms.js", "js/servicos/texto.js", "js/ui/documentos-ui.js", "js/ui/imagens-ui.js", "js/ui/menu-consoles.js", "js/ui/midia-ui.js", "js/ui/planilhas-ui.js", "js/ui/roms-ui.js", "js/ui/texto-ui.js", "js/worker-roms.js"];
const EXTERNOS = [
 "https://cdn.jsdelivr.net/npm/@hpcc-js/wasm-zstd@1.17.0/dist/index.js",
 "https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js",
 "https://cdn.jsdelivr.net/npm/dompurify@3.5.0/dist/purify.min.js",
 "https://cdn.jsdelivr.net/npm/fzstd@0.1.1/umd/index.js",
 "https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js",
 "https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js",
 "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js",
 "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js",
 "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",
 "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
 "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js",
 "https://cdnjs.cloudflare.com/ajax/libs/pdf.js"
];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c => {
  await c.addAll(LOCAIS);
  await Promise.allSettled(EXTERNOS.map(u => c.add(u)));
}).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ns => Promise.all(ns.filter(n => n.startsWith('transmuta-') && n !== CACHE).map(n => caches.delete(n))))
  .then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, local = new URL(r.url).origin === location.origin;
  if (r.method !== 'GET' || !r.url.startsWith('http')) return;
  const rede = () => fetch(r).then(async res => {
    if (res.ok) await (await caches.open(CACHE)).put(r, res.clone());
    return res;
  });
  // arquivos do site: rede primeiro, para receber atualizações; bibliotecas com versão fixa: cópia primeiro
  e.respondWith(local
    ? rede().catch(async () => await caches.match(r, {ignoreSearch:true}) || Response.error())
    : caches.match(r.url).then(c => c || rede()));
});
