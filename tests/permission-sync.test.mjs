import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planPermission} from '../src/permission-sync.mjs';

test('PERM-01 enabling adds the missing roles and remembers them',()=>{
  const r=planPermission({enabled:true,roles:[3,4],granted:[]});
  assert.deepEqual(r.roles,[1,2,3,4]);assert.deepEqual(r.granted,[1,2]);assert.equal(r.changed,true);});
test('PERM-02 enabling when everything is set changes nothing',()=>{
  const r=planPermission({enabled:true,roles:[1,2,3,4],granted:[]});
  assert.deepEqual(r.roles,[1,2,3,4]);assert.deepEqual(r.granted,[]);assert.equal(r.changed,false);});
test('PERM-03 enabling twice is stable',()=>{
  const a=planPermission({enabled:true,roles:[3,4],granted:[]});const b=planPermission({enabled:true,roles:a.roles,granted:a.granted});
  assert.deepEqual(b.roles,a.roles);assert.deepEqual(b.granted,a.granted);assert.equal(b.changed,false);});
test('PERM-04 disabling only removes what the module set',()=>{
  const r=planPermission({enabled:false,roles:[1,2,3,4],granted:[1,2]});
  assert.deepEqual(r.roles,[3,4]);assert.deepEqual(r.granted,[]);assert.equal(r.changed,true);});
test('PERM-05 disabling a right the GM set himself leaves it alone',()=>{
  const r=planPermission({enabled:false,roles:[1,2,3,4],granted:[]});
  assert.deepEqual(r.roles,[1,2,3,4]);assert.equal(r.changed,false);});
test('PERM-06 granted roles the GM removed meanwhile are forgotten, bad input is cleaned',()=>{
  const r=planPermission({enabled:true,roles:[2,3,4],granted:[1,'x',9]});
  assert.deepEqual(r.roles,[1,2,3,4]);assert.deepEqual(r.granted,[1]);});
