export function readSession(key:string){
 try{return sessionStorage.getItem(key)}catch{return null}
}
export function saveSession(key:string,value:string){
 try{sessionStorage.setItem(key,value)}catch{/* Private browsing. */}
}
const requested=new URLSearchParams(location.search).get('visual')
export const enhanced=CSS.supports('selector(&)')
export const spatial=enhanced&&requested!=='c'
export const cinema=spatial
if(spatial){
 document.documentElement.dataset.spatial='on'
 document.documentElement.dataset.cinema='on'
}
if(enhanced)document.documentElement.dataset.visual='c'
