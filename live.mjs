import {S,$,at,set,remove,onValue,onDisconnect,onChildAdded,push,serverTimestamp,toast,ic,esc} from './core.mjs';
import {getIce} from './voice.mjs';

// Dedicated mailboxes: film traffic never shares a peer connection with a microphone.
function network(X,stream,receive,status){
  const me=S.uid,source=X.r.cinema.sender,host=!!stream;
  const base='voice/cast_'+X.rid, mine=at(base+'/peers/'+me), inbox=at(base+'/sig/'+me);
  const newId=()=>Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
  const links=new Map(),off=[];
  let users={},servers,dead=false,online=false,ready=false,sid=newId();
  let sourceSession='',retry,attempt=0,epoch=0;
  const fallback=[{urls:'stun:stun.cloudflare.com:3478'}];
  const failure=()=>{if(!dead)status('Yayım icazəsi alınmadı');};
  function register(){
    return set(mine,{sid,viewer:!host,ts:serverTimestamp()}).catch(failure);
  }
  function resetViewer(){
    clearTimeout(retry);
    sourceSession='';attempt=0;
    drop(source);
  }
  function request(){
    if(dead||!ready||!online||!sourceSession)return;
    clearTimeout(retry);
    drop(source);
    sid=newId();
    status(attempt?'Yenidən qoşulur…':'Yayıma qoşulur…');
    attempt++;
    retry=setTimeout(()=>{
      if(dead||!online||!ready||!allowed(source)||!sourceSession)return;
      if(attempt<3)request();
      else status('Bağlantı alınmadı · ↻ bas');
    },12000);
    register();
  }
  const allowed=id=>X.r.owner===source && X.r.cinema?.sender===source &&
    X.r.members?.[id] && !X.r.banned?.[id] && X.r.members?.[me] && !X.r.banned?.[me] &&
    (host ? (X.r.cfg?.acc!=='friends'||S.friends[id]==='ok'||X.inv?.has(id)) : id===source);
  function drop(id){
    const link=links.get(id);
    if(!link)return;
    links.delete(id);
    clearTimeout(link.timer);
    link.pc.onconnectionstatechange=null;
    link.pc.close();
    if(!host)receive(null);
  }
  function open(id,other){
    drop(id);
    let pc;
    try{pc=new RTCPeerConnection({iceServers:servers});}
    catch{pc=new RTCPeerConnection({iceServers:fallback});}
    const p={pc,other,queue:[],sent:false,ice:[]};
    links.set(id,p);
    const current=()=>!dead&&links.get(id)===p&&allowed(id);
    p.send=(type,data)=>{
      if(!current())return;
      return push(at(base+'/sig/'+id),{from:me,sid,to:other,type,data,ts:serverTimestamp()})
        .catch(()=>{if(current())status('Bağlantı alınmadı');});
    };
    pc.onicecandidate=e=>{
      if(!e.candidate||!current())return;
      const c=e.candidate.toJSON();
      if(p.sent)p.send('ice',c);else p.ice.push(c);
    };
    p.describe=async d=>{
      await pc.setLocalDescription(d);
      await p.send(d.type,{type:d.type,sdp:d.sdp});
      p.sent=true;
      for(const c of p.ice)p.send('ice',c);
      p.ice=[];
    };
    if(host){
      for(const t of stream.getTracks()){
        const sender=pc.addTrack(t,stream);
        const q=sender.getParameters();
        if(q.encodings?.length){
          q.encodings[0].maxBitrate=t.kind==='video'?1100000:64000;
          sender.setParameters(q).catch(()=>{});
        }
      }
    }else{
      const remote=new MediaStream();
      pc.ontrack=e=>{
        if(!current())return;
        remote.addTrack(e.track);
        if(e.track.kind==='video'){
          const play=()=>{if(current()){clearTimeout(retry);attempt=0;e.track.onunmute=null;receive(remote);}};
          e.track.onunmute=play;
          if(!e.track.muted)play();
        }
      };
    }
    pc.onconnectionstatechange=()=>{
      if(!current())return;
      if(pc.connectionState==='connected'){
        clearTimeout(p.timer);
        if(host)status('Canlı · '+[...links.values()].filter(l=>l.pc.connectionState==='connected').length+' izləyici');
        else if(attempt)status('Video gözlənilir…');
      }
      if(['failed','disconnected'].includes(pc.connectionState)){
        status('Bağlantı kəsildi');
        if(!host&&!attempt){
          clearTimeout(p.timer);
          p.timer=setTimeout(()=>{if(current()&&pc.connectionState!=='connected')request();},3000);
        }
      }
    };
    p.timer=setTimeout(()=>{if(current()&&pc.connectionState!=='connected')status('Bağlantı gecikir · Yenidən qoşul');},20000);
    return p;
  }
  function reconcile(){
    if(dead||!servers||!online||!ready)return;
    // Only advertise a viewer after room membership and the live sender are visible.
    if(!host){
      const u=users[source];
      if(!allowed(source)||!u?.sid||u.viewer){
        resetViewer();
        status(!allowed(source)?'Otaq bağlantısı gözlənilir…':'Otaq sahibi yayımı başlatmayıb');
      }else if(sourceSession!==u.sid){
        resetViewer();
        sourceSession=u.sid;
        request();
      }
      return;
    }
    for(const [id,p] of links){
      if(!allowed(id)||users[id]?.sid!==p.other){
        drop(id);

      }
    }
    if(users[me]?.sid!==sid)return;
    for(const [id,u] of Object.entries(users)){
      if(id===me||!u?.sid||links.has(id)||!allowed(id)||!u.viewer)continue;
      try{
        const p=open(id,u.sid);
        p.pc.createOffer().then(p.describe).catch(()=>{
          if(links.get(id)===p){drop(id);status('Video bağlantısı alınmadı');}
        });
      }catch{status('Video bağlantısı alınmadı');}
    }
    if(!links.size)status('Canlı · İzləyici gözlənilir');
  }
  async function signal(m){
    const id=m?.from;
    if(dead||!ready||!online||m?.to!==sid||!id||id===me||!allowed(id)||!m.sid)return;
    let p=links.get(id);
    try{
      if(!host&&sourceSession===m.sid&&m.type==='offer'&&m.data?.type==='offer'){
        p=open(id,m.sid);
        await p.pc.setRemoteDescription(m.data);
        await p.describe(await p.pc.createAnswer());
      }else if(p?.other===m.sid){
        if(m.type==='ice'){
          if(p.pc.remoteDescription)await p.pc.addIceCandidate(m.data);
          else p.queue.push(m.data);
          return;
        }
        if(host&&m.type==='answer'&&m.data?.type==='answer')await p.pc.setRemoteDescription(m.data);
      }
      if(p?.pc.remoteDescription)for(const c of p.queue.splice(0))await p.pc.addIceCandidate(c);
    }catch{if(!dead&&links.get(id)===p)status('Yenidən qoşul');}
  }
  (async()=>{
    servers=await Promise.race([getIce().catch(()=>fallback),new Promise(resolve=>setTimeout(()=>resolve(fallback),6000))]);
    if(dead)return;
    off.push(onChildAdded(inbox,s=>{signal(s.val());remove(s.ref).catch(()=>{});},failure));
    off.push(onValue(at(base+'/peers'),s=>{users=s.val()||{};reconcile();},failure));
    off.push(onValue(at('.info/connected'),async s=>{
      const version=++epoch;
      online=s.val()===true;
      ready=false;
      if(!online){
        if(!host)resetViewer();
        for(const id of links.keys())drop(id);
        status('İnternet bağlantısı gözlənilir…');return;
      }
      try{
        await Promise.all([onDisconnect(mine).remove(),onDisconnect(inbox).remove()]);
        if(dead||!online||version!==epoch)return;
        ready=true;
        if(host){sid=newId();await register();}
        reconcile();
      }catch{failure();}
    }));
  })().catch(()=>{if(!dead)status('Yayım bağlantısı alınmadı');});
  return {reconcile,stop(){
    dead=true;clearTimeout(retry);off.forEach(f=>f());
    for(const id of links.keys())drop(id);
    remove(mine).catch(()=>{});remove(inbox).catch(()=>{});
  }};
}

export function publishMovie(X,controls){
  const bar=document.createElement('div');bar.className='castbar';
  bar.innerHTML='<small>Yayım bağlıdır</small><button class="btn sm">Yayımı başlat</button>';
  controls.after(bar);
  const button=bar.querySelector('button'),status=t=>bar.querySelector('small').textContent=t;
  let ctx,output,stream,net,canvas,g,draw=false,next=0,phase='off',dead=false;
  const stop=(message='Yayım dayandı')=>{
    phase='off';draw=false;net?.stop();net=null;
    stream?.getTracks().forEach(t=>t.stop());stream=null;
    ctx?.close().catch(()=>{});ctx=null;
    X.voice?.cinemaMute(false);
    next=0;button.textContent='Yayımı başlat';status(message);
  };
  function end(){
    if(phase!=='off')window.CayCast.postMessage('stop');
    stop();
  }
  button.onclick=async()=>{
    if(phase!=='off')return end();
    if(X.r.owner!==S.uid||!window.CayCast)return;
    if(!window.RTCPeerConnection)return toast('WebRTC dəstəklənmir');
    try{
      phase='permission';X.voice?.cinemaMute(true);
      ctx=new AudioContext({sampleRate:48000});
      output=ctx.createMediaStreamDestination();
      canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
      g=canvas.getContext('2d',{alpha:false});
      stream=canvas.captureStream(20);stream.addTrack(output.stream.getAudioTracks()[0]);
      button.textContent='Ləğv et';status('Android icazəsini təsdiqlə');
      await ctx.resume();
      if(!dead&&phase==='permission')window.CayCast.postMessage('start');
    }catch{stop('Yayım dəstəklənmir');}
  };
  window.cxCastEvent=(rid,kind,data)=>{
    if(dead||rid!==X.rid||phase==='off')return;
    if(kind==='notready')return stop('Filmi başlat və pleyeri aç');
    if(kind==='stop')return stop();
    if(kind==='start'&&phase==='permission'){
      if(X.r.owner!==S.uid)return end();
      phase='live';
      button.textContent='Yayımı bitir';status('Canlı · Qoşulur…');
      ctx.resume().catch(()=>{});
      net=network(X,stream,null,status);
    }
    if(phase!=='live')return;
    if(kind==='video'&&!draw){
      draw=true;
      const image=new Image(),target=g;
      image.onload=()=>{
        draw=false;
        if(phase!=='live'||target!==g)return;
        const scale=Math.min(640/image.width,360/image.height),w=image.width*scale,h=image.height*scale;
        g.fillStyle='black';g.fillRect(0,0,640,360);g.drawImage(image,(640-w)/2,(360-h)/2,w,h);
      };
      image.onerror=()=>{draw=false;};image.src='data:image/jpeg;base64,'+data;
    }
    if(kind==='audio'){
      const pcm=atob(data),buffer=ctx.createBuffer(1,pcm.length/2,48000),channel=buffer.getChannelData(0);
      for(let i=0;i<channel.length;i++)channel[i]=((pcm.charCodeAt(i*2+1)<<24|pcm.charCodeAt(i*2)<<16)>>16)/32768;
      const source=ctx.createBufferSource();source.buffer=buffer;source.connect(output);
      if(next<ctx.currentTime)next=ctx.currentTime+.08;
      if(next-ctx.currentTime<.35){source.start(next);next+=buffer.duration;}
    }
  };
  X.castUpdate=()=>{if(X.r.owner!==S.uid)end();
    else if(phase==='off'&&Object.keys(X.r.members||{}).length>1)status('Dostun gözləyir · Yayımı başlat');
    else net?.reconcile();};
  return ()=>{dead=true;end();delete window.cxCastEvent;};
}

export function watchMovie(X){
  const box=$('#room'),slot=box.querySelector('.vid'),controls=box.querySelector('.nowline');
  box.classList.add('film','webfilm');
  const expand=box.querySelector('.rhead [data-r="queue"]');
  expand.removeAttribute('data-r');expand.textContent='⛶';expand.setAttribute('aria-label','Böyüt');
  expand.onclick=()=>box.classList.toggle('filmwide');
  box.querySelector('.rhead [data-r="song"]').hidden=true;
  slot.innerHTML='<video playsinline autoplay muted></video><div class="filmopen"><b>Canlı kino</b><button class="btn sm">Yayıma qoşul</button></div>';
  controls.innerHTML=`<div class="nt" data-r="max"><strong>${esc(X.r.cinema.title)}</strong><small>Otaq sahibi idarə edir</small></div><button class="ib" data-sound aria-label="Səs">${ic('sound')}</button><button class="ib" data-retry aria-label="Yenidən qoşul">↻</button><button class="ib onlymin" data-r="exit">×</button>`;
  const video=slot.querySelector('video'),panel=slot.querySelector('.filmopen'),btn=panel.querySelector('button');
  const label=panel.querySelector('b'),sound=controls.querySelector('[data-sound]');
  const note=t=>controls.querySelector('small').textContent=t;
  const status=t=>{
    note(t);
    if(!panel.hidden&&!video.srcObject)label.textContent=t;
  };
  let net,ended=false;
  video.playsInline=true;
  function play(){
    const stream=video.srcObject;
    if(!stream)return;
    video.play().catch(()=>{
      if(ended||video.srcObject!==stream)return;
      video.muted=true;panel.hidden=false;btn.hidden=false;
      label.textContent='Yayım hazırdır';btn.textContent='Videonu başlat';
    });
  }
  function receive(stream){
    if(ended)return;
    if(!stream){video.srcObject=null;panel.hidden=false;btn.hidden=true;return;}
    video.srcObject=stream;
    label.textContent='Video açılır…';
    btn.textContent='Videonu başlat';btn.hidden=false;
    play();
  }
  function join(){
    if(!window.RTCPeerConnection)return toast('WebRTC dəstəklənmir');
    net?.stop();panel.hidden=false;btn.hidden=true;
    video.muted=true;
    status('Qoşulur…');
    net=network(X,null,receive,status);
  }
  video.onplaying=()=>{
    if(ended||!video.srcObject)return;
    panel.hidden=true;
    note(video.muted?'Səsi açmaq üçün 🔊 bas':'Canlı yayım');
  };
  btn.onclick=()=>video.srcObject?play():join();
  controls.querySelector('[data-retry]').onclick=join;
  sound.onclick=()=>{
    if(!video.srcObject)return;
    video.muted=!video.muted;
    play();
    note(video.muted?'Səs bağlıdır':'Səs açıqdır');
  };
  X.castUpdate=()=>net?.reconcile();
  return ()=>{ended=true;net?.stop();video.srcObject=null;box.classList.remove('film','webfilm','filmwide');};
}
