/* Verify reusable contracts with a different year, IDs, stage count and overnight sets. */
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'..'),preset=path.join(root,'examples/weekender');
const config=JSON.parse(fs.readFileSync(path.join(preset,'festival.json'))),schedule=JSON.parse(fs.readFileSync(path.join(preset,'schedule.json')));
function load(c,s){const ctx={window:{FESTIVAL_CONFIG:c,CF_SCHEDULE_DATA:s},URL};vm.createContext(ctx);for(const name of ['festival.js','schedule.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),ctx);return ctx.window;}
const demo=load(config,schedule),engine=demo.CF_SCHEDULE;
assert.equal(demo.FESTIVAL.dayIds.length,2);assert.equal(engine.data.stages.length,2);
assert.equal(engine.analyse(schedule.sets.slice(0,2)).conflicts[0].minutes,30,'Overnight overlap must use full timestamps');
assert.equal(engine.minute(schedule.sets[0].end)-engine.minute(schedule.sets[0].start),120);
assert(engine.time(schedule.sets[0]).endsWith('(+1)'));
assert(demo.FESTIVAL.storage.wishlist.startsWith('field-notes-demo-'));
assert(!demo.FESTIVAL.enabled('map'));assert(!demo.FESTIVAL.enabled('qr'));
const pending=load(config,{published:false,sets:[],stages:[]});assert(!pending.FESTIVAL.enabled('schedule'));assert(!pending.CF_SCHEDULE);assert(pending.FESTIVAL.plannerUrl().endsWith('?view=lineup'));
const isolated=JSON.parse(JSON.stringify(config));isolated.id='another-festival';const other=load(isolated,schedule);assert.notEqual(demo.FESTIVAL.storage.wishlist,other.FESTIVAL.storage.wishlist);
isolated.modules.wishlist=false;const readonly=load(isolated,schedule);assert(!readonly.FESTIVAL.enabled('share'));assert(!readonly.FESTIVAL.enabled('qr'));
console.log('OK: different festival IDs, two-day/two-stage configuration, midnight overlap, pending schedule, disabled map/QR and isolated storage.');
