export const dateKey=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export const fromKey=(key:string)=>new Date(`${key}T12:00:00`);
export const addDays=(key:string,count:number)=>{const date=fromKey(key);date.setDate(date.getDate()+count);return dateKey(date);};
/** Display-only boundaries: a busy night ends and the following night is free. */
export function turnoverDates(unavailable:Set<string>):Set<string>{
 const dates=new Set<string>();
 for(const day of unavailable){const next=addDays(day,1);if(!unavailable.has(next))dates.add(next);}
 return dates;
}
/** Check-out may be on an occupied arrival day; occupied nights cannot be crossed. */
export function validStay(arrival:string,departure:string,today:string,unavailable:Set<string>):boolean{
 const isDate=(key:string)=>/^\d{4}-\d{2}-\d{2}$/.test(key)&&!Number.isNaN(fromKey(key).getTime())&&dateKey(fromKey(key))===key;
 if(!isDate(arrival)||!isDate(departure))return false;
 if(!arrival||!departure||arrival<today||departure<=arrival)return false;
 let day=arrival;
 while(day<departure){if(unavailable.has(day))return false;day=addDays(day,1);}
 return true;
}
/** Every valid later date updates checkout while preserving check-in. */
export function chooseStayDate(arrival:string,departure:string,key:string,today:string,unavailable:Set<string>){
 const unchanged={arrival,departure,blocked:false};
 if(key<today)return unchanged;
 if(arrival&&key>arrival){
  return validStay(arrival,key,today,unavailable)?{arrival,departure:key,blocked:false}:{arrival,departure,blocked:true};
 }
 return unavailable.has(key)?unchanged:{arrival:key,departure:'',blocked:false};
}
