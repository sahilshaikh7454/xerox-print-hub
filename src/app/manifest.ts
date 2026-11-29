import type {MetadataRoute} from 'next'
export default function manifest():MetadataRoute.Manifest {
 return {name:'Xerox Print Hub',short_name:'Print Hub',start_url:'/',scope:'/',display:'standalone',background_color:'#faf8f3',theme_color:'#faf8f3',
  description:'Customer uploads and a live print queue for your shop.',
  icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'/maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}],
 }
}
