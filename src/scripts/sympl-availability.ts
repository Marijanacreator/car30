import {addDays,dateKey,fromKey,validStay} from './reservation-dates.ts';
import {symplTestRental} from './sympl-inquiry.ts';

export const availabilityUrl=`https://api.sympl.cm/calendar/rental/${symplTestRental.account}/${symplTestRental.rental}`;
const validDate=(key:string)=>/^\d{4}-\d{2}-\d{2}$/.test(key)&&Number.isFinite(fromKey(key).getTime())&&dateKey(fromKey(key))===key;

/** Public widget ICS: all-day busy intervals, DTSTART inclusive, DTEND exclusive.
 * Unknown/unsupported formats fail closed, never turn into an empty/free calendar. */
export function parseAvailability(ics:string):Set<string>{
 const text=ics.replace(/\r?\n[ \t]/g,'').trim();
 if(!text.startsWith('BEGIN:VCALENDAR')||!text.endsWith('END:VCALENDAR')||!/^VERSION:2\.0\r?$/m.test(text))throw new Error('Invalid calendar');
 const events=[...text.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)];
 if(events.length!==(text.match(/BEGIN:VEVENT/g)||[]).length)throw new Error('Incomplete calendar');
 const busy=new Set<string>();
 for(const match of events){
  const lines=match[1].split(/\r?\n/).filter(Boolean);
  const properties=(name:string)=>lines.filter(line=>line.startsWith(name+':')||line.startsWith(name+';'));
  if(properties('STATUS').includes('STATUS:CANCELLED')||properties('TRANSP').includes('TRANSP:TRANSPARENT'))continue;
  if(['RRULE','RDATE','EXDATE','RECURRENCE-ID'].some(name=>properties(name).length))throw new Error('Recurring calendar events require explicit support');
  const readDate=(name:string)=>{
   const values=properties(name);if(values.length!==1)throw new Error('Missing or duplicate date');
   const value=/^[A-Z]+;VALUE=DATE:(\d{4})(\d{2})(\d{2})$/.exec(values[0]);
   if(!value)throw new Error('Unsupported calendar date');
   const key=`${value[1]}-${value[2]}-${value[3]}`;if(!validDate(key))throw new Error('Invalid calendar date');return key;
  };
  const start=readDate('DTSTART');
  let end:string;
  if(properties('DTEND').length){if(properties('DURATION').length)throw new Error('Ambiguous event duration');end=readDate('DTEND');}
  else if(properties('DURATION').length){
   const duration=/^DURATION:P(\d+)D$/.exec(properties('DURATION')[0]);
   if(!duration||Number(duration[1])>3660)throw new Error('Unsupported event duration');end=addDays(start,Number(duration[1]));
  }else end=addDays(start,1);
  if(end<=start||Date.parse(end)-Date.parse(start)>3660*86400000)throw new Error('Invalid busy interval');
  for(let day=start;day<end;day=addDays(day,1)){busy.add(day);if(busy.size>20000)throw new Error('Calendar too large');}
 }
 return busy;
}

export async function loadAvailability(transport:typeof fetch=fetch,timeout=10000):Promise<Set<string>>{
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const response=await transport(availabilityUrl,{method:'GET',cache:'no-store',credentials:'omit',headers:{Accept:'text/calendar'},signal:controller.signal});
  if(!response.ok)throw new Error('Availability request failed');
  return parseAvailability(await response.text());
 }finally{clearTimeout(timer);}
}

export async function recheckStay(arrival:string,departure:string,today:string,transport:typeof fetch=fetch){
 const busy=await loadAvailability(transport);
 return {busy,available:validStay(arrival,departure,today,busy)};
}
