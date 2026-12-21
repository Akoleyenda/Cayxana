'use strict';
const admin=require('firebase-admin');
const {timingSafeEqual}=require('node:crypto');
const {tickJobs}=require('../aurora-final.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).end();
 const secret=process.env.CRON_SECRET,auth=req.headers.authorization;
 if(!secret||typeof auth!=='string')return res.status(401).end();
 const a=Buffer.from(auth),b=Buffer.from('Bearer '+secret);
 if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).end();
 try{const app=admin.apps.length?admin.app():admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),databaseURL:'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app'});const db=app.database();return res.json(await tickJobs(db,async p=>(await db.ref(p).get()).val()))}catch{return res.status(503).json({error:'Scheduler unavailable'})}
};