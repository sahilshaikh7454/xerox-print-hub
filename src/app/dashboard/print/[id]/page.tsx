import {redirect} from 'next/navigation'
export default async function Print({params}:{params:Promise<{id:string}>}){redirect('/dashboard/orders/'+(await params).id)}
