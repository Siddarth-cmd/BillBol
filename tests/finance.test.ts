import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InvoiceBreakdown } from "../components/Finance";
import { paise, paymentBalance, type Payment, type InvoiceAmounts } from "../lib/finance";
import type { CloudInvoice } from "../lib/cloud";

describe("owner financial records", () => {
  it("parses exact rupee amounts and rejects invalid precision", () => {
    expect(paise("1030.05")).toBe(103005);
    expect(paise("0.5")).toBe(50);
    for (const invalid of ["-1", "0.001", "1e7", "", "NaN"]) expect(() => paise(invalid)).toThrow();
  });
  it("keeps pending transfers outstanding and excludes reversals", () => {
    const entry: Payment = { id:"p",invoice_id:"i",amount_paise:10000,method:"UPI",status:"pending",reference:"",created_at:"2026-01-01" };
    expect(paymentBalance(50000,[entry,{...entry,amount_paise:20000,status:"completed"},{...entry,status:"reversed"}]))
      .toEqual({ received:20000, pending:10000, outstanding:30000, available:20000 });
  });
  it("renders the owner's immutable discounted and taxed receipt, including the garage contact", () => {
    const invoice = { id:"i",job_id:"j",number:1,total_paise:63276,created_at:"2026-01-01",voided_at:null,
      snapshot:{garage:"Garage",vehicle:"Activa",registration:"TEST123",phone:"",customer:"Test customer",items:[],
        garage_contact:"Workshop Road",subtotal_paise:60000,discount_paise:1001,tax_bps:725,tax_paise:4277} } satisfies CloudInvoice & { snapshot: InvoiceAmounts };
    const html = renderToStaticMarkup(createElement(InvoiceBreakdown,{invoice}));
    for (const phrase of ["Workshop Road","Subtotal ₹600","Discount ₹10.01","Tax (7.25%) ₹42.77","Grand total ₹632.76"]) expect(html).toContain(phrase);
  });
});
