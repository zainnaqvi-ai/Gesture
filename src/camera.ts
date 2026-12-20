import {device} from './profile.mjs'
import SharedCapture,{CameraSwitch as SharedSwitch} from './Capture'
import * as shared from './engine'
import DesktopCapture,{CameraSwitch as DesktopSwitch} from './desktop/Capture'
import * as desktop from './desktop/engine'

// Select once so warm-up, capture and disposal always use the same tracker.
// A wide touchscreen can advertise only a coarse pointer and no hover.
// Keep desktop capture even in a narrow window on that screen. If screen
// dimensions are restricted, a wide workspace is sufficient at entry.
const wideDisplay=Math.max(screen.width,innerWidth)>=1280
const desktopInput=Math.min(screen.width,screen.height)>=600 &&
 (matchMedia('(any-pointer: fine)').matches || matchMedia('(any-hover: hover)').matches)
export const restored=wideDisplay || desktopInput || !device().mobile

export const initModel=restored?desktop.initModel:shared.initModel
export const Capture=restored?DesktopCapture:SharedCapture
export const CameraSwitch=restored?DesktopSwitch:SharedSwitch
export function prepareCamera(){
 if(!restored)shared.Tracker.prepare(device().tracker)
}
export function discardCamera(){if(!restored)shared.Tracker.discard()}
export const cameraConstraints=()=>restored?
 {width:{ideal:640},height:{ideal:480},aspectRatio:{ideal:4/3},facingMode:{ideal:'user'},frameRate:{ideal:30}}:
 device().video
