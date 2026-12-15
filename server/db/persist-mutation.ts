import {db} from './database';

/** Memory tracks the visible atomic replacement, even when directory flush
 * fails. Only a fully successful save permits a success response or new token.
 * The callback must restore only this synchronous mutation's prior state. */
export type MutationSaveOutcome='committed'|'not-replaced'|'unconfirmed';
export function saveVisibleMutation(rollback:()=>void):MutationSaveOutcome{
 let replaced=false;
 try{db.save(()=>{replaced=true;});return 'committed';}
 catch{if(!replaced)rollback();return replaced?'unconfirmed':'not-replaced';}
}
