// Compara byte a byte as texturas, a geometria e as matrizes dos bonecos dos dois motores (sem passar pela placa).
import { pathToFileURL } from 'node:url';
import { abreChrome } from './chrome.mjs';
import { pacote, pagina } from './pacote.mjs';
const [velho, novo] = [await pacote('ANTES', { antes: process.env.ANTES }), await pacote('AGORA')];
const c = await abreChrome(9343, ['--disable-accelerated-2d-canvas']);
try {
  await c.cdp('Page.navigate', { url: pathToFileURL(pagina('bytes.html', [velho.js, novo.js])).href });
  await new Promise((r) => setTimeout(r, 2500));
  if (process.argv[2] === 'ruido') await c.js('window.SO = true');
  const r = await c.js(`(()=>{
    const CAB=['curto','chanel','longo','coque','rabo','black','trancas','fade','cacheado','ondulado','calvo','cachinhos','raspado','grisalho'];
    const CORES=['#1c1210','#3b2416','#8a4b22','#c9572f','#e8c97a','#d8d8e0','#6a3fd0'];
    const CH=['nada','bone','faixa']; const PELE=['p1','p4','p6'];
    const GENTE=['bia','caio','marina','theo','lucia','rafa','celia','antonio','leo'];
    let nt=0,bt=0,ng=0,bg=0; const ruins=[];
    const testa=(nome,f)=>{ const a=f(ANTES),b=f(AGORA); const ta=ANTES.texturas(a),tb=AGORA.texturas(b); nt+=ta.length; const d=ta.filter((x,i)=>x!==tb[i]).length; if(d||ta.length!==tb.length){bt+=d||1; ruins.push(nome+' tex '+d+'/'+ta.length);} const ga=ANTES.malhas(a),gb=AGORA.malhas(b); ng++; if(ga!==gb){bg++; ruins.push(nome+' malha '+ga+' '+gb);} };
    for(const h of (window.SO?[]:CAB)) CORES.forEach((cor,i)=>{ const ch=CH[i%3], pele=PELE[i%3]; testa([h,cor,ch,pele].join(' '), X=>({...X.M.lookDoElenco('marina','esporte'),acab:'polido',orbita:true,cabelo:h,corCabelo:cor,cabeca:ch,pele})); });
    for(const p of (window.SO?[]:GENTE)) for(const x of ['esporte','rua','casa','trabalho']) for(const torso of ['enxuto','dividido']) testa([p,x,torso].join(' '), X=>X.Demo.comCorpo({...X.M.lookDoElenco(p,x),acab:'polido',orbita:true},{corpo:'pecas',torso}));
    for(const [e,pl] of window.SO?[]:[['vaca','malhada'],['vaca','caramelo'],['gato','listrado'],['gato','malhado'],['gato','liso']]) for(const ch of ['nada','bone','chapeu']) testa([e,pl,ch].join(' '), X=>({...X.M.lookDeBicho(e,pl,{cabeca:ch}),acab:'polido',orbita:true}));
    const ruido=[];for(const [h,cor] of [['curto','#3b2416'],['longo','#e8c97a'],['fade','#3b2416']]) for(let k=0;k<3;k++){const l={...ANTES.M.lookDoElenco('marina','esporte'),acab:'polido',orbita:true,cabelo:h,corCabelo:cor,cabeca:'bone',pele:'p4'};const a=ANTES.texturas(l),b=ANTES.texturas(l);ruido.push(h+': '+a.map((x,i)=>x===b[i]?'':i+' '+x+' / '+b[i]).filter(Boolean).join(','));}
    return JSON.stringify({ruidoDoAntigo:ruido,texturas:nt,texturasDiferentes:bt,bonecos:ng,malhasDiferentes:bg,ruins:ruins.slice(0,15)});
  })()`);
  console.log(r);
  console.log('erros', c.erros.length, c.erros.slice(0, 3));
} finally { await c.fecha(); }
