import React from 'react';
import {Pasho3D} from './Pasho3D';
import {companionName} from './companion-name';
import type {PashoCue} from './pasho-state';

/** Internal review of the actual product composition, not the research lab UI. */
export default function VachiProductPortrait({cue,revision=0,showCue=true}:{cue?:PashoCue;revision?:number;showCue?:boolean}={}){
  return <figure className="vh-vachi-review" data-vachi-product-portrait data-vachi-cue={cue?.mood??'welcome'}>
    <div className="vh-vachi-review-scene" aria-hidden="true">
      <Pasho3D presentation mood={cue?.mood??'welcome'} paused={false} visit={revision} fallback={<span className="vh-vachi-unavailable"/>}/>
    </div>
    <figcaption><strong translate="no">{companionName.fa}</strong><span>همراه دانشجویی واحدچی</span>{showCue&&cue&&<span className="vh-vachi-cue">{cue.message}</span>}</figcaption>
  </figure>;
}
