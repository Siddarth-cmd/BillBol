import { z } from 'zod';

export const intents=['ADD_ITEM','CORRECT_ITEM','REMOVE_ITEM','REQUEST_APPROVAL','MARK_COMPLETED','RECOMMEND_ITEM','CONFIRM','CANCEL','UNDO','REPEAT','SHOW_PRICE_LIST','CALCULATE_TOTAL','REQUEST_OWNER_REVIEW','UNKNOWN'] as const;
const item=z.strictObject({
  name:z.string().trim().min(1).max(80),identifier:z.string().max(80).nullable(),
  category:z.enum(['Part','Service','Labour']), quantity:z.number().positive().max(1000),
  unit:z.string().trim().min(1).max(24), explicitPriceWords:z.string().max(80).nullable(),
  completed:z.boolean(), approval:z.enum(['none','pending','recommended']),
});
export const proposalSchema=z.strictObject({
  intent:z.enum(intents),items:z.array(item).max(20),targetName:z.string().max(80).nullable(),
  missingFields:z.array(z.string().max(80)).max(20),clarification:z.string().max(240).nullable(),
  uncertain:z.boolean(),
});
export type Proposal=z.infer<typeof proposalSchema>;

export function validateProposal(output:unknown,transcript:string):Proposal {
  const proposal=proposalSchema.parse(output);
  for(const entry of proposal.items) {
    if(entry.explicitPriceWords&&!transcript.toLowerCase().includes(entry.explicitPriceWords.toLowerCase()))
      throw new Error('Price evidence must be quoted from the transcript.');
    if(entry.completed&&entry.approval!=='none') throw new Error('Unapproved work cannot be complete.');
  }
  return proposal;
}
