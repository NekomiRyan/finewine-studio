import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reportSchema,validateReport,publicReport,nextRate} from './reports.js';
const report={schemaVersion:1,fineWineVersion:'1.0.0',game:'Game',macModel:'MacBook Pro',cpu:'Apple M4',gpu:'Apple M4 GPU',ramGB:16,avgFps:0,graphicsDriver:'DXMT',d3dLevel:'11',durationSeconds:60};
test('accepts the exact app contract including zero FPS',()=>assert.deepEqual(validateReport(JSON.stringify(report)),report));
test('accepts an unmeasured capture as null FPS',()=>assert.equal(validateReport(JSON.stringify({...report,avgFps:null})).avgFps,null));
test('validates every field and rejects unknown personal fields',()=>{
 for(const key of Object.keys(report)) if(key !== 'avgFps') assert.equal(reportSchema.safeParse({...report,[key]:null}).success,false,key);
 for(const [key,value] of Object.entries({schemaVersion:2,fineWineVersion:'',game:'',ramGB:0,avgFps:-1,durationSeconds:0,d3dLevel:'99'})) assert.equal(reportSchema.safeParse({...report,[key]:value}).success,false,key);
 assert.equal(reportSchema.safeParse({...report,email:'someone@example.test'}).success,false);
});
test('rejects oversized payloads',()=>assert.throws(()=>validateReport(' '.repeat(4097))));
test('pending and rejected reports never become public',()=>{for(const status of ['pending','rejected']) assert.equal(publicReport('x',{status,payload:report}),null);});
test('approved reports expose only expected performance fields',()=>{const r=publicReport('x',{status:'approved',payload:report,approvedAt:{toDate:()=>new Date('2026-12-22')},secret:'private'});assert.equal(r.averageFPS,0);assert.equal(r.game.name,'Game');assert.equal(r.secret,undefined);});
test('shared minute limit blocks excess and resets without identifiers',()=>{assert.equal(nextRate({minute:10,count:120},10),null);assert.deepEqual(nextRate({minute:10,count:120},11),{minute:11,count:1});});
