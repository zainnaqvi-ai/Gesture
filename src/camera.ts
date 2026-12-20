import {device} from './profile.mjs'
import SharedCapture,{CameraSwitch as SharedSwitch} from './Capture'
import * as shared from './engine'
import DesktopCapture,{CameraSwitch as DesktopSwitch} from './desktop/Capture'
import * as desktop from './desktop/engine'

// Select once so warm-up, capture and disposal always use the same tracker.
// Some systems advertise touch points even when the only input is a mouse.
const mouseOnly=matchMedia('(pointer: fine) and (hover: hover)').matches &&
 !matchMedia('(any-pointer: coarse)').matches
export const restored=!device().mobile && !matchMedia('(pointer: coarse)').matches &&
 (navigator.maxTouchPoints===0 || mouseOnly) &&
 new URLSearchParams(location.search).get('desktop')!=='v107'

export const {Tracker,initModel}=restored?desktop:shared
export const Capture=restored?DesktopCapture:SharedCapture
export const CameraSwitch=restored?DesktopSwitch:SharedSwitch
export function prepareCamera(){
 if(restored)desktop.Tracker.prepare()
 else shared.Tracker.prepare(device().tracker)
}
export const cameraConstraints=()=>restored?
 {width:{ideal:640},height:{ideal:480},aspectRatio:{ideal:4/3},facingMode:{ideal:'user'},frameRate:{ideal:30}}:
 device().video
