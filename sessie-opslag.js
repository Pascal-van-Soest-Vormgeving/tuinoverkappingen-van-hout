/* De portaalsleutel hoort alleen bij deze publicatie op dit domein. */
(() => {
  'use strict';
  const database = 'merksessie-tvanhout-toegang-v1';
  const tabel = 'toegang';
  const sleutel = 'merksessie/blad';

  function geldig(sessie) {
    return !!sessie && typeof sessie.token === 'string' && sessie.token.length >= 24
      && sessie.token.length <= 4096 && /^[A-Za-z0-9._~+\/-]+=*$/.test(sessie.token)
      && Number.isSafeInteger(sessie.geldigTot) && sessie.geldigTot * 1000 > Date.now() + 500;
  }
  function transactie(modus, handeling) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(database, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(tabel);
      open.onerror = () => reject(open.error);
      open.onblocked = () => reject(new Error('De browseropslag is bezet.'));
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(tabel, modus);
        let resultaat;
        tx.oncomplete = () => { db.close(); resolve(resultaat); };
        tx.onabort = () => { db.close(); reject(tx.error || new Error('Opslaan is mislukt.')); };
        const vraag = handeling(tx.objectStore(tabel));
        vraag.onsuccess = () => { resultaat = vraag.result; };
      };
    });
  }
  async function lees() {
    const sessie = await transactie('readonly', t => t.get(sleutel));
    return geldig(sessie) ? sessie : null;
  }
  function zet(sessie) {
    if (!geldig(sessie)) throw new Error('De ontvangen toegang is verlopen.');
    return transactie('readwrite', t => t.put({token:sessie.token, geldigTot:sessie.geldigTot}, sleutel));
  }
  async function wisBijToken(token) {
    return new Promise((resolve,reject) => {
      const open=indexedDB.open(database,1);
      open.onupgradeneeded=()=>open.result.createObjectStore(tabel);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction(tabel,'readwrite'),store=tx.objectStore(tabel);
        const req=store.get(sleutel);
        req.onsuccess=()=>{ if (req.result?.token===token) store.delete(sleutel); };
        tx.oncomplete=()=>{db.close();resolve();};
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    });
  }
  self.MerksessieOpslag = Object.freeze({geldig,lees,zet,wisBijToken});
})();
