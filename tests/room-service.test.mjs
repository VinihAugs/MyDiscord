import test, { before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { handleRoom, ROOM_LEASE_MS } from '../lib/room-service.ts';
let db;
const migration = await readFile(new URL('../db/migrations/001_rooms.sql', import.meta.url), 'utf8');
before(async () => { db = new PGlite(); await db.exec(migration); });
beforeEach(async () => { await db.exec('TRUNCATE yoda_rooms CASCADE'); });
after(async () => { await db.close(); });
const run = (body, now = 100000) => db.transaction(tx => handleRoom({ query: (sql, values) => tx.query(sql, values) }, body, now));
const create = async (name = 'Vini', now = 100000) => (await run({action:'create',name}, now)).body;
const join = async (room, name = 'Colega', now = 100000) => (await run({action:'join',room,name}, now)).body;

test('home entries create independent rooms; messages stay in their room', async () => {
  const a = await create(), b = await create('Outra sala');
  assert.notEqual(a.room,b.room);
  await run({...a,action:'send',kind:'chat',body:'Olá!'});
  assert.equal((await run({...b,action:'poll'})).body.events.length,0);
  assert.equal((await run({...a,action:'poll'})).body.events[0].body,'Olá!');
});
test('invitation joins the same room, shares chat and never exposes tokens', async () => {
  const a = await create(), b = await join(a.room);
  await run({...a,action:'send',kind:'chat',body:'Oi, colega'});
  const poll = await run({...b,action:'poll'});
  assert.equal(poll.body.members.length,2);
  assert.equal(poll.body.events[0].name,'Vini');
  assert.equal(poll.body.events[0].body,'Oi, colega');
  assert.ok(poll.body.members.every(m=>!('token' in m)));
  assert.equal((await run({...b,action:'poll',after:poll.body.events[0].id})).body.events.length,0);
});
test('WebRTC signaling is only delivered to its target; media state reaches members', async () => {
  const a = await create(), b = await join(a.room), c = await join(a.room,'Terceiro');
  const payload = JSON.stringify({description:{type:'offer',sdp:'test'},cameraId:'cam',screenId:'screen'});
  assert.equal((await run({...a,action:'send',kind:'signal',target:b.id,body:payload})).status,200);
  assert.equal((await run({...b,action:'poll'})).body.events.length,1);
  assert.equal((await run({...c,action:'poll'})).body.events.length,0);
  await run({...a,action:'send',kind:'state',body:JSON.stringify({mic:true,camera:true,screen:true})});
  assert.equal((await run({...c,action:'poll'})).body.events[0].kind,'state');
});
test('leaving does not close a room while another member remains', async () => {
  const a = await create(), b = await join(a.room);
  await run({...a,action:'leave'});
  assert.equal((await run({...b,action:'poll'})).body.members.length,1);
  assert.equal((await run({action:'join',room:a.room,name:'Novo'})).status,200);
});
test('last exit deletes members and events; old invitation never resurrects the room', async () => {
  const a = await create();
  await run({...a,action:'send',kind:'chat',body:'Temporário'});
  await run({...a,action:'leave'});
  assert.equal((await run({action:'join',room:a.room})).status,410);
  for (const table of ['yoda_rooms','yoda_members','yoda_events']) assert.equal((await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n,0);
});
test('lease expiry closes abandoned rooms without recreating them', async () => {
  const a = await create('Vini',0);
  assert.equal((await run({action:'join',room:a.room},ROOM_LEASE_MS+1)).status,410);
  assert.equal((await run({...a,action:'poll'},ROOM_LEASE_MS+2)).status,410);
});
test('heartbeat preserves active participants when an abandoned peer expires', async () => {
  const a = await create('Vini',0), b = await join(a.room,'Colega',0);
  await run({...b,action:'poll'},30000);
  const poll = await run({...b,action:'poll'},50000);
  assert.equal(poll.status,200);assert.equal(poll.body.members.length,1);
  assert.equal(poll.body.members[0].id,b.id);
  assert.equal((await run({...a,action:'poll'},50000)).status,410);
});
test('capacity limit is enforced inside the room transaction', async () => {
  const a = await create();
  for(let i=1;i<7;i++)await join(a.room,'Pessoa '+i);
  const results=await Promise.all([run({action:'join',room:a.room,name:'Último'}),run({action:'join',room:a.room,name:'Extra'})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await run({...a,action:'poll'})).body.members.length,8);
});
test('wrong token and tokens from another room cannot read, send or close the room', async () => {
  const a = await create(), b = await create();
  for(const action of ['poll','send','leave'])assert.equal((await run({...b,room:a.room,action,kind:'chat',body:'intrusão'})).status,410);
  assert.equal((await run({...a,token:crypto.randomUUID(),action:'poll'})).status,410);
  assert.equal((await run({...a,action:'poll'})).body.members.length,1);
});
test('chat identity remains visible after the sender leaves', async () => {
  const a = await create(), b = await join(a.room);
  await run({...a,action:'send',kind:'chat',body:'Até mais'});await run({...a,action:'leave'});
  assert.equal((await run({...b,action:'poll'})).body.events[0].name,'Vini');
});
test('invalid requests and oversized messages are rejected', async () => {
  const a=await create();
  assert.equal((await run({...a,action:'unknown'})).status,400);
  assert.equal((await run({action:'join',room:'invalid'})).status,404);
  assert.equal((await run({...a,action:'poll',after:-1})).status,400);
  assert.equal((await run({...a,action:'send',kind:'chat',body:'x'.repeat(2001)})).status,400);
  assert.equal((await run({...a,action:'send',kind:'signal',target:a.id,body:'not-json'})).status,400);
});
test('new room creation cleans physically abandoned rooms and messages', async () => {
  const a=await create('Vini',0);await run({...a,action:'send',kind:'chat',body:'abandonado'},0);
  await create('Novo',ROOM_LEASE_MS+1);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM yoda_events')).rows[0].n,0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM yoda_rooms')).rows[0].n,1);
});
test('schema can be initialized safely again', async () => {
  const a=await create();await db.exec(migration);
  assert.equal((await run({...a,action:'poll'})).status,200);
});

test('malformed signaling and state never enter the event log', async () => {
  const a = await create(), b = await join(a.room);
  for (const payload of [{}, {state:{mic:'yes',camera:false,screen:false}}, {description:{type:'rollback'}}, {candidate:{candidate:12}}, {unknown:true}]) {
    assert.equal((await run({...a,action:'send',kind:'signal',target:b.id,body:JSON.stringify(payload)})).status,400);
  }
  assert.equal((await run({...a,action:'send',kind:'state',body:'{"mic":true}'})).status,400);
  assert.equal((await run({...b,action:'poll'})).body.events.length,0);
});

test('departed peers cannot be resurrected by their retained signals', async () => {
  const a = await create(), b = await join(a.room);
  await run({...a,action:'send',kind:'signal',target:b.id,body:JSON.stringify({description:{type:'offer',sdp:'test'}})});
  await run({...a,action:'send',kind:'chat',body:'Retained chat'});
  await run({...a,action:'leave'});
  const events = (await run({...b,action:'poll'})).body.events;
  assert.deepEqual(events.map(event=>event.kind),['chat']);
});

test('signal targets cannot cross rooms or target the sender', async () => {
  const a = await create(), b = await create();
  for (const target of [a.id,b.id]) assert.equal((await run({...a,action:'send',kind:'signal',target,body:JSON.stringify({state:{mic:false,camera:false,screen:false}})})).status,400);
});
