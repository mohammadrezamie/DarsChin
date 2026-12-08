import type { Curriculum } from '../types';

const scopeFields=['universityId','campusId','degreeLevelId','majorId','entryYearId'] as const;
export const isCurriculumRecord=(value:unknown):value is Curriculum=>{
  if(!value||typeof value!=='object')return false;
  const chart=value as Curriculum;
  return typeof chart.id==='string'&&Boolean(chart.id.trim())&&scopeFields.every(key=>typeof chart[key]==='string'&&Boolean(chart[key].trim()))&&
    typeof chart.version==='string'&&Boolean(chart.version.trim())&&typeof chart.name==='string'&&
    (chart.notes===undefined||typeof chart.notes==='string')&&['draft','active','archived'].includes(chart.status);
};
