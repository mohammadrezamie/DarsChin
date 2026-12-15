import { createContext, useContext } from 'react';
import type { PashoJourneyStage } from './pasho-state';

/** Only a fixed stage enum crosses the presentation boundary. No record payloads. */
export const PashoJourneyContext=createContext<(stage:PashoJourneyStage|undefined)=>void>(()=>{});
export const usePashoJourney=()=>useContext(PashoJourneyContext);
