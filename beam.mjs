import {api,S,esc,ic} from './core.mjs';
export function mountBeam(X,slot,controls,box,restart){
  const owner=()=>X.r.owner===S.uid;
  let client,dead=false,attempt=0,timeout;
  const title=esc(X.r.cinema.title);
  controls.innerHTML=`<div class="nt" data-r="max"><strong>${title}</strong><small></small></div>
    <button class="btn sm" hidden>Yenilə</button><button class="ib onlymin" data-r="exit" aria-label="Otaqdan çıx">×</button>`;
  const hint=controls.querySelector('small'),retry=controls.querySelector('.btn');
  if(restart && owner() && S.admin){
    restart.hidden=false;
    restart.textContent='↻';
    restart.setAttribute('aria-label','Brauzeri yenidən başlat');
    restart.onclick=()=>{
      if(owner() && confirm('Ortaq brauzer bağlanıb yenidən açılsın? Film əvvələ qayıda bilər. Dostların yenidən qoşulmalı olacaq.'))join(true);
    };
  }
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
    if(restart)restart.disabled=false;
    hint.textContent=msg;
    slot.innerHTML=`<div class="filmopen"><b>${owner()?'Ortaq brauzer':'Birlikdə izlə'}</b>
      <button class="btn sm">${ic('play')} ${owner()?'Filmi otaqda aç':'Yayıma qoşul'}</button></div>`;
    slot.querySelector('button').onclick=()=>join();
  }
  async function join(fresh=false,second=false){
    reset();
    const current=attempt;
    retry.hidden=true;
    if(restart)restart.disabled=true;
    hint.textContent=fresh?'Brauzer yenidən açılır…':second?'Görüntü gəlmədi. Yenidən qoşulursan…':'Brauzerə qoşulursan…';
    let waiting=false,granting=false,granted=false,ticket;
    async function enableControl(){
      if(granting||granted||!owner()||!ticket)return;
      granting=true;
      try{
        for(let i=0;i<3;i++){
          if(dead||current!==attempt||!owner())return;
          const r=await api('/api/hyperbeam',{rid:X.rid,action:'control',ticket});
          if(dead||current!==attempt)return;
          if(r.control){granted=true;break;}
          if(!r.pending)break;
          await new Promise(resolve=>setTimeout(resolve,650));
        }
      }catch{}finally{
        granting=false;
        if(!dead&&current===attempt&&!waiting&&owner())
          hint.textContent=granted?'İdarəetmə aktivdir':'İdarəetmə alınmadı · Yenilə';
      }
    }
    function state(e){
      if(dead||current!==attempt)return;
      if(e.state==='playing'){
        clearTimeout(timeout);
        waiting=false;
        hint.textContent=owner()?(granted?'İdarəetmə aktivdir':'İdarəetmə açılır…'):'Otaq sahibi idarə edir';
        enableControl();
        return;
      }
      if(waiting)return;
      waiting=true;
      clearTimeout(timeout);
      hint.textContent=e.state==='reconnecting'?'Bağlantı bərpa olunur…':'Görüntü gözlənilir…';
      timeout=setTimeout(()=>{
        if(current!==attempt||dead)return;
        if(!second)join(false,true);
        else promptUser(owner()?'Görüntü gəlmədi. Yuxarıda ↻ bas.':'Görüntü gəlmədi. Yenidən qoşul.');
      },18000);
    }
    timeout=setTimeout(()=>promptUser('Bağlantı gecikir. Yenidən yoxla.'),35000);
    try{
      const {default:Hyperbeam}=await import('https://unpkg.com/@hyperbeam/web@latest/dist/index.js');
      if(dead||current!==attempt)return;
      const data=await api('/api/hyperbeam',{rid:X.rid,action:fresh?'restart':'join'});
      if(dead||current!==attempt)return;
      if(!data.enabled)return promptUser('Virtual brauzer aktiv deyil.');
      ticket=data.ticket;
      const screen=document.createElement('div');
      screen.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none;pointer-events:auto';
      slot.append(screen);
      state({state:'connecting'});
      const hb=await Hyperbeam(screen,data.url,{
        timeout:12000,videoPaused:false,onConnectionStateChange:state,
        webhookUserdata:{ticket:data.ticket},
        onDisconnect:()=>{if(current===attempt)promptUser('Bağlantı bitdi.');}
      });
      if(dead||current!==attempt){hb.destroy();return;}
      if(restart)restart.disabled=false;
      client=hb;
      retry.hidden=false;

    }catch(e){
      if(current!==attempt)return;
      if(waiting&&!second)return join(false,true);
      promptUser(e.message?.startsWith('Əvvəl')?e.message:'Bağlantı alınmadı. Yenidən yoxla.');
    }
  }
  retry.onclick=()=>join();
  promptUser(owner()?'Səhifəni hamı görəcək. Şəxsi məlumat yazma.':'Səs və görüntü üçün qoşul');
  return ()=>{dead=true;reset();box.classList.remove('film','webfilm','filmwide');};
}
