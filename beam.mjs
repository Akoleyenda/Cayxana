import {api,S,esc,ic} from './core.mjs';
export function mountBeam(X,slot,controls,box){
  const owner=()=>X.r.owner===S.uid;
  let client,dead=false,attempt=0,timeout;
  const title=esc(X.r.cinema.title);
  controls.innerHTML=`<div class="nt" data-r="max"><strong>${title}</strong><small></small></div>
    <button class="btn sm" hidden>Yenilə</button><button class="ib onlymin" data-r="exit" aria-label="Otaqdan çıx">×</button>`;
  const hint=controls.querySelector('small'),retry=controls.querySelector('.btn');
  function reset(){
    attempt++;
    clearTimeout(timeout);
    client?.destroy();
    client=null;
    slot.replaceChildren();
  }
  function promptUser(msg){
    if(dead)return;
    reset();
    retry.hidden=true;
    hint.textContent=msg;
    slot.innerHTML=`<div class="filmopen"><b>${owner()?'Ortaq brauzer':'Birlikdə izlə'}</b>
      <button class="btn sm">${ic('play')} ${owner()?'Filmi otaqda aç':'Yayıma qoşul'}</button></div>`;
    slot.querySelector('button').onclick=join;
  }
  async function join(){
    reset();
    const current=attempt;
    retry.hidden=true;
    hint.textContent='Brauzerə qoşulursan…';
    timeout=setTimeout(()=>promptUser('Bağlantı gecikir. Yenidən yoxla.'),35000);
    try{
      const {default:Hyperbeam}=await import('https://unpkg.com/@hyperbeam/web@latest/dist/index.js');
      if(dead||current!==attempt)return;
      const data=await api('/api/hyperbeam',{rid:X.rid});
      if(dead||current!==attempt)return;
      if(!data.enabled)return promptUser('Virtual brauzer aktiv deyil.');
      const screen=document.createElement('div');
      screen.style.cssText='position:absolute;inset:0;width:100%;height:100%';
      slot.append(screen);
      const hb=await Hyperbeam(screen,data.url,{
        webhookUserdata:{ticket:data.ticket},
        onDisconnect:()=>{if(current===attempt)promptUser('Bağlantı bitdi.');}
      });
      if(dead||current!==attempt){hb.destroy();return;}
      clearTimeout(timeout);
      client=hb;
      retry.hidden=false;
      hint.textContent=owner()?'Sən idarə edirsən · Pleyerdə ▶ bas':'Otaq sahibi idarə edir';
    }catch(e){
      if(current===attempt)promptUser(e.message?.startsWith('Əvvəl')?e.message:'Bağlantı alınmadı. Yenidən yoxla.');
    }
  }
  retry.onclick=join;
  promptUser(owner()?'Səhifəni hamı görəcək. Şəxsi məlumat yazma.':'Səs və görüntü üçün qoşul');
  return ()=>{dead=true;reset();box.classList.remove('film','webfilm','filmwide');};
}
