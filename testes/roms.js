// Testes dos conversores de ROM: node testes/roms.js (precisa do comando tar)
const fs=require('fs'),zl=require('zlib'),cp=require('child_process'),crypto=require('crypto');
const R=require('path').join(__dirname,'../js/');
if(!zl.zstdCompressSync){console.error('Os testes precisam do Node 22.15 ou mais novo.');process.exit(1)}
global.fzstd={decompress:d=>new Uint8Array(zl.zstdDecompressSync(d))};
const rd=f=>fs.readFileSync(R+f,'utf8');
const src=rd('core/consoles.js')+rd('servicos/roms.js')+rd('servicos/chd.js')+rd('servicos/n64.js')+rd('servicos/cartuchos.js')+
 rd('servicos/outros.js').replace(/const compressor = [\s\S]*?confira a internet'\); \}\);/,'const compressor = async () => ({compress:d=>new Uint8Array(zl.zstdCompressSync(d))});');
const {Consoles,Roms,Chd,Outros}=new Function('zl','window',src+';return {Consoles,Roms,Chd,Outros}')(zl,{});
let ok=0,falhas=[];
const t=async(n,f)=>{try{await f();ok++}catch(e){falhas.push(n+' -> '+e.message.split('\n')[0])}};
const sim=(c,m='condição falsa')=>{if(!c)throw new Error(m)};
const F=(b,name)=>Object.assign(new Blob([b]),{name,text:async function(){return Buffer.from(await this.arrayBuffer()).toString()}});
const buf=async b=>Buffer.from(await b.arrayBuffer());
const igual=async(a,b)=>sim((await buf(a)).equals(await buf(b)),'bytes diferentes');
const jogo=async(files)=>(await Roms.agrupar(files))[0];
const conv=async(c,files,para)=>{const con=Consoles.achar(c),j=await jogo(files);const o=await Roms.opcoes(j,con);sim(o.lista?.[para],'opção '+para+' ausente: '+JSON.stringify(o));return Roms.converter(j,para,'s',con)};
const um=async(...a)=>(await conv(...a))[0].blob;
const w=(b,p,s)=>b.write(s,p,'latin1');
// ---- construtores 3DS
const ncch=(ok,n=0x1000)=>{const b=crypto.randomBytes(n);b.fill(0,0,0x200);w(b,256,'NCCH');b[0x18F]=ok?4:0;return b};
const ncsd=(ok,n=0x90000)=>{const b=Buffer.alloc(n);w(b,256,'NCSD');b.writeUInt32LE(32,0x120);ncch(ok,n-0x4000).copy(b,0x4000);return b};
const al=n=>Math.ceil(n/64)*64;
function cia(cont=[{ok:true}],sig=0x10004){
 const S={0x10000:0x240,0x10001:0x140,0x10002:0x80,0x10003:0x240,0x10004:0x140,0x10005:0x80}[sig];
 const tmd=Buffer.alloc(S+0x9C4+48*cont.length),h=Buffer.alloc(0x2040);
 h.writeUInt32LE(0x2020,0);h.writeUInt32LE(0xA00,8);h.writeUInt32LE(0x350,12);h.writeUInt32LE(tmd.length,16);
 tmd.writeUInt32BE(sig,0);tmd.writeUInt16BE(cont.length,S+0x9E);const dados=[];
 cont.forEach((c,i)=>{const d=c.dados||ncch(c.ok,c.n||0x1000),r=S+0x9C4+48*i;tmd.writeUInt16BE(i,r+4);tmd.writeUInt16BE(c.flag||0,r+6);tmd.writeBigUInt64BE(BigInt(d.length),r+8);
  if(!c.fora){h[0x20+(i>>3)]|=0x80>>(i&7);dados.push(d)}});
 return Buffer.concat([h,Buffer.alloc(al(0xA00)),Buffer.alloc(al(0x350)),tmd,Buffer.alloc(al(tmd.length)-tmd.length),...dados]);}
const homebrew=Buffer.concat([Buffer.from('3DSX'),crypto.randomBytes(5000)]);
// Z3DS como o do Azahar: com metadados e, opcionalmente, checksums na tabela
function z3ds(dados,m,{quadro=65536,meta=48,soma=false,tabela=true}={}){
 const q=[],e=[];for(let p=0;p<dados.length;p+=quadro){const d=dados.subarray(p,p+quadro),c=zl.zstdCompressSync(d);q.push(c);const x=Buffer.alloc(soma?12:8);x.writeUInt32LE(c.length,0);x.writeUInt32LE(d.length,4);e.push(x)}
 let tb=Buffer.alloc(0);if(tabela){const h=Buffer.alloc(8),f=Buffer.alloc(9);h.writeUInt32LE(0x184D2A5E,0);h.writeUInt32LE(Buffer.concat(e).length+9,4);f.writeUInt32LE(q.length,0);f[4]=soma?128:0;f.writeUInt32LE(0x8F92EAB1,5);tb=Buffer.concat([h,...e,f])}
 const h=Buffer.alloc(32),p=Buffer.concat([...q,tb]);w(h,0,'Z3DS');w(h,4,m);h[8]=1;h.writeUInt16LE(32,10);h.writeUInt32LE(meta,12);h.writeBigUInt64LE(BigInt(p.length),16);h.writeBigUInt64LE(BigInt(dados.length),24);
 return Buffer.concat([h,Buffer.alloc(meta),p]);}
const tar=(files,fmt='gnu')=>{const d=fs.mkdtempSync(require('os').tmpdir()+'/tar');for(const [n,b] of files)fs.writeFileSync(d+'/'+n,b);cp.execFileSync('tar',['-C',d,'--format='+fmt,'-cf',d+'/_.tar',...files.map(f=>f[0])]);return fs.readFileSync(d+'/_.tar')};
const d3=Consoles.achar('3ds');
const op=async(b,ext)=>Roms.opcoes(await jogo([F(b,'x.'+ext)]),d3);

(async()=>{
 // ===== 3DS simples: ida e volta
 for(const [n,b,ext,z,m] of [['cci',ncsd(true),'cci','zcci','NCSD'],['3ds',ncsd(true),'3ds','zcci','NCSD'],['cxi',ncch(true,0x50000),'cxi','zcxi','NCCH'],['app',ncch(true),'app','zcxi','NCCH'],['cia',cia(),'cia','zcia','CIA\0'],['3dsx',homebrew,'3dsx','z3dsx','3DSX']]){
  await t('ida e volta '+n,async()=>{const c=await um('3ds',[F(b,'x.'+ext)],z);const back=await um('3ds',[F(await buf(c),'x.'+z)],ext==='app'?'app':ext);await igual(back,F(b,'a'))});
  await t('z3ds com metadados/checksum '+n,async()=>{for(const o of [{},{soma:true},{tabela:false}]){await igual(await um('3ds',[F(z3ds(b,m,o),'x.'+z)],ext),F(b,'a'))}});
 }
 for(const s of [0x10000,0x10001,0x10002,0x10003,0x10004,0x10005]) await t('cia assinatura '+s.toString(16),async()=>sim((await op(cia([{ok:true}],s),'cia')).lista?.zcia));
 await t('cia vários conteúdos',async()=>sim((await op(cia([{ok:true},{ok:true},{ok:true}]),'cia')).lista?.zcia));
 await t('cia segundo conteúdo cripto',async()=>sim(!(await op(cia([{ok:true},{ok:false}]),'cia')).lista));
 await t('cia DLC com conteúdo ausente',async()=>sim((await op(cia([{ok:true},{fora:1,ok:false,flag:1},{ok:true}]),'cia')).lista?.zcia));
 await t('cia DSiWare',async()=>sim((await op(cia([{dados:crypto.randomBytes(4096)}]),'cia')).lista?.zcia));
 // ===== arquivos quebrados: nunca podem oferecer compactação nem mostrar erro interno
 const quebrados={vazio:[Buffer.alloc(0),'cci'],curto:[Buffer.alloc(100),'cia'],ncsdCortado:[ncsd(true).subarray(0,0x200),'cci'],ncsdSemParticao:[ncsd(true).subarray(0,0x1000),'cci'],
  ciaSoCabecalho:[cia().subarray(0,0x2020),'cia'],ciaCortado:[cia().subarray(0,0x2100),'cia'],lixo:[crypto.randomBytes(9000),'3ds'],z3dsCortado:[z3ds(cia(),'CIA\0').subarray(0,60),'zcia'],soZ3DS:[Buffer.from('Z3DS'),'zcci']};
 for(const [n,[b,e]] of Object.entries(quebrados)) await t('quebrado '+n,async()=>{let o;try{o=await op(b,e)}catch(x){throw new Error('erro interno: '+x.message)}sim(!Object.keys(o.lista||{}).some(k=>k.startsWith('z')),'ofereceu compactar '+JSON.stringify(o))});
 await t('z3ds cortado não converte em silêncio',async()=>{const z=z3ds(ncsd(true),'NCSD');let erro;try{await um('3ds',[F(z.subarray(0,z.length-500),'x.zcci')],'cci')}catch{erro=1}sim(erro)});
 // ===== pacotes
 const partes=[['jogo.cci',ncsd(true)],['up.cia',cia()],['dlc.cia',cia([{ok:true},{ok:true}])]];
 for(const fmt of ['gnu','ustar','pax','v7']) await t('pacote tar '+fmt,async()=>{const o=await op(tar(partes,fmt),'bcci');sim(o.lista,JSON.stringify(o));sim(o.lista['bcci:z'],JSON.stringify(o))});
 await t('pacote ida e volta',async()=>{const z=await um('3ds',[F(tar(partes),'p.bcci')],'bcci:z'),u=await um('3ds',[F(await buf(z),'p.bcci')],'bcci:u'),m=await conv('3ds',[F(await buf(u),'p.bcci')],'zip:pacote');for(let i=0;i<3;i++)await igual(m[i].blob,F(partes[i][1],'a'))});
 await t('pacote gerado abre no tar do sistema',async()=>{const z=await um('3ds',[F(tar(partes),'p.bcci')],'bcci:z');fs.writeFileSync(require('os').tmpdir()+'/o.bcci',await buf(z));sim(cp.execFileSync('tar',['-tf',require('os').tmpdir()+'/o.bcci']).toString().trim().replace(/\r/g,'')==='jogo.zcci\nup.zcia\ndlc.zcia')});
 await t('pacote cortado avisa',async()=>{let o;try{o=await op(tar(partes).subarray(0,3000),'bcci')}catch(e){o={aviso:e.message}}sim(o.aviso&&!o.lista)});
 await t('pacote com dois jogos',async()=>{let e='';try{await op(tar([['a.cci',ncsd(true)],['b.cci',ncsd(true)]]),'bcci')}catch(x){e=x.message}sim(e.includes('um jogo'),e)});
 await t('pacote sem ROM',async()=>{let e='';try{await op(tar([['a.txt',Buffer.from('oi')]]),'bcci')}catch(x){e=x.message}sim(e)});
 await t('pacote com arquivo extra é preservado',async()=>{const z=await um('3ds',[F(tar([['jogo.cci',ncsd(true)],['leia.txt',Buffer.from('oi')]]),'p.bcci')],'bcci:z');const m=await conv('3ds',[F(await buf(z),'p.bcci')],'zip:pacote');sim(m.some(x=>x.nome==='leia.txt'))});
 const cand=async l=>Outros.candidatos(l.map(([n,b])=>F(b,n)));
 for(const [ext,l] of [['bcci',partes],['bcxi',[['j.app',ncch(true)],['u.cia',cia()]]],['bcia',[['u.cia',cia()],['d.cia',cia()]]]]) await t('criar '+ext,async()=>{for(const c of [true,false]){const r=await Outros.criarPacote(await cand(l),c);sim(r.ext===ext,r.ext);const o=await op(await buf(r.blob),ext);sim(o.lista&&!o.nota,JSON.stringify(o))}});
 await t('criar mantém compactado sem marcar',async()=>{const r=await Outros.criarPacote(await cand([['j.zcci',z3ds(ncsd(true),'NCSD')],['u.cia',cia()]]),false);const m=await conv('3ds',[F(await buf(r.blob),'p.bcci')],'zip:pacote');sim(m.map(x=>x.nome).join()==='j.zcci,u.cia',m.map(x=>x.nome).join())});
 await t('criar com nome longo',async()=>{const n='Jogo com nome muito comprido '.repeat(4);const r=await Outros.criarPacote(await cand([[n+'.cci',ncsd(true)],[n+'u.cia',cia()]]),true);sim((await op(await buf(r.blob),'bcci')).lista)});
 await t('criar com nomes acentuados longos e iguais no começo',async()=>{const n='Ação é '.repeat(15);const r=await Outros.criarPacote(await cand([[n+'1.cia',cia()],[n+'2.cia',cia()]]),true);const m=await conv('3ds',[F(await buf(r.blob),'p.bcia')],'zip:pacote');sim(m.length===2&&m[0].nome!==m[1].nome&&m.every(x=>x.nome.endsWith('.zcia')&&!x.nome.includes('\ufffd')),m.map(x=>x.nome).join())});
 // ===== demais consoles
 const iso=Buffer.alloc(2048*40);for(let i=0;i<20;i++)crypto.randomBytes(2048).copy(iso,i*4096);
 for(const para of ['cso','gz','chd']) await t('ps2 iso->'+para+'->iso',async()=>{const x=await um('ps2',[F(iso,'g.iso')],para);await igual(await um('ps2',[F(await buf(x),'g.'+(para==='gz'?'gz':para))],'iso'),F(iso,'a'))});
 await t('ps1 bin/cue->chd->bin/cue',async()=>{const bin=await um('ps2',[F(iso,'g.iso')],'bincue').then(()=>0).catch(()=>0);const itens=await conv('ps2',[F(iso,'g.iso')],'bincue');const b=await buf(itens[0].blob),c=await buf(itens[1].blob);
  const files=[F(b,'s.bin'),F(c,'s.cue')];const chd=await um('ps1',files,'chd');const r=await conv('ps1',[F(await buf(chd),'g.chd')],'bincue');await igual(r[0].blob,F(b,'a'))});
 await t('pcecd iso->chd',async()=>{sim((await um('segacd',[F(await buf((await conv('ps2',[F(iso,'g.iso')],'bincue'))[0].blob),'s.bin'),F('FILE "s.bin" BINARY\r\n  TRACK 01 MODE2/2352\r\n    INDEX 01 00:00:00\r\n','s.cue')],'chd')).size>0)});
 const n64=Buffer.concat([Buffer.from('80371240','hex'),crypto.randomBytes(8188)]);
 for(const p of ['n64','v64']) await t('n64 '+p,async()=>{const x=await um('n64',[F(n64,'g.z64')],p);await igual(await um('n64',[F(await buf(x),'g.'+p)],'z64'),F(n64,'a'))});
 const smd=Buffer.alloc(32768,1);w(smd,256,'SEGA MEGA DRIVE');crypto.randomBytes(16000).copy(smd,1024);
 await t('megadrive smd',async()=>{const x=await um('megadrive',[F(smd,'g.md')],'smd');await igual(await um('megadrive',[F(await buf(x),'g.smd')],'md'),F(smd,'a'))});
 await t('snes cabeçalho',async()=>{const r=crypto.randomBytes(32768);await igual(await um('snes',[F(Buffer.concat([Buffer.alloc(512),r]),'g.smc')],'sfc'),F(r,'a'))});
 const nes=Buffer.concat([Buffer.from([78,69,83,26,2,1,1,0,0,0,0,0,0,0,0,0]),crypto.randomBytes(32768+8192)]);
 await t('nes unif',async()=>{const x=await um('nes',[F(nes,'g.nes')],'unf');await igual(await um('nes',[F(await buf(x),'g.unf')],'nes'),F(nes,'a'))});
 const gc=Buffer.alloc(2097152*3);gc.writeUInt32BE(0xC2339F3D,28);crypto.randomBytes(100000).copy(gc,2097152*2);
 for(const p of ['ciso','gcz']) await t('gamecube '+p,async()=>{const x=await um('gamecube',[F(gc,'g.iso')],p);const y=await buf(await um('gamecube',[F(await buf(x),'g.'+p)],'iso'));sim(y.equals(gc.subarray(0,y.length))&&y.length===gc.length,'diferente '+y.length)});
 const wii=Buffer.from(gc);wii.writeUInt32BE(0,28);wii.writeUInt32BE(0x5D1C9EA3,24);
 for(const p of ['wbfs','ciso','gcz']) await t('wii '+p,async()=>{const x=await um('wii',[F(wii,'g.iso')],p);const y=await buf(await um('wii',[F(await buf(x),'g.'+p)],'iso'));sim(y.equals(wii.subarray(0,y.length))&&y.length===wii.length,'diferente '+y.length)});
 const xb=Buffer.alloc(0x18300000>0?0x02080000+0x20000:0);w(xb,0x02080000+0x10000,'MICROSOFT*XBOX*MEDIA');
 await t('xbox recorte',async()=>sim((await um('xbox',[F(xb,'g.iso')],'xiso')).size===0x20000));
 console.log('passaram',ok,'falharam',falhas.length);falhas.forEach(f=>console.log('  x',f));
 if(falhas.length)process.exitCode=1;
})();
