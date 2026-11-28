import Image from 'next/image';
import Link from 'next/link';
export default function Brand(){
 return <Link href="/" className="brand-word" aria-label="BillBol home"><Image src="/icon.svg" alt="" width={33} height={33} unoptimized/>BillBol</Link>;
}
