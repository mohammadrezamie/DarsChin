import type {ImportBatch,ImportRecord} from '../types';

export type ImportReview={
  batch:ImportBatch;
  summary:{total:number;matched:number;review:number;invalid:number};
  records:ImportRecord[];
  createdOfferingsCount:0;
  requiresReview:true;
};
export type ImportObservation={requestId:string;outcome:'NOT_OBSERVED'}|
  {requestId:string;outcome:'STAGED';review:ImportReview};

export function isImportOperationId(value:unknown):value is string {
  return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}
export function importReview(batch:ImportBatch,records:ImportRecord[]):ImportReview {
  return {batch,records,summary:{total:batch.totalRecords,matched:batch.matchedRecords,
    review:batch.reviewRecords,invalid:batch.invalidRecords},createdOfferingsCount:0,requiresReview:true};
}

const record=(o:unknown):o is Record<string,unknown>=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;

export function isImportReview(value:unknown):value is ImportReview {
  if(!record(value)||value.createdOfferingsCount!==0||value.requiresReview!==true||
    !record(value.batch)||!record(value.summary)||!Array.isArray(value.records))return false;
  const {batch,summary,records}=value;
  return typeof batch.id==='string'&&batch.id.length>0&&count(summary.total)&&summary.total>0&&
    count(summary.matched)&&count(summary.review)&&count(summary.invalid)&&
    summary.matched+summary.review+summary.invalid===summary.total&&records.length===summary.total&&
    summary.total===batch.totalRecords&&summary.matched===batch.matchedRecords&&
    summary.review===batch.reviewRecords&&summary.invalid===batch.invalidRecords&&
    new Set(records.map(row=>record(row)?row.id:null)).size===records.length&&
    records.every(row=>record(row)&&typeof row.id==='string'&&row.batchId===batch.id&&
      (row.status==='MATCHED'||row.status==='NEEDS_REVIEW'||row.status==='INVALID')&&record(row.rawData)&&
      ['courseCode','courseName','group'].every(key=>typeof (row.rawData as Record<string,unknown>)[key]==='string')&&
      (row.reviewReason===undefined||row.reviewReason===null||typeof row.reviewReason==='string'));
}
