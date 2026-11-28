import {test,expect} from '@playwright/test';
import {mockGarage} from './garage-fixture';

test('external insertion stays editable, handles Hinglish clarification and saves once',async({page})=>{
 const writes=await mockGarage(page);
 await page.getByRole('button',{name:/Honda Activa/}).click();
 const editor=page.getByRole('textbox',{name:'Repair update or clarification'});
 await editor.focus();
 await page.keyboard.insertText('Engine oil ek litre daala, labour teen sau.');
 await expect(editor).toHaveValue('Engine oil ek litre daala, labour teen sau.');
 await page.keyboard.press('Enter');
 await expect(page.getByRole('button',{name:'Confirm and save'})).toHaveCount(0);
 await expect(page.locator('[data-sunset-state="idle"]')).toHaveCount(1);
 expect(writes).toHaveLength(0);
 await page.getByRole('button',{name:'Review update'}).click();
 await expect(page.getByText('Engine oil ka unit price kitna hai?')).toBeVisible();
 const reply=page.getByRole('textbox',{name:'Reply or correct the proposed work'});
 await reply.focus();
 await page.keyboard.insertText('Chaar sau pachaas');
 await expect(reply).toHaveValue('Chaar sau pachaas');
 await page.getByRole('button',{name:'Review update'}).click();
 await expect(page.getByText(/Total ₹750/)).toBeVisible();
 await page.getByRole('button',{name:'Confirm and save'}).dblclick();
 await expect.poll(()=>writes.length).toBe(1);
 expect(writes[0]).toMatchObject({action:'save_entries',payload:{capture:{origin:'text',recordingMs:0}}});
});

test('mechanic navigation is role restricted and theme persists after refresh',async({page})=>{
 await mockGarage(page);
 const nav=page.getByRole('navigation',{name:'Garage navigation',exact:true});
 await expect(nav.getByRole('button',{name:'Inventory'})).toHaveCount(0);
 await nav.getByRole('button',{name:'Settings'}).click();
 await expect(page.getByText('Preferred speech language')).toBeVisible();
 await page.getByRole('button',{name:'Switch to dark theme'}).click();
 await page.reload();
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await page.setViewportSize({width:390,height:844});
 await expect(page.getByRole('navigation',{name:'Mobile garage navigation'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
