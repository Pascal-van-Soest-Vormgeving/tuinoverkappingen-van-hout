'use strict';

importScripts('./sessie-opslag.js');

const bron = 'https://merksessie-tuinoverkappingen-ontwerp.pascalvansoest96.chatgpt.site';
const portaal = new URL(self.registration.scope);
const blad = new URL('blad/', portaal);
const publiekeMappen = new Set(['configurator','deelbeelden','downloads','gids','leesbladen','letters','media','merkboek','merken','proeven','vendor','winkel']);
const extraKoppen = ['content-type','content-length','content-range','accept-ranges','content-disposition','last-modified','etag'];

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

function antwoord(status,tekst) {
  return new Response(JSON.stringify({fout:tekst}), {status,headers:{
    'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
  }});
}
function loginAdres(adres) {
  const doel=new URL(portaal);
  if (adres.pathname!==blad.pathname || adres.search) doel.searchParams.set('naar',adres.pathname+adres.search);
  doel.hash=adres.hash;
  return doel.href;
}
async function heropen(event) {
  if (!event.clientId) return;
  const client = await self.clients.get(event.clientId);
  if (!client || client.frameType!=='top-level') return;
  const adres=new URL(client.url);
  if (adres.origin===blad.origin && adres.pathname.startsWith(blad.pathname)) {
    await client.navigate(loginAdres(adres)).catch(()=>{});
  }
}
function toegangNodig(event,adres) {
  if (event.request.mode==='navigate') return Response.redirect(loginAdres(adres),302);
  event.waitUntil(heropen(event));
  return antwoord(401,'Open de sessie opnieuw met het wachtwoord.');
}
function leesPad(adres) {
  const raw=adres.pathname.slice(blad.pathname.length);
  try {
    const gedecodeerd=decodeURIComponent(raw);
    if (gedecodeerd!==raw && /%2f|%5c/i.test(raw)) return null;
    if (/[\u0000-\u001f%\\]/.test(gedecodeerd) || gedecodeerd.split('/').some(s=>s.startsWith('.'))) return null;
    return gedecodeerd;
  } catch { return null; }
}
function magDoor(pad,methode) {
  if (pad==='api/feedback') return methode==='POST';
  if (pad==='api/feedback/status') return methode==='GET' || methode==='HEAD';
  if (methode!=='GET' && methode!=='HEAD') return false;
  if (pad.includes('/')) return publiekeMappen.has(pad.split('/')[0]);
  return pad==='' || /^(?:(?:index|verdieping)\.html|robots\.txt|[a-z][a-z0-9-]*\.(?:css|js))$/.test(pad);
}
async function bescherm(event,adres) {
  const vraag=event.request;
  const pad=leesPad(adres);
  if (pad===null || !magDoor(pad,vraag.method)) return antwoord(404,'Dit onderdeel bestaat niet.');
  const sessie=await MerksessieOpslag.lees();
  if (!sessie) return toegangNodig(event,adres);
  const url=new URL(bron);
  url.pathname='/'+pad;
  url.search=adres.search;
  const headers=new Headers({Authorization:'Bearer '+sessie.token});
  for (const naam of ['Range','Content-Type']) {
    const waarde=vraag.headers.get(naam);
    if (waarde) headers.set(naam,waarde);
  }
  const opts={method:vraag.method,mode:'cors',credentials:'omit',cache:'no-store',
    redirect:'error',referrerPolicy:'no-referrer',headers};
  if (vraag.method==='POST') opts.body=await vraag.arrayBuffer();
  let ontvangen;
  try { ontvangen=await fetch(url,opts); }
  catch { return antwoord(503,'De presentatie is even onbereikbaar. Probeer het opnieuw.'); }
  if (ontvangen.status===401) {
    await MerksessieOpslag.wisBijToken(sessie.token);
    // Een jongere aanmelding mag een laat antwoord van de vorige sessie overleven.
    if (!await MerksessieOpslag.lees()) return toegangNodig(event,adres);
    return antwoord(401,'Open dit onderdeel opnieuw.');
  }
  const antwoordKop=new Headers({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  for (const k of extraKoppen) {
    const waarde=ontvangen.headers.get(k);
    if (waarde) antwoordKop.set(k,waarde);
  }
  // Fetch kan de inhoud decoderen. Een lengte van de gecomprimeerde HTTP-body hoort dan niet bij de stroom.
  if (!ontvangen.headers.has('content-range') && vraag.method!=='HEAD') antwoordKop.delete('content-length');
  const body=vraag.method==='HEAD' || [204,205,304].includes(ontvangen.status) ? null : ontvangen.body;
  return new Response(body,{status:ontvangen.status,headers:antwoordKop});
}
self.addEventListener('fetch',event=>{
  const adres=new URL(event.request.url);
  if (adres.origin!==blad.origin || !adres.pathname.startsWith(blad.pathname)) return;
  event.respondWith(bescherm(event,adres).catch(()=>antwoord(503,'De sessie kan nog niet worden geopend.')));
});
