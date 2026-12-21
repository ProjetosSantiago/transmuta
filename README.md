# Transmuta

Conversor de arquivos que roda no navegador. Os arquivos são processados no seu aparelho e não são enviados a um servidor.

 Acesso ao site: https://projetossantiago.github.io/transmuta/index.html
 
## Formatos

| Página | Entrada | Saída |
|---|---|---|
| Planilhas | XLSX, XLS, ODS, CSV, JSON | XLSX, ODS, CSV, JSON, HTML, PDF |
| Texto | TXT, Markdown, HTML | TXT, Markdown, HTML, PDF, DOCX |
| Documentos | PDF, DOCX, ODT | PDF, DOCX, TXT, Markdown, HTML |
| Imagens | PNG, JPG, WEBP, GIF, BMP, SVG | PNG, JPG, WEBP, PDF |
| Áudio e vídeo | MP3, WAV, OGG, FLAC, M4A, AAC, MP4, MOV, WEBM | MP3, WAV (WEBM e MP4 para vídeos) |

A saída nunca repete o formato de entrada. Algumas opções dependem do navegador.

## Recursos

- Detecção do formato do arquivo, com opção de corrigir.
- Renomear o arquivo convertido.
- Escolher a pasta de destino (em navegadores compatíveis).
- Excluir o original depois de salvar o convertido (Chrome ou Edge no computador). A exclusão é definitiva.

## Como usar

Abra o `index.html` no navegador. É preciso internet, porque as bibliotecas são carregadas por CDN. Não há instalação nem build.

Para publicar no GitHub Pages: em **Settings > Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.

## Estrutura

```
index.html        menu
paginas/          uma página por tipo de arquivo
css/estilo.css    identidade visual
js/core/          funções comuns (baixar, renomear, excluir)
js/servicos/      detecção e conversão
js/ui/            interface de cada página
```

## Bibliotecas

SheetJS, jsPDF, jsPDF-AutoTable, docx, marked, DOMPurify, PDF.js, Mammoth, JSZip e lamejs. Cada uma tem sua própria licença.

## Limitações

- Documentos: o foco é o texto; layout, imagens e tabelas podem se perder.
- PDF escaneado não tem texto para extrair. `.doc` antigo não é aceito.
- No PDF gerado a partir de texto ou documentos, emojis e alfabetos não latinos saem como `?`.
- A conversão de vídeo é feita em tempo real e pode perder qualidade.

## Situação dos testes

Ainda não verificados com as bibliotecas reais: conversões de planilhas, saída em PDF, entrada em DOCX e saída em MP3.
