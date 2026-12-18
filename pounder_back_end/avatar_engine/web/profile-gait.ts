// Phase is measured in room travel. The reference's four contacts are staggered
// in this order: near fore, near hind, far fore, far hind.
export const dogWalkPhase=[.56,.775,.06,.275] as const;
export const catWalkPhase=[.54,.79,.04,.29] as const;
export function gaitSettings(cat:boolean,distance:number,reach:number){
  // Limit the change in cadence on short or tall profiles. The root still
  // travels the requested distance, including the last gathering step.
  const stride=(cat?31:26)*Math.min(1.1,Math.max(.91,reach/56));
  return {cycles:Math.min(3,Math.max(1.85,distance/stride)),stance:cat?.71:.66,
    roll:cat?.135:.205,clearance:cat?8.8:11.6};
}
export const unit=(value:number)=>Math.min(1,Math.max(0,value));
export const ease=(t:number)=>t*t*(3-2*t);

export function pawPath(distance:number, phase:number,settings=gaitSettings(false,distance,56)) {
  const {cycles:cyclesPerPass,stance:stanceFraction,roll:toeOffRoll}=settings;
  const cycle=distance/cyclesPerPass;
  const swingDistance=cycle*(1-stanceFraction);
  const steps:{start:number;end:number;landing:number}[]=[];
  for(let step=0;step<Math.ceil(cyclesPerPass+phase);step++){
    const start=Math.max(0,(step+stanceFraction-phase)*cycle);
    const end=Math.min(distance,(step+1-phase)*cycle);
    // Avoid a last-second hop when a partial swing barely fits in the room.
    if(end-start<swingDistance*.35)continue;
    steps.push({start,end,landing:Math.min(distance,end+cycle*stanceFraction*.48)});
  }
  steps.at(-1)!.landing=distance;
  return (travel:number,clearance:number)=>{
    let anchor=0;
    for(const {start,end,landing} of steps){
      if(travel<start){
        const push=ease(unit(1-(start-travel)/(cycle*stanceFraction*.24)));
        return {toe:anchor,lift:0,roll:push*toeOffRoll*unit(start/3)};
      }
      if(travel<end){
        const swing=(travel-start)/(end-start);
        // A partial pickup at the edge of a pass has less time to lift.
        const lift=Math.sin(Math.PI*swing);
        const height=Math.min(1,(end-start)/swingDistance);
        // Zero velocity and acceleration at each end of the change in world position.
        const transfer=swing**3*(10+swing*(-15+6*swing));
        const recover=1-ease(unit(swing/.52));
        return {toe:anchor+(landing-anchor)*transfer,lift:clearance*height*lift**3,
          roll:toeOffRoll*recover**2*unit(start/3)-toeOffRoll*.86*height*lift**2};
      }
      anchor=landing;
    }
    return {toe:distance,lift:0,roll:0};
  };
}

export function walkWeight(travel:number,distance:number,cat=false,cyclesPerPass=gaitSettings(cat,distance,56).cycles) {
  const strength=ease(unit(travel/7))*ease(unit((distance-travel)/8));
  const cycle=travel/distance*cyclesPerPass;
  const beat=4*Math.PI*cycle-.5;
  return {hips:(cat?1.45:2.45)*Math.cos(beat)*strength,shoulders:-(cat?1.65:2.85)*Math.sin(beat)*strength,
    head:-(cat?.021:.045)*Math.sin(beat-.5)*strength,tail:(cat?.11:.15)*Math.sin(cycle*2*Math.PI-.65)*strength};
}
