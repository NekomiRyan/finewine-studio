import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAppCheck } from 'firebase-admin/app-check';
import { getAuth } from 'firebase-admin/auth';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { validateReport, MAX_BYTES, nextRate, publicReport } from './reports.js';
initializeApp();
const db = getFirestore();
const options = { region: 'us-central1', maxInstances: 5, invoker: 'public' };
const fineWineAppId = defineSecret('FINEWINE_APP_ID');
const submitOptions = { ...options, secrets: [fineWineAppId] };

// No IPs, account IDs, serial numbers or device identifiers are retained.
export const submitReport = onRequest(submitOptions, async (req,res) => {
  res.set('Cache-Control','no-store');
  if(req.method !== 'POST') { res.set('Allow','POST'); res.status(405).json({error:'POST required'}); return; }
  if(!req.is('application/json')) { res.status(415).json({error:'application/json required'}); return; }
  if(!req.rawBody || req.rawBody.length > MAX_BYTES) { res.status(413).json({error:'Report too large'}); return; }
  const token = req.get('X-Firebase-AppCheck');
  if(!token) {res.status(401).json({error:'App verification required'});return;}
  try {
    const claims = await getAppCheck().verifyToken(token);
    // Configure the registered FineWine macOS app ID, never accept other project apps.
    if(!fineWineAppId.value() || claims.app_id !== fineWineAppId.value()) {res.status(403).json({error:'FineWine app required'});return;}
  } catch {res.status(401).json({error:'Invalid app verification'});return;}
  let payload;
  try {payload=validateReport(req.rawBody.toString('utf8'));} catch {res.status(400).json({error:'Invalid report fields'});return;}
  try {
    const accepted = await db.runTransaction(async tx => {
      const rateRef=db.doc('finewineInternal/intakeRate');
      const rate=await tx.get(rateRef);
      const next=nextRate(rate.data(),Math.floor(Date.now()/60000));
      if(!next) return false;
      tx.set(rateRef,next);
      tx.create(db.collection('finewineReports').doc(),{payload,status:'pending',createdAt:FieldValue.serverTimestamp()});
      return true;
    });
    if(!accepted) {res.set('Retry-After','60');res.status(429).json({error:'Submission limit reached'});return;}
    res.status(202).json({status:'pending'});
  } catch {res.status(503).json({error:'Submission temporarily unavailable'});}
});

export const approvedReports = onRequest(options,async (req,res) => {
  if(req.method !== 'GET') {res.status(405).json({error:'GET required'});return;}
  try {
    const snapshot=await db.collection('finewineReports').where('status','==','approved').orderBy('approvedAt','desc').limit(1001).get();
    const reports=snapshot.docs.slice(0,1000).map(d=>publicReport(d.id,d.data())).filter(Boolean);
    res.set('Cache-Control','public, max-age=60').json({reports,hasMore:snapshot.size>1000});
  } catch {res.status(503).json({error:'Reports unavailable'});}
});

// Admin ID tokens must have the finewineAdmin custom claim, assigned outside the app.
export const moderateReport = onRequest(options,async(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.method !== 'POST') {res.status(405).json({error:'POST required'});return;}
  const token=req.get('Authorization')?.replace(/^Bearer /,'');
  try {const claims=await getAuth().verifyIdToken(token??'',true);if(claims.finewineAdmin!==true) throw new Error();} catch {res.status(403).json({error:'Administrator required'});return;}
  if(!req.is('application/json') || !req.rawBody || req.rawBody.length>1024) {res.status(400).json({error:'Invalid request'});return;}
  const {id,status}=req.body ?? {};
  if(typeof id!=='string'|| !/^[A-Za-z0-9]{20}$/.test(id)||!['approved','rejected'].includes(status)||Object.keys(req.body).some(k=>!['id','status'].includes(k))) {res.status(400).json({error:'Invalid moderation fields'});return;}
  try {
    const ref=db.doc(`finewineReports/${id}`);
    const result=await db.runTransaction(async tx=>{
      const doc=await tx.get(ref);
      if(!doc.exists) return 'missing';
      if(doc.data().status!=='pending') return 'reviewed';
      tx.update(ref,{status,...(status==='approved'?{approvedAt:FieldValue.serverTimestamp()}:{})});return 'ok';
    });
    if(result!=='ok') {res.status(result==='missing'?404:409).json({error:result});return;}
    res.json({status});
  } catch {res.status(503).json({error:'Moderation unavailable'});}
});
