import {db} from '../db/database';

/** A failure after atomic replacement is not a rollback. Keep the candidate
 * that may already be visible on disk; never report it as a durable success. */
export class SmsPersistenceError extends Error {
  constructor(public readonly replaced:boolean){
    super(replaced?'SMS_STORAGE_UNCONFIRMED':'SMS_STORAGE_NOT_REPLACED');
    this.name='SmsPersistenceError';
  }
}
export function persistSmsMutation(rollback:()=>void):void{
  let replaced=false;
  try{db.save(()=>{replaced=true;});}
  catch{
    if(!replaced)rollback();
    throw new SmsPersistenceError(replaced);
  }
}
export function smsMutationVisible(error:unknown):boolean{
  return error instanceof SmsPersistenceError&&error.replaced;
}
