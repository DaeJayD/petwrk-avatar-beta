import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, NativeModules, PixelRatio, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Fit, RiveView, useRiveFile, useRiveNumber, useRiveString, useViewModelInstance } from '@rive-app/react-native';
import { roomArtboard, roomControls } from './room-controls';


export type Species = 'dog' | 'cat';
export const currentRoomVersion = 33;

export type RoomPet = {
  runId: string;
  species: Species;
  roomVersion?: number;
  care?: string;
};

export interface RoomApi {
  json<T>(path: string, payload?: unknown): Promise<T>;
}

export type PetsRoomProps = {
  pet: RoomPet;
  source: number | { uri: string };
  api?: RoomApi;
  onSaveCare: (snapshot: string) => Promise<void>;
  onBack: () => void;
  fullResolution?: boolean;
  diagnostics?: boolean;
};

const wakeRoomVersion = (species: Species) => species === 'dog' ? 14 : 13;
const greeted = new Set<string>();
const careActions=new Set(['feed','play','walk','care','greet']);
const riveSurfaceId='petwrk-room-surface';
const roomFps=NativeModules.PetwrkRoomFps as undefined|{
  sample(nativeId:string):Promise<number|null>;
  captureMotion(species:Species,action:string):void;
  roomReady(species:Species,ms:number,width:number,height:number):void;
  stop():void;
};
const validCare=(value:string|undefined):value is string=>{
  if(!value||!/^\d+( \d+){9}$/.test(value))return false;
  const maximum=[100,100,99,10000,100000,10000,1,1,1,1];
  return value.split(' ').every((part,index)=>Number(part)<=maximum[index]);
};


function FpsCounter() {
  const [fps,setFps]=useState<number|null>(null);
  useEffect(()=>{
    if(!roomFps)return;
    const meter=roomFps;
    let active=false;
    let alive=true;
    let reading=false;
    let timer:ReturnType<typeof setInterval>|undefined;
    async function sample() {
      if(!active||reading)return;
      reading=true;
      try{
        const value=await meter.sample(riveSurfaceId);
        if(alive&&active)setFps(value===null?null:Math.round(value));
      }catch{
        if(alive&&active)setFps(null);
      }finally{reading=false;}
    }
    function watch(state:string) {
      if(timer)clearInterval(timer);
      active=state==='active';
      if(active){
        void sample();
        timer=setInterval(()=>void sample(),1000);
      }else{
        meter.stop();
        setFps(null);
      }
    }
    const subscription=AppState.addEventListener('change',watch);
    watch(AppState.currentState??'active');
    return ()=>{
      alive=false;
      active=false;
      if(timer)clearInterval(timer);
      subscription.remove();
      meter.stop();
    };
  },[]);
  return <Text style={styles.fps}>Rive FPS {roomFps?(fps??'—'):'unavailable'}</Text>;
}


export function PetsRoomScreen(props: PetsRoomProps) {
  const {pet, source} = props;
  const fileId = source;
  return <Room key={JSON.stringify([pet.runId, pet.species, pet.roomVersion, fileId])} {...props} />;
}

function Room({pet, source, api: bondBackend, onSaveCare, onBack, fullResolution: full = false, diagnostics = false}: PetsRoomProps) {
  const visitKey = JSON.stringify([pet.species, pet.runId]);
  const file = useRef(source).current;
  const {riveFile,error}=useRiveFile(file);
  const binding=useViewModelInstance(riveFile,{async:true,artboardName:'Pets Room'});
  const {value:command,setValue:setCommand}=useRiveString('command',binding.instance);
  const {value:care}=useRiveString('careSnapshot',binding.instance);
  const {value:progressY}=useRiveNumber('progressY',binding.instance);
  const {value:rewardsY}=useRiveNumber('rewardsY',binding.instance);
  const {value:happyY}=useRiveNumber('happyY',binding.instance);
  const {value:propY}=useRiveNumber('propY',binding.instance);
  const {value:laserActive}=useRiveNumber('laserActive',pet.species==='cat'&&(pet.roomVersion??0)>=4?binding.instance:undefined);
  const {value:rigOpacity,setValue:setRigOpacity}=useRiveNumber('rigOpacity',(pet.roomVersion??0)>=5?binding.instance:undefined);
  const touchRoomVersion=pet.species==='dog'?10:9;
  const pettingRig=(pet.roomVersion??0)>=touchRoomVersion?binding.instance:undefined;
  const {setValue:setPetPointer}=useRiveString('petPointer',pettingRig);
  const {value:bondEvent}=useRiveString('bondAward',pettingRig);
  const {value:bondSession,setValue:setBondSession}=useRiveString('bondSession',pettingRig);
  const {value:bondPoints,setValue:setBondPoints}=useRiveNumber('bondPoints',pettingRig);
  const welcomeRig=(pet.roomVersion??0)>=(pet.species==='dog'?12:11)?binding.instance:undefined;
  const {setValue:setWelcomeVisit}=useRiveNumber('welcomeVisit',welcomeRig);
  const supportsWake=(pet.roomVersion??0)>=wakeRoomVersion(pet.species);
  const wakeOnEntry=useRef(supportsWake&&!greeted.has(visitKey)).current;
  const {value:wakeShown}=useRiveNumber('wakeShown',supportsWake?binding.instance:undefined);
  const furnishingRig=(pet.roomVersion??0)>=(pet.species==='dog'?13:12)?binding.instance:undefined;
  const {setValue:setFurnishingState}=useRiveNumber('furnishingState',furnishingRig);
  const {setValue:setFurnishingReady}=useRiveNumber('furnishingReady',furnishingRig);
  const {value:furnishingRequest,setValue:setFurnishingRequest}=useRiveString('furnishingRequest',furnishingRig);
  const {value:furnishingAction}=useRiveString('furnishingActionLabel',furnishingRig);
  const {value:furnishingActionY}=useRiveNumber('furnishingActionY',furnishingRig);
  const {value:furnishingHitY}=useRiveNumber('furnishingHitY',furnishingRig);
  const sentRestore=useRef(false);
  const sentWelcome=useRef(false);
  const storedCare=useRef(pet.care);
  const saving=useRef(Promise.resolve());
  const bondSaving=useRef(Promise.resolve());
  const furnishingSaving=useRef<Promise<void>|null>(null);
  const bondKey=useRef<string|undefined>(undefined);
  const bondSeen=useRef('');
  const strokeOrigin=useRef<{x:number;y:number;moved:boolean}|undefined>(undefined);
  const [notice,setNotice]=useState('');
  const [furnishingLoaded,setFurnishingLoaded]=useState(false);
  const [bondLoaded,setBondLoaded]=useState(false);
  const [appActive,setAppActive]=useState(()=>AppState.currentState!=='background'&&AppState.currentState!=='inactive');
  const started=useRef(performance.now());
  const [bindingMs,setBindingMs]=useState<number>();
  const [viewport,setViewport]=useState({width:0,height:0});
  const scale=Math.min(viewport.width/roomArtboard.width,viewport.height/roomArtboard.height);
  const roomLeft=(viewport.width-roomArtboard.width*scale)/2;
  const roomTop=(viewport.height-roomArtboard.height*scale)/2;
  const screen=progressY===0?'progress':rewardsY===0?'rewards':happyY===0?'happy':'room';
  const busy=(propY??0)>0;
  const roomReady=command!==undefined&&progressY!==undefined&&rewardsY!==undefined&&happyY!==undefined&&scale>0;
  const roomVisible=!wakeOnEntry||wakeShown===1;
  const controlsReady=roomReady&&roomVisible;
  // Draw fewer pixels on dense displays. The touch overlay and layout stay at
  // their original size. Keep this scale fixed through every action.
  const pixels=roomArtboard.width*scale*PixelRatio.get();
  const resolution=full||pixels<=440?1:440/pixels;
  const readyReported=useRef(false);
  useEffect(()=>{
    if(diagnostics&&controlsReady&&!readyReported.current){
      readyReported.current=true;
      roomFps?.roomReady?.(pet.species,performance.now()-started.current,pixels*resolution,roomArtboard.height*scale*PixelRatio.get()*resolution);
    }
  },[diagnostics,controlsReady,pet.species,pixels,resolution,scale]);
  const bondReady=!!bondSession;
  const runPath = '/api/runs/' + encodeURIComponent(pet.runId);
  const bondPath = runPath + '/bond';
  const furnishingPath = runPath + '/furnishing';
  const furnishingLabel=pet.species==='cat'?'window perch':'dog bed';
  const furnishingY=pet.species==='cat'?334:404;

  useEffect(()=>{
    if(!furnishingRig)return;
    let mounted=true;
    if(!bondBackend){
      setFurnishingLoaded(true);
      return;
    }
    void bondBackend.json<{state:number}>(furnishingPath).then(saved=>{
      if(mounted){
        setFurnishingState(saved.state);
        setFurnishingReady(1);
      }
    }).catch(()=>{
      if(mounted)setNotice('Could not load the room furnishing.');
    }).finally(()=>{
      if(mounted)setFurnishingLoaded(true);
    });
    return ()=>{mounted=false;};
  },[furnishingRig,bondBackend,furnishingPath,setFurnishingState,setFurnishingReady]);

  useEffect(()=>{
    if(!furnishingRequest||!bondBackend||furnishingSaving.current)return;
    const [action,level]=furnishingRequest.split(' ');
    let mounted=true;
    const save=bondBackend.json<{state:number}>(furnishingPath,{action,level:Number(level)}).then(updated=>{
      if(mounted)setFurnishingState(updated.state);
    }).catch(error=>{
      if(mounted)setNotice(error instanceof Error?error.message:'Could not save the room furnishing.');
    }).finally(()=>{
      furnishingSaving.current=null;
      if(mounted)setFurnishingRequest('');
    });
    furnishingSaving.current=save;
    return ()=>{mounted=false;};
  },[furnishingRequest,bondBackend,furnishingPath,setFurnishingState,setFurnishingRequest]);

  useEffect(()=>{
    if(!pettingRig)return;
    if (!bondBackend) {
      setBondSession('offline-' + pet.species);
      setBondLoaded(true);
      return;
    }
    const api=bondBackend;
    let mounted=true;
    async function restoreBond(){
      const saved=await api.json<{profile:string;points:number;session:string}>(bondPath);
      const key=`petwrk.bond.pending.${saved.profile}`;
      const pending: string[]=JSON.parse(await AsyncStorage.getItem(key)??'[]');
      let points=saved.points;
      for(const event of pending.slice()){
        const result=await api.json<{points:number}>(bondPath,{session:event});
        points=result.points;
        pending.shift();
        await AsyncStorage.setItem(key,JSON.stringify(pending));
      }
      if(!mounted)return;
      bondKey.current=key;
      setBondPoints(points);
      setBondSession(saved.session);
    }
    void restoreBond().catch(()=>{if(mounted)setNotice('Could not load Bond. Reopen the room to retry.');})
      .finally(()=>{if(mounted)setBondLoaded(true);});
    return ()=>{mounted=false;};
  },[pettingRig,bondBackend,bondPath,pet.species,setBondPoints,setBondSession]);

  useEffect(()=>{
    const key=bondKey.current;
    if(!bondEvent||bondSeen.current===bondEvent||!key||!bondBackend)return;
    bondSeen.current=bondEvent;
    const api=bondBackend;
    bondSaving.current=bondSaving.current.catch(()=>{}).then(async()=>{
      const pending: string[]=JSON.parse(await AsyncStorage.getItem(key)??'[]');
      if(!pending.includes(bondEvent))pending.push(bondEvent);
      await AsyncStorage.setItem(key,JSON.stringify(pending));
      for(const event of pending.slice()){
        const result=await api.json<{points:number}>(bondPath,{session:event});
        pending.shift();
        await AsyncStorage.setItem(key,JSON.stringify(pending));
        if(!pending.length&&bondSeen.current===bondEvent)setBondPoints(result.points);
      }
      setNotice('Bond saved');
    }).catch(()=>setNotice('Bond will sync when you reopen the room.'));
  },[bondEvent,bondBackend,bondPath,setBondPoints]);

  useEffect(()=>{
    const subscription=AppState.addEventListener('change',state=>{
      setAppActive(state==='active');
      if(state!=='active'&&bondReady)setPetPointer('cancel');
    });
    return ()=>subscription.remove();
  },[bondReady,setPetPointer]);

  useEffect(()=>{
    if(!welcomeRig||!roomReady||!(bondReady||bondLoaded)||!appActive||sentWelcome.current||(furnishingRig&&!furnishingLoaded))return;
    const frame=requestAnimationFrame(()=>{
      if(sentWelcome.current||AppState.currentState==='background'||AppState.currentState==='inactive')return;
      sentWelcome.current=true;
      setWelcomeVisit(wakeOnEntry?2:1);
    });
    return ()=>cancelAnimationFrame(frame);
  },[welcomeRig,roomReady,bondReady,bondLoaded,appActive,setWelcomeVisit,furnishingRig,furnishingLoaded,wakeOnEntry]);
  useEffect(()=>{
    if(wakeOnEntry&&wakeShown===1)greeted.add(visitKey);
  },[wakeOnEntry,wakeShown,visitKey]);

  function stroke(phase:'down'|'move'|'up',event:GestureResponderEvent) {
    const {locationX,locationY,touches}=event.nativeEvent;
    if(touches.length>1){cancelStroke();return;}
    if(phase==='down')strokeOrigin.current={x:locationX,y:locationY,moved:false};
    const origin=strokeOrigin.current;
    if(!origin)return;
    if(Math.hypot(locationX-origin.x,locationY-origin.y)>=8)origin.moved=true;
    const verb=phase==='up'&&!origin.moved?'tap':phase;
    if(phase==='up')strokeOrigin.current=undefined;
    const x=(25+locationX/scale).toFixed(2),y=(110+locationY/scale).toFixed(2);
    setPetPointer(`${verb} ${x} ${y} ${(8/scale).toFixed(2)}`);
  }

  function cancelStroke(){
    strokeOrigin.current=undefined;
    setPetPointer('cancel');
  }

  useEffect(()=>{
    if(command!==undefined)setBindingMs(previous=>previous??Math.round(performance.now()-started.current));
  },[command]);

  useEffect(()=>{
    if(sentRestore.current||command===undefined)return;
    sentRestore.current=true;
    if(validCare(pet.care))setCommand(`restore ${pet.care}`);
  },[command,pet.care,setCommand]);

  useEffect(()=>{
    if(!validCare(care)||care===storedCare.current)return;
    storedCare.current=care;
    saving.current=saving.current.then(async()=>{
      await onSaveCare(care);
      setNotice('Care saved');
    }).catch(()=>{
      storedCare.current=undefined;
      setNotice('Could not save care. Try another action.');
    });
  },[care,onSaveCare]);

  return <SafeAreaView style={styles.room}>
    <View style={styles.roomHeader}>
      <View style={styles.roomTools}>
        <Pressable accessibilityRole="button" style={[styles.back, styles.secondary]}
          onPress={()=>void Promise.all([saving.current,bondSaving.current,furnishingSaving.current]).then(onBack)}>
          <Text style={styles.secondaryText}>Back to pets</Text>
        </Pressable>
        {diagnostics&&rigOpacity!==undefined&&<Pressable accessibilityRole="button" accessibilityState={{selected:rigOpacity===1}}
          onPress={()=>setRigOpacity(rigOpacity===1?0:1)} style={styles.rigToggle}>
          <Text style={styles.rigToggleText}>{rigOpacity===1?'Hide skeleton':'Show skeleton'}</Text>
        </Pressable>}
      </View>
      <View>
        {diagnostics&&<Text style={styles.muted}>{bindingMs===undefined?'Opening Rive…':`Rive ready in ${(bindingMs/1000).toFixed(2)} s`}</Text>}
        {diagnostics&&roomFps&&riveFile&&binding.instance&&<FpsCounter />}
        {pet.roomVersion!==undefined&&pet.roomVersion<currentRoomVersion&&<Text style={styles.muted}>Earlier signed rig</Text>}
        {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.muted}>{notice}</Text>}
      </View>
    </View>
    {error||binding.error?<Text accessibilityRole="alert" style={styles.error}>The native Rive room could not load.</Text>
      :riveFile&&binding.instance?<View style={styles.rive} onLayout={({nativeEvent:{layout}})=>{
        setViewport(previous=>previous.width===layout.width&&previous.height===layout.height?previous:
          {width:layout.width,height:layout.height});
      }}>
        {scale>0&&<View nativeID={riveSurfaceId} collapsable={false} pointerEvents="none" importantForAccessibility="no-hide-descendants"
          style={{position:'absolute',left:(viewport.width-roomArtboard.width*scale*resolution)/2,
            top:(viewport.height-roomArtboard.height*scale*resolution)/2,width:roomArtboard.width*scale*resolution,
            height:roomArtboard.height*scale*resolution,transform:[{scale:1/resolution}],
            opacity:roomVisible?1:0}}>
          <RiveView file={riveFile} artboardName="Pets Room" stateMachineName="Pets Room interactions" autoPlay
            dataBind={binding.instance} fit={Fit.Contain} style={styles.rive} onError={()=>setNotice('The Rive room could not play.')} />
        </View>}
        {controlsReady&&roomControls.filter(control=>
          (control.screen===screen||control.screen==='backdrop'&&screen!=='room')&&(!control.prop||!busy)
            &&(!pettingRig||(control.id!=='0:70187'&&control.id!=='0:70182'))
        ).map(control=>{
          const disabled=busy&&careActions.has(control.command);
          return <Pressable key={control.id} accessibilityRole="button" accessibilityLabel={control.label}
            disabled={disabled} accessibilityState={{disabled}}
            onPress={()=>{
              if(command!==''||!sentRestore.current)return;
              if(diagnostics&&(control.command==='walk'||control.command==='play'))roomFps?.captureMotion?.(pet.species,control.command);
              setCommand(control.command);
            }}
            style={{position:'absolute',left:roomLeft+control.left*scale,top:roomTop+control.top*scale,
              width:control.width*scale,height:control.height*scale}} />;
        })}
        {controlsReady&&bondReady&&screen==='room'&&!busy&&<View
          accessible accessibilityRole="imagebutton" accessibilityLabel="Pet avatar"
          accessibilityActions={[{name:'activate',label:'Pet'}]}
          onAccessibilityAction={({nativeEvent:{actionName}})=>{if(actionName==='activate'&&command==='')setCommand('pet-center');}}
          onStartShouldSetResponder={()=>true}
          onResponderGrant={event=>stroke('down',event)}
          onResponderMove={event=>stroke('move',event)}
          onResponderRelease={event=>stroke('up',event)}
          onResponderTerminate={cancelStroke}
          style={{position:'absolute',left:roomLeft+25*scale,top:roomTop+110*scale,width:338*scale,height:302*scale}} />}
        {controlsReady&&bondReady&&screen==='progress'&&(bondPoints??0)>=50&&<Pressable
          accessibilityRole="button" accessibilityLabel="Replay Bond greeting"
          onPress={()=>{if(command==='')setCommand('bond-greet');}}
          style={{position:'absolute',left:roomLeft+272*scale,top:roomTop+780*scale,width:88*scale,height:44*scale}} />}
        {controlsReady&&screen==='rewards'&&furnishingActionY===0&&<Pressable accessibilityRole="button"
          accessibilityLabel={`${furnishingAction} ${furnishingLabel}`}
          onPress={()=>{if(command==='')setCommand('furnishing-toggle');}}
          style={{position:'absolute',left:roomLeft+259*scale,top:roomTop+553*scale,width:98*scale,height:44*scale}} />}
        {controlsReady&&screen==='room'&&furnishingHitY===0&&<Pressable accessibilityRole="button"
          accessibilityLabel={`Use ${furnishingLabel}`}
          onPress={()=>{if(command==='')setCommand('furnishing-use');}}
          style={{position:'absolute',left:roomLeft+289*scale,top:roomTop+(furnishingY-23)*scale,width:76*scale,height:44*scale}} />}
        {controlsReady&&screen==='room'&&laserActive===1&&<Pressable accessibilityRole="button"
          accessibilityLabel="Move the laser on the floor"
          onPress={({nativeEvent:{locationX,locationY}})=>{
            if(command==='')setCommand(`laser ${Math.round(24+locationX/scale)} ${Math.round(388+locationY/scale)}`);
          }}
          style={{position:'absolute',left:roomLeft+24*scale,top:roomTop+388*scale,width:342*scale,height:56*scale}} />}
      </View>
      :<ActivityIndicator style={styles.rive} color="#007f90" />}
  </SafeAreaView>;
}


const styles=StyleSheet.create({
  room:{flex:1,backgroundColor:'#f7f3fa'},
  roomHeader:{paddingHorizontal:12,paddingVertical:4,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  roomTools:{alignItems:'flex-start'},
  rigToggle:{paddingHorizontal:8,minHeight:40,justifyContent:'center'},
  rigToggleText:{color:'#422665',fontWeight:'600',fontSize:13},
  fps:{fontSize:13,fontWeight:'700',color:'#37235c',fontVariant:['tabular-nums']},
  rive:{flex:1},
  muted:{color:'#60566c',fontSize:14},
  error:{color:'#842442',fontSize:14},
  back:{minHeight:44,justifyContent:'center',alignItems:'center',borderRadius:12,paddingHorizontal:14,paddingVertical:8},
  secondary:{backgroundColor:'#eee5f5'},
  secondaryText:{color:'#37235c',fontWeight:'700'},
});
