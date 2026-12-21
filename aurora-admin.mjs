const money=(v,c)=>v==null?'Məlum deyil':c==='azn'?(v/100).toFixed(2)+' ₼':v+' bal';
const date=t=>Number.isFinite(t)?new Date(t).toLocaleString('az-AZ'):'—';
export function mountStatement(root,api,toast,uid,finance=false){
 let dead=false,filter='all',target=uid,data=null,busy=false;
 const el=(tag,t,p=root,cls)=>{const x=document.createElement(tag);if(t!==null&&t!==undefined)x.textContent=t;if(cls)x.className=cls;p.append(x);return x};
 const card=t=>{const c=el('section',null,root,'card pad club-stack');el('h3',t,c);return c};
 const button=(p,t,fn)=>{const b=el('button',t,p,'btn ghost');b.type='button';b.onclick=fn;return b};
 async function load(){if(busy||dead)return;busy=true;try{const r=await api('security:statement',{target});if(dead)return;data=r;draw()}catch(e){if(!dead)toast(e.message)}finally{busy=false}}
 function draw(){if(dead||!root.isConnected)return;root.replaceChildren();const c=card(finance?'Maliyyə audit mərkəzi':'Mənim alış tarixçəm');
 el('p','Yeni premium alışlar, hədiyyələr, limitli paketlər, admin balans dəyişiklikləri və yeni m10 təsdiqləri server qəbzləri ilə yoxlanılır. Köhnə əməliyyatlar və istifadəçi tərəfdən yazılmış köçürmələr ayrıca göstərilir.',c,'small muted');
 if(finance){const f=el('form',null,c,'club-form'),i=el('input',null,f,'inp');i.value=target;i.placeholder='İstifadəçi ID-si';i.required=true;i.maxLength=128;el('button','Hesabı yoxla',f,'btn gold');f.onsubmit=e=>{e.preventDefault();target=i.value.trim();load()}}
 if(!data){button(c,'Yüklə',load);return}
 el('b',data.nick+' · '+data.target,c);el('p',money(data.balances.bal,'bal')+' · '+money(data.balances.azn,'azn'),c);
 const nav=el('div',null,c,'aur-tabs');for(const [k,n] of [['all','Hamısı'],['confirmed','Təsdiqlənmiş'],['unconfirmed','Bitməmiş'],['legacy','Köhnə']])button(nav,(filter===k?'✓ ':'')+n,()=>{filter=k;draw()});
 const list=card('Server əməliyyatları və alışlar');for(const x of data.rows.filter(x=>filter==='all'||filter==='legacy'&&x.source==='legacy-premium'||x.status===filter)){const r=el('div',null,list,'aur-post');el('b',x.service+' · '+money(x.amount,x.currency),r);el('p',({confirmed:'Server qəbzi',unconfirmed:'Bitməmiş cəhd','confirmed-legacy':'Köhnə qəbz',inconsistent:'Uyğunsuz qəbz',funded:'Ödənilib, qəbul gözləyir',claimed:'Qəbul edilib',paid:'Paket aktivdir',failed:'Balans çatmayıb'})[x.status]||x.status,r,'small muted');el('small',date(x.at)+' · '+x.operation,r,'small muted')}
 if(!data.rows.length)el('p','Alış qeydi yoxdur.',list,'small muted');
 if(finance&&data.flags.length){const f=card('Yoxlanmalı qeydlər');el('p','Bunlar fırıldaq sübutu deyil; avtomatik cəza tətbiq edilmir.',f,'small muted');for(const x of data.flags)el('p',x.reason+' · '+x.operation,f,'aur-post')}
 const t=card('Mövcud bal köçürmə qeydləri');el('p','Köhnə tətbiq tərəfindən yazılmış məlumat, müstəqil server maliyyə jurnalı deyil.',t,'small muted');for(const r of data.transfers)el('p',(r.in?'+':'−')+r.amt+' bal · '+r.nick+' · '+date(r.at),t,'aur-post');
 const pay=card('m10 sorğuları');for(const r of data.payments)el('p',money(r.amount,'azn')+' · '+r.status+' · '+date(r.at),pay,'aur-post');button(c,'Yenilə',load)
 }draw();load();return()=>{dead=true};
}
