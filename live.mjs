import {S,$,at,set,remove,onValue,onDisconnect,onChildAdded,push,serverTimestamp,toast,ic,esc} from './core.mjs';
import {getIce} from './voice.mjs';

// Dedicated mailboxes: film traffic never shares a peer connection with a microphone.
function network(X,stream,receive,status){
  const me=S.uid,source=X.r.cinema.sender,host=!!stream;
  const base='voice/cast_'+X.rid, mine=at(base+'/peers/'+me), inbox=at(base+'/sig/'+me);
  const sid=Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
  const links=new Map(),off=[];
  let users={},servers,dead=false,online=false;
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
    const pc=new RTCPeerConnection({iceServers:servers});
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
      pc.ontrack=e=>{if(current()){remote.addTrack(e.track);receive(remote);}};
    }
    pc.onconnectionstatechange=()=>{
      if(!current())return;
      if(pc.connectionState==='connected'){
        clearTimeout(p.timer);
        status(host?'Canlı · '+[...links.values()].filter(l=>l.pc.connectionState==='connected').length+' izləyici':'Canlı yayım');
      }
      if(['failed','disconnected'].includes(pc.connectionState))status('Bağlantı kəsildi · Yenidən qoşul');
    };
    p.timer=setTimeout(()=>{if(current()&&pc.connectionState!=='connected')status('Bağlantı gecikir · Yenidən qoşul');},20000);
    return p;
  }
  function reconcile(){
    if(dead||!servers)return;
    for(const [id,p] of links){
      if(!allowed(id)||users[id]?.sid!==p.other){
        drop(id);
        if(!host)status('Yayım gözlənilir…');
      }
    }
    if(!host||users[me]?.sid!==sid)return;
    for(const [id,u] of Object.entries(users)){
      if(id===me||!u?.sid||links.has(id)||!allowed(id)||!u.viewer)continue;
      try{
        const p=open(id,u.sid);
        p.pc.createOffer().then(p.describe).catch(()=>drop(id));
      }catch{status('Video bağlantısı alınmadı');}
    }
    if(!links.size)status('Canlı · İzləyici gözlənilir');
  }
  async function signal(m){
    const id=m?.from;
    if(dead||m?.to!==sid||!id||id===me||!allowed(id)||!m.sid)return;
    let p=links.get(id);
    try{
      if(!host&&m.type==='offer'&&m.data?.type==='offer'){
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
    servers=await getIce();
    if(dead)return;
    off.push(onChildAdded(inbox,s=>{signal(s.val());remove(s.ref).catch(()=>{});}));
    off.push(onValue(at(base+'/peers'),s=>{users=s.val()||{};reconcile();},()=>status('Yayım icazəsi yoxdur')));
    off.push(onValue(at('.info/connected'),async s=>{
      online=s.val()===true;
      if(!online){for(const id of links.keys())drop(id);return;}
      try{
        await Promise.all([onDisconnect(mine).remove(),onDisconnect(inbox).remove()]);
        if(!dead&&online)await set(mine,{sid,viewer:!host,ts:serverTimestamp()});
      }catch{if(!dead)status('Yayım üçün giriş alınmadı');}
    }));
  })().catch(()=>status('Yayım bağlantısı alınmadı'));
  return {reconcile,stop(){
    dead=true;off.forEach(f=>f());
    for(const id of links.keys())drop(id);
    remove(mine).catch(()=>{});remove(inbox).catch(()=>{});
  }};
}

export function publishMovie(X,controls){
  const bar=document.createElement('div');bar.className='castbar';
  bar.innerHTML='<small>Telefonu açıq saxla</small><button class="btn sm">Yayımı başlat</button>';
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
  X.castUpdate=()=>{if(X.r.owner!==S.uid)end();else net?.reconcile();};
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
  const status=t=>controls.querySelector('small').textContent=t;
  let net;
  function receive(stream){
    if(!stream){video.srcObject=null;panel.hidden=false;panel.querySelector('b').textContent='Yayım gözlənilir…';return;}
    if(video.srcObject!==stream)video.srcObject=stream;
    video.play().catch(()=>{video.muted=true;video.play().catch(()=>{});status('Səs üçün səs düyməsinə bas');});
  }
  function join(){
    if(!window.RTCPeerConnection)return toast('WebRTC dəstəklənmir');
    net?.stop();panel.hidden=false;btn.hidden=true;
    panel.querySelector('b').textContent='Yayım gözlənilir…';status('Qoşulur…');
    video.muted=false;
    net=network(X,null,receive,status);
  }
  video.onplaying=()=>{panel.hidden=true;};
  btn.onclick=controls.querySelector('[data-retry]').onclick=join;
  controls.querySelector('[data-sound]').onclick=()=>{
    video.muted=!video.muted;
    if(video.srcObject)video.play().catch(()=>{});
    status(video.muted?'Səs bağlıdır':'Səs açıqdır');
  };
  X.castUpdate=()=>net?.reconcile();
  return ()=>{net?.stop();video.srcObject=null;box.classList.remove('film','webfilm','filmwide');};
}
