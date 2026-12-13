import React from 'react';
import {Pasho3D} from './Pasho3D';
import {companionName} from './companion-name';

/** Internal review of the actual product composition, not the research lab UI. */
export default function VachiProductPortrait(){
  return <figure className="vh-vachi-review" data-vachi-product-portrait>
    <div className="vh-vachi-review-scene" aria-hidden="true">
      <Pasho3D presentation mood="welcome" paused={false} visit={0} fallback={<span className="vh-vachi-unavailable"/>}/>
    </div>
    <figcaption><strong translate="no">{companionName.fa}</strong><span>همراه دانشجویی واحدچی</span></figcaption>
  </figure>;
}
