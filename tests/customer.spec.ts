import {readFile} from 'node:fs/promises';
import {expect,test} from '@playwright/test';

test('customer portal confirms a quoted repair and downloads a PDF through the browser',async({page})=>{
 const entry= '12345678-1234-4123-8123-123456789abc';
 let approval='pending';
 const now=new Date().toISOString();
 const trace:string[]=[];
 await page.route('**/api/customer/access',async route=>{
  const input=route.request().postDataJSON();trace.push(input.action);
  if(input.action==='decide'){expect(input.entry).toBe(entry);approval=input.decision;}
  await route.fulfill({json:{
   garage:'Workshop QA fixture',customer:'अनिता',vehicle:'Honda Activa',registration:'KA05AB1234',opened:now,status:'active',expires:now,history:[],
   entries:[{id:entry,name:'Brake pads',category:'Part',quantity:1,unit:'set',unit_paise:28000,total:28000,approval,completed:false,reason:'Pads worn',offered:approval==='pending'}],
   invoice:{number:145,date:now,total:28350,subtotal_paise:28000,discount_paise:1000,tax_paise:1350,tax_bps:500,garage:'Workshop QA fixture',vehicle:'Honda Activa',registration:'KA05AB1234',customer:'अनिता',items:[{name:'Brake pads',quantity:1,unit:'set',price:28000,total:28000}]}
  }});
 });
 await page.goto('/customer#key='+'A'.repeat(43));
 await expect(page.getByText('Reason for work · Pads worn')).toBeVisible();
 await page.getByRole('button',{name:'Approve repair'}).click();
 expect(trace).toContain('read'); expect(trace).not.toContain('decide');
 await page.getByRole('button',{name:'Confirm decision'}).click();
 await expect(page.getByText('Your decision has been recorded.')).toBeVisible();
 expect(trace.filter(action=>action==='decide')).toHaveLength(1);
 await expect(page.getByText('Tax (5%) · ₹13.50')).toBeVisible();
 await expect(page.getByText('Discount · ₹10')).toBeVisible();
 const downloading=page.waitForEvent('download');
 await page.getByRole('button',{name:'Download invoice PDF'}).click();
 const download=await downloading;
 expect(download.suggestedFilename()).toBe('BillBol-invoice-145.pdf');
 const bytes=await readFile((await download.path())!);
 expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
});



