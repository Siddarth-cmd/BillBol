import type { Metadata } from 'next';
import CustomerAccess from '../../components/CustomerAccess';
export const metadata:Metadata={title:'Your repair record · BillBol',robots:{index:false,follow:false},referrer:'no-referrer'};
export default function Page(){return <CustomerAccess/>;}
