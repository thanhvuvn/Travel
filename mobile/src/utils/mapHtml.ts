import { roadPath } from './roadDistance';
import { Place } from '../types';

export type MapPoint = Pick<Place, 'name' | 'lat' | 'lng' | 'open_hours' | 'is_active'> & Partial<Pick<Place, 'id' | 'area'>>;

export function buildMapHtml(places: MapPoint[], route: boolean, vi: boolean, mode: 'guest' | 'admin' | 'pick' = 'guest'): string {
  const points = places.filter(p => (mode !== 'guest' || p.is_active) && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180)
    .map(p => ({ active: p.is_active, name: p.name, lat: p.lat, lng: p.lng, hours: p.open_hours }));
  // Escape script delimiters. Place names are rendered with textContent, never HTML.
  const data = JSON.stringify(points).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const lines = route ? points.slice(1).map((p,i) => roadPath(points[i],p)).filter(line => line.length>1) : [];
  const tileUrl = JSON.stringify(process.env.EXPO_PUBLIC_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png').replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<style>html,body,#map{height:100%;margin:0;font-family:system-ui}#status{position:absolute;top:12px;left:55px;right:12px;z-index:1000;background:white;padding:10px;border-radius:10px;font-size:13px}.pin{background:#2563eb;color:white;border:2px solid white;border-radius:50%;text-align:center;line-height:26px;font-weight:bold;box-shadow:0 2px 6px #33415577}.pin.hidden{background:#be3450}.pick{background:#047857}.leaflet-popup-content{line-height:1.7}</style></head><body><div id="map"></div><div id="status">${vi ? 'Đang tải bản đồ…' : 'Loading map…'}</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<script>
const status = document.getElementById('status');
const pick = ${mode === 'pick'};
let pin;
if (!window.L) { status.textContent = ${JSON.stringify(vi ? 'Không tải được bản đồ. Kiểm tra mạng và mở lại.' : 'Map unavailable. Check your connection and reopen.')}; }
else {
 const points = ${data};
 const map = L.map('map').setView([16.02,108.26],11);
 const sources = [${tileUrl},'https://tile.openstreetmap.de/{z}/{x}/{y}.png'];
 let tiles, timer;
 function loadTiles(index) {
   clearTimeout(timer);
   if (tiles) map.removeLayer(tiles);
   status.style.display='block';
   status.textContent=${JSON.stringify(vi ? 'Đang tải nền bản đồ…' : 'Loading map tiles…')};
   const layer = L.tileLayer(sources[index], {
     maxZoom:19, maxNativeZoom:index ? 18 : 19, updateWhenIdle:true,
     attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>' +
       (index ? ' · <a href="https://www.openstreetmap.de/" target="_blank" rel="noopener">OSM DE</a>' : '')
   });
   tiles=layer;
   let ok=0, errors=0;
   function failed(){
     if (tiles!==layer) return;
     clearTimeout(timer);
     if (index===0 && sources[0]!==sources[1]) return loadTiles(1);
     status.style.display='block';
     status.textContent=${JSON.stringify(vi ? 'Chưa tải được nền bản đồ. ' : 'Map tiles unavailable. ')};
     const retry=document.createElement('button');
     retry.type='button';
     retry.textContent=${JSON.stringify(vi ? 'Thử lại' : 'Retry')};
     retry.style.cssText='background:#2563eb;color:white;border:none;border-radius:8px;padding:9px 14px';
     retry.onclick=()=>loadTiles(0);
     status.appendChild(retry);
   }
   layer.on('loading',()=>{
     ok=errors=0;
     clearTimeout(timer);
     timer=setTimeout(()=>{if (!ok) failed();},8000);
   });
   layer.on('tileload',()=>{if(tiles===layer){ok++;status.style.display='none';}});
   layer.on('tileerror',()=>{errors++;});
   layer.on('load',()=>{
     if(tiles!==layer)return;
     clearTimeout(timer);
     if(errors && (!ok || (!index && errors>ok))) setTimeout(failed,0);
   });
   layer.addTo(map);
 }
 const bounds=[];
 points.forEach((p,i)=>{
   const xy=[p.lat,p.lng]; bounds.push(xy);
   const popup=document.createElement('div');
   const title=document.createElement('strong'); title.textContent=p.name; popup.appendChild(title);
   const hours=document.createElement('div'); hours.textContent=p.hours; popup.appendChild(hours);
   const marker = L.marker(xy,{title:p.name,icon:L.divIcon({className:p.active?'pin':'pin hidden',html:String(i+1),iconSize:[28,28],iconAnchor:[14,14]})}).addTo(map).bindPopup(popup);
   if (pick) pin = marker;
 });
 for (const line of ${JSON.stringify(lines)}) { L.polyline(line,{color:"#2563eb",weight:4,opacity:0.85}).addTo(map); bounds.push(...line); }
 if(bounds.length) {map.fitBounds(bounds,{padding:[35,35],maxZoom:15});status.style.display='none';}
 else status.textContent=${JSON.stringify(vi ? 'Chưa có địa điểm có tọa độ để hiển thị.' : 'No places with coordinates to display.')};
 if (bounds.length || pick) loadTiles(0);
 if (pick) {
   map.on('click', e => {
     const {lat,lng}=e.latlng.wrap();
     if (pin) pin.setLatLng([lat,lng]).closePopup();
     else pin=L.marker([lat,lng]).addTo(map);
     status.style.display='none';
     const message=JSON.stringify({type:'vivu-pick',lat,lng});
     if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(message);
     else window.parent.postMessage(message,'*');
   });
 }
 new ResizeObserver(()=>map.invalidateSize()).observe(document.getElementById('map'));
}
</script></body></html>`;
}
