// Consoles: extensões aceitas e formatos de saída. modo = tipo de setor de um ISO em console de CD
const Consoles = (() => {
  const cd = ['chd','cue','bin','iso','img','m3u'], semIso = ['chd','cue','bin','m3u'];
  const c = (id, marca, nome, emuladores, entradas, saidas, modo) => ({id, marca, nome, emuladores, entradas, saidas, modo});
  const lista = [
    c('ps1','Sony','PlayStation','DuckStation, ARMSX1',cd,['chd','bincue','zip'],2),
    c('ps2','Sony','PlayStation 2','PCSX2, NetherSX2, ARMSX2',['chd','cue','bin','iso','img','cso','gz'],['chd','bincue','iso','cso','gz']),
    c('psp','Sony','PSP','PPSSPP',['chd','iso','img','cso','gz'],['chd','iso','cso']),
    {id:'dreamcast', marca:'Sega', nome:'Dreamcast', emuladores:'Flycast, Redream', entradas:['chd', 'gdi', 'cdi', 'cue', 'bin', 'iso', 'mds', 'mdf', 'm3u'], extra:true},
    {id:'megadrive', marca:'Sega', nome:'Mega Drive', emuladores:'Genesis Plus GX, BlastEm', entradas:['md', 'bin', 'gen', 'smd', '68k', 'sgd', 'mdx'], cart:true},
    c('segacd','Sega','Sega CD / Mega CD','Genesis Plus GX',cd,['chd','bincue','zip'],1),
    c('saturn','Sega','Saturn','Beetle Saturn, Kronos',cd,['chd','bincue','zip'],1),
    {id:'nes', marca:'Nintendo', nome:'NES', emuladores:'Mesen, FCEUmm', entradas:['nes', 'unh', 'fds', 'unf', 'unif'], cart:true},
    {id:'snes', marca:'Nintendo', nome:'SNES', emuladores:'Snes9x, bsnes', entradas:['sfc', 'smc', 'fig', 'swc', 'bs', 'st'], cart:true},
    c('n64','Nintendo','Nintendo 64','Mupen64Plus, Project64, ares',['z64','n64','v64','ndd','u1','bin'],['z64','n64','v64']),
    {id:'gbc', marca:'Nintendo', nome:'Game Boy Color', emuladores:'SameBoy, Gambatte', entradas:['gbc', 'gb', 'cgb', 'sgb'], cart:true},
    {id:'gba', marca:'Nintendo', nome:'Game Boy Advance', emuladores:'mGBA', entradas:['gba', 'agb', 'bin'], cart:true},
    {id:'nds', marca:'Nintendo', nome:'Nintendo DS', emuladores:'melonDS, DeSmuME', entradas:['nds', 'dsi', 'ids', 'srl'], extra:true},
    {id:'3ds', marca:'Nintendo', nome:'Nintendo 3DS', emuladores:'Azahar', entradas:['3ds', 'cci', 'cia', 'cxi', '3dsx', 'app', 'zcci', 'zcia', 'zcxi', 'z3dsx', 'bcci', 'bcia', 'bcxi'], extra:true},
    {id:'gamecube', marca:'Nintendo', nome:'GameCube', emuladores:'Dolphin', entradas:['rvz', 'iso', 'gcm', 'gcz', 'ciso', 'dol', 'elf', 'm3u'], extra:true},
    {id:'wii', marca:'Nintendo', nome:'Wii', emuladores:'Dolphin', entradas:['rvz', 'wbfs', 'iso', 'gcz', 'wia', 'ciso', 'wad', 'dol', 'elf'], extra:true},
    c('pcecd','NEC','PC Engine CD / TurboGrafx-CD','Beetle PCE',cd,['chd','bincue','zip'],1),
    c('pcfx','NEC','PC-FX','Beetle PC-FX',semIso,['chd','bincue','zip']),
    {id:'xbox', marca:'Microsoft', nome:'Xbox Clássico', emuladores:'xemu', entradas:['iso', 'xiso', 'xbe'], extra:true},
    c('neogeocd','Outros','Neo Geo CD','NeoCD',cd,['chd','bincue','zip'],1),
    c('3do','Outros','3DO','Opera',cd,['chd','bincue','zip'],1),
    c('cd32','Outros','Amiga CD32','PUAE',cd,['chd','bincue','zip'],1),
    c('cdi','Outros','Philips CD-i','SAME CDi',['chd','cue','bin'],['chd','bincue'])
  ];
  const extensoes = x => x.entradas.map(e => '.' + e).join(' ');
  return {lista, extensoes, achar: id => lista.find(x => x.id === id)};
})();
