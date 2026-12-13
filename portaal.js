(() => {
  'use strict';
  const bron = 'https://merksessie-tuinoverkappingen-ontwerp.pascalvansoest96.chatgpt.site';
  const map = new URL('/tuinoverkappingen-van-hout/', location.origin);
  const blad = new URL('blad/', map);
  const bericht = document.getElementById('bericht');
  const opnieuw = document.getElementById('opnieuw');
  const formulier = document.getElementById('toegang');
  let gereed;
  let opent = false;

  function doeladres() {
    const hier = new URL(location.href);
    if (hier.pathname.startsWith(blad.pathname)) return hier.href;
    const terug = new URL(hier.searchParams.get('naar') || blad.href, map);
    if (terug.origin!==blad.origin || !terug.pathname.startsWith(blad.pathname)) return blad.href + hier.hash;
    terug.hash = hier.hash || terug.hash;
    return terug.href;
  }
  function melding(tekst, herkans=false) {
    bericht.hidden=false;
    bericht.textContent=tekst;
    opnieuw.hidden=!herkans;
    formulier.hidden=true;
  }
  function wachtOpBesturing() {
    if (navigator.serviceWorker.controller) return Promise.resolve();
    return new Promise((resolve, reject) => {
      function veranderd() {
        if (!navigator.serviceWorker.controller) return;
        clearTimeout(klok);
        navigator.serviceWorker.removeEventListener('controllerchange', veranderd);
        resolve();
      }
      const klok=setTimeout(() => {
        navigator.serviceWorker.removeEventListener('controllerchange',veranderd);
        reject(new Error('De beveiligde verbinding kon niet starten.'));
      }, 12000);
      navigator.serviceWorker.addEventListener('controllerchange', veranderd);
      veranderd();
    });
  }
  async function start() {
    if (!window.isSecureContext || !('serviceWorker' in navigator) || !('indexedDB' in window)) {
      throw new Error('Open de link in Safari, Chrome, Edge of Firefox om de presentatie te bekijken.');
    }
    const registratie = navigator.serviceWorker.register(new URL('werk.js',map),{scope:map.pathname,updateViaCache:'none'});
    let wachtklok;
    try {
      await Promise.race([
        registratie.then(()=>navigator.serviceWorker.ready),
        new Promise((_, weiger)=>{wachtklok=setTimeout(()=>weiger(new Error()),15000);})
      ]);
    } catch { throw new Error('Open de link in Safari of Chrome. Gebruik je WhatsApp? Kies in het deelmenu ‘Open in browser’.'); }
    finally {clearTimeout(wachtklok);}
    await wachtOpBesturing();
    if (await MerksessieOpslag.lees()) { openen(); return; }
    bericht.hidden=true;
    formulier.hidden=false;
    formulier.src=bron+'/_toegang/deelvenster';
  }
  function openen() {
    if (opent) return;
    opent=true;
    melding('De presentatie wordt geopend…');
    const naar = doeladres();
    if (naar===location.href) location.reload();
    else location.replace(naar);
  }
  window.addEventListener('message',async event=>{
    if (event.origin!==bron || event.source!==formulier.contentWindow || event.data?.type!=='merksessie:toegang') return;
    try {
      await gereed;
      await MerksessieOpslag.zet({token:event.data.token,geldigTot:event.data.geldigTot});
      openen();
    } catch { melding('De browser kon de toegang niet bewaren. Open deze link opnieuw in je browser.',true); }
  });
  opnieuw.addEventListener('click',()=>location.reload());
  gereed=start().catch(error=>{ melding(error.message || 'Open deze link opnieuw in je browser.',true); });
})();
