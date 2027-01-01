// Deterministic fictional corpus using actual Node JSON.stringify output.
const cases=[];
function accepted(n){const input=JSON.stringify(n);cases.push({input,expected:input});}
function blocked(n){cases.push({input:JSON.stringify(n),expected:null});}
for(const n of [0,0,1,-1,9007199254740991,-9007199254740991,0.1,-0.1,1.5,0.125,-0.125,0.000001,-0.000001,100000000,-100000000,99999999.999999,-99999999.999999,12345678.123456,0.123456,0.999999])accepted(n);
for(const n of [9007199254740992,-9007199254740992,1e+21,1e-7,-1e-7,0.123456789,100000000.5,-100000000.5,0.30000000000000004,1.7976931348623157e+308,5e-324])blocked(n);
let state=0x5eeda123;
for(let i=0;i<2048;i++){
 state=(Math.imul(state,1664525)+1013904223)>>>0;
 const whole=state%100000000;
 state=(Math.imul(state,1664525)+1013904223)>>>0;
 const fractional=state%1000000;
 accepted((whole*1000000+fractional)/1000000*(i%2===0?1:-1));
}
for(let i=1;i<=128;i++)accepted(i/1000000);
process.stdout.write(JSON.stringify({version:1,cases}));
