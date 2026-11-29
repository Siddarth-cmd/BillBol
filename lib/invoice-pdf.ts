import { money, displayDate } from './engine';

export type PrintableInvoice = {
  number: number; created_at: string; total_paise: number;
  snapshot: {garage:string; customer:string; vehicle:string; registration:string; garage_contact?:string; subtotal_paise?:number; discount_paise?:number; tax_paise?:number; tax_bps?:number;
    items:Array<{name:string; quantity:number; unit:string; unit_paise:number|null; line_paise:number}>};
};

/** Rasterise the print layout with native script shaping for Devanagari and INR. */
export async function downloadInvoicePdf(invoice: PrintableInvoice) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit:'mm',format:'a4',compress:true });
  const canvas=document.createElement('canvas');
  canvas.width=1240; canvas.height=1754;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('PDF rendering is unavailable. Use Print or save.');
  let y=0,page=0;
  const start=()=>{
    ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,1240,1754);
    ctx.fillStyle='#F97316';ctx.fillRect(72,48,18,18);
    ctx.fillStyle='#171717';ctx.font='bold 22px sans-serif';ctx.fillText('BillBol · Service Invoice',102,64);
    y=118;ctx.fillStyle='#171717';
  };
  const finish=()=>{ctx.font='22px sans-serif';ctx.fillText('BillBol   ·   '+invoice.number+'   ·   '+(page+1),72,1690);
    if(page>0)pdf.addPage();pdf.addImage(canvas.toDataURL('image/jpeg',.94),'JPEG',0,0,210,297);page++;};
  const line=(value:string,size=28,bold=false)=>{
    const font=(bold?'bold ':'')+size+'px sans-serif';
    ctx.font=font;
    let segment='';
    const flush=()=>{if(y>1570){finish();start();ctx.font=font;}ctx.fillText(segment,72,y);y+=Math.ceil(size*1.5);segment='';};
    for(const char of value){if(ctx.measureText(segment+char).width>1094)flush();segment+=char;}
    flush();
  };
  const s=invoice.snapshot;
  start();line(s.garage,47,true);if(s.garage_contact)line(s.garage_contact);
  line('Service invoice  #'+invoice.number,31,true);line(displayDate(invoice.created_at));y+=26;
  line(s.customer,34,true);line(s.vehicle+'   ·   '+s.registration);y+=28;
  for(const item of s.items){line(item.name,31,true);line(item.quantity+' '+item.unit+' × '+money(item.unit_paise??0)+'   =   '+money(item.line_paise));y+=13;}
  y+=16;
  line('Subtotal   '+money(s.subtotal_paise??invoice.total_paise));
  if(s.discount_paise)line('Discount   −'+money(s.discount_paise));
  if(s.tax_paise)line('Tax ('+((s.tax_bps??0)/100)+'%)   '+money(s.tax_paise));
  line('Total   '+money(invoice.total_paise),40,true);
  finish();pdf.save('BillBol-invoice-'+invoice.number+'.pdf');
}
