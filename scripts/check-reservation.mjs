import assert from 'node:assert/strict';
import {addDays,validStay,chooseStayDate} from '../src/scripts/reservation-dates.ts';
const today='2026-12-06',busy=new Set(['2026-12-12','2026-12-13','2026-12-14']);
assert.equal(addDays('2026-12-31',1),'2027-01-01');
assert.equal(addDays('2028-02-28',1),'2028-02-29');
assert(validStay(today,'2026-12-09',today,busy));
assert(!validStay('2026-12-11','2026-12-15',today,busy));
assert(validStay('2026-12-10','2026-12-12',today,busy));
assert(!validStay('2026-12-12','2026-12-13',today,busy));
assert(!validStay(today,today,today,busy));
assert(!validStay('2026-12-05','2026-12-07',today,busy));
assert(!validStay('bad-date','2026-12-07',today,busy));
assert(!validStay('2026-02-30','2026-03-03','2026-01-01',new Set()));
// Reproduce the recording: consecutive clicks must not erase earlier nights.
const blocked=new Set(['2026-12-21','2026-12-22','2026-12-30']);
let selection={arrival:'',departure:'',blocked:false};
for(const day of ['2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27'])selection=chooseStayDate(selection.arrival,selection.departure,day,'2026-12-17',blocked);
assert.equal(selection.arrival,'2026-12-23');assert.equal(selection.departure,'2026-12-27');
selection=chooseStayDate(selection.arrival,selection.departure,'2027-01-18','2026-12-17',blocked);
assert.equal(selection.arrival,'2026-12-23');assert.equal(selection.departure,'2026-12-27');assert.equal(selection.blocked,true);
selection=chooseStayDate('2026-12-18','2026-12-20','2026-12-21','2026-12-17',blocked);
assert.equal(selection.departure,'2026-12-21');assert.equal(selection.blocked,false);
selection=chooseStayDate('2026-12-18','','2026-12-23','2026-12-17',blocked);
assert.equal(selection.blocked,true);assert.equal(selection.departure,'');
selection=chooseStayDate('2026-12-28','2026-12-30','2026-12-31','2026-12-17',blocked);
assert.equal(selection.blocked,true);assert.equal(selection.arrival,'2026-12-28');assert.equal(selection.departure,'2026-12-30');
selection=chooseStayDate('2026-12-31','2027-01-01','2027-01-02','2026-12-17',blocked);
assert.equal(selection.arrival,'2026-12-31');assert.equal(selection.departure,'2027-01-02');
assert(validStay('2027-01-01','2029-01-01','2026-12-17',new Set()));
selection=chooseStayDate('2027-01-01','','2029-01-01','2026-12-17',new Set());
assert.equal(selection.departure,'2029-01-01');assert.equal(selection.blocked,false);
// A booked date cannot erase either a complete or an in-progress selection.
selection=chooseStayDate('2026-12-23','2026-12-28','2026-12-22','2026-12-17',blocked);
assert.equal(selection.arrival,'2026-12-23');assert.equal(selection.departure,'2026-12-28');
selection=chooseStayDate('2026-12-23','2026-12-28','2026-12-30','2026-12-17',blocked);
assert.equal(selection.arrival,'2026-12-23');assert.equal(selection.departure,'2026-12-30'); // Valid check-out before the booked night.
selection=chooseStayDate('2026-12-23','','2026-12-22','2026-12-17',blocked);
assert.equal(selection.arrival,'2026-12-23');assert.equal(selection.departure,'');
// Nonadjacent extension and shortening both preserve the original check-in.
selection=chooseStayDate('2027-01-18','2027-01-25','2027-01-20','2026-12-17',blocked);
assert.equal(selection.arrival,'2027-01-18');assert.equal(selection.departure,'2027-01-20');
selection=chooseStayDate(selection.arrival,selection.departure,'2027-02-08','2026-12-17',blocked);
assert.equal(selection.arrival,'2027-01-18');assert.equal(selection.departure,'2027-02-08');
selection=chooseStayDate(selection.arrival,selection.departure,'2027-01-22','2026-12-17',blocked);
assert.equal(selection.arrival,'2027-01-18');assert.equal(selection.departure,'2027-01-22');
console.log('PASS: date boundaries, availability, nonadjacent extension and shortening with fixed check-in, blocked ranges, checkout and month/year rollover.');
