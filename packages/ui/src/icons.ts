import arrowUpRight from './icons/arrow-up-right.svg'
import chevronDown from './icons/chevron-down.svg'
import chevronLeft from './icons/chevron-left.svg'
import chevronRight from './icons/chevron-right.svg'
import chevronUp from './icons/chevron-up.svg'
import close from './icons/close.svg'
import collapse from './icons/collapse.svg'
import fit from './icons/fit.svg'
import globe from './icons/globe.svg'
import layers from './icons/layers.svg'
import map from './icons/map.svg'
import minus from './icons/minus.svg'
import pause from './icons/pause.svg'
import pin from './icons/pin.svg'
import play from './icons/play.svg'
import plus from './icons/plus.svg'
import restart from './icons/restart.svg'
import search from './icons/search.svg'
import zoomIn from './icons/zoom-in.svg'
import zoomOut from './icons/zoom-out.svg'

export const icons = {
  'arrow-up-right': arrowUpRight,
  'chevron-down': chevronDown,
  'chevron-left': chevronLeft,
  'chevron-right': chevronRight,
  'chevron-up': chevronUp,
  close,
  collapse,
  fit,
  globe,
  layers,
  map,
  minus,
  pause,
  pin,
  play,
  plus,
  restart,
  search,
  'zoom-in': zoomIn,
  'zoom-out': zoomOut,
}

export type IconName = keyof typeof icons
