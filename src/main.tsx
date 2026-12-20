import {createRoot} from 'react-dom/client'
import './fonts.css'
import './style.css'
import './art.css'
import './visual-mode'
import Studio from './Studio'
if(import.meta.env.DEV&&new URLSearchParams(location.search).has('measure')){
 Object.assign(window,{__gestureMetrics:{frames:[],results:[]}})
}
createRoot(document.getElementById('root')!).render(<Studio/>)
