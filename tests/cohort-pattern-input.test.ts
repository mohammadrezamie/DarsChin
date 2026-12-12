import {describe,expect,it} from "vitest";
import {solveCohortPattern,type PatternCourse,type PatternGroup} from "../src/domain/cohort-pattern";

const slot={day:"شنبه",start:"08:00",end:"10:00",mode:"physical"} as const;
const group:PatternGroup={id:"g1",sessions:[slot],exam:"not-required"};
const course:PatternCourse={id:"c1",groups:[group]};
const solve=(value:unknown)=>solveCohortPattern(value as readonly PatternCourse[]);
const invalid=(value:unknown)=>{
  const result=solve(value);
  expect(result).toMatchObject({status:"invalid",option:null,examinedNodes:0});
  expect(result.issues.length).toBeGreaterThan(0);
};

describe("cohort proposal input integrity",()=>{
  it.each([
    null,false,{},[null],new Array(1),
    [{...course,id:42}],[{...course,id:"  "}],[{...course,groups:null}],
    [{...course,groups:{0:group,length:1}}],
    [{...course,lockedGroupId:1}],[{...course,groups:[null]}],
    [{...course,groups:new Array(1)}],[{...course,groups:[{...group,id:42}]}],
    [{...course,groups:[{...group,id:"  "}]}],
    [{...course,groups:[{...group,sessions:null}]}],
    [{...course,groups:[{...group,sessions:[null]}]}],
    [{...course,groups:[{...group,sessions:[{...slot,start:800}]}]}],
    [{...course,groups:[{...group,sessions:[{...slot,day:1}]}]}],
    [{...course,groups:[{...group,sessions:[{...slot,end:false}]}]}],
    [{...course,groups:[{...group,exam:null}]}],
    [{...course,groups:[{...group,exam:""}]}],
    [{...course,groups:[{...group,exam:{date:14051012,start:"09:00"}}]}],
    [{...course,groups:[{...group,exam:{date:"1405/10/12",start:900}}]}],
    [{...course,groups:[{...group,exam:{date:"1405/10/12",start:"09:00",end:null}}]}],
  ].map(item=>({item})))("returns an explicit invalid result for malformed input %#", ({item})=>invalid(item));

  it("does not turn a malformed group into a proof of impossibility after an empty course",()=>{
    const empty={id:"empty",groups:[]};
    const malformed={...course,groups:[{...group,sessions:[{...slot,end:"07:00"}]}]};
    invalid([empty,malformed]);
    invalid([malformed,empty]);
    expect(solve([empty,course])).toMatchObject({status:"impossible",option:null,examinedNodes:0});
    expect(solve([course,empty])).toMatchObject({status:"impossible",option:null,examinedNodes:0});
  });

  it("validates all group identities but only the locked allowed group's timetable",()=>{
    const selected={...course,lockedGroupId:group.id,groups:[group,{id:"unused",sessions:null,exam:null}]};
    expect(solve([selected])).toMatchObject({status:"optimal",option:{selections:[{courseId:"c1",groupId:"g1"}]}});
    invalid([{...selected,groups:[group,{...group,sessions:null}]}]);
    invalid([{...selected,groups:[group,{id:5,sessions:null}]}]);
    invalid([{...selected,lockedGroupId:"missing"}]);
    invalid([{...selected,lockedGroupId:"unused"}]);
  });

  it("preserves uncertainty for legitimate unknown exam details and refuses a missing field",()=>{
    expect(solve([{...course,groups:[{...group,exam:"unknown"}]}])).toMatchObject({status:"optimal",option:{examInformationComplete:false}});
    expect(solve([{...course,groups:[{...group,exam:{date:"1405/10/12",start:"10:00"}}]}])).toMatchObject({status:"optimal",option:{examInformationComplete:false}});
    invalid([{...course,groups:[{id:group.id,sessions:[slot]}]}]);
  });
});
