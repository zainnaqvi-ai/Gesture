import {device} from './profile.mjs'
import SharedCapture,{CameraSwitch as SharedSwitch} from './Capture'
import * as shared from './engine'
import DesktopCapture,{CameraSwitch as DesktopSwitch} from './desktop/Capture'
import * as desktop from './desktop/engine'

// Select once so warm-up, capture and disposal always use the same tracker.
// Touch support alone doesn't identify a phone. A laptop can report touch
// as primary even while a mouse or trackpad is available. Use screen bounds,
// never the resizable camera panel, and keep compact touch devices on Tasks.
const desktopInput=Math.min(screen.width,screen.height)>=600 &&
 (matchMedia('(any-pointer: fine)').matches || matchMedia('(any-hover: hover)').matches)
const useMobile=device().mobile && !desktopInput
// Version B is the desktop default. Retain the explicit comparison and rollback links.
const route=new URLSearchParams(location.search).get('desktop')
export const restored=route==='original'||(route!=='v107'&&!useMobile)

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
