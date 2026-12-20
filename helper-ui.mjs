import {readLocal,writeLocal} from './aurora-tools.mjs';
const QUIZ=[['Azərbaycanın paytaxtı?',['Bakı','Gəncə','Şəki'],0],['Musiqidə 1 dəqiqə neçə saniyədir?',['30','60','90'],1],['Dama oyununda taxta neçə xanadan ibarətdir?',['32','64','100'],1],['Hansı alət simlidir?',['Tar','Nağara','Tütək'],0],['Musiqi notlarının əsas sayı?',['5','7','9'],1]];
const HELP={
 musiqi:['Musiqi otaqları və ortaq playlistə keç.','#musicplus'],
 oyun:['Oyunlar bölməsində tək və ya dostlarınla oynaya bilərsən.','#games'],
 profil:['Profil şəklini və məlumatlarını öz profilində yenilə.','#profile'],
 balans:['Ödəniş və hesabını mağazadan yoxla. Mən balansı dəyişmirəm.','#shop'],
 xəta:['Saytı yenilə, bağlantını yoxla. Xəta davam edirsə adminə təklif yaz.','#ideas'],
 icma:['Mövzulu icmaların siyahısı buradadır.','#world'],
 mesaj:['Mesajlar bölməsində söhbət seç.','#msgs']
};
export function remindersDue(uid,toast){
 const list=readLocal(uid,'reminders',[]),now=Date.now();const due=list.filter(x=>!x.done&&x.at<=now);if(!due.length)return;
 const next=list.map(x=>x.at<=now?{...x,done:true}:x);if(writeLocal(uid,'reminders',next))toast('⏰ Xatırlatma: '+due.map(x=>x.text).join(' · ').slice(0,200));
}
export function mountHelper(root,uid,toast){
 const node=(tag,t,p=root,cls)=>{const n=document.createElement(tag);if(t)n.textContent=t;if(cls)n.className=cls;p.append(n);return n};
 const card=t=>{const c=node('section',null,root,'card pad club-stack');node('h3',t,c);return c};
 const button=(p,t,fn)=>{const b=node('button',t,p,'btn ghost');b.type='button';b.onclick=fn;return b};
 let q=0,score=0;
 function draw(){
 root.replaceChildren();const c=card('☕ Çayxana köməkçisi');node('p','Virtual köməkçi · hazır cavablar, AI bağlantısı yoxdur.',c,'small muted');const result=node('div',null,c,'aur-post');const answer=(command)=>{const v=HELP[command];result.replaceChildren();node('p',v?v[0]:'Bu əmri tanımıram. Aşağıdakı mövzulardan birini seç.',result);if(v){const a=node('a','Bölməni aç',result,'btn gold sm');a.href=v[1]==='#profile'?'#profile/'+uid:v[1]}};
 const group=node('div',null,c,'aur-tabs');for(const k of Object.keys(HELP))button(group,k,()=>answer(k));const f=node('form',null,c,'club-form');const input=node('input',null,f,'inp');input.placeholder='Əmr yaz: musiqi, oyun, xəta…';input.maxLength=30;node('button','Soruş',f,'btn gold');f.onsubmit=e=>{e.preventDefault();answer(input.value.trim().toLocaleLowerCase('az'))};
 const quiz=card('🧠 Viktorina botu');const body=node('div',null,quiz,'club-stack');const quizDraw=()=>{body.replaceChildren();if(q>=QUIZ.length){node('b','Nəticə: '+score+'/'+QUIZ.length,body);button(body,'Yenidən',()=>{q=score=0;quizDraw()});return}const [text,answers,right]=QUIZ[q];node('b',text,body);answers.forEach((a,i)=>button(body,a,()=>{if(i===right){score++;toast('Doğru!')}else toast('Doğru cavab: '+answers[right]);q++;quizDraw()}))};quizDraw();
 const r=card('⏰ Xatırlatmalar');node('p','Bu cihazda işləyir, sayt açıq qaldıqda bildiriş verir. Arxa fonda və bağlanmış tətbiqdə zəmanət yoxdur.',r,'small muted');const list=readLocal(uid,'reminders',[]);
 const form=node('form',null,r,'club-form');const what=node('input',null,form,'inp');what.required=true;what.maxLength=80;what.placeholder='Nəyi xatırladım?';const when=node('input',null,form,'inp');when.type='datetime-local';when.required=true;node('button','Xatırlatma qur',form,'btn gold');
 form.onsubmit=e=>{e.preventDefault();const at=new Date(when.value).getTime(),text=what.value.trim();if(!text||!Number.isFinite(at)||at<=Date.now())return toast('Gələcək vaxt seç');if(list.length>=30)return toast('Əvvəl köhnə xatırlatmaları sil');if(writeLocal(uid,'reminders',[...list,{id:Date.now(),at,text,done:false}]))draw();else toast('Yadda saxlamaq olmadı')};
 for(const x of list){const row=node('div',null,r,'aur-post');node('b',x.text,row);node('p',new Date(x.at).toLocaleString('az-AZ')+(x.done?' · Bildirildi':''),row,'small muted');button(row,'Sil',()=>{writeLocal(uid,'reminders',list.filter(v=>v.id!==x.id));draw()})}
 }draw();
}
